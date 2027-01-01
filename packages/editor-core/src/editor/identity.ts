/**
 * Block identity inside the editor state.
 *
 * A block's `nodeId` is what comments, revision requests and evidence point
 * at, so the question "which block is this" cannot be answered by reading an
 * attribute that arrived with the content. It is answered here, from the
 * steps of the transaction itself:
 *
 *   1. A block that was in the document before the transaction and is still
 *      there after it keeps its id, whatever the transaction wrote into the
 *      attribute. "Still there" follows the text: the id stays with the
 *      block's own text, not with whatever was put in front of it (`trace`).
 *   2. Every other block is new and gets a freshly minted id, whatever id it
 *      carried in. Two narrow exceptions hand an existing id to a new block,
 *      and both demand the *same block*, not just the same attribute:
 *        - move: the transaction removed exactly one such block, leaving none
 *          of its text behind, and inserted exactly one block with identical
 *          type, attributes and content. For a declared block permutation each
 *          arrival must instead be the very same node at its declared source;
 *        - restore (undo, redo): the block carries the id of a block this
 *          state saw removed, and is identical to it as it was then.
 *   3. Content coming through the clipboard or a drop has its ids removed
 *      before it is inserted, so a cut-and-paste is a new block and only a
 *      move inside one transaction (a drag inside the editor) keeps the id.
 *
 * None of this reads transaction meta: several input paths set none, and a
 * page script can set any. Nothing here refuses input either; the text always
 * lands, only the id is decided.
 *
 * Stored documents enter through `replaceWithStoredDocument` (or as the
 * initial content of the state) and are taken as they are: an id that is
 * malformed in stored content is still reported by `tiptapToCanonical`, not
 * repaired, and ids are never re-minted on load. `replaceWithStoredDocument`
 * refuses a document that holds an id twice. Initial content is checked by
 * nobody, so there the one thing repaired is a repeated id: the earlier block
 * keeps it and the later one is given a new id once, in the state, instead of
 * a different one at every conversion.
 *
 * What a plugin cannot do: it sees transactions, so code that replaces the
 * whole editor state, or edits while the editor is unmounted (Tiptap attaches
 * plugins on mount), is outside it. The browser is not the trust boundary for
 * identity; whoever accepts a document must not rely on this alone.
 */

