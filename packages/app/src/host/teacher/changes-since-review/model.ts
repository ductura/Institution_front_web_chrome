// Pure rules of "changes since the last review" (WEB-1704; plan M6.7, N-05). The teacher opens the
// changes made to a work since the revision last marked reviewed and may mark the current revision
// reviewed. The shapes follow the server contract (work.changes-since-review.get, work.review.post):
// the blocks are shown exactly as the server gives them, in its order; this module never invents,
// reorders or drops a block. No network call is made here; the page passes the real port (port.ts),
// tests pass the fake one (fake-port.ts).
import { changesMessages as text } from "./messages.hr";

export type BlockChange = "unchanged" | "removed" | "added";

export type ChangeBlock =
  | { readonly kind: "paragraph" | "bulletItem" | "quote"; readonly text: string; readonly change: BlockChange }
  | { readonly kind: "heading"; readonly level: number; readonly text: string; readonly change: BlockChange };

export type TableChange = {
  readonly kind: "table";
  readonly change: BlockChange;
  readonly rows: readonly (readonly string[])[];
  readonly header: boolean;
  readonly stripes: boolean;
  readonly landscape: boolean;
  readonly title?: string;
  readonly source?: string;
  readonly headerFill?: string;
  readonly cellFills?: readonly { row: number; column: number; color: string }[];
  readonly merges?: readonly { row: number; column: number; rowSpan: number; columnSpan: number }[];
};

export type ReviewBlock = ChangeBlock | TableChange | {
  readonly kind: "codeBlock";
  readonly change: BlockChange;
  readonly text: string;
  readonly language?: string;
  readonly caption?: string;
};

export type ReviewPosition = { readonly position: number; readonly heading: string | null };
export type ReviewMove = {
  readonly nodeId: string;
  readonly state: "moved" | "changed";
  readonly from: ReviewPosition;
  readonly to: ReviewPosition;
};

export type ChangesSnapshot = {
  readonly reviewedRevision: number | null;
  readonly currentRevision: number;
  readonly fromRevision?: number | null;
  readonly toRevision?: number | null;
  readonly changed: boolean;
  readonly blocks: readonly ReviewBlock[];
  readonly moves?: readonly ReviewMove[];
};

export type ChangesRead =
  | { readonly kind: "ready"; readonly snapshot: ChangesSnapshot }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

export type ReviewMark =
  | { readonly kind: "marked"; readonly reviewedRevision: number; readonly reviewedAt: string }
  | { readonly kind: "signedOut" }
  | { readonly kind: "rejected" }
  | { readonly kind: "unknown" };

/** markReviewed is absent when the contract has no route for it; the card then hides the action. */
export interface ChangesPort {
  read(documentId: string): Promise<ChangesRead>;
  readonly markReviewed?: (documentId: string) => Promise<ReviewMark>;
}

/**
 * How one item is shown: the server's change, or "movedFrom"/"movedTo" for the two halves of a
 * block the server reports as moved (V11-PREMJESTENO-WEB). The diff by blocks gives such a block
 * as removed at its old place and added at its new one; the review shows it once, at the new place,
 * as moved, and leaves only a pointer at the old place.
 */
export type ItemChange = BlockChange | "movedFrom" | "movedTo";

export type ChangeItem = {
  readonly key: string;
  readonly label: string;
  readonly change: ItemChange;
  readonly block: ReviewBlock;
  readonly move?: ReviewMove;
};

const sameContent = (a: ReviewBlock, b: ReviewBlock) =>
  JSON.stringify({ ...a, change: null }) === JSON.stringify({ ...b, change: null });

/**
 * One item per block, in the server's order: nothing is filtered, sorted or added. A "moved" entry
 * of `moves` pairs the removed block at its `from` position (in the reviewed version) with the
 * added block at its `to` position (in the current one) only when both exist and show the same
 * content; anything else stays as the server gave it, so a move is never guessed.
 */
