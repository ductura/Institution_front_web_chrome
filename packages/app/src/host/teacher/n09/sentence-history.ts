import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { sentencesOf } from "@/components/editor/review/checks";

export type Sentence = { text: string; from: number; to: number };
export type SentenceStep = { entry: Extract<ParagraphHistoryEntry, { entry: "change" }>; before: string; after: string };

/** Use the editor's sentence boundaries. A repeated sentence keeps its own position in the paragraph. */
export function sentenceRanges(text: string): Sentence[] {
  let offset = 0;
  return sentencesOf(text).map((part) => {
    const from = text.indexOf(part, offset);
    offset = from + part.length;
    return { text: part, from, to: offset };
  });
}

// Work backwards over the verified block deltas. Only follow a range while it
// can be traced through unchanged context. A gap or a rewrite crossing its
// boundary ends the trail, never infer a semantic match by sentence number.
export function sentenceTrail(history: readonly ParagraphHistoryEntry[], at: number, text: string, selected: Sentence) {
  const steps: SentenceStep[] = [];
  let { from, to } = selected;
  let previous = text;
  let partial = false;
  for (let i = history.length - 1; i >= 0; i--) {
    const entry = history[i]!;
    if (entry.entry === "gap") {
      if (entry.beforeIndex > at) continue;
      partial = true;
      break;
    }
    if (entry.index > at) continue;
    if (entry.after !== previous) { partial = true; break; }
    const before = entry.before ?? "";
    const after = entry.after;
    previous = before;
    if (before === after) continue;
    if (before === "") {
      steps.push({ entry, before: "", after: after.slice(from, to) });
      break;
    }
    const startText = before.length - entry.removed.length;
    let start = 0;
    while (start < startText && before[start] === after[start]) start++;
    // A replacement may change the second code unit of a supplementary character.
    if (start > 0 && /[\uD800-\uDBFF]/.test(after[start - 1]!)) start--;
    const end = start + entry.inserted.length;
    const delta = before.length - after.length;

    // Common sentence-ending punctuation can slide the inferred insertion
    // left by one character. A wholly new sentence still starts at this step.
    if (start <= from && end >= to && entry.removed === "" && !before.includes(after.slice(from, to))) {
      steps.push({ entry, before: "", after: after.slice(from, to) });
      break;
    }
    // Repeated text can make more than one insertion or deletion plausible.
    // Stop if equivalent alignments would place the edit in different sentences.
    let earliest = start;
    while (earliest > 0 && before[earliest - 1 + entry.removed.length] === after[earliest - 1 + entry.inserted.length]) earliest--;
    // Appending a different sentence can repeat a punctuation mark. The
    // selected text is unchanged unless a whole matching occurrence could move.
    if (start >= to && earliest > from) continue;
    if (earliest !== start && ((earliest < from && end > from) || (start >= to && earliest < to))) {
      partial = true;
      break;
    }
    if (end <= from && !(start === from && end === from)) { from += delta; to += delta; continue; }
    if (start >= to) continue;
    const currentText = after.slice(from, to);
    // The editor trims sentence ranges. A final append such as ". " adds
    // punctuation and its separator together. Only the separator lies outside
    // the selected range, and the prior text stops at the insertion.
    const finalSeparator = entry.removed === "" && start === before.length && end === after.length &&
      end > to && /[.!?…]/u.test(after[to - 1]!) && after.slice(to).trim() === "";
    if (start < from || (end > to && !finalSeparator) || (start === from && end === from && /[.!?…]/u.test(entry.removed))) { partial = true; break; }
    to = finalSeparator ? start : to + delta;
    const priorText = before.slice(from, to);
    steps.push({ entry, before: priorText, after: currentText });
    if (priorText.trim() === "") break;
  }
  return { steps: steps.reverse(), partial };
}