import { closeHistory, isHistoryTransaction } from "@tiptap/pm/history";
import { Fragment, Slice, type Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { AddMarkStep, Mapping, RemoveMarkStep, ReplaceStep, Step, StepResult, type Mappable, type MapResult, type StepMap } from "@tiptap/pm/transform";

import {
  isNodeId,
  newNodeId,
  validateDocument,
  validateDocumentV4,
  validateDocumentV5,
  validateVersionedDocument,
  type CanonicalDocument,
  type CanonicalDocumentV3,
  type CanonicalDocumentV4,
  type CanonicalDocumentV4Plus,
  type NodeId,
  type ValidationError,
} from "../document/document";

import { asMovedText, movedTextOf, type MovedSpan } from "./moved-text";
import { isForeign } from "./foreign-change";
import { canonicalToTiptap, NODE_ID_ATTRIBUTE } from "./interop";
import { canonicalToTiptapV3 } from "./interop-v3";
import { holdsIndexTerm } from "./index-terms";
import { canonicalToTiptapV4 } from "./interop-v4";

/** Mints the id of a new block. Injectable so tests stay deterministic. */
export type NodeIdMinter = () => NodeId;

/**
 * Removed blocks remembered for restore: id → the block as it was, and the
 * number of the removing transaction. The nodes are the ones the undo history
 * already holds, so remembering them copies no text.
 */
type Removed = { transactions: number; blocks: ReadonlyMap<string, { node: PmNode; at: number }> };

const NOTHING_REMOVED: Removed = { transactions: 0, blocks: new Map() };

type Block = { pos: number; node: PmNode };
type Fix = { pos: number; id: unknown };
/**
 * `removed` are the old blocks that are no longer blocks of their own; `gone`
 * are those of them with no content left anywhere (the rest were joined into
 * another block and their text lives on there).
 */
type Trace = { next: Block[]; kept: Map<number, unknown>; removed: Block[]; gone: Block[] };

/**
 * The trace of a single applied transaction, computed once for both plugin
 * hooks. Only asked for transactions the state has applied, which no longer
 * change.
 */
const traces = new WeakMap<Transaction, Trace>();

function traceOf(tr: Transaction): Trace {
  let result = traces.get(tr);
  if (!result) {
    result = trace(tr.before, tr.doc, tr.mapping);
    traces.set(tr, result);
  }
  return result;
}

/**
 * True for a transaction that only changes the inline content of single text blocks: every step replaces a range
 * inside one text block with inline content (typing, deleting a range, a mark), or adds or removes a mark. No block
 * boundary is crossed or created, so every block keeps its place, its wrapper and its id, nothing is removed and
 * nothing arrives; the trace of the whole document (every block, per key) would find exactly that (ED-BRZINA-20MS:
 * on a chapter of 30 000 words it was most of the time of a key). Any other step, such as the id repair, a split, a
 * join, a paste of blocks or a type change, takes the full trace.
 */
function changesTextBlocksOnly(tr: Transaction): boolean {
  // Only on a document the full trace has already found settled: the first edit of content the editor was opened with
  // still repairs a missing or repeated id, so it takes the full trace once.
  if (!settledDocs.has(tr.before) || !stepsChangeTextBlocksOnly(tr)) {
    return false;
  }
  settledDocs.add(tr.doc);
  return true;
}

/** Documents for which the full trace found nothing to fix, and those reached from one by text-only edits. */
const settledDocs = new WeakSet<PmNode>();

function stepsChangeTextBlocksOnly(tr: Transaction): boolean {
  if (tr.steps.length === 0) {
    return false;
  }
  return tr.steps.every((step, index) => {
    if (step instanceof AddMarkStep || step instanceof RemoveMarkStep) {
      return true;
    }
    if (!(step instanceof ReplaceStep)) {
      return false;
    }
    const { from, to, slice } = step as ReplaceStep & { from: number; to: number; slice: Slice };
    const before = tr.docs[index];
    if (before === undefined || slice.openStart !== 0 || slice.openEnd !== 0) {
      return false;
    }
    const $from = before.resolve(from);
    if (!$from.parent.isTextblock || !$from.sameParent(before.resolve(to))) {
      return false;
    }
    let inline = true;
    slice.content.forEach((node) => {
      inline = inline && node.isInline;
    });
    return inline;
  });
}

/**
 * For how many removing transactions a removed block is remembered. Well past
 * what the undo history can reach; a block removed longer ago comes back as a
 * new block.
 */
export const REMOVAL_MEMORY = 1000;

const identityKey = new PluginKey<Removed>("nodeIdentity");

/**
 * Transactions built by `replaceWithStoredDocument`. Held by object identity,
 * so no meta key or value written by other code can mark a load.
 */
const storedLoads = new WeakSet<Transaction>();
/** A validated stored version restored as an edit keeps the old blocks available to Undo. */
const storedEdits = new WeakSet<Transaction>();

function carriesId(node: PmNode): boolean {
  return NODE_ID_ATTRIBUTE in node.attrs;
}

function idOf(node: PmNode): unknown {
  return node.attrs[NODE_ID_ATTRIBUTE];
}

function blocksOf(doc: PmNode): Block[] {
  const found: Block[] = [];
  doc.descendants((node, pos) => {
    if (carriesId(node)) {
      found.push({ pos, node });
    }
    return !node.isTextblock;
  });
  return found;
}

/** Type, attributes and content of a block, with the id left out. */
function signature(node: PmNode): string {
  return JSON.stringify([
    node.type.name,
    { ...node.attrs, [NODE_ID_ATTRIBUTE]: null },
    node.content.toJSON(),
  ]);
}

/**
 * Where the text of an old block is now: the new position of its first
 * content token that the transaction did not delete, or null when the block
 * was empty or all of its content was deleted.
 */
type IdentityMapResult = Pick<MapResult, "pos" | "deleted" | "deletedAfter">;
type IdentityPositionMapper = (pos: number, assoc: number) => IdentityMapResult;
type OrderedStepMap = StepMap & {
  mapIdentityPosition?: (pos: number, assoc: number) => IdentityMapResult;
};

/** Use the repair step's ordered mapper for the final map when it is safe. */
function identityPositionMapper(mapping: Mapping): IdentityPositionMapper {
  const last = mapping.to - 1;
  const candidate = mapping.maps[last] as OrderedStepMap | undefined;
  if (
    mapping.from !== 0
    || mapping.to !== mapping.maps.length
    || last < 0
    || mapping.getMirror(last) !== undefined
    || typeof candidate?.mapIdentityPosition !== "function"
  ) {
    return (pos, assoc) => mapping.mapResult(pos, assoc);
  }

  const before = mapping.slice(0, last);
  return (pos, assoc) => {
    const earlier = before.mapResult(pos, assoc);
    const repaired = candidate.mapIdentityPosition!(earlier.pos, assoc);
    return {
      pos: repaired.pos,
      deleted: earlier.deleted || repaired.deleted,
      deletedAfter: earlier.deletedAfter || repaired.deletedAfter,
    };
  };
}

function survivingContent(old: Block, mapPosition: IdentityPositionMapper): number | null {
  const start = old.pos + 1;
  const end = start + old.node.content.size;
  for (let pos = start; pos < end; pos += 1) {
    const mapped = mapPosition(pos, 1);
    if (!mapped.deletedAfter) {
      return mapped.pos;
    }
  }
  return null;
}

/** The block whose content holds `pos`. `blocks` is in document order. */
function holderOf(blocks: readonly Block[], pos: number): Block | undefined {
  let low = 0;
  let high = blocks.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    const block = blocks[middle];
    // low < middle <= high < blocks.length, so the block is present.
    if (block === undefined) {
      throw new TypeError(`holderOf: no block at ${middle}`);
    }
    if (block.pos < pos) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  const block = blocks[low];
  return block && block.pos < pos && pos < block.pos + block.node.nodeSize ? block : undefined;
}

/**
 * Splits the old blocks into those still present (with the position they now
 * have) and those removed.
 *
 * Identity follows the text. An old block lives on in the new block that
 * holds its first surviving piece of content; when two old blocks end up in
 * one new block (a join), the one whose content comes first lives on. So text
 * pasted or typed in front of the text of a block never takes the id away
 * from that text, wherever the block boundaries fall afterwards.
 *
 * Only a block with no surviving content (empty, or fully rewritten) is traced
 * by its wrapper: its opening position, or the start of its content when a
 * step replaced the wrapper alone (a type or attribute change). Nothing of
 * such a block exists anywhere else, so nothing can be passed off as it.
 *
 * Content is settled for every block before any wrapper, and ties go to the
 * earlier text, so the outcome does not depend on the order of evaluation.
 */
function trace(oldDoc: PmNode, newDoc: PmNode, mapping: Mapping): Trace {
  const mapPosition = identityPositionMapper(mapping);
  const next = blocksOf(newDoc);
  const byPos = new Map(next.map((block) => [block.pos, block]));
  const claims = new Map<number, Block>();
  const empty: Block[] = [];
  const removed: Block[] = [];
  const gone: Block[] = [];

  for (const old of blocksOf(oldDoc)) {
    const at = survivingContent(old, mapPosition);
    const holder = at === null ? undefined : holderOf(next, at);
    // The text of a box is its paragraphs' own: a box taken off them, with their kind changed in the same step
    // (convert-block.ts), must not take the id of the first one.
    const heir = !old.node.isTextblock && holder?.node.isTextblock ? undefined : holder;
    if (at === null || !heir) {
      (at === null ? empty : removed).push(old);
      continue;
    }
    // Position maps keep order and the old blocks come in document order, so
    // a block that already claimed this heir is the one with the earlier text.
    if (claims.has(heir.pos)) {
      removed.push(old);
      continue;
    }
    claims.set(heir.pos, old);
  }
  for (const old of empty) {
    const opening = mapPosition(old.pos, 1);
    const content = mapPosition(old.pos + 1, 1);
    const pos = !opening.deletedAfter ? opening.pos : !content.deleted ? content.pos - 1 : -1;
    if (byPos.has(pos) && !claims.has(pos)) {
      claims.set(pos, old);
    } else {
      removed.push(old);
      gone.push(old);
    }
  }

  const kept = new Map<number, unknown>();
  for (const [pos, old] of claims) {
    kept.set(pos, idOf(old.node));
  }
  return { next, kept, removed, gone };
}

function groupBySignature(blocks: readonly Block[]): Map<string, Block[]> {
  const groups = new Map<string, Block[]>();
  for (const block of blocks) {
    const key = signature(block.node);
    const group = groups.get(key);
    if (group) {
      group.push(block);
    } else {
      groups.set(key, [block]);
    }
  }
  return groups;
}

/** The id every block of `newDoc` must carry, as a list of corrections. */
function plan({ next, kept, gone }: Trace, remembered: Removed, mint: NodeIdMinter): Fix[] {
  const want = new Map<number, unknown>();
  const taken = new Set<string>();
  const claim = (pos: number, id: unknown) => {
    want.set(pos, id);
    if (typeof id === "string") {
      taken.add(id.toLowerCase());
    }
  };
  const fresh = (): NodeId => {
    let id = mint();
    while (taken.has(id.toLowerCase())) {
      id = newNodeId();
    }
    return id;
  };

  // Blocks that never had an id (a document created empty) are settled last.
  // So is a block whose id an earlier block already holds: that can only come
  // from content the state was created with, which no validator has seen, and
  // leaving it would make every later conversion mint a different id for it.
  for (const { pos } of next) {
    const id = kept.get(pos);
    if (id !== null && id !== undefined && !(typeof id === "string" && taken.has(id.toLowerCase()))) {
      claim(pos, id);
    }
  }

  const arrivals = next.filter((block) => !kept.has(block.pos));
  const carriers = new Map<unknown, number>();
  for (const { node } of arrivals) {
    carriers.set(idOf(node), (carriers.get(idOf(node)) ?? 0) + 1);
  }

  // Move: one block whose content is gone from where it was, one identical arrival.
  if (gone.length > 0 && arrivals.length > 0) {
    const arrivalGroups = groupBySignature(arrivals);
    for (const [key, left] of groupBySignature(gone)) {
      const arrived = arrivalGroups.get(key);
      // A group of groupBySignature always holds at least one block.
      const [first] = left;
      const [arrival] = arrived ?? [];
      const id = first === undefined ? undefined : idOf(first.node);
      if (
        left.length === 1 && arrived?.length === 1 && arrival !== undefined &&
        typeof id === "string" && !taken.has(id.toLowerCase())
      ) {
        claim(arrival.pos, id);
      }
    }
  }

  // Restore: the arrival is a remembered removed block, unchanged.
  for (const block of arrivals) {
    const id = idOf(block.node);
    if (
      !want.has(block.pos) &&
      isNodeId(id) &&
      carriers.get(id) === 1 &&
      !taken.has(id.toLowerCase()) &&
      sameBlock(remembered.blocks.get(id)?.node, block.node)
    ) {
      claim(block.pos, id);
    }
  }

  for (const block of next) {
    if (!want.has(block.pos)) {
      claim(block.pos, fresh());
    }
  }

  return next
    .filter((block) => want.get(block.pos) !== idOf(block.node))
    .map((block) => ({ pos: block.pos, id: want.get(block.pos) }));
}

function remember(remembered: Removed, tr: Transaction): Removed {
  const { removed } = traceOf(tr);
  if (removed.length === 0) {
    return remembered;
  }
  const at = remembered.transactions + 1;
  const blocks = new Map(remembered.blocks);
  // Entries stay in the order they were removed, so the oldest come first.
  for (const [id, entry] of blocks) {
    if (entry.at > at - REMOVAL_MEMORY) {
      break;
    }
    blocks.delete(id);
  }
  for (const { node } of removed) {
    const id = idOf(node);
    if (isNodeId(id)) {
      blocks.delete(id);
      blocks.set(id, { node, at });
    }
  }
  return { transactions: at, blocks };
}

/** Same type, attributes and content; the id is not compared. */
function sameBlock(a: PmNode | undefined, b: PmNode): boolean {
  return a !== undefined && a.content.eq(b.content) && signature(a.copy()) === signature(b.copy());
}

/** A transaction that gives every block without an id a minted one, or null. */
export function mintMissingIds(state: EditorState, mint: NodeIdMinter = newNodeId): Transaction | null {
  const fixes = plan(trace(state.doc, state.doc, new Mapping()), NOTHING_REMOVED, mint);
  return fixes.length === 0 ? null : applyFixes(state.tr, fixes).setMeta("addToHistory", false);
}

/**
 * Sets the ids of many blocks in one pass over the document. One attribute
 * step per block copies the document once per block, which makes a large
 * paste quadratic. Like an attribute step it changes no positions. Unlike
 * one it has no JSON form (see `toJSON`).
 */
class SetNodeIds extends Step {
  constructor(readonly fixes: readonly Fix[]) {
    super();
  }

  apply(doc: PmNode): StepResult {
    const ids = new Map(this.fixes.map((fix) => [fix.pos, fix.id]));
    let found = 0;
    const rewrite = (fragment: Fragment, start: number): Fragment => {
      const nodes: PmNode[] = [];
      let changed = false;
      let pos = start;
      fragment.forEach((node) => {
        let out = node;
        if (ids.has(pos) && carriesId(node)) {
          found += 1;
          // A block that holds blocks (the box of v4) may have fixes inside it too.
          const content = node.isTextblock || node.isLeaf ? node.content : rewrite(node.content, pos + 1);
          out = node.type.create({ ...node.attrs, [NODE_ID_ATTRIBUTE]: ids.get(pos) }, content, node.marks);
        } else if (!node.isTextblock && !node.isLeaf) {
          out = node.copy(rewrite(node.content, pos + 1));
        }
        // `copy` returns the node itself when nothing below it changed.
        changed ||= out !== node;
        nodes.push(out);
        pos += node.nodeSize;
      });
      return changed ? Fragment.fromArray(nodes) : fragment;
    };
    const content = rewrite(doc.content, 0);
    return found === ids.size ? StepResult.ok(doc.copy(content)) : StepResult.fail("No block at a node id position");
  }

  invert(doc: PmNode): Step {
    const wanted = new Set(this.fixes.map((fix) => fix.pos));
    return new SetNodeIds(
      blocksOf(doc).filter((block) => wanted.has(block.pos)).map((block) => ({ pos: block.pos, id: idOf(block.node) })),
    );
  }

  map(mapping: Mappable): Step | null {
    const fixes = this.fixes.flatMap(({ pos, id }) => {
      const mapped = mapping.mapResult(pos, 1);
      return mapped.deletedAfter ? [] : [{ pos: mapped.pos, id }];
    });
    return fixes.length === 0 ? null : new SetNodeIds(fixes);
  }

  /**
   * Not serialisable, on purpose, and it says so here instead of failing when
   * someone else reads the JSON. A faithful `fromJSON` could not check what it
   * reads: an inverted step carries whatever the attribute held before,
   * malformed values included, so it would be a way to write any id into a
   * document for every consumer that applies steps outside this plugin. No
   * code serialises editor steps today; one that needs to must send the
   * document, or get a format that the receiving side re-derives ids for.
   */
  toJSON(): never {
    throw new Error("SetNodeIds cannot be serialised: block ids are derived by the identity plugin, not replayed from JSON");
  }
}

/**
 * The ids a step of this plugin sets, by block position, or null for any
 * other step. Evidence capture (F-8 3d-1) writes each as an `attr` step of
 * `ductus-edit-steps-v1`, whose parser and replayer check every id; this
 * plugin still never reads one back.
 */
export function nodeIdFixesOf(step: Step): readonly { pos: number; id: unknown }[] | null {
  return step instanceof SetNodeIds ? step.fixes : null;
}

/** A step that sets the ids of a step of this plugin at the places another writer's change moved them to (`foreign-steps.ts`). */
export function movedNodeIds(fixes: readonly { pos: number; id: unknown }[]): Step {
  return new SetNodeIds(fixes);
}

/**
 * Ids that more than one block of `doc` holds, compared the way the validator
 * compares them. Only content the state was created with can hold one; it is
 * what `mintMissingIds` then repairs, so the caller can say that it did.
 */
export function repeatedNodeIds(doc: PmNode): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const { node } of blocksOf(doc)) {
    const id = idOf(node);
    if (typeof id === "string") {
      const key = id.toLowerCase();
      (seen.has(key) ? repeated : seen).add(key);
    }
  }
  return [...repeated];
}

