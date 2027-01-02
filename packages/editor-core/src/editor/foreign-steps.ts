// IP-3 (ductura/.github, docs/plan/reprodukcija-i-editor/ISTODOBNO-PISANJE.md): what another writer saved
// enters the sheet by its own way. It gets no new ids here, no repair, and is never recorded as this writer's.
// Nothing in the app uses this yet: writing together stays behind its switch until IP-19, and
// no page may switch it on before IP-12: until then undo takes another writer's text away with this writer's insertion.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, Selection, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { AddMarkStep, DocAttrStep, RemoveMarkStep, ReplaceStep, Step, type Mappable } from "@tiptap/pm/transform";
import { collab, getVersion, receiveTransaction, sendableSteps } from "prosemirror-collab";

import { parseEditSteps, type EditStepV5 } from "../document/document/edit-step";
import type { DocumentSource } from "../document/document/schema";
import { checkBlockIdentity } from "../document/forensics/replay/edit-steps-v4-rules";
import { academicStepFormat, mapStepAtoms } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { asForeign, asWaiting, isForeign } from "./foreign-change";
import { movedNodeIds, nodeIdFixesOf } from "./identity";
import { canonicalToTiptapV4, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";

export { foreignPart, isForeign, unconfirmedAfter, type ForeignPart } from "./foreign-change";

const deaf = new WeakSet<Plugin>();
const collabs = new WeakSet<Plugin>();

/** The editor's own plugins repair and hold back only what is typed here. */
function deafToForeign(plugin: Plugin): Plugin {
  const { appendTransaction, filterTransaction } = plugin.spec;
  if (!appendTransaction && !filterTransaction) return plugin;
  const out = new Plugin({
    ...plugin.spec,
    ...(appendTransaction && {
      appendTransaction: (trs: readonly Transaction[], old: EditorState, next: EditorState) =>
        trs.some(isForeign) ? null : appendTransaction.call(plugin, trs, old, next),
    }),
    ...(filterTransaction && {
      filterTransaction: (tr: Transaction, state: EditorState) => isForeign(tr) || filterTransaction.call(plugin, tr, state),
    }),
  });
  deaf.add(out);
  return out;
}

/** The plugins of an editor whose work several people write in; `clientId` tells this writer's steps from the others'. */
export function simultaneousPlugins(plugins: readonly Plugin[], clientId: string): Plugin[] {
  const { spec } = collab({ clientID: clientId });
  const field = spec.state!;
  const own = new Plugin({
    ...spec,
    state: {
      ...field,
      apply(tr, value, old, next) {
        const kept = field.apply.call(own, tr, value, old, next) as { unconfirmed: readonly Unconfirmed[] };
        asWaiting(tr, kept.unconfirmed.length);
        return kept;
      },
    },
  });
  collabs.add(own);
  return [...plugins.map(deafToForeign), own];
}

/** One written step of the format as a step of the editor on `doc` (sources and the cover are document attributes). */
function editorStep(doc: PmNode, step: EditStepV5): Step {
  if (step.stepType === "sourceSet") {
    const sources = doc.attrs.sources as DocumentSource[];
    const known = sources.some(({ id }) => id === step.source.id);
    return new DocAttrStep("sources", known ? sources.map((s) => (s.id === step.source.id ? step.source : s)) : [...sources, step.source]);
  }
  if (step.stepType === "sourceRemove") return new DocAttrStep("sources", (doc.attrs.sources as DocumentSource[]).filter(({ id }) => id !== step.sourceId));
  if (step.stepType === "coverSet") return new DocAttrStep("cover", step.cover ?? null);
  if (step.stepType === "paragraphStylesSet") return new DocAttrStep("paragraphStyles", step.paragraphStyles ?? null);
  if (step.stepType === "formulaMacrosSet") return new DocAttrStep("formulaMacros", step.formulaMacros ?? null);
  if (step.stepType === "bibliographyGroupsSet") return new DocAttrStep("bibliographyGroups", step.bibliographyGroups ?? null);
  const json: Record<string, unknown> = { ...step };
  delete json.removedSha256;
  if ("slice" in json) json.slice = mapStepAtoms(doc.type.schema, json.slice, true);
  return Step.fromJSON(doc.type.schema, json);
}

export type ForeignSteps = { ok: true; steps: Step[]; doc: PmNode } | { ok: false };

/** A mark over a citation or another inline atom: the format's replay takes it off right after the step, and so does the sheet. */
function unmarkAtoms(doc: PmNode, step: Step): RemoveMarkStep[] {
  const out: RemoveMarkStep[] = [];
  if (step instanceof AddMarkStep) {
    doc.nodesBetween(step.from, step.to, (node, pos) => {
      if (node.isInline && node.isAtom && !node.isText) for (const mark of node.marks) out.push(new RemoveMarkStep(pos, pos + 1, mark));
    });
  }
  return out;
}

const noNewId = (): never => {
  throw new Error("a block without an id");
};

/** The check the replay makes of a finished segment: every block has its own id, and the document is one of the format. */
function isWorkDocument(doc: PmNode, version: 4 | 5): boolean {
  checkBlockIdentity(doc);
  const candidate = (version === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(doc.toJSON(), noNewId);
  return candidate.ok && doc.eq(doc.type.schema.nodeFromJSON(canonicalToTiptapV4(candidate.doc)));
}

/**
 * Written events as steps on `doc`, the last document the server confirmed, and the document they lead to.
 * All or nothing: one step that cannot be read or applied, or a result that is no valid work, refuses the whole batch.
 * Otherwise this writer's next repair (ids, characters, marks on citations) would mend the other's text as their own.
 */
export function readForeignSteps(doc: PmNode, version: 4 | 5, events: readonly { steps: unknown }[]): ForeignSteps {
  const steps: Step[] = [];
  let next = doc;
  try {
    for (const event of events) {
      const parsed = parseEditSteps(academicStepFormat[version], event.steps);
      if (!parsed.ok) return { ok: false };
      for (const written of parsed.steps as EditStepV5[]) {
        const step = editorStep(next, written);
        const applied = step.apply(next).doc;
        if (!applied) return { ok: false };
        const unmark = unmarkAtoms(applied, step);
        next = unmark.reduce((held, remove) => remove.apply(held).doc!, applied);
        steps.push(step, ...unmark);
      }
    }
    if (!isWorkDocument(next, version)) return { ok: false };
  } catch {
    // ProseMirror throws on positions outside the document and on content the schema does not know, the checks on ids.
    return { ok: false };
  }
  return { ok: true, steps, doc: next };
}

/** What `prosemirror-collab` keeps: this writer's steps the server has not confirmed. */
type Unconfirmed = { step: Step; inverted: Step; origin: Transaction };

/**
 * This writer's step over the others' changes. The library drops the id of a new block when another writer changed the
 * kind of the same block, because a new kind replaces the block's opening; two blocks would then carry one id. Such an
 * id stays, but only for the block that still has the id it had before the step, and only while that one is no block's
 * own: none at all, or one another block has too.
 */
function moved({ step, inverted }: Unconfirmed, mapping: Mappable, doc: PmNode): Step | null {
  const fixes = nodeIdFixesOf(step);
  const before = nodeIdFixesOf(inverted);
  if (fixes === null || before === null) return step.map(mapping);
  const old = new Map(before.map(({ pos, id }) => [pos, id]));
  const out = fixes.flatMap(({ pos, id }) => {
    const place = mapping.mapResult(pos, 1);
    return place.deletedAfter && !needsId(doc, place.pos, old.get(pos)) ? [] : [{ pos: place.pos, id }];
  });
  return out.length === 0 ? null : movedNodeIds(out);
}

/**
 * Text put right behind the text of the step before it goes right behind it again, wherever that one went: what the
 * mapping would give, without a walk over every waiting change for each letter typed in a row.
 */
function typedAfter(before: Step, step: Step, movedBefore: Step): Step | null {
  const inserts = (one: Step): one is ReplaceStep => one instanceof ReplaceStep && one.from === one.to && one.slice.openStart + one.slice.openEnd === 0 && one.slice.content.firstChild?.isText === true;
  if (!inserts(before) || !inserts(step) || !inserts(movedBefore) || step.from !== before.from + before.slice.size) return null;
  const at = movedBefore.from + movedBefore.slice.size;
  return new ReplaceStep(at, at, step.slice);
}

function needsId(doc: PmNode, pos: number, old: unknown): boolean {
  const node = doc.nodeAt(pos);
  if (!node || !("nodeId" in node.attrs) || node.attrs.nodeId !== old) return false;
  let blocks = 0;
  doc.descendants((other) => {
    if (other.attrs.nodeId === old) blocks += 1;
  });
  return old === null || blocks > 1;
}

/** A selected table or image goes along with its block; where no block stands at the mapped place, the caret goes near it. */
function keepSelection(state: EditorState, tr: Transaction): void {
  try {
    void tr.selection;
  } catch {
    tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map(state.selection.from))));
  }
}

