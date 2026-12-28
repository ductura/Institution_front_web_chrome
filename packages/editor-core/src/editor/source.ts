/**
 * The source of each change the editor applies (F-8 step 3d-1c, Q1, DAN-287;
 * contract #476 `issuecomment-6385376486` with addenda `6385389840` and
 * `6385392797`).
 *
 * - The observer only watches the editor's DOM events and changes nothing:
 *   every handler returns false and none calls `preventDefault` (I6). What it
 *   saw holds until the end of the browser task the event came in, and is
 *   cleared by `setTimeout(0)`: ProseMirror applies typing from a
 *   `MutationObserver` microtask of the same task, so a microtask is too soon.
 * - It keeps no time, no text and no run of keys (D-56, I5). A key waits only
 *   for the `beforeinput` of the same task and is compared with its `data`
 *   there; that `data` waits only for the change of the task and is dropped.
 *   What stays is a few booleans and the kind of a clipboard event.
 * - What was seen belongs to one change, not to the task (F-127): the caller
 *   passes `observer.take(transactions)`, which hands it to the first change
 *   that edits the document and checks the inserted text against the input.
 * - `sourceOfChange` names a source only with a trusted DOM event of the same
 *   task behind it; any doubt is `unattributed` (D-54, I2). `composition` is
 *   never written in Q1: input without a key and IME composition are
 *   `keyless-input` (owner decision, addendum 2). Undo and Redo are
 *   `unattributed` (P3, I3); so is a toolbar click (addendum 1, t. 3).
 * - `recordWithSource` closes the recorder's open event before and after a
 *   paste, cut or drop, so each is an event of its own and two pastes are
 *   never one (I4); the recorder's API stays as it is.
 * - A dictated phrase (`asDictation`, DIKTAT-GOVOR-WEB-LOGIKA) is `keyless-input`
 *   without a DOM event: our own server recognised the student's speech and the
 *   toolbar wrote it. It is input without a key, never a paste.
 * - A table cell (ED-CELIJA-PODRIJETLO, plan Ductus#2088) keeps its events from ProseMirror, so the observer
 *   listens to them on the sheet itself. An event of a cell counts only for a change of that cell, and only
 *   when it explains the whole difference of its text (`cell-source.ts`); an event outside cells never for a cell.
 *   Between tasks the observer keeps one number, how many typed spaces at the cell's end the document trimmed.
 * - The text of a field outside the sheet (`asFieldText`, ED-POB-11) comes with the field's click, so the field itself
 *   says when all of it was pasted or dropped there (`field-text.ts`); that is a `paste` or `drop` of its own.
 * - A find and replace (`asFindReplace`, DAN-507) is `unattributed` and an
 *   event of its own in the same way.
 */

import { Extension } from "@tiptap/core";
import { isHistoryTransaction } from "@tiptap/pm/history";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { ReplaceAroundStep, ReplaceStep } from "@tiptap/pm/transform";

import type { EvidenceSource } from "../document/forensics/evidence-segment-v2";

import { planCellPaste } from "./cell-paste";
import { cellOfEvent, cellPasteKey, completesCell, plain, putsIn, removesOnePart, spacesAtEnd, spacesKept, tableChangeOf, type SeenCell, type TableChange } from "./cell-source";
import type { FieldSource } from "./field-text";
import { pasteClaimOf, type PasteClaim } from "./paste-claim";
import { changeOf, type AiTransferBinding, type EvidenceRecorder, type StudioImportBinding, type CapturedChange } from "./capture";
import { isForeign } from "./foreign-change";

/*
 * ORIG-REGISTAR-WEB: the marks below are kept by the transaction's identity, like `isStoredLoad`, not
 * as a `setMeta` key. A meta is a plain string any code holding the view can set (`tr.setMeta("findReplace$",
 * true)`), so it could pass typed or pasted text off as an editor change or an assistant's text. Only the
 * code that builds the transaction can put it in a registry.
 */
const citationForms = new WeakSet<Transaction>();
const findReplaces = new WeakSet<Transaction>();
const ordinaryImports = new WeakSet<Transaction>();
const studioImports = new WeakMap<Transaction, StudioImportBinding>();

/** R-48: an ordinary import needs its own event. This marks only the boundary,
 * never the source or a receipt. A Studio import uses its own binding below. */
export function asOrdinaryImport<T extends Transaction>(tr: T): T {
  ordinaryImports.add(tr);
  return tr;
}

// The user-confirmed transaction carries the receipt into the canonical v4
// event. Do not copy any package bytes, block history or mutable references.
export function asStudioImport<T extends Transaction>(tr: T, binding: StudioImportBinding): T {
  const { importId, importManifestSha256 } = binding;
  studioImports.set(tr, Object.freeze({ importId, importManifestSha256 }));
  return tr;
}