function applyFixes(tr: Transaction, fixes: readonly Fix[]): Transaction {
  return tr.step(new SetNodeIds(fixes));
}

/** History recreates transactions without their moved spans. Keep the pivot on the local inverse only.
 * The wire representation stays a normal ReplaceStep. A mapped or merged step loses this proof. */
class BlockRotation extends ReplaceStep {
  constructor(from: number, to: number, slice: Slice, readonly pivot: number) {
    super(from, to, slice);
  }

  override invert(doc: PmNode): ReplaceStep {
    return new BlockRotation(this.from, this.to, doc.slice(this.from, this.to), this.from + this.to - this.pivot);
  }
}

export function rotateBlocks(state: EditorState, from: number, pivot: number, to: number): Transaction {
  const { doc } = state;
  const right = doc.slice(pivot, to).content;
  const left = doc.slice(from, pivot).content;
  const tr = state.tr.step(new BlockRotation(from, to, new Slice(right.append(left), 0, 0), pivot));
  return asMovedText(tr, [
    { from: pivot, to, at: from },
    { from, to: pivot, at: from + right.size },
  ]);
}

/** A rotation may include headings, boxes and atoms. Verify the original objects, including their entire subtrees. */
function exactRotation(tr: Transaction, step: BlockRotation, spans: readonly MovedSpan[] | undefined): boolean {
  const { from, to, pivot, slice } = step;
  const middle = tr.before.resolve(pivot);
  if (pivot <= from || pivot >= to || middle.depth) return false;
  const history = isHistoryTransaction(tr);
  if (!history) {
    if (!spans || spans.length !== 2) return false;
    const [right, left] = spans;
    if (!right || !left || right.from !== pivot || right.to !== to || right.at !== from ||
        left.from !== from || left.to !== pivot || left.at !== from + to - pivot) return false;
  }
  const start = tr.before.resolve(from).index(), end = tr.before.resolve(to).index();
  if (slice.content.childCount !== end - start) return false;
  for (let i = 0; i < end - start; i++) {
    const node = tr.before.child(start + (middle.index() - start + i) % (end - start));
    const placed = slice.content.child(i);
    // Undoing a later edit may have rebuilt a block. Require the exact subtree including all ids and marks.
    if (!carriesId(node) || tr.doc.child(start + i) !== placed || (history ? !node.eq(placed) : node !== placed)) return false;
  }
  return true;
}

