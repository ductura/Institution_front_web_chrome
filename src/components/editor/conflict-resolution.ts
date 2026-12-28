/**
 * F4-EDI-R05: what the author sees and chooses when the server's work differs
 * from the text on this device (CONFLICT). Pure parts only; the dialog is
 * `ConflictDialog.tsx` and the two choices run through `EvidenceSession`:
 *
 * - "server": the server's version replaces the sheet (`adoptServer`); the
 *   local text stays on the device as a copy, never sent.
 * - "mine": the same take, then the local text is typed into the sheet in one
 *   replacement, so it goes out as a NEW commit on the server's version through
 *   the existing evidence route. KR-V4-RESOLUTION (F4-EDI-R05-SRV): that commit
 *   carries `resolution: keep_local` over the revision the local text was
 *   written on (`AdoptResult.keptOver`, `EvidenceSession.keepLocal`), so the
 *   replay shows the replacement as a kept conflict.
 * - "both" (ED-POB-16): the server's version is first named as a point of the
 *   work's history, then the choice goes on as "mine". Nothing is taken or
 *   replaced unless the server confirmed that point.
 */
import type { Editor } from "@tiptap/core";

import type { CanonicalDocument, CanonicalDocumentV3, CanonicalDocumentV4Plus } from "@/domain/document";
import type { CheckpointResult } from "@/client/time-machine";
import { replaceWithStoredDocument, replaceWithStoredDocumentV3, replaceWithStoredDocumentV4 } from "@/editor";

import { conflictDetails, type ConflictDetail } from "./conflict-details";
import type { AdoptResult, SheetDocument } from "./evidence-session";

export type ConflictChoice = "server" | "mine" | "both";

export type ConflictPart = { kind: "same" | "added" | "removed"; text: string };

/**
 * The text of a canonical document, blocks separated by a blank line. A v3
 * citation is shown as `[sourceId, locator]` and the work's source records
 * follow as blocks of their own, so a difference in them is seen before the
 * author discards a version (review c.4712144285).
 *
 * KR-V4-WEB (review of web#1196): a v4 work shows its other content too, so
 * two versions that differ only there do not look the same: a formula and an
 * inline formula as `$tex$`, the rows of a table (cells by ` | `), the
 * language and caption of a code block, the title and source of an image or
 * a table, the paragraphs of a box, and the cover as a block of its own. No
 * v1 to v3 node has these fields, so their text does not change.
 */
export function documentText(doc: SheetDocument): string {
  const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0;
  const collect = (value: unknown): string => {
    if (Array.isArray(value)) return value.map(collect).join("");
    if (value === null || typeof value !== "object") return "";
    const node = value as {
      type?: unknown; text?: unknown; children?: unknown; content?: unknown; sourceId?: unknown; locator?: unknown;
      tex?: unknown; rows?: unknown; language?: unknown; caption?: unknown; title?: unknown; source?: unknown;
    };
    const cited = typeof node.sourceId === "string"
      ? `[${node.sourceId}${typeof node.locator === "string" && node.locator ? `, ${node.locator}` : ""}]` : "";
    const formula = typeof node.tex === "string" ? `$${node.tex}$` : "";
    const children = node.type === "box" && Array.isArray(node.children)
      ? node.children.map(collect).join("\n") : collect(node.children);
    const own = (typeof node.text === "string" ? node.text : "") + cited + formula + children + collect(node.content);
    const table = Array.isArray(node.rows)
      ? node.rows.map((row: unknown) => Array.isArray(row) ? row.map((cell) => typeof cell === "string" ? cell : "").join(" | ") : "").join("\n")
      : "";
    return [own, table, node.language, node.caption, node.title, node.source].filter(isText).join("\n");
  };
  const record = doc as { nodes?: unknown; sources?: unknown; cover?: unknown };
  const cover = record.cover !== null && typeof record.cover === "object"
    ? [(record.cover as { study?: unknown }).study, (record.cover as { place?: unknown }).place, (record.cover as { date?: unknown }).date]
      .filter(isText).join("\n")
    : "";
  const blocks = [...(cover ? [cover] : []), ...(Array.isArray(record.nodes) ? record.nodes.map(collect) : [])];
  const sources = Array.isArray(record.sources)
    ? record.sources.map((source: unknown) => source !== null && typeof source === "object"
      ? Object.values(source).filter((v): v is string => typeof v === "string").join(" · ") : "")
    : [];
  return [...blocks, ...sources.filter((line) => line.length > 0)].join("\n\n");
}

/** Past this many cells of the word table the middle is shown whole, not word by word. */
const MAX_CELLS = 4_000_000;

const wordsOf = (text: string): string[] => text.split(/\s+/u).filter((word) => word.length > 0);

/**
 * The difference as the dialog shows it, word by word: the server's version is
 * the text the author would be taking, so what only it has is "added" and what
 * only this device has is "removed". Equal ends are trimmed first; a middle too
 * large for a word table is shown as one removed and one added part.
 */
