/**
 * ED-POB-11: how the text of a field outside the sheet (a footnote) came into it, from the field's own events, while the
 * field is open. The field writes its text into the work later, on a click, so the event that brought the text is long
 * over by then; this keeps which letters it brought. Only a trusted event counts. Of the clipboard only the claim of
 * `pasteClaimOf` is kept, and nothing of this outlives the field. The origins are kept letter by letter, so ranges can
 * be read from them once the record takes ranges of a note.
 */
import { pasteClaimOf, type PasteClaim } from "./paste-claim";

/** Where the whole text of a field came from; `paste` is absent where no one source covers it. */
export type FieldSource = { readonly source: "paste"; readonly paste?: PasteClaim } | { readonly source: "drop" };

type Origins = readonly (FieldSource | null)[];
type InputLike = Pick<InputEvent, "inputType" | "isTrusted">;
type PasteLike = Pick<ClipboardEvent, "clipboardData" | "isTrusted">;

/** The longest text whose origins are kept for undo; a note holds at most 2000 characters. */
const UNDO_LENGTH = 8000;

const sourceKey = (from: FieldSource): string =>
  from.source === "drop" || !from.paste ? from.source : from.paste.kind === "external" ? from.paste.external : from.paste.refId;

/** The one stretch in which two texts differ: [from, to) of the old one, and where it ends in the new one. */
function difference(old: string, now: string) {
  const shorter = Math.min(old.length, now.length);
  let from = 0;
  while (from < shorter && old[from] === now[from]) from += 1;
  let tail = 0;
  while (tail < shorter - from && old[old.length - 1 - tail] === now[now.length - 1 - tail]) tail += 1;
  return { from, to: old.length - tail, end: now.length - tail };
}

export class FieldText {
  private origins: Origins;
  /** A paste the field is about to take: what it claims and which letters it replaces. */
  private pending: { readonly from: FieldSource; readonly start: number; readonly end: number } | null = null;
  /** Letters dragged out of the field, for the drop that puts them back into it. */
  private dragged: { readonly text: string; readonly origins: Origins } | null = null;
  /** The origins each earlier text of the field had, for undo and redo. */
  private readonly earlier = new Map<string, Origins>();

  constructor(private text = "") {
    this.origins = Array<null>(text.length).fill(null);
    this.keep();
  }

  /** Before the field takes a paste over its letters [start, end). */
  paste(event: PasteLike, start: number, end: number): void {
    if (!event.isTrusted) { this.pending = null; return; }
    const paste = pasteClaimOf(event.clipboardData);
    this.pending = { from: { source: "paste", ...(paste && { paste }) }, start, end };
  }

  /** After the field took an input and reads `now`. */
  input(now: string, event: InputLike): void {
    const { text: old, origins: before, pending, dragged } = this;
    const type = event.isTrusted ? event.inputType : "";
    this.pending = null;
    this.dragged = null;
    const known = type === "historyUndo" || type === "historyRedo" ? this.earlier.get(now) : undefined;
    if (known) {
      this.text = now;
      this.origins = known;
      return;
    }
    let { from, to, end } = difference(old, now);
    let brought: FieldSource | null = null;
    if (type === "insertFromPaste") {
      brought = pending?.from ?? { source: "paste" };
      // The same letters pasted over typed ones are pasted too, though the text does not differ there.
      const last = pending ? now.length - (old.length - pending.end) : -1;
      if (pending && last >= pending.start && now.slice(0, pending.start) === old.slice(0, pending.start) && now.slice(last) === old.slice(pending.end)) {
        ({ start: from, end: to } = pending);
        end = last;
      }
    } else if (type === "insertFromDrop") brought = { source: "drop" };
    else if (type === "deleteByDrag") this.dragged = { text: old.slice(from, to), origins: before.slice(from, to) };
    // Letters moved within the field stay what they were.
    const moved = type === "insertFromDrop" && from === to && dragged?.text === now.slice(from, end) ? dragged.origins : null;
    this.origins = [...before.slice(0, from), ...(moved ?? Array<FieldSource | null>(end - from).fill(brought)), ...before.slice(to)];
    this.text = now;
    this.keep();
  }

  /**
   * The source of the whole text, or null when any of it was typed, was there before, or came another way: then nothing
   * says that it was pasted whole. Spaces at the edges do not count, as they are not saved.
   */
  whole(): FieldSource | null {
    const start = /^\p{White_Space}*/u.exec(this.text)![0].length;
    const parts = this.origins.slice(start, start + this.text.trim().length);
    const [first] = parts;
    if (!first || parts.some((part) => part?.source !== first.source)) return null;
    return parts.every((part) => sourceKey(part!) === sourceKey(first)) ? first : { source: "paste" };
  }

  private keep(): void {
    if (this.text.length <= UNDO_LENGTH) this.earlier.set(this.text, this.origins);
  }
}