function studioImportOf(transactions: readonly Transaction[]): StudioImportBinding | undefined {
  for (const tr of transactions) {
    const binding = studioImports.get(tr);
    if (binding) return binding;
  }
  return undefined;
}

const aiTransfers = new WeakMap<Transaction, AiTransferBinding | null>();

/**
 * Marks the one transaction the Literatura form writes (DAN-343, contract on
 * #866 `issuecomment-6423076996`): its change is `citation-form`, an event of
 * its own. Only `writeSource` declares it, after a trusted click.
 */
export function asCitationForm<T extends Transaction>(tr: T): T {
  citationForms.add(tr);
  return tr;
}

export function isCitationForm(tr: Transaction): boolean {
  return citationForms.has(tr);
}

/**
 * Marks the one transaction of a find and replace (DAN-507, contract on #1091
 * c.6587093852): an event of its own, `unattributed` by the Q1 table like a
 * toolbar click. Only `src/editor/find-replace.ts` and the text fixes declare it.
 */
export function asFindReplace<T extends Transaction>(tr: T): T {
  findReplaces.add(tr);
  return tr;
}

export function isFindReplaceTransaction(tr: Transaction): boolean {
  return findReplaces.has(tr);
}

const dictations = new WeakSet<Transaction>();

/**
 * Marks the one transaction that writes a dictated phrase (DIKTAT-GOVOR-WEB-LOGIKA; owner, 22. 12. 2026.: dictated
 * text stays marked as input without a key). `evidence-segment-v2` names dictation as `keyless-input`; a dictation of
 * the keyboard or the system reaches the same source by its `beforeinput`, ours has none. Only
 * `insertDictatedPhrase` declares it.
 */
export function asDictation<T extends Transaction>(tr: T): T {
  dictations.add(tr);
  return tr;
}

export function isDictation(tr: Transaction): boolean {
  return dictations.has(tr);
}

const fieldTexts = new WeakMap<Transaction, FieldSource>();

/**
 * ED-POB-11: marks the one transaction that writes the text of a field into the work with where the whole text came
 * from (`FieldText.whole`). Null, when not all of it was pasted or dropped, declares nothing. Undo and Redo of it stay
 * `unattributed`.
 */
export function asFieldText<T extends Transaction>(tr: T, from: FieldSource | null | undefined): T {
  if (from) fieldTexts.set(tr, from);
  return tr;
}

// Keep only the origin across the asynchronous image dialog. A synthetic event, a
// different file or a second dispatch cannot turn an ordinary edit into a paste.
export function imageFileSource(event: ClipboardEvent | DragEvent, file: File) {
  const transfer = "clipboardData" in event ? event.clipboardData : event.dataTransfer;
  if (!event.isTrusted || transfer?.files.length !== 1 || transfer.files[0] !== file || !file.type.startsWith("image/")) return null;
  const source = event.type;
  if (source !== "paste" && source !== "drop") return null;
  let used = false;
  return (tr: Transaction, pos: number, attachmentId: string): boolean => {
    if (used || !tr.docChanged || pos < 0 || pos >= tr.doc.content.size) return false;
    const node = tr.doc.nodeAt(pos);
    if (node?.type.name !== "image" || node.attrs.attachmentId !== attachmentId || !tr.mapping.invert().mapResult(pos, 1).deleted) return false;
    used = true;
    asFieldText(tr, source === "paste" ? { source, paste: { kind: "external", external: "other" } } : { source });
    return true;
  };
}

function fieldTextOf(transactions: readonly Transaction[]): FieldSource | undefined {
  for (const tr of transactions) {
    const from = fieldTexts.get(tr);
    if (from) return from;
  }
  return undefined;
}

const isFindReplace = (transactions: readonly Transaction[]) => transactions.some(isFindReplaceTransaction);

/**
 * ED-D-PRIHVATI: marks the one transaction that puts an assistant's answer into the work, after the
 * student's click. With a binding (the transfer record the server created for exactly the text the
 * transaction inserts) a v4 recorder writes it as `ai-transfer`; with null it is `unattributed`, like a
 * find and replace. Either way it is an event of its own. Undo and Redo of it stay `unattributed`.
 */
export function asAiTransfer<T extends Transaction>(tr: T, binding: AiTransferBinding | null): T {
  aiTransfers.set(tr, binding);
  return tr;
}

/** The mark of one transaction: absent, an assistant's text without a record (null), or its binding. */
export function aiTransferOfTransaction(tr: Transaction): AiTransferBinding | null | undefined {
  return aiTransfers.has(tr) ? aiTransfers.get(tr) : undefined;
}