export function conflictParts(local: string, server: string): ConflictPart[] {
  const a = wordsOf(local);
  const b = wordsOf(server);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head += 1;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail += 1;
  const mid = { a: a.slice(head, a.length - tail), b: b.slice(head, b.length - tail) };
  const kinds: ConflictPart[] = a.slice(0, head).map((text) => ({ kind: "same", text }));
  if ((mid.a.length + 1) * (mid.b.length + 1) > MAX_CELLS) {
    kinds.push(...mid.a.map((text): ConflictPart => ({ kind: "removed", text })), ...mid.b.map((text): ConflictPart => ({ kind: "added", text })));
  } else {
    const width = mid.b.length + 1;
    const table = new Uint32Array((mid.a.length + 1) * width);
    const at = (i: number, j: number): number => table[i * width + j] ?? 0;
    for (let i = mid.a.length - 1; i >= 0; i -= 1) {
      for (let j = mid.b.length - 1; j >= 0; j -= 1) {
        table[i * width + j] = mid.a[i] === mid.b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
      }
    }
    let i = 0;
    let j = 0;
    while (i < mid.a.length || j < mid.b.length) {
      const x = mid.a[i];
      const y = mid.b[j];
      if (x !== undefined && y !== undefined && x === y) { kinds.push({ kind: "same", text: x }); i += 1; j += 1; }
      else if (y !== undefined && (x === undefined || at(i, j + 1) >= at(i + 1, j))) { kinds.push({ kind: "added", text: y }); j += 1; }
      else if (x !== undefined) { kinds.push({ kind: "removed", text: x }); i += 1; }
    }
  }
  kinds.push(...a.slice(a.length - tail).map((text): ConflictPart => ({ kind: "same", text })));
  return kinds.map((part, index) => ({ kind: part.kind, text: index === 0 ? part.text : ` ${part.text}` }));
}

/**
 * The kept text goes into the sheet as the stored document it is, ids and (v3)
 * sources included, so references still find their targets (review
 * c.4712144293, c.4712144277). That replacement raises no update of its own and
 * the transaction is still seen by the recorder, so the caller raises the
 * change like an edit of the author (`onUpdate`). False when the sheet is not
 * writable or the document is refused.
 */
export function applyKeptDocument(editor: Editor, doc: SheetDocument, sheet: 1 | 3 | 4 | 5): boolean {
  if (!editor.isEditable) return false;
  if (sheet === 4 || sheet === 5) return replaceWithStoredDocumentV4(editor.view, doc as CanonicalDocumentV4Plus).ok;
  return sheet === 3
    ? replaceWithStoredDocumentV3(editor.view, doc as CanonicalDocumentV3).ok
    : replaceWithStoredDocument(editor.view, doc as CanonicalDocument).ok;
}

/**
 * How a choice ended: the sheet reloads on "done"; the others leave everything as it was.
 * ED-86: "signed-out" when the server says the sign-in ended, so the author is told to sign in, not that the server is down.
 * ED-POB-16: "not-holder" when the server names no version of this work for this person: a member of a team whose
 * shared work is held under another member's name.
 */
export type ConflictOutcome = "done" | "refused" | "unavailable" | "signed-out" | "not-holder";

/**
 * ED-POB-16: runs a choice. For "both" the point goes first, and the take is held to the revision it names, so a
 * version that reached the server in between is never replaced without a name. The text of this device is read before
 * the take and goes with it, so the journal holds both or neither.
 */
export async function resolveConflict(choice: ConflictChoice, deps: {
  /** Only "mine" can replace a server version without saving it by name first. */
  reviewedRevision: number;
  local: () => SheetDocument | null;
  /** Names the newest text on the server as a point of the work's history. */
  keepServer: () => Promise<CheckpointResult>;
  adopt: (keep: SheetDocument | null, only?: number) => Promise<AdoptResult>;
}): Promise<ConflictOutcome> {
  const keep = choice === "server" ? null : deps.local();
  if (choice !== "server" && !keep) return "unavailable";
  let only = choice === "mine" ? deps.reviewedRevision : undefined;
  if (choice === "mine" && (!Number.isSafeInteger(deps.reviewedRevision) || deps.reviewedRevision < 0)) return "unavailable";
  if (choice === "both") {
    const point = await deps.keepServer();
    if (point.kind === "signedOut") return "signed-out";
    // In a conflict the server has a saved version, so "none saved" means none of this person's.
    if (point.kind === "noSavedRevision") return "not-holder";
    if (point.kind !== "saved" && point.kind !== "alreadySaved") return "unavailable";
    only = point.revision;
  }
  const result = await deps.adopt(keep, only);
  return result.kind === "adopted" ? "done" : result.kind;
}

