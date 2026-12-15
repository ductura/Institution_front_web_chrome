import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { sentenceRanges, type Sentence } from "./sentence-history";
import type { Histories } from "./video";

type Source = { history: readonly ParagraphHistoryEntry[]; at: number; text: string; range: Sentence };
export type TrackWord = { text: string; change: number; source?: Source; gap?: boolean };

/** Keep only text still present at the end of each uninterrupted part of a session.
 * The recorded deltas use UTF-16 offsets. Map a word to its last contributing edit,
 * never to a guessed time. Earlier sessions and deletions remain in the full replay. */
export function trackWords(histories: Histories, first: number, last: number): TrackWord[] {
  const groups: TrackWord[][] = [];
  const gaps = new Set<number>();
  for (const history of histories.values()) {
    let text = "", at = 0;
    let origins: number[] = [];
    function flush() {
      if (!origins.length) return;
      const group: TrackWord[] = [];
      for (const range of sentenceRanges(text)) {
        const source = { history, at, text, range };
        for (const match of range.text.matchAll(/\S+/gu)) {
          const start = range.from + match.index;
          let change = 0;
          for (let i = start; i < start + match[0].length; i++) change = Math.max(change, origins[i] ?? 0);
          if (change) group.push({ text: match[0], change, source });
        }
      }
      if (group.length) groups.push(group);
      origins = [];
    }
    for (const e of history) {
      if (e.entry === "gap") {
        if (e.beforeIndex >= first && e.beforeIndex <= last) { flush(); gaps.add(e.beforeIndex); }
        continue;
      }
      if (e.index < first || e.index > last) continue;
      const before = e.before ?? "", after = e.after ?? "";
      if (text !== before) flush();
      text = after;
      at = e.index;
      if (before === after) continue;
      if (!origins.length) origins = Array<number>(before.length).fill(0);
      let start = 0;
      while (start < before.length - e.removed.length && before[start] === after[start]) start++;
      if (start === before.length && !e.removed) {
        for (let i = 0; i < e.inserted.length; i++) origins.push(at);
      } else {
        origins = origins.slice(0, start).concat(Array<number>(e.inserted.length).fill(at), origins.slice(start + e.removed.length));
      }
      // A boundary edit may split, join or shorten words without inserting
      // any letters. Seek the surviving parts to the edit that formed them.
      const left = start - 1, right = start + e.inserted.length;
      const previousRight = start + e.removed.length;
      const isWord = (c?: string) => !!c && !/\s/u.test(c);
      if (isWord(after[left]) && (isWord(before[start]) || isWord(after[start]))) origins[left] = at;
      if (isWord(after[right]) && (isWord(before[previousRight - 1]) || isWord(after[right - 1]))) origins[right] = at;
    }
    flush();
  }
  for (const change of gaps) groups.push([{ text: "", change, gap: true }]);
  return groups.sort(([a], [b]) => a!.change - b!.change || Number(!!b!.gap) - Number(!!a!.gap)).flat();
}