/** Preserve ids only for a proven bijection of a closed range. Other moves still go through plan(). */
function exactPermutation(tr: Transaction): boolean {
  const move = movedTextOf(tr);
  const [step] = tr.steps;
  if (isForeign(tr) || tr.steps.length !== 1 || !(step instanceof ReplaceStep)) return false;
  if (!move && !(step instanceof BlockRotation && isHistoryTransaction(tr))) return false;
  if (move && (move.cut !== null || move.spans.length < 2)) return false;
  const { from, to, slice } = step;
  if (slice.openStart || slice.openEnd || slice.size !== to - from) return false;
  const start = tr.before.resolve(from), end = tr.before.resolve(to);
  if (start.depth || end.depth) return false;

  if (tr.doc.childCount !== tr.before.childCount || !tr.doc.sameMarkup(tr.before)) return false;
  for (let i = 0; i < tr.doc.childCount; i++) {
    if ((i < start.index() || i >= end.index()) && tr.doc.child(i) !== tr.before.child(i)) return false;
  }
  // An unvalidated initial document must still get the normal repairs, even outside the selection.
  const seen = new Set<string>();
  for (const { node } of blocksOf(tr.before)) {
    const id = idOf(node);
    if (!isNodeId(id) || seen.has(id.toLowerCase())) return false;
    seen.add(id.toLowerCase());
  }
  if (step instanceof BlockRotation) return exactRotation(tr, step, move?.spans);
  if (!move || slice.content.childCount !== move.spans.length || end.index() - start.index() !== move.spans.length) return false;
  const originals = new Map<number, PmNode>();
  let pos = from;
  for (let i = start.index(); i < end.index(); i++) {
    const node = tr.before.child(i);
    if (!node.isTextblock || !carriesId(node) || !["paragraph", "bulletItem", "orderedItem"].includes(node.type.name)) return false;
    originals.set(pos, node);
    pos += node.nodeSize;
  }
  let at = from;
  for (let i = 0; i < move.spans.length; i++) {
    const span = move.spans[i]!;
    const node = originals.get(span.from);
    if (!node || span.to !== span.from + node.nodeSize || span.at !== at ||
        slice.content.child(i) !== node || tr.doc.child(start.index() + i) !== node) return false;
    originals.delete(span.from);
    at += node.nodeSize;
  }
  return originals.size === 0 && at === to;
}