export function changeItems(snapshot: ChangesSnapshot): readonly ChangeItem[] {
  const removedAt = new Map<number, number>();
  const addedAt = new Map<number, number>();
  let before = 0;
  let after = 0;
  snapshot.blocks.forEach((block, index) => {
    if (block.change !== "added") { if (block.change === "removed") removedAt.set(before, index); before += 1; }
    if (block.change !== "removed") { if (block.change === "added") addedAt.set(after, index); after += 1; }
  });
  const moveOf = new Map<number, { move: ReviewMove; change: "movedFrom" | "movedTo" }>();
  for (const move of snapshot.moves ?? []) {
    if (move.state !== "moved") continue;
    const from = removedAt.get(move.from.position);
    const to = addedAt.get(move.to.position);
    if (from === undefined || to === undefined || moveOf.has(from) || moveOf.has(to)) continue;
    if (!sameContent(snapshot.blocks[from]!, snapshot.blocks[to]!)) continue;
    moveOf.set(from, { move, change: "movedFrom" });
    moveOf.set(to, { move, change: "movedTo" });
  }
  return snapshot.blocks.map((block, index) => {
    const moved = moveOf.get(index);
    return moved === undefined
      ? { key: `${index}`, label: changeLabel(block.change), change: block.change, block }
      : { key: `${index}`, label: moved.change === "movedTo" ? text.moved : text.movedAway, change: moved.change, block, move: moved.move };
  });
}

/** The moves the block list does not already show as a moved item (changed blocks, unpaired moves). */
export function otherMoves(snapshot: ChangesSnapshot, items: readonly ChangeItem[]): readonly ReviewMove[] {
  const shown = new Set(items.flatMap((item) => (item.move === undefined ? [] : [item.move])));
  return (snapshot.moves ?? []).filter((move) => !shown.has(move));
}

export function changeLabel(change: BlockChange): string {
  return change === "added" ? text.added : change === "removed" ? text.removed : text.unchanged;
}

export function reviewLine(snapshot: ChangesSnapshot): string {
  const current = `${text.currentRevision} ${snapshot.currentRevision}`;
  return snapshot.reviewedRevision === null
    ? `${snapshot.toRevision === undefined ? text.noReview : text.noReviewedRevision} ${current}.`
    : `${text.since} ${snapshot.reviewedRevision}. ${current}.`;
}

const SERVER_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/**
 * Marks the work reviewed. It counts as reviewed only when the server confirmed it with a valid
 * revision and time; a throwing port or a malformed answer is "unknown", never "marked".
 */
export async function markWorkReviewed(port: ChangesPort, documentId: string): Promise<ReviewMark> {
  if (port.markReviewed === undefined) return { kind: "rejected" };
  let result: ReviewMark;
  try {
    result = await port.markReviewed(documentId);
  } catch {
    return { kind: "unknown" };
  }
  if (result.kind === "marked" && (!Number.isSafeInteger(result.reviewedRevision) || result.reviewedRevision < 1
    || !SERVER_TIME.test(result.reviewedAt) || Number.isNaN(Date.parse(result.reviewedAt)))) {
    return { kind: "unknown" };
  }
  return result;
}

export function markMessage(result: ReviewMark): string {
  switch (result.kind) {
    case "marked": return text.marked;
    case "signedOut": return text.signedOut;
    case "rejected": return text.failed;
    case "unknown": return text.unknown;
  }
}

/** NAST-3: the package's filters of the changes list; "Za provjeru" waits for server data (nast2/srv.md). */
export const CHANGE_PILLS = ["all", "related", "added", "removed", "incoming"] as const;
export type ChangePill = (typeof CHANGE_PILLS)[number];

const textOf = (item: ChangeItem): string => ("text" in item.block && typeof item.block.text === "string" ? item.block.text : "");

/** The block holds the quoted words of a comment. */
const hasComment = (item: ChangeItem, quotes: readonly string[]): boolean => {
  const own = textOf(item);
  return own !== "" && quotes.some((quote) => quote !== "" && own.includes(quote));
};

/** The quoted words of the open comments and of the ones the student has answered (thread state "answered"). */
export type ChangeQuotes = { readonly open: readonly string[]; readonly answered: readonly string[] };
export const NO_QUOTES: ChangeQuotes = { open: [], answered: [] };

/** A changed block (not an unchanged one) falls under the filter. */
export function matchesPill(item: ChangeItem, pill: ChangePill, quotes: ChangeQuotes): boolean {
  if (pill === "all") return true;
  if (pill === "added") return item.change === "added";
  if (pill === "removed") return item.change === "removed";
  if (item.change === "unchanged") return false;
  return hasComment(item, pill === "incoming" ? quotes.answered : quotes.open);
}

/** How many changed blocks each filter holds; "all" counts every changed block. */
export function pillCounts(items: readonly ChangeItem[], quotes: ChangeQuotes): Record<ChangePill, number> {
  const changed = items.filter((item) => item.change !== "unchanged");
  const count = (pill: ChangePill) => changed.filter((item) => matchesPill(item, pill, quotes)).length;
  return { all: changed.length, related: count("related"), added: count("added"), removed: count("removed"), incoming: count("incoming") };
}
