// PROC-DODATAK-WORD: the text of a snapshot (addin-link-v1, kind "snapshot"). The whole body of the one linked
// document, with one form of line end. Nothing is ever cut: a text the server cannot hold is not sent, and the
// pane says why (never a silent slice).

/** The contract's bound: at most 1 000 000 code points. */
export const MAX_CODE_POINTS = 1_000_000;
/** Two snapshots of one link are never closer than 10 s (the server answers 429 inside that). */
export const MIN_GAP_MS = 10_000;
/** A snapshot every two minutes while the text keeps changing. */
export const INTERVAL_MS = 120_000;

export type SnapshotText =
  | { readonly kind: "ok"; readonly text: string; readonly characters: number }
  | { readonly kind: "tooLong"; readonly characters: number }
  /** A NUL or a lone surrogate: the server refuses it, so it is not sent. */
  | { readonly kind: "unsendable" };

/** Word ends a paragraph with "\r" (and a soft break with "\v"); the snapshot uses "\n" for both. */
export function normaliseLineEnds(text: string): string {
  return text.replace(/\r\n|\r|\v/g, "\n");
}

/** The number of code points, counted as the database counts them. */
export function codePoints(text: string): number {
  let n = 0;
  for (const _ of text) n++;
  return n;
}

function hasLoneSurrogate(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) { i++; continue; }
      return true;
    }
    if (c >= 0xdc00 && c <= 0xdfff) return true;
  }
  return false;
}

/** The text as it is sent, or why it is not. */
export function snapshotText(body: string): SnapshotText {
  const text = normaliseLineEnds(body);
  if (text.includes("\u0000") || hasLoneSurrogate(text)) return { kind: "unsendable" };
  const characters = codePoints(text);
  if (characters > MAX_CODE_POINTS) return { kind: "tooLong", characters };
  return { kind: "ok", text, characters };
}
