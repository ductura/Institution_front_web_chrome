import { useMemo, useState } from "react";
import type { ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { replayBlocks, replaySources } from "@/components/replay/replay-view";
import { isEvidenceMinuteV2 } from "@/domain/forensics/evidence-segment-v2";
import { Arrival } from "../EventFacts";
import { eventMessages } from "../event.messages.hr";
import type { SessionSpan } from "../model";
import type { ChapterActions } from "./ChapterGrid";
import { madeMessages as m } from "./messages.hr";
import styles from "./SourceHistory.module.css";
import { evidenceOf, type Evidence } from "../evidence";

type RecordPlayer = Extract<ReplayPlayer, { ok: true }>;
type Citation = NonNullable<ReplayPlayerChange["citationChanges"]>[number];
type Event = { source: string; number: number; index: number; original: number; added: boolean; citation?: Citation; arrival?: ReplayPlayerChange["arrival"]; evidence?: Evidence };

export function sourceEvents(record: RecordPlayer, shownOf: (step: number) => number) {
  const events: Event[] = [];
  const numbers = new Map<string, number>();
  for (const entry of record.entries) {
    if (entry.entry !== "change" || !(entry.change.sourceChanges || entry.change.citationChanges)) continue;
    const { sourceChanges, index: original, arrival } = entry.change;
    const evidence = evidenceOf(entry.change);
    const push = (source: string, added: boolean, citation?: Citation) => {
      const number = numbers.get(source) ?? numbers.size + 1;
      numbers.set(source, number);
      events.push({ source, number, original, index: shownOf(original), added, ...(arrival && { arrival }), ...(citation && { citation }), ...(evidence && { evidence }) });
    };
    for (const source of sourceChanges?.removed ?? []) push(source, false);
    for (const source of sourceChanges?.added ?? []) push(source, true);
    for (const citation of entry.change.citationChanges ?? []) push(citation.sourceId, false, citation);
  }
  return events;
}

export function sessionSources(events: readonly Event[], spans: readonly Pick<SessionSpan, "first" | "last">[]) {
  let pos = 0;
  return spans.map(({ first, last }) => {
    const ids = new Set<string>();
    while (pos < events.length && events[pos]!.index <= last) {
      const e = events[pos++]!;
      if (e.added && e.index >= first) ids.add(e.source);
    }
    return ids;
  });
}

function sourceLabel(record: RecordPlayer, e: Event) {
  const state = (e.citation ? e.citation.afterCount > e.citation.beforeCount : e.added) ? record.documentAt(e.original) : record.documentBefore(e.original);
  let title = "";
  let article = false;
  for (const s of replaySources(state)) {
    if (s && typeof s === "object" && "id" in s && s.id === e.source && "title" in s && typeof s.title === "string") {
      title = s.title;
      article = title.trim() !== "" && "type" in s && s.type === "article";
      break;
    }
  }
  if (!e.citation) return { title, article };
  const { paragraphId, blockId, locator, beforeCount, afterCount } = e.citation;
  const position = blockId && paragraphId ? replayBlocks(state)?.findIndex(block => block.id === blockId) ?? -1 : -1;
  const label = e.citation.via ? m.indirectCitation(e.citation.via, title) : title;
  const { locatorKind, prefix, suffix, suppressAuthor, position: slot, footnote, purpose } = e.citation;
  const place = locator && (locatorKind ? m.citationLocator[locatorKind] + " " + locator : m.citationPage(locator));
  const cited = [[prefix, label].filter(Boolean).join(" "), place].filter(Boolean).join(", ");
  const source = [cited, suffix].filter(Boolean).join(" ");
  const text = [source, purpose && m.citationPurpose[purpose], slot && m.citationPosition(slot), footnote && m.citationFootnote,
    m.citationPlace(position + 1), m.citationCount(beforeCount, afterCount)].filter(Boolean).join(", ");
  return { title: suppressAuthor ? text + ". " + m.citationOmittedAuthor : text, article };
}

export function SourceHistory({ record, events, onOpen }: {
  record: RecordPlayer; events: readonly Event[]; onOpen: ChapterActions["onOpen"];
}) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(30);
  const rows = useMemo(() => open ? events.slice(0, limit).map(e => ({ ...e, ...sourceLabel(record, e) })) : [], [events, record, open, limit]);
  if (!events.length) return null;
  return <details className={styles.history} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{m.sourceHistory}</summary>
    {open && <>
      <p>{m.sourceScope}</p>
      {rows.some(row => row.article) && <p>{m.articleScope}</p>}
      <p>{m.catalogueScope}</p>
      <ol>{rows.map((e, i) => <li key={i}>
        <button type="button" className="btn secondary" onClick={event => onOpen(event.currentTarget, e.index)}>
          {e.citation ? m.citationAction(e.number, e.index) : m.sourceAction(e.number, e.added, e.index)}
        </button>
        <span>
          {e.title}
          <small>{eventMessages.level(e.evidence)}</small>
          <small>{e.arrival && isEvidenceMinuteV2(e.arrival.received) && isEvidenceMinuteV2(e.arrival.recorded)
            ? <Arrival arrival={e.arrival} /> : eventMessages.noArrival}</small>
        </span>
      </li>)}</ol>
      {limit < events.length && <button type="button" className="btn secondary" onClick={() => setLimit(limit + 30)}>{m.more(events.length - limit)}</button>}
    </>}
  </details>;
}