/**
 * `receiveTransaction` of `prosemirror-collab` for steps of others only, with `moved` for this writer's ids. Null: the
 * others' steps do not fit. A fault in this writer's own steps is thrown, so nobody takes it for a bad batch.
 * The first `gone` of this writer's steps are not put on again.
 */
function rebase(state: EditorState, plugin: Plugin, steps: readonly Step[], gone = 0): Transaction | null {
  const own = (plugin.getState(state) as { unconfirmed: readonly Unconfirmed[] }).unconfirmed;
  const { tr } = state;
  // The library marks both as internal, and uses them itself in the same way.
  const inner = tr as unknown as { updated: number; mapping: { setMirror(n: number, m: number): void } };
  for (const { inverted } of [...own].reverse()) tr.step(inverted);
  try {
    for (const step of steps) tr.step(step);
  } catch {
    return null;
  }
  const unconfirmed: Unconfirmed[] = [];
  const again: number[] = [];
  own.forEach((item, i) => {
    if (i < gone) return;
    const from = own.length - i;
    const { doc } = tr;
    const step = (again.at(-1) === i - 1 ? typedAfter(own[i - 1]!.step, item.step, tr.steps.at(-1)!) : null) ?? moved(item, tr.mapping.slice(from), doc);
    if (!step || tr.maybeStep(step).failed) return;
    inner.mapping.setMirror(from - 1, tr.steps.length - 1);
    unconfirmed.push({ step, inverted: step.invert(doc), origin: item.origin });
    again.push(i);
  });
  if (state.selection instanceof TextSelection) {
    const { anchor, head } = state.selection;
    tr.setSelection(TextSelection.between(tr.doc.resolve(tr.mapping.map(anchor, -1)), tr.doc.resolve(tr.mapping.map(head, -1)), -1));
    inner.updated &= ~1;
  } else keepSelection(state, tr);
  asForeign(tr, { from: own.length, to: own.length + steps.length, own: again });
  return tr
    .setMeta("rebased", own.length)
    .setMeta("addToHistory", false)
    // Not this writer's edit: the sheet's `onUpdate` counts edits and saves them as typed here.
    .setMeta("preventUpdate", true)
    .setMeta(plugin, { version: getVersion(state) + steps.length, unconfirmed });
}

