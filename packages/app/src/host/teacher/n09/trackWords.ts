import { sentenceRanges } from "./sentence-history";
import type { SessionPiece } from "./video";

export type TrackWord = { text: string; change: number; sentence: number; gap?: boolean; paste?: boolean };

/**
 * Insertions in replay order. A removal has no position in SessionPiece, so it
 * breaks the run without guessing which earlier words to erase. A word seeks
 * to the change that supplied its last character, as in the words panel.
 */
export function trackWords(pieces: readonly SessionPiece[]): TrackWord[] {
  const words: TrackWord[] = [];
  let sentence = 0;
  let text = "";
  const ends: { end: number; change: number; paste: boolean }[] = [];
  function flush() {
    if (!text) return;
    let i = 0;
    for (const range of sentenceRanges(text)) {
      sentence++;
      for (const match of range.text.matchAll(/\S+/gu)) {
        const end = range.from + match.index + match[0].length;
        while (i < ends.length - 1 && ends[i]!.end < end) i++;
        const { change, paste } = ends[i]!;
        const word: TrackWord = { text: match[0], change, sentence };
        if (paste) word.paste = true;
        words.push(word);
      }
    }
    text = "";
    ends.length = 0;
  }
  for (const p of pieces) {
    if (p.apart || p.kind === "gap" || p.kind === "delete") flush();
    if (p.kind === "gap") {
      words.push({ text: "", gap: true, change: p.first, sentence: sentence + 1 });
      continue;
    }
    if (p.kind === "delete" || !p.text) continue;
    // Keep an individually recorded paste selectable even without surrounding spaces.
    if (text && (p.kind === "paste" || ends.at(-1)?.paste)) text += " ";
    const offset = text.length;
    text += p.text;
    for (const [change, end] of p.ends) ends.push({ end: offset + end, change, paste: p.kind === "paste" });
    if (!p.ends.length) ends.push({ end: text.length, change: p.last, paste: p.kind === "paste" });
  }
  flush();
  return words;
}
