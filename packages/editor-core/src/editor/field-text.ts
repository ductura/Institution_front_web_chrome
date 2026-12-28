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
/** A change of a text: the letters [from, to) of the old one gave way to [from, end) of the new one. */
type Change = { readonly from: number; readonly to: number; readonly end: number };
type Selected = { readonly inputType: string; readonly start: number; readonly end: number };

/** The longest text whose origins are kept for undo; a note holds at most 2000 characters. */
const UNDO_LENGTH = 8000;

const sourceKey = (from: FieldSource): string =>
  from.source === "drop" || !from.paste ? from.source : from.paste.kind === "external" ? from.paste.external : from.paste.refId;

/** What is true of a letter that came from `a` or from `b`; null when they are two different sources. */
const either = (a: FieldSource | null, b: FieldSource | null): FieldSource | null =>
  !a || !b || a.source !== b.source ? null : sourceKey(a) === sourceKey(b) ? a : { source: "paste" };

/** The only place where one change can turn `old` into `now`; null when it could stand in more than one. */
function onlyChange(old: string, now: string): Change | null {
  const shorter = Math.min(old.length, now.length);
  let from = 0;
  while (from < shorter && old[from] === now[from]) from += 1;
  let tail = 0;
  while (tail < shorter && old[old.length - 1 - tail] === now[now.length - 1 - tail]) tail += 1;
  return from + tail > shorter ? null : { from, to: old.length - tail, end: now.length - tail };
}

/** The change an input made to what was selected before it; null when that does not explain the new text. */
function selectedChange(old: string, now: string, { inputType, start, end: stop }: Selected): Change | null {
  // The browser picks the word a correction replaces, and the pointer the place of a drop.
  if (inputType === "insertReplacementText" || inputType === "insertFromDrop") return null;
  const grew = now.length - old.length;
  let [from, to] = [start, stop];
  if (from === to && inputType.startsWith("delete")) {
    if (inputType.endsWith("Backward")) from += grew;
    else if (inputType.endsWith("Forward")) to -= grew;
    else return null;
  }
  const end = to + grew;
  const explains = from >= 0 && from <= to && to <= old.length && end >= from && now.slice(0, from) === old.slice(0, from) && now.slice(end) === old.slice(to);
  return explains ? { from, to, end } : null;
}

export class FieldText {
  private origins: Origins;
  /** What a paste the field is about to take claims. */
  private pasted: FieldSource | null = null;
  /** What was selected in the field before the input it is about to take. */
  private selected: Selected | null = null;
  /** Letters dragged out of the field, for the drop that puts them back into it. */
  private dragged: { readonly text: string; readonly origins: Origins } | null = null;
  /** The origins each earlier text of the field had, for undo and redo; a letter that had two has none. */
  private readonly earlier = new Map<string, Origins>();

  constructor(private text = "") {
    this.origins = Array<null>(text.length).fill(null);
    this.keep();
  }

  /** Before the field takes a paste. */
  paste(event: PasteLike): void {
    const paste = event.isTrusted ? pasteClaimOf(event.clipboardData) : undefined;
    this.pasted = event.isTrusted ? { source: "paste", ...(paste && { paste }) } : null;
  }

  /** Before the field takes an input (`beforeinput`), while its letters [start, end) are selected. */
  before(event: InputLike, start: number, end: number): void {
    this.selected = event.isTrusted ? { inputType: event.inputType, start, end } : null;
  }

  /** After the field took an input and reads `now`. */
  input(now: string, event: InputLike): void {
    const { text: old, origins: before, pasted, selected, dragged } = this;
    const type = event.isTrusted ? event.inputType : "";
    this.text = now;
    this.pasted = null;
    this.selected = null;
    this.dragged = null;
    const unknown = Array<null>(now.length).fill(null);
    if (type === "historyUndo" || type === "historyRedo") {
      this.origins = this.earlier.get(now) ?? unknown;
      return;
    }
    const change = (selected?.inputType === type ? selectedChange(old, now, selected) : null) ?? onlyChange(old, now);
    if (!change) this.origins = unknown;
    else {
      const { from, to, end } = change;
      const letters = now.slice(from, end);
      let brought: Origins = unknown.slice(from, end);
      if (type === "insertFromPaste") brought = brought.map(() => pasted ?? { source: "paste" });
      // Letters moved within the field stay what they were; when they cannot be told, nothing is said of them.
      else if (type === "insertFromDrop") brought = !dragged ? brought.map(() => ({ source: "drop" })) : from === to && dragged.text === letters ? dragged.origins : brought;
      else if (type === "deleteByDrag") this.dragged = { text: old.slice(from, to), origins: before.slice(from, to) };
      this.origins = [...before.slice(0, from), ...brought, ...before.slice(to)];
    }
    // A drag whose letters cannot be told is still one.
    if (type === "deleteByDrag") this.dragged ??= { text: "", origins: [] };
    this.keep();
  }

  /**
   * The source of the whole text, or null when any of it was typed, was there before, or came another way: then nothing
   * says that it was pasted whole. Spaces at the edges do not count, as they are not saved.
   */
  whole(): FieldSource | null {
    const start = /^\p{White_Space}*/u.exec(this.text)![0].length;
    const parts = this.origins.slice(start, start + this.text.trim().length);
    return parts.reduce<FieldSource | null>(either, parts[0] ?? null);
  }

  private keep(): void {
    if (this.text.length > UNDO_LENGTH) return;
    const known = this.earlier.get(this.text);
    this.earlier.set(this.text, known ? this.origins.map((origin, at) => either(origin, known[at]!)) : this.origins);
  }
}
