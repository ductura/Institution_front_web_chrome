// R-15 (with EF-7): moments of the student's own record to prepare the defence on. They are the facts of the same process summary the
// teacher gets and the submitted versions; nothing is judged, and the ticks and answers stay on the student's device.
import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary.ts";
import { historyReplayLink, replayLink } from "../../shared/replay-entry/entry";
import { momentsHr as t } from "./defense-moments.messages.hr";

export type Moment = { readonly key: string; readonly at: string; readonly what: string; readonly question: string; readonly href: string | null };
export type Version = { readonly kind: "checkpoint" | "submission"; readonly revision: number; readonly savedMinute: string };

export const LARGEST_PASTES = 5;

const when = new Intl.DateTimeFormat("hr-HR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Zagreb" });
export const momentTime = (iso: string): string => when.format(new Date(iso));

const length = (span: { from: string; to: string }): number => Date.parse(span.to) - Date.parse(span.from);

/** In order of time: the first and the longest session, the largest pasted texts and each submitted version. */
export function momentsOf(summary: ProcessSummaryV1, versions: readonly Version[], replayPage: string): Moment[] {
  const out: Moment[] = [];
  const session = (at: string, what: string, question: string) =>
    out.push({ key: `session:${at}`, at, what, question, href: replayLink(replayPage, "work", { kind: "session", at }) });
  const items = [...summary.sessions.items].sort((a, b) => a.from.localeCompare(b.from));
  const first = items[0];
  const longest = items.reduce<(typeof items)[number] | undefined>((best, item) => (best === undefined || length(item) > length(best) ? item : best), undefined);
  if (first) session(first.from, t.first, t.firstQuestion);
  if (longest && longest !== first) session(longest.from, t.longest, t.longestQuestion(momentTime(longest.from)));
  // Two texts pasted within one minute are two moments of one place.
  const pastes = [...summary.pastes.listed].sort((a, b) => b.characters - a.characters).slice(0, LARGEST_PASTES);
  pastes.forEach(({ at, characters }, i) => {
    const twin = pastes.slice(0, i).filter((other) => other.at.from === at.from && other.characters === characters).length;
    out.push({ key: `paste:${at.from}:${characters}${twin === 0 ? "" : `:${twin}`}`, at: at.from, what: t.paste(characters), question: t.pasteQuestion(momentTime(at.from), characters),
      href: replayLink(replayPage, "work", { kind: "place", at: at.from }) });
  });
  [...versions].filter((v) => v.kind === "submission").sort((a, b) => a.revision - b.revision).forEach((v, i) => {
    out.push({ key: `version:${v.revision}`, at: v.savedMinute, what: t.version(i + 1), question: i === 0 ? t.firstVersionQuestion : t.versionQuestion(i + 1),
      href: historyReplayLink(replayPage, v.revision) });
  });
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

const MAX_READY = 200;
/** The keys the student ticked; anything else saved there is no list. */
export const parseReady = (raw: unknown): readonly string[] =>
  Array.isArray(raw) ? raw.filter((key): key is string => typeof key === "string" && key.length <= 100).slice(0, MAX_READY) : [];