/** The mark of the change: absent, an assistant's text without a record (null), or its binding. */
function aiTransferOf(transactions: readonly Transaction[]): AiTransferBinding | null | undefined {
  for (const tr of transactions) {
    const meta = aiTransferOfTransaction(tr);
    if (meta !== undefined) return meta;
  }
  return undefined;
}

/**
 * The text a transaction inserts, as a transfer record names it: the text of every replaced slice in step
 * order, blocks joined by a line break, nothing normalised. Its SHA-256 is the record's `textSha256`.
 */
export function aiTransferText(transactions: readonly Transaction[]): string {
  let text = "";
  for (const tr of transactions) {
    for (const step of tr.steps) {
      if (step instanceof ReplaceStep || step instanceof ReplaceAroundStep) {
        const { content } = step.slice;
        text += content.textBetween(0, content.size, "\n");
      }
    }
  }
  return text;
}

/** Sources that are always an event of their own (contract §1 c). */
export const STANDALONE_SOURCES = ["paste", "cut", "drop"] as const;
export type StandaloneSource = (typeof STANDALONE_SOURCES)[number];

/** What the observer saw in the current task. Never a key, text or time. */
export type SourceObservation = Readonly<{
  /** PASTE-IZVOR: the source claimed by the clipboard of a trusted paste of this task. */
  readonly pasted?: PasteClaim;
  /** A trusted keydown of a key the keymap edits with (Enter, Backspace, Delete, Ctrl+B, Ctrl+I). */
  keymapKey: boolean;
  /** A trusted `insertText` whose data was the key of a trusted keydown of the same task. */
  keyedInput: boolean;
  /** A trusted `insertText` without that keydown, or a trusted `insertCompositionText`. */
  keylessInput: boolean;
  /** A trusted compositionstart or compositionend (IME, dead keys). */
  composing: boolean;
  /** A trusted `insertReplacementText` (spelling, autocorrect). */
  replacement: boolean;
  /** The kind of a trusted paste, cut or drop event. */
  clipboard: StandaloneSource | null;
  /** The source of a change of a table's cells, already decided; absent for every other change. */
  cell?: EvidenceSource;
}>;

export const NO_OBSERVATION: SourceObservation = Object.freeze({
  keymapKey: false,
  keyedInput: false,
  keylessInput: false,
  composing: false,
  replacement: false,
  clipboard: null,
});

const CELL_EVENTS = ["keydown", "beforeinput", "paste", "drop", "cut", "compositionstart", "compositionend"] as const;
/** After these the cell shows its new text and the document has taken what it takes. */
const CELL_SETTLED = ["input", "paste", "cut"] as const;

const EDITING_KEYS = new Set(["Enter", "Backspace", "Delete"]);
const FORMAT_KEYS = new Set(["b", "B", "i", "I"]);

function isStandalone(value: unknown): value is StandaloneSource {
  return (STANDALONE_SOURCES as readonly unknown[]).includes(value);
}

function isKeymapKey(event: KeyboardEvent): boolean {
  if (EDITING_KEYS.has(event.key)) return true;
  return (event.ctrlKey || event.metaKey) && !event.altKey && FORMAT_KEYS.has(event.key);
}

/** The text a change inserts: the text of every replaced slice, without block or leaf separators. */
function insertedText(transactions: readonly Transaction[]): string {
  let text = "";
  for (const tr of transactions) {
    for (const step of tr.steps) {
      if (step instanceof ReplaceStep || step instanceof ReplaceAroundStep) {
        const { content } = step.slice;
        text += content.textBetween(0, content.size, "", "");
      }
    }
  }
  return text;
}

const SPACES = /^[  ]*$/u;
const plainSpaces = (text: string) => text.replace(/ /gu, " ");

/**
 * Whether the change inserts exactly the typed `data`, read with the browser's
 * own space handling (ORIG-VRSTA-WEB): a typed space can land as a no-break
 * space, and the next key can rewrite the spaces next to it while it inserts
 * its text. So the change is one replace that removes only spaces and inserts
 * those spaces, as either kind, with `data` before or after them. Nothing but
 * `data` is new; anything else is false.
 */