/** ED-86: the dialog's sentence for a choice that did not apply; undefined for "done". */
export function outcomeMessage(
  outcome: ConflictOutcome,
  t: { refused: string; failed: string; signedOut: string; notHolder: string },
): string | undefined {
  if (outcome === "done") return undefined;
  if (outcome === "refused") return t.refused;
  if (outcome === "not-holder") return t.notHolder;
  return outcome === "signed-out" ? t.signedOut : t.failed;
}

/** ED-86: what the dialog shows once the server's version was asked for. */
export type ConflictShown =
  | { kind: "unavailable" }
  | { kind: "signed-out" }
  | { kind: "ready"; parts: ConflictPart[]; details: ConflictDetail[] };

/**
 * ED-86 (review of web#1380): the dialog's view of the server's version as it was read. An ended
 * sign-in says so (and the choices stay closed) instead of "the server's version is not available".
 */
export function shownFor(server: SheetDocument | "signed-out" | null, local: SheetDocument | null): ConflictShown {
  if (server === "signed-out") return { kind: "signed-out" };
  if (!server || !local) return { kind: "unavailable" };
  const details = local.schemaVersion === 5 && server.schemaVersion === 5 ? conflictDetails(local, server) : [];
  return { kind: "ready", parts: conflictParts(documentText(local), documentText(server)), details };
}

/** What the sheet offers the dialog while the work is in CONFLICT. */
export type ConflictOffer = {
  /**
   * The server's version, read now and not written; null when there is no usable answer,
   * "signed-out" (ED-86) when the server says the sign-in ended.
   */
  serverVersion: () => Promise<ServerRead | "signed-out" | null>;
  /** The text of this device, as the sheet holds it; null when the sheet cannot be read. */
  local: () => SheetDocument | null;
  /** False once the server said this person cannot name a version of the work; the dialog then says why. */
  bothOffered: boolean;
  /** Takes the server's version as the base (named in the history first for "both"); "mine" and "both" then send the text of this device as a new commit on it. */
  resolve: (choice: ConflictChoice, reviewedRevision: number) => Promise<ConflictOutcome>;
};

/** OPORAVAK-SLANJA: the two ways on while the server takes no more changes of this device's text. */
export type UndeliveredChoice = "server" | "mine";

export type UndeliveredShown = ReviewedConflict;

export type ReviewedConflict =
  | { kind: "unavailable" }
  | { kind: "signed-out" }
  /** `revision`: the server's version the difference is against. */
  | { kind: "ready"; parts: ConflictPart[]; details: ConflictDetail[]; revision: number };

type ServerRead = { doc: SheetDocument; revision: number };

const LETTER = /[\p{L}\p{M}\p{N}]/u;

/** A replaced passage keeps the whole words both sides start with as shared text: "word" against "word. More" marks ". More" only. */
function sharedStart(parts: ConflictPart[]): ConflictPart[] {
  const out: ConflictPart[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const [first, second] = [parts[i]!, parts[i + 1]];
    if (first.kind === "same" || !second || second.kind === "same" || second.kind === first.kind) { out.push(first); continue; }
    const [a, b] = [first.text, second.text];
    let n = 0;
    while (n < Math.min(a.length, b.length) && a[n] === b[n]) n += 1;
    while (n > 0 && LETTER.test(a[n - 1]!) && [a[n], b[n]].some((next) => next !== undefined && LETTER.test(next))) n -= 1;
    out.push({ kind: "same", text: a.slice(0, n) }, { kind: first.kind, text: a.slice(n) }, { kind: second.kind, text: b.slice(n) });
    i += 1;
  }
  return out.filter((part) => part.text !== "").reduce<ConflictPart[]>((all, part) => {
    const last = all.at(-1);
    if (last?.kind === part.kind) all[all.length - 1] = { kind: part.kind, text: last.text + part.text };
    else all.push(part);
    return all;
  }, []);
}

/** The view from this device: what only it holds is "added", what only the server holds is "removed". */
export function undeliveredShown(server: ServerRead | "signed-out" | null, local: SheetDocument | null): UndeliveredShown {
  const shown = shownFor(server === null || server === "signed-out" ? server : server.doc, local);
  if (shown.kind !== "ready") return shown;
  if (server === null || server === "signed-out") return { kind: "unavailable" };
  const from = { same: "same", added: "removed", removed: "added" } as const;
  return { ...shown, revision: server.revision, parts: sharedStart(shown.parts.map(({ kind, text }) => ({ kind: from[kind], text }))) };
}

/** What the sheet offers the dialog while `EvidenceSnapshot.undelivered` is set. */
export type UndeliveredOffer = {
  serverVersion: () => Promise<ServerRead | "signed-out" | null>;
  local: () => SheetDocument | null;
  /** Applies the choice over exactly `revision`; anything but "done" changed nothing. */
  resolve: (choice: UndeliveredChoice, revision: number) => Promise<ConflictOutcome>;
};