/** The plugin that keeps block identity. One per editor state. */
export function createNodeIdentityPlugin(mint: NodeIdMinter = newNodeId): Plugin<Removed> {
  return new Plugin<Removed>({
    key: identityKey,
    state: {
      init: () => NOTHING_REMOVED,
      apply(tr, remembered) {
        if (!tr.docChanged) {
          return remembered;
        }
        if (storedLoads.has(tr) && !storedEdits.has(tr)) {
          return NOTHING_REMOVED;
        }
        // A block another writer removed is theirs: its id must not come back on a paragraph of this writer's.
        return isForeign(tr) || changesTextBlocksOnly(tr) ? remembered : remember(remembered, tr);
      },
    },
    appendTransaction(transactions, oldState, newState) {
      if (!transactions.some((tr) => tr.docChanged) || transactions.some((tr) => storedLoads.has(tr))) {
        return null;
      }
      if (transactions.every((tr) => !tr.docChanged || changesTextBlocksOnly(tr))) {
        settledDocs.add(newState.doc);
        return null;
      }
      let traced: Trace;
      const [only] = transactions;
      if (transactions.length === 1 && only !== undefined && only.before === oldState.doc) {
        if (only.doc === newState.doc && exactPermutation(only)) {
          settledDocs.add(newState.doc);
          return null;
        }
        traced = traceOf(only);
      } else {
        const mapping = new Mapping();
        for (const tr of transactions) {
          mapping.appendMapping(tr.mapping);
        }
        traced = trace(oldState.doc, newState.doc, mapping);
      }
      const remembered = identityKey.getState(oldState) ?? NOTHING_REMOVED;
      const fixes = plan(traced, remembered, mint);
      if (fixes.length === 0) {
        settledDocs.add(newState.doc);
        return null;
      }
      return applyFixes(newState.tr, fixes);
    },
    props: {
      transformPasted: withoutNodeIds,
    },
  });
}