function typesWithSpaces(transactions: readonly Transaction[], data: string): boolean {
  let found: { removed: string; text: string } | null = null;
  for (const tr of transactions) {
    for (const [j, step] of tr.steps.entries()) {
      if (!(step instanceof ReplaceStep || step instanceof ReplaceAroundStep)) continue;
      const { content } = step.slice;
      const text = content.textBetween(0, content.size, "", "");
      if (found !== null || !(step instanceof ReplaceStep) || text === "") return false;
      if (content.childCount !== 1 || !content.firstChild!.isText) return false;
      const before = tr.docs[j]!;
      if (step.to > before.content.size) return false;
      const removed = before.textBetween(step.from, step.to, "\n", "\n");
      if (removed.length !== step.to - step.from || !SPACES.test(removed)) return false;
      found = { removed, text };
    }
  }
  if (found === null) return false;
  const text = plainSpaces(found.text);
  const removed = plainSpaces(found.removed);
  return text === plainSpaces(data) || text === removed + data || text === data + removed;
}

/**
 * Whether the change leaves its block as if `data` had been put in at one
 * place, read with either kind of space (ED-KEYLESS-FRAZA-WEB). Dictation puts
 * a whole phrase in at once and Chromium lands its last space as a no-break
 * space before the caret, so the next phrase reads to ProseMirror's DOM diff
 * as " phrase" before that space instead of "phrase " after it: the same
 * result, shifted. So the change is one replace inside one textblock, and the
 * block after it is the block before it with `data` added at one place and
 * nothing else changed but the kind of a space. Anything else is false.
 */
