// R-23 (with IP-21): the whole record as a text and a table, for a screen reader and for paper. It reads the same shown record
// as the player, so its numbers, kinds and places are the player's own. Nothing here is counted by characters or by source.
import { editText } from "@/client/replay-record/replay-footnotes";
import { difference } from "@/client/replay-record/text-difference";
import type { ReplaySession } from "@/client/replay";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { fill, gapWords, replayBlocks } from "@/components/replay/replay-view";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { placesOf } from "./event-facts";
import { eventMessages } from "./event.messages.hr";
import { kindCounts, lookKinds, type KindCount, type LookKind } from "./kinds";
import type { Evidence } from "./evidence";
import { rowEvidence, rowLevels } from "./made/session-panel";
import { sessionDate, sessionSpans } from "./model";
import { importDisplay } from "./import-pair";
import { newParagraphs } from "./new-paragraph";
import { brief, changeTexts, groupChanges } from "./panel-model";
import { reportedNote } from "./reported-note";
import { shownRecord } from "./shown-record";
import { historiesOf, type Histories } from "./video";
import { storyMessages as t } from "./story.messages.hr";

type Player = Extract<ReplayPlayer, { ok: true }>;

export type StoryRow =
  | { row: "gap"; id: string; text: string; note: string | null; /** Rows of the event carrying a browser report. */ declaredFor?: readonly string[] }
  | {
      row: "change"; id: string; first: number; last: number; kind: LookKind;
      /** The record's own name of an event (a restored version, an accepted suggestion). */
      annotation: string | null;
      evidence: ReturnType<typeof rowEvidence>;
      /** What to say of a row whose changes do not share one recorded level: the levels among them, if any. */
      unshared?: { levels: Evidence };
      /** The paragraph's place in the finished work; null when it is not there, or the record names none. */
      place: { ordinal: number; chapter: string | null } | null;
      removed: string; inserted: string;
    };
/** One day of the record; `date` is null for changes the record puts in no session. */
export type StoryDay = { date: string | null; overnight?: true; changes: number; kinds: KindCount[]; rows: StoryRow[] };

/** Longer text is cut between two words; the player shows it whole. */
export const STORY_TEXT = 240;

/** The story reads only the changed fragments. A cell coordinate belongs to
 * the presentation, never to a stored edit, a count or a comparison. */
function withCells(histories: Histories, texts: ReturnType<typeof changeTexts>) {
  const affected = new Set<number>();
  for (const history of histories.values()) for (const entry of history) {
    if (entry.entry === "change" && entry.cells?.length) affected.add(entry.index);
  }
  if (!affected.size) return texts;
  const display = new Map(texts);
  for (const index of affected) {
    const text = texts.get(index);
    if (text && !text.marked) display.set(index, { ...text, removed: "", inserted: "" });
  }
  for (const history of histories.values()) for (const entry of history) {
    if (entry.entry !== "change" || !affected.has(entry.index)) continue;
    const at = display.get(entry.index);
    if (!at || at.marked) continue;
    const plain = editText({ ...entry, cells: [] });
    at.removed += plain.removed;
    at.inserted += plain.inserted;
    for (const { place, before, after } of entry.cells ?? []) {
      const coordinates = /^(\d+):(\d+)$/u.exec(place);
      const change = difference(before, after);
      for (const side of ["removed", "inserted"] as const) {
        const part = change[side];
        if (part) at[side] += coordinates
          ? ` ${t.cell(Number(coordinates[1]) + 1, Number(coordinates[2]) + 1, part)}`
          : ` ${part}`;
      }
    }
  }
  return display;
}

function unsharedLevels(...[changes, span]: Parameters<typeof rowLevels>) {
  const levels = rowLevels(changes, span);
  return levels !== null && typeof levels !== "string" ? { unshared: { levels } } : {};
}