function stripIds(fragment: Fragment): Fragment {
  const nodes: PmNode[] = [];
  fragment.forEach((node) => {
    if (node.isText) {
      nodes.push(node);
      return;
    }
    const attrs = carriesId(node) ? { ...node.attrs, [NODE_ID_ATTRIBUTE]: null } : node.attrs;
    nodes.push(node.type.create(attrs, stripIds(node.content), node.marks));
  });
  return Fragment.fromArray(nodes);
}

/** The slice with every node id removed: what a paste or a drop inserts. */
export function withoutNodeIds(slice: Slice): Slice {
  return new Slice(stripIds(slice.content), slice.openStart, slice.openEnd);
}

/** True for the transaction of `replaceWithStoredDocument*`: a stored document put in place, never text the author entered. */
export function isStoredLoad(tr: Transaction): boolean {
  return storedLoads.has(tr);
}

type Dispatcher = { state: EditorState; dispatch: (tr: Transaction) => void };

/** Initial loads stay silent; an explicit restore is an ordinary recorded, undoable edit. */
type StoredReplacementOptions = { asEdit?: true };

function dispatchStored(view: Dispatcher, tr: Transaction, options: StoredReplacementOptions): void {
  tr.setMeta("addToHistory", options.asEdit === true).setMeta("preventUpdate", options.asEdit !== true);
  storedLoads.add(tr);
  if (options.asEdit) storedEdits.add(tr);
  view.dispatch(tr);
}