function insertsAtOnePlace(transactions: readonly Transaction[], data: string): boolean {
  if (data === "") return false;
  let found: { tr: Transaction; step: number; from: number; to: number } | null = null;
  for (const tr of transactions) {
    for (const [j, step] of tr.steps.entries()) {
      if (found !== null || !(step instanceof ReplaceStep)) return false;
      found = { tr, step: j, from: step.from, to: step.from + step.slice.size };
    }
  }
  // One step in the whole change, so the document of its transaction is the document after the change.
  if (found === null) return false;
  const before = found.tr.docs[found.step]!;
  const step = found.tr.steps[found.step] as ReplaceStep;
  if (step.to > before.content.size) return false;
  const $old = before.resolve(step.from);
  if (!$old.parent.isTextblock || !$old.sameParent(before.resolve(step.to))) return false;
  const after = found.tr.doc;
  if (found.to > after.content.size) return false;
  const $new = after.resolve(found.from);
  if (!$new.parent.isTextblock || !$new.sameParent(after.resolve(found.to))) return false;
  // Every child of both blocks must be text, so the text offsets are the positions.
  const textOnly = (block: typeof $old.parent) => {
    let ok = true;
    block.forEach((child) => { if (!child.isText) ok = false; });
    return ok;
  };
  if (!textOnly($old.parent) || !textOnly($new.parent)) return false;
  const old = plainSpaces($old.parent.textContent);
  const now = plainSpaces($new.parent.textContent);
  const typed = plainSpaces(data);
  if (now.length !== old.length + typed.length) return false;
  let prefix = 0;
  while (prefix < old.length && old[prefix] === now[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < old.length - prefix && old[old.length - 1 - suffix] === now[now.length - 1 - suffix]) suffix += 1;
  if (prefix + suffix !== old.length) return false;
  // `data` went in at some k between where the blocks stop agreeing from each end.
  for (let k = old.length - suffix; k <= prefix; k += 1) {
    if (now.startsWith(typed, k)) return true;
  }
  return false;
}

/**
 * Whether the change inserts one run of text that, with the text around it in
 * its block, reads as `whole` (F-131). Anything else is false.
 */
function completes(transactions: readonly Transaction[], whole: string): boolean {
  let found: { tr: number; step: number; from: number; to: number; text: string } | null = null;
  for (const [i, tr] of transactions.entries()) {
    for (const [j, step] of tr.steps.entries()) {
      if (!(step instanceof ReplaceStep || step instanceof ReplaceAroundStep)) continue;
      const { content } = step.slice;
      const text = content.textBetween(0, content.size, "", "");
      if (text === "") continue;
      if (found !== null || !(step instanceof ReplaceStep)) return false;
      found = { tr: i, step: j, from: step.from, to: step.from + step.slice.size, text };
    }
  }
  if (found === null) return false;
  const at = found;
  let { from, to } = at;
  for (const [i, tr] of transactions.entries()) {
    tr.mapping.maps.forEach((map, j) => {
      if (i < at.tr || (i === at.tr && j <= at.step)) return;
      from = map.map(from, 1);
      to = map.map(to, -1);
    });
  }
  const doc = transactions[transactions.length - 1]!.doc;
  if (from < 0 || to > doc.content.size || from > to) return false;
  const $from = doc.resolve(from);
  const $to = doc.resolve(to);
  if (!$from.parent.isTextblock || !$from.sameParent($to)) return false;
  const block = $from.parent;
  if (block.textBetween($from.parentOffset, $to.parentOffset, "", "") !== found.text) return false;
  const before = block.textBetween(0, $from.parentOffset, "", "");
  const after = block.textBetween($to.parentOffset, block.content.size, "", "");
  const { text } = found;
  for (let k = whole.indexOf(text); k !== -1; k = whole.indexOf(text, k + 1)) {
    if (before.endsWith(whole.slice(0, k)) && after.startsWith(whole.slice(k + text.length))) return true;
  }
  return false;
}

/** One character (one code point) a key would type, or null for any other key. */
function typedKey(event: KeyboardEvent): string | null {
  return [...event.key].length === 1 ? event.key : null;
}

/**
 * Watches one editor. Add `extension` to it (its priority puts the observer
 * before every keymap, which would otherwise stop ProseMirror from asking it)
 * and pass `take(transactions)` to `recordWithSource` when the editor emits
 * `transaction`.
 */
export class SourceObserver {
  private seen: { -readonly [K in keyof SourceObservation]: SourceObservation[K] } = { ...NO_OBSERVATION };
  /** The key of a trusted keydown, kept only until a `beforeinput` or the end of the task. */
  private pendingKey: string | null = null;
  /** The data of a trusted `insertText`, kept only until the change it belongs to or the end of the task (F-127). */
  private inputData: string | null = null;
  /** A trusted `insertCompositionText` was seen in this task. */
  private compositionText = false;
  /** The text of a trusted `insertReplacementText`, kept like `inputData` (F-130). */
  private replacementText: string | null = null;
  /** The text of a trusted compositionend or `insertCompositionText`, kept like `inputData` (F-130, F-132). */
  private composedText: string | null = null;
  private clearing = false;

  /** The cell the events of this task came to; null for the running text. */
  private cell: SeenCell | null = null;
  /** What the clipboard, or a drag, brings into the cell; kept like `inputData`. */
  private cellData: string | null = null;
  private cellPaste: { key: object; raw: string } | null = null;
  /** A trusted key or input that only removes text in the cell. */
  private cellRemoval = false;
  /** The cell took something no event of this task explains, so none of its spaces are known. */
  private unexplained = false;
  /** Known spaces at the end of the cell for the event of this task: before it, and with those it brought. */
  private spaces = { before: 0, with: 0 };
  /** The spaces at the end of one cell that trusted events left and the document trimmed. No text and no time. */
  private trimmed: { readonly element: Element; readonly count: number } | null = null;

  readonly plugin: Plugin = new Plugin({
    key: new PluginKey("evidenceSourceObserver"),
    view: ({ dom }) => {
      const see = (event: Event) => this.seeInCell(event);
      const settle = () => this.settle();
      const leave = (event: Event) => { if (event.target === this.trimmed?.element) this.trimmed = null; };
      for (const type of CELL_EVENTS) dom.addEventListener(type, see, true);
      for (const type of CELL_SETTLED) dom.addEventListener(type, settle);
      dom.addEventListener("focusout", leave, true);
      return { destroy: () => {
        for (const type of CELL_EVENTS) dom.removeEventListener(type, see, true);
        for (const type of CELL_SETTLED) dom.removeEventListener(type, settle);
        dom.removeEventListener("focusout", leave, true);
      } };
    },
    props: {
      handleKeyDown: (_view, event) => { this.aim(null); return this.key(event); },
      handlePaste: (_view, event) => { this.aim(null); return this.clipboard("paste", event); },
      handleDrop: (_view, event) => { this.aim(null); return this.clipboard("drop", event); },
      handleDOMEvents: {
        beforeinput: (_view, event) => { this.aim(null); return this.input(event); },
        cut: (_view, event) => { this.aim(null); return this.clipboard("cut", event); },
        compositionstart: (_view, event) => { this.aim(null); return this.composition(event); },
        compositionend: (_view, event) => { this.aim(null); return this.composition(event); },
      },
    },
  });

  readonly extension = Extension.create({
    name: "evidenceSourceObserver",
    priority: 100_000,
    addProseMirrorPlugins: () => [this.plugin],
  });

  /** What was seen in the current task; a copy, never the observer's own state. */
  get observation(): SourceObservation {
    return { ...this.seen };
  }

  /**
   * What one change may use of what was seen (F-127). The first change of the
   * task that edits the document takes it, so every later change of the task is
   * `unattributed`. A typed key counts only when the change inserts exactly the
   * text of its `beforeinput`; a keymap key only when it inserts no text; input
   * without a key only when it inserts exactly its data. A replacement or a
   * composition counts only when the change inserts the part of the suggested
   * or composed text that changed, where it reads as that text (F-130, F-131).
   * A change that does not edit the document takes nothing.
   */
  take(all: readonly Transaction[]): SourceObservation {
    // Another writer's change is not what was seen here: that waits for this writer's own change.
    const transactions = all.filter((tr) => !isForeign(tr));
    if (transactions.length === 0 && all.length > 0) return NO_OBSERVATION;
    if (!transactions.some((tr) => tr.docChanged)) return this.observation;
    const seen = this.seen;
    const table = tableChangeOf(transactions);
    if (table !== null) {
      const cell = this.sourceInCell(table);
      const pasted = seen.pasted;
      this.unexplained = cell === "unattributed";
      if (this.unexplained) this.trimmed = null;
      this.forget();
      return { ...NO_OBSERVATION, cell, ...(cell === "paste" && pasted ? { pasted } : {}) };
    }
    // What came to a cell says nothing about the running text.
    if (this.cell !== null) {
      this.forget();
      return NO_OBSERVATION;
    }
    const text = insertedText(transactions);
    const sameText = this.inputData !== null && (text === this.inputData || typesWithSpaces(transactions, this.inputData));
    // Input without a key may also land shifted (a dictated phrase, ED-KEYLESS-FRAZA-WEB); a typed key may not.
    const keylessText = sameText || (this.inputData !== null && insertsAtOnePlace(transactions, this.inputData));
    const partOf = (whole: string | null) => whole !== null && text !== "" && completes(transactions, whole);
    const replaced = partOf(this.replacementText);
    const composed = this.compositionText && partOf(this.composedText);
    const composing = partOf(this.composedText);
    this.forget();
    return {
      ...seen,
      keyedInput: seen.keyedInput && sameText,
      keymapKey: seen.keymapKey && text === "",
      keylessInput: seen.keylessInput && (keylessText || composed),
      composing: seen.composing && composing,
      replacement: seen.replacement && replaced,
    };
  }

  private forget(): void {
    this.seen = { ...NO_OBSERVATION };
    this.pendingKey = null;
    this.inputData = null;
    this.compositionText = false;
    this.replacementText = null;
    this.composedText = null;
    this.cellData = null;
    this.cellPaste = null;
    this.cellRemoval = false;
  }

  /** The events of one task belong to one place; another place starts anew. */
  private aim(cell: SeenCell | null): void {
    if (this.cell?.element !== cell?.element) this.forget();
    this.cell = cell;
  }

  private key(event: KeyboardEvent): false {
    this.touch();
    this.pendingKey = event.isTrusted ? typedKey(event) : null;
    if (event.isTrusted && isKeymapKey(event)) this.seen.keymapKey = true;
    return false;
  }

  private input(event: InputEvent): false {
    this.touch();
    const key = this.pendingKey;
    this.pendingKey = null;
    if (!event.isTrusted) return false;
    if (event.inputType === "insertReplacementText") {
      this.seen.replacement = true;
      // Chromium gives the suggested text in dataTransfer, not in data.
      this.replacementText = event.data ?? event.dataTransfer?.getData("text/plain") ?? null;
    }
    else if (event.inputType === "insertCompositionText") {
      this.seen.keylessInput = true;
      this.compositionText = true;
      if (event.data) this.composedText = event.data;
    }
    else if (event.inputType === "insertText") {
      if (key !== null && event.data === key) this.seen.keyedInput = true;
      else this.seen.keylessInput = true;
      this.inputData = event.data;
    }
    return false;
  }

  /** An event of a table cell, before the cell acts on it. Events of the running text come through ProseMirror. */
  seeInCell(event: Event): void {
    const cell = cellOfEvent(event.target);
    if (cell === null) return;
    this.aim(cell);
    this.unexplained = false;
    if (event.type === "keydown") {
      const pressed = event as KeyboardEvent;
      this.key(pressed);
      const deletes = pressed.key === "Backspace" || pressed.key === "Delete";
      this.cellRemoval = pressed.isTrusted && deletes && !(pressed.ctrlKey && pressed.altKey);
    } else if (event.type === "beforeinput") this.inputInCell(event as InputEvent);
    else if (event.type === "compositionstart" || event.type === "compositionend") this.composition(event as CompositionEvent);
    else this.clipboardInCell(event.type as StandaloneSource, event);
    if (!event.isTrusted) return;
    // Escape and undo give the cell its stored text back without an `input`: only spaces still in it count.
    const before = this.trimmed?.element === cell.element ? Math.min(this.trimmed.count, spacesAtEnd(cell.element.textContent ?? "")) : 0;
    const brought = this.cellData ?? this.inputData ?? this.replacementText ?? this.composedText ?? "";
    this.spaces = { before, with: before + spacesAtEnd(brought) };
  }

  private inputInCell(event: InputEvent): void {
    // A native drag inside or into a cell is two inputs: the removal and the text it carries.
    if (event.inputType === "insertFromDrop" || event.inputType === "deleteByDrag") this.clipboardInCell("drop", event);
    else this.input(event);
  }

  private clipboardInCell(kind: StandaloneSource, event: Event): void {
    this.cellPaste = null;
    this.clipboard(kind, event);
    if (!event.isTrusted) return;
    const data = kind === "paste" ? (event as ClipboardEvent).clipboardData : (event as DragEvent).dataTransfer;
    const raw = kind === "cut" ? null : data?.getData("text/plain") ?? null;
    if (kind === "paste" && data && raw?.includes("\t")) this.cellPaste = { key: cellPasteKey(data), raw };
    const text = raw?.replace(/\r\n/gu, " ") ?? null;
    // A pasted text is trimmed before it is put in; a dragged one is not.
    this.cellData = kind === "paste" ? text?.trim() ?? null : text;
  }

  /** The one source that explains the whole change of the table's cells, or none. */
  private sourceInCell(change: TableChange): EvidenceSource {
    const { seen, cell } = this;
    if (cell === null || change.node !== cell.node) return "unattributed";
    if (change.paste || this.cellPaste) {
      // Reconstruct from the trusted event's original text, cell and node. Check every
      // attribute, including the empty cells and dimensions introduced by expansion.
      if (seen.clipboard !== "paste" || !change.paste || !this.cellPaste || this.cellPaste.key !== change.paste.key) return "unattributed";
      const plan = planCellPaste(cell.node.attrs, cell, this.cellPaste.raw);
      return plan && cell.node.type.create(plan.attrs, null, cell.node.marks).eq(change.paste.after) ? "paste" : "unattributed";
    }
    if (change.cells === null || change.cells.length === 0) return "unattributed";
    // A chosen range is emptied by one key; only a cut of it has an event of its own.
    if (change.range) return seen.clipboard === "cut" && change.cells.every(({ after }) => after === "") ? "cut" : "unattributed";
    const [only] = change.cells;
    if (change.cells.length !== 1 || only!.row !== cell.row || only!.column !== cell.column) return "unattributed";
    const old = plain(only!.before);
    const now = plain(only!.after);
    const spaces = this.spaces.before;
    const puts = (data: string | null) => data !== null && putsIn(old, now, plain(data), spaces);
    const completes = (whole: string | null) => whole !== null && completesCell(old, now, plain(whole), spaces);
    const removes = removesOnePart(old, now);
    if (seen.clipboard !== null) {
      const explained = seen.clipboard === "cut" ? removes : puts(this.cellData) || (seen.clipboard === "drop" && removes);
      return explained ? seen.clipboard : "unattributed";
    }
    if (seen.replacement) return completes(this.replacementText) ? "system-replacement" : "unattributed";
    if (seen.keyedInput) return puts(this.inputData) ? "editor" : "unattributed";
    if (this.cellRemoval) return removes ? "editor" : "unattributed";
    if (this.compositionText || seen.composing) return removes || completes(this.composedText) ? "keyless-input" : "unattributed";
    return seen.keylessInput && puts(this.inputData) ? "keyless-input" : "unattributed";
  }

  /** After the cell took the event: which spaces at its end are still known. */
  private settle(): void {
    const { cell } = this;
    if (cell === null) return;
    const stored = cellOfEvent(cell.element);
    const count = stored === null || this.unexplained ? 0 : spacesKept(cell, stored.text, this.spaces.with);
    this.trimmed = count > 0 ? { element: cell.element, count } : null;
  }

  /** The first event of a task schedules the clearing at its end. */
  private touch(): void {
    if (this.clearing) return;
    this.clearing = true;
    setTimeout(() => {
      this.forget();
      this.cell = null;
      this.clearing = false;
    }, 0);
  }

  private clipboard(kind: StandaloneSource, event: Event): false {
    this.touch();
    if (!event.isTrusted) return false;
    this.seen.clipboard = kind;
    // Only a paste has a source; a cut or a drop after it in the same task drops the claim.
    const claim = kind === "paste" ? pasteClaimOf((event as ClipboardEvent).clipboardData) : undefined;
    if (claim) this.seen.pasted = claim;
    else delete this.seen.pasted;
    return false;
  }

  private composition(event: CompositionEvent): false {
    this.touch();
    if (!event.isTrusted) return false;
    this.seen.composing = true;
    if (event.type === "compositionend" && event.data) this.composedText = event.data;
    return false;
  }
}

/**
 * The source of one change (a transaction and those appended to it), by the
 * Q1 table; the first rule that holds decides (contract §1 b, addenda 1 and 2).
 */
export function sourceOfChange(
  transactions: readonly Transaction[],
  observation: SourceObservation,
): EvidenceSource {
  // 1. Undo and Redo, by key, toolbar or command (P3).
  if (transactions.some((tr) => isHistoryTransaction(tr))) return "unattributed";
  // 1b. Find and replace: a program change, even with a key in the same task.
  if (isFindReplace(transactions) || studioImportOf(transactions)) return "unattributed";
  // 1c. An assistant's text: a program change; the recorder writes `ai-transfer` from the binding alone.
  if (aiTransferOf(transactions) !== undefined) return "unattributed";
  // 1d. The text of a field, pasted or dropped there whole; the click that saves it is no event of the text.
  const field = fieldTextOf(transactions);
  if (field) return field.source;
  const uiEvent = transactions.map((tr) => tr.getMeta("uiEvent") as unknown).find(isStandalone);
  // 1a. The Literatura form, unless a clipboard event claims the same change.
  if (uiEvent === undefined && transactions.some(isCitationForm)) return "citation-form";
  // 2 and 3. A paste, cut or drop counts only with a trusted event of its kind.
  if (uiEvent !== undefined) return observation.clipboard === uiEvent ? uiEvent : "unattributed";
  // 3b. A dictated phrase: input without a key, whatever else the task saw.
  if (transactions.some(isDictation)) return "keyless-input";
  // 3c. A change of a table's cells: decided where the event and the cells were seen together.
  if (observation.cell !== undefined) return observation.cell;
  // 4. Spelling or autocorrect of the browser.
  if (observation.replacement) return "system-replacement";
  // 5. A key typed or handled by the keymap.
  if (observation.keyedInput || observation.keymapKey) return "editor";
  // 6. Input without a key, IME composition (owner decision: keyless-input).
  if (observation.keylessInput || observation.composing) return "keyless-input";
  // 7. Everything else: a program, a toolbar click, no or an untrusted event.
  return "unattributed";
}

/**
 * Records one change with its source. A paste, cut or drop is an event of
 * its own: the open event is closed before it, and it is closed after it.
 * Returns the source, or null when this writer changed nothing.
 */
export function recordWithSource(
  recorder: EvidenceRecorder,
  transactions: readonly Transaction[],
  observation: SourceObservation,
  at: number,
): EvidenceSource | null {
  let source: EvidenceSource | null = null;
  let own: Transaction[] = [];
  const flush = () => {
    if (own.some((tr) => tr.docChanged)) source = recordOwn(recorder, own, observation, at);
    own = [];
  };
  // Decided for every transaction, not for the group: an own change can follow another writer's in one dispatch, or lead it.
  for (const tr of transactions) {
    if (!isForeign(tr)) {
      own.push(tr);
      continue;
    }
    flush();
    // Another writer's change is in their record already.
    if (tr.docChanged) recorder.continueAfter(tr.before, tr.doc);
  }
  flush();
  return source;
}

/** Where a change of this writer came from; `alone`: it is never one event with typing before or after it. */
export type ChangeOrigin = Pick<CapturedChange, "source" | "at" | "paste" | "aiTransfer" | "studioImport"> & { readonly alone: boolean };

/** Decided from the change itself and what was seen when it was made: one rule for the record of one writer and of several. */
export function changeOrigin(transactions: readonly Transaction[], observation: SourceObservation, at: number): ChangeOrigin {
  const source = sourceOfChange(transactions, observation);
  // The form's text and a find and replace are never one event with typing before or after them.
  const aiTransfer = aiTransferOf(transactions);
  const studioImport = studioImportOf(transactions);
  const alone = isStandalone(source) || source === "citation-form" || isFindReplace(transactions)
    || studioImport !== undefined || aiTransfer !== undefined || transactions.some(tr => ordinaryImports.has(tr));
  const field = fieldTextOf(transactions);
  const paste = source !== "paste" ? undefined : field?.source === "paste" ? field.paste : observation.pasted;
  return { source, at, alone, ...(studioImport ? { studioImport } : aiTransfer ? { aiTransfer } : paste ? { paste } : {}) };
}

function recordOwn(recorder: EvidenceRecorder, transactions: readonly Transaction[], observation: SourceObservation, at: number): EvidenceSource {
  const { alone, ...origin } = changeOrigin(transactions, observation, at);
  if (alone) recorder.close();
  recorder.record({ ...changeOf(transactions, origin.source, at), ...origin });
  if (alone) recorder.close();
  return origin.source;
}