export function storyOf(record: Player, sessions: readonly ReplaySession[]): StoryDay[] {
  const { player, stepOf } = shownRecord(record, sessions);
  const changes = player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
  // A shown change may include steps assigning paragraph ids. Check all original steps in the row.
  const recorded = player === record ? changes : record.entries.flatMap(e => e.entry === "change" ? [e.change] : []);
  const gaps = player.entries.flatMap((e) => (e.entry === "gap" ? [e] : []));
  const spans = sessionSpans(sessions, changes);
  const histories = historiesOf(changes, player.paragraphHistory);
  const texts = importDisplay(player, changes, changeTexts(histories));
  const paragraphs = newParagraphs(changes, texts, player);
  const kinds = lookKinds(changes, texts, paragraphs);
  const places = placesOf(replayBlocks(player.documentAt(player.total)) ?? []);
  // A break ends a row, so it always stands between the changes it parts.
  const breaks = new Map(gaps.map((g) => [g.beforeIndex - 1, true]));
  // One recovery event can replace a document in several steps. A selection must not carry its report into the next event.
  const reports = new Map<number, number>();
  for (let i = 0; i < changes.length; i++) {
    const start = changes[i]!;
    if (!start.stepsNotReceived) continue;
    let last = start.index;
    if (start.sequence !== undefined && Number.isSafeInteger(start.sequence) && start.sequence > 0) {
      while (i + 1 < changes.length && !breaks.has(last)) {
        const next = changes[i + 1]!;
        if (next.index !== last + 1 || next.stepsNotReceived || next.segment !== start.segment || next.sequence !== start.sequence) break;
        last = next.index;
        i++;
      }
    }
    reports.set(start.index, last);
    breaks.set(start.index - 1, true);
    breaks.set(last, true);
  }
  const dates = new Map(spans.map((s) => [s.number, sessionDate(s.startedAt)]));

  const days: (StoryDay & { from: number; to: number })[] = [];
  let next = 0;
  const gapRows = (before: number): StoryRow[] => {
    const rows: StoryRow[] = [];
    for (; next < gaps.length && gaps[next]!.beforeIndex <= before; next++) {
      const { gap, beforeIndex } = gaps[next]!;
      const { text, note } = gapWords(gap, beforeIndex);
      rows.push({ row: "gap", id: `g${next}`, text, note });
    }
    return rows;
  };
  let report: { last: number; rows: string[] } | undefined;
  for (const g of groupChanges(changes, withCells(histories, texts), spans, paragraphs, breaks)) {
    const date = g.session === null ? null : dates.get(g.session) ?? null;
    let day = days.at(-1);
    if (day === undefined || day.date !== date) days.push(day = { date, changes: 0, kinds: [], rows: [], from: g.first, to: g.last });
    day.to = g.last;
    const id = `c${g.first}`;
    day.rows.push(...gapRows(g.first));
    const last = reports.get(g.first);
    if (last !== undefined) {
      report = { last, rows: [] };
      day.rows.push({
        row: "gap", id: `d${g.first}`, declaredFor: report.rows,
        text: fill(messagesHr.replay.stepsNotReceivedText, { n: g.first }),
        note: `${reportedNote(changes.find((c) => c.index === g.first)?.interruption)} ${eventMessages.level("declared")}`,
      });
    }
    if (report && g.first <= report.last) report.rows.push(id);
    const span = { first: stepOf(g.first), last: g.last === player.total ? record.total : stepOf(g.last + 1) - 1 };
    day.rows.push({
      row: "change", id, first: g.first, last: g.last, kind: kinds.get(g.first) ?? "format", annotation: g.annotation ?? null,
      evidence: rowEvidence(recorded, span),
      ...unsharedLevels(recorded, span),
      place: g.blockId === null ? null : places.get(g.blockId) ?? null,
      removed: brief(g.removed, STORY_TEXT), inserted: brief(g.inserted, STORY_TEXT),
    });
  }
  const rest = gapRows(Number.POSITIVE_INFINITY);
  if (rest.length > 0) {
    if (days.length === 0) days.push({ date: null, changes: 0, kinds: [], rows: [], from: 1, to: 0 });
    days.at(-1)!.rows.push(...rest);
  }
  // Group headings name session starts. The last row may end on a different day.
  const overnight = new Set(spans.flatMap(s =>
    sessionDate(s.startedAt) === sessionDate(s.endedAt) ? [] : [sessionDate(s.startedAt)]));
  return days.map(({ from, to, date, rows }) => ({
    date, rows, changes: to - from + 1, kinds: kindCounts(kinds, { first: from, last: to }),
    ...(date && overnight.has(date) && { overnight: true as const }),
  }));
}