/**
 * Replaces the editor content with a stored canonical document, ids included.
 * This is the only way ids enter the editor from outside, so it takes a
 * canonical document, not editor JSON, and refuses one the domain validator
 * refuses (a duplicated id among them) instead of repairing it. By default it
 * stays out of the undo history and raises no update. `asEdit` is the explicit
 * version restore: it records a new change and keeps removed ids for Undo.
 */
export function replaceWithStoredDocument(
  view: Dispatcher,
  doc: CanonicalDocument,
  options: StoredReplacementOptions = {},
): { ok: true } | { ok: false; errors: ValidationError[] } {
  const validated = validateDocument(doc);
  if (!validated.ok) {
    return { ok: false, errors: validated.errors };
  }
  const { state } = view;
  const content = state.schema.nodeFromJSON(canonicalToTiptap(validated.doc)).content;
  const tr = state.tr.replaceWith(0, state.doc.content.size, content);
  dispatchStored(view, tr, options);
  return { ok: true };
}

/**
 * `replaceWithStoredDocument` for a work whose confirmed schema is v3
 * (PIL-K-SPREMANJE-V3): the editor must be built with
 * `createEditorExtensionsV3`. Takes only a valid v3 document, never repairs
 * one, and sets the work's sources on the document node with the content, so
 * the editor holds exactly what the journal holds. Silent unless `asEdit`.
 */
export function replaceWithStoredDocumentV3(
  view: Dispatcher,
  doc: CanonicalDocumentV3,
  options: StoredReplacementOptions = {},
): { ok: true } | { ok: false; errors: ValidationError[] } {
  const validated = validateVersionedDocument(doc);
  if (!validated.ok) {
    return { ok: false, errors: validated.errors };
  }
  if (validated.doc.schemaVersion !== 3) {
    return { ok: false, errors: [{ path: "$.schemaVersion", code: "SCHEMA_VERSION_INVALID" }] };
  }
  const { state } = view;
  const json = canonicalToTiptapV3(validated.doc);
  const content = state.schema.nodeFromJSON(json).content;
  const tr = state.tr
    .replaceWith(0, state.doc.content.size, content)
    .setDocAttribute("sources", json.attrs.sources);
  dispatchStored(view, tr, options);
  return { ok: true };
}