/**
 * Puts steps the server confirmed from others under this writer's own unconfirmed ones.
 * `waiting`: the sheet holds all changes back for now (an isolated edit is open); ask again later with the same steps.
 * Only a plugin added after `simultaneousPlugins` can hold it back, and the isolated edit is the one that does. The
 * caller keeps the queue: it asks again when the isolated edit closes, and nothing newer goes in before.
 * `refused`: the steps do not fit the confirmed document. In both cases the sheet is as it was.
 */
export function receiveForeignSteps(editor: Editor, steps: readonly Step[]): "received" | "waiting" | "refused" {
  const { state } = editor;
  // A plugin added after `simultaneousPlugins` would answer another writer's change with one of its own.
  const loud = state.plugins.find((plugin) => plugin.spec.appendTransaction && !deaf.has(plugin));
  if (loud) throw new Error("A plugin that appends changes was added outside simultaneousPlugins");
  const plugin = state.plugins.find((candidate) => collabs.has(candidate));
  if (!plugin) throw new Error("The editor was not started with simultaneousPlugins");
  const version = getVersion(state);
  const tr = rebase(state, plugin, steps);
  if (tr === null) return "refused";
  // The caret is still this writer's: bold switched on for the next letter stays on.
  if (state.storedMarks) tr.setStoredMarks(state.storedMarks);
  editor.view.dispatch(tr);
  return getVersion(editor.state) === version + steps.length ? "received" : "waiting";
}

/**
 * Takes this writer's first `count` unconfirmed steps off the sheet, and with them the later ones that stood on them.
 * False: the sheet holds all changes back for now (an isolated edit is open), and nothing was taken.
 */
export function takeBackOwnSteps(editor: Editor, count: number): boolean {
  const { state } = editor;
  const plugin = state.plugins.find((candidate) => collabs.has(candidate));
  if (!plugin || (sendableSteps(state)?.steps.length ?? 0) < count) throw new Error("More steps taken back than wait");
  editor.view.dispatch(rebase(state, plugin, [], count)!);
  return editor.state !== state;
}

/**
 * Puts this writer's kept changes back on a sheet that holds the document they were made on, as changes that wait:
 * `origins[i]` stands for the change `i`. Stops before the first one that does not fit, and says how many went on.
 * The editor's own repairs have nothing to do with them: they were made, and repaired, before.
 */
export function putOwnStepsBack(editor: Editor, changes: readonly (readonly Step[])[], origins: readonly Transaction[]): number {
  const { state } = editor;
  const plugin = state.plugins.find((candidate) => collabs.has(candidate));
  if (!plugin || sendableSteps(state) !== null) throw new Error("Changes of this writer already wait");
  const { tr } = state;
  const unconfirmed: Unconfirmed[] = [];
  let fit = 0;
  try {
    for (const steps of changes) {
      for (const step of steps) {
        const { doc } = tr;
        tr.step(step);
        unconfirmed.push({ step, inverted: step.invert(doc), origin: origins[fit]! });
      }
      fit += 1;
    }
  } catch {
    // A change goes on whole or not at all, so once more without the one that broke off.
    return putOwnStepsBack(editor, changes.slice(0, fit), origins);
  }
  if (unconfirmed.length === 0) return fit;
  keepSelection(state, tr);
  asForeign(tr, { from: 0, to: 0, own: unconfirmed.map((_, i) => i) });
  editor.view.dispatch(tr.setMeta("addToHistory", false).setMeta("preventUpdate", true).setMeta(plugin, { version: getVersion(state), unconfirmed }));
  return fit;
}

/** The server took this writer's first `count` unconfirmed steps; the text on the sheet does not change. */
export function confirmOwnSteps(editor: Editor, count: number): void {
  const own = sendableSteps(editor.state);
  if (!own || own.steps.length < count) throw new Error("More steps confirmed than sent");
  const steps = own.steps.slice(0, count);
  editor.view.dispatch(receiveTransaction(editor.state, steps, steps.map(() => own.clientID)));
}
