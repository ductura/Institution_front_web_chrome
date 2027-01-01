import type { ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import { fill, gapWords } from "@/components/replay/replay-view";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { eventMessages } from "./event.messages.hr";
import { madeMessages as m } from "./made/messages.hr";
import type { sourceEvents } from "./made/SourceHistory";
import { reportedNote } from "./reported-note";
import { chronologyMessages as t } from "./story-events.messages.hr";

type Source = ReturnType<typeof sourceEvents>[number];
type Row = { index: number | null; label: string; note?: string | null | undefined; evidence?: string | undefined };

// Both the position and the source number belong to this reading. Only the
// changes in recorded counts are known, not which individual citation moved.
function sourceRow({ index, number, citation, added, evidence }: Source): Row {
  const level = evidence && eventMessages.level(evidence);
  if (!citation) return { index, label: m.sourceAction(number, added, index), evidence: level };
  const count = m.citationCount(citation.beforeCount, citation.afterCount);
  return {
    index, label: m.citationAction(number, index), evidence: level,
    note: !citation.blockId || !citation.paragraphId ? `${count}. ${t.uncertain}` : count,
  };
}

export function storyEvents(entries: readonly ReplayPlayerEntry[], sources: readonly Source[], submitted: ReadonlySet<number>) {
  const byIndex = new Map<number, Source[]>();
  for (const item of sources) {
    const group = byIndex.get(item.index) ?? [];
    group.push(item);
    byIndex.set(item.index, group);
  }
  const rows: Row[] = [];
  for (const entry of entries) {
    if (entry.entry === "gap") {
      const { text, note } = gapWords(entry.gap, entry.beforeIndex);
      rows.push({ index: null, label: text, note });
      continue;
    }
    const { index, stepsNotReceived, interruption } = entry.change;
    if (stepsNotReceived) rows.push({
      index: null, label: fill(messagesHr.replay.stepsNotReceivedText, { n: index }),
      note: reportedNote(interruption), evidence: eventMessages.level("declared"),
    });
    for (const item of byIndex.get(index) ?? []) rows.push(sourceRow(item));
    if (submitted.has(index)) rows.push({ index, label: t.submission(index) });
  }
  return rows;
}