/**
 * `replaceWithStoredDocumentV3` for a v4 document (KR-V4-WEB): the editor must
 * be built with `createEditorExtensionsV4`. Takes only a document
 * `validateDocumentV4` accepts (so `schemaVersion: 4`), never repairs one, and
 * sets the sources and the cover (`null` when absent) on the document node
 * with the content, ids of the box and of its paragraphs included. Silent
 * unless `asEdit`. Called only after the client confirms a v4 work.
 */
export function replaceWithStoredDocumentV4(
  view: Dispatcher,
  doc: CanonicalDocumentV4Plus,
  options: StoredReplacementOptions = {},
): { ok: true } | { ok: false; errors: ValidationError[] } {
  // ED-OGL-POPISI: a v5 document by the v5 rules; the editor's schema is then the v5 one.
  const validated = doc.schemaVersion === 5 ? validateDocumentV5(doc) : validateDocumentV4(doc);
  if (!validated.ok) {
    return { ok: false, errors: validated.errors };
  }
  // Refused rather than written without them: the text would silently lose its index entries.
  if (holdsIndexTerm(validated.doc)) {
    return { ok: false, errors: [{ path: "nodes", code: "MARK_INVALID" }] };
  }
  const { state } = view;
  const json = canonicalToTiptapV4(validated.doc as CanonicalDocumentV4);
  const content = state.schema.nodeFromJSON(json).content;
  const tr = state.tr
    .replaceWith(0, state.doc.content.size, content)
    .setDocAttribute("sources", json.attrs.sources)
    .setDocAttribute("cover", json.attrs.cover);
  if (validated.doc.schemaVersion === 5) tr.setDocAttribute("paragraphStyles", json.attrs.paragraphStyles);
  dispatchStored(view, tr, options);
  return { ok: true };
}

/**
 * One paragraph of a stored version put back, id included (R19): an ordinary, undoable edit of the author. The
 * paragraph is taken from the validated stored document, never from the caller, so nothing enters that the
 * validator has not seen; the caller passes a version of the same work. Refused when the document already holds
 * the id, when `at` is not a place between top-level blocks and for a paragraph that is more than plain text
 * (a footnote or a citation may point at something the work no longer has). `mark` may only mark the transaction.
 */
export function insertStoredParagraph(
  view: Dispatcher,
  doc: CanonicalDocument | CanonicalDocumentV3 | CanonicalDocumentV4Plus,
  id: string,
  at: number,
  mark: (tr: Transaction) => void = () => {},
): boolean {
  const { state } = view;
  if (blocksOf(state.doc).some(({ node }) => String(idOf(node)).toLowerCase() === id.toLowerCase())) return false;
  if (at < 0 || at > state.doc.content.size || state.doc.resolve(at).depth !== 0) return false;
  const stored = storedContent(doc)?.find((node) => node.attrs?.[NODE_ID_ATTRIBUTE] === id);
  if (stored === undefined) return false;
  const node = state.schema.nodeFromJSON(stored);
  let plain = node.type.name === "paragraph";
  node.forEach((child) => { plain &&= child.isText; });
  if (!plain) return false;
  // Its own undo step: never grouped with the deletion it may follow within the history's delay.
  const tr = closeHistory(state.tr.insert(at, node));
  mark(tr);
  if (tr.steps.length !== 1) return false;
  dispatchStored(view, tr, { asEdit: true });
  return true;
}

/** The blocks of a stored document as editor JSON, by the reader of its schema; undefined when it is refused. */
function storedContent(doc: CanonicalDocument | CanonicalDocumentV3 | CanonicalDocumentV4Plus) {
  if (doc.schemaVersion === 4 || doc.schemaVersion === 5) {
    const checked = doc.schemaVersion === 5 ? validateDocumentV5(doc) : validateDocumentV4(doc);
    return checked.ok ? canonicalToTiptapV4(checked.doc as CanonicalDocumentV4).content : undefined;
  }
  if (doc.schemaVersion === 3) {
    const checked = validateVersionedDocument(doc);
    return checked.ok && checked.doc.schemaVersion === 3 ? canonicalToTiptapV3(checked.doc).content : undefined;
  }
  const checked = validateDocument(doc);
  return checked.ok ? canonicalToTiptap(checked.doc).content : undefined;
}
