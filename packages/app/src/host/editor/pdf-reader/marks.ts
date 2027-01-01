import type { SourceAnnotation } from "@/client/source-annotations";
import type { TextRun } from "@/components/editor/sources/proofs/quote-match";
import { cleanSelection, needsSpaceBetween } from "./reader-model";

/**
 * The text of a page as the text layer holds it, and where each run starts in it. A mark's textStart/textEnd count
 * in this text, which the same PDF gives on every device.
 */
export function layerText(runs: readonly TextRun[]): { text: string; starts: number[] } {
  let text = "";
  const starts = runs.map((run, i) => {
    if (i > 0 && needsSpaceBetween(runs[i - 1]!, run)) text += " ";
    const start = text.length;
    text += run.str;
    return start;
  });
  return { text, starts };
}

/** Marks whose words still stand at their place; another edition of the PDF must not colour other words. */
export function placed(text: string, marks: readonly SourceAnnotation[]): SourceAnnotation[] {
  return marks.filter((m) => m.textStart !== null && m.textEnd !== null
    && cleanSelection(text.slice(m.textStart, m.textEnd)) === m.quote);
}

/** One run cut into marked and unmarked pieces. */
export function pieces(str: string, start: number, marks: readonly SourceAnnotation[]): { text: string; marked: boolean }[] {
  const flags = Array.from({ length: str.length }, (_, i) =>
    marks.some((m) => start + i >= m.textStart! && start + i < m.textEnd!));
  const out: { text: string; marked: boolean }[] = [];
  for (let i = 0; i < str.length; i += 1) {
    const last = out[out.length - 1];
    if (last && last.marked === flags[i]) last.text += str[i];
    else out.push({ text: str[i]!, marked: flags[i]! });
  }
  return out;
}
