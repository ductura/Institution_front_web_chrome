// COP-4.6 (#3688): card actions. None of them changes the work text.
import type { Suggestion } from "./types";
export function verifySourceUrl(title: string): string {
  return `https://hrcak.srce.hr/pretraga?q=${encodeURIComponent(title)}`;
}
export function copyTextOf(suggestions: readonly Suggestion[]): string {
  return suggestions.map((s) => `${s.titleHr}\n${s.messageHr}`).join("\n\n");
}
export function jumpTarget(s: Suggestion): string | null {
  return s.chapterId;
}
