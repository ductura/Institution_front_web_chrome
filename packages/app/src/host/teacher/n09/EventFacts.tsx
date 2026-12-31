import { editText } from "@/client/replay-record/replay-footnotes";
import { useMemo } from "react";
import { openFactOf, OpenReading } from "../../shared/open-reading/OpenReading";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { annotationLabel, sourceLabel } from "@/components/replay/replay-view";
import { isEvidenceMinuteV2 } from "@/domain/forensics/evidence-segment-v2";
import { formatDateTimeAtOffsetHr, formatDateTimeHr, utcOffsetLabel } from "@/lib/i18n/hr";
import { zagrebOffsetMinutes } from "@/lib/i18n/zagreb";
import { changedCharacters, placesOf, sourceUses, type FinishedWork } from "./event-facts";
import { eventMessages as em } from "./event.messages.hr";
import type { Histories } from "./video";
import css from "./EventFacts.module.css";

const shown = 5;

export function Arrival({ arrival }: { arrival: NonNullable<ReplayPlayerChange["arrival"]> }) {
  const { recorded, received, late, deviceOffset } = arrival;
  // Compare only verified UTC minutes. The discrepancy does not explain the order
  // of events or change the server's separate assessment of late arrival.
  const reversed = isEvidenceMinuteV2(recorded) && isEvidenceMinuteV2(received) && Date.parse(received) < Date.parse(recorded);
  const zone = (iso: string) => Number.isFinite(Date.parse(iso)) ? zagrebOffsetMinutes(iso) : null;
  const recordedZone = zone(recorded), receivedZone = zone(received);
  // R-169: another zone on the device names every clock shown. An offset that was not stated is never guessed.
  const elsewhere = deviceOffset !== undefined && recordedZone !== null && deviceOffset !== recordedZone;
  const labelled = elsewhere || (recordedZone !== null && receivedZone !== null && recordedZone !== receivedZone);
  const at = (iso: string, offset: number | null) => labelled && offset !== null
    ? `${formatDateTimeHr(iso)} (${utcOffsetLabel(offset)})` : formatDateTimeHr(iso);
  const end = elsewhere
    ? em.deviceTime(formatDateTimeAtOffsetHr(recorded, deviceOffset), utcOffsetLabel(deviceOffset), formatDateTimeHr(recorded), utcOffsetLabel(recordedZone))
    : at(recorded, recordedZone);
  return <>{em.arrival(end, at(received, receivedZone), late, reversed)}</>;
}

type Props = {
  change: ReplayPlayerChange;
  edits: readonly Parameters<typeof editText>[0][];
  histories: Histories;
  onPick: (step: number) => void;
  session: string | null;
  what: string;
  work: FinishedWork;
};

/** R-79: one change in five questions, and the way each source runs through paragraphs into the last verified state. */
export function EventFacts({ change, edits: entries, histories, onPick, session, what, work }: Props) {
  const edits = entries.map((entry) => editText(entry));
  const fact = openFactOf(change, edits);
  const { sequence, arrival } = change;
  const places = useMemo(() => placesOf(work.nodes), [work]);
  const uses = useMemo(() => sourceUses(work, histories), [work, histories]);
  const { added, removed } = changedCharacters(edits);
  const origin = annotationLabel(change) ?? (change.source === "editor" ? em.editor : sourceLabel(change.source));
  const ids = [...new Set(change.blockIds)];
  const kept = ids.flatMap((id) => places.get(id) ?? []).sort((a, b) => a.ordinal - b.ordinal);
  // An unreadable snapshot also arrives as an empty list. It cannot establish absence.
  const readable = work.nodes.length > 0;
  const gone = ids.length - kept.length;
  const cited = uses.filter((use) => use.paragraphs.some((p) => ids.includes(p.id)));
  return <>
    <details className={css.facts}>
      <summary>{em.title}</summary>
      <dl>
        <div><dt>{em.what}</dt><dd>{what}. {em.characters(added, removed)}</dd></div>
        <div><dt>{em.when}</dt><dd>
          <p>{em.moment(session, change.index)}</p>
          {sequence !== undefined && <p>{em.firstStep(sequence, change.segment + 1)}</p>}
          <p>{arrival ? <Arrival arrival={arrival} /> : em.noArrival}</p>
        </dd></div>
        <div><dt>{em.where}</dt><dd>
          {kept.slice(0, shown).map((place) => <p key={place.ordinal}>{em.place(place)}</p>)}
          {kept.length > shown && <p>{em.more(kept.length - shown)}</p>}
          {ids.length > 0 && !readable && <p>{em.placeUnavailable}</p>}
          {readable && gone > 0 && <p>{ids.length === 1 ? em.gone : em.goneMany(gone)}</p>}
          {!ids.length && <p>{em.noPlace}</p>}
        </dd></div>
        <div><dt>{em.why}</dt><dd>{em.noReason}</dd></div>
        <div><dt>{em.how}</dt><dd><p>{em.sentence(origin)}</p>{change.evidenceKind && <p>{em.level(change.evidenceKind)}</p>}</dd></div>
        {cited.length > 0 && <div><dt>{em.cited}</dt><dd>
          {cited.map((use) => <p key={use.sourceId}>{use.label}</p>)}
          <p>{em.citedNote}</p>
        </dd></div>}
      </dl>
    </details>
    {fact && <OpenReading key={change.index} fact={fact} className={css.facts} />}
    <details className={css.facts}>
      <summary>{em.sourcesTitle}</summary>
      <p>{!readable ? em.sourcesUnavailable : uses.length ? em.sourcesLead : em.sourcesNone} {em.sourcesLimit}</p>
      {uses.length > 0 && <ul>
        {uses.map((use) => <li key={use.sourceId}>
          <b>{use.label}</b>
          <span>{use.paragraphs.map(({ id, ordinal, last }) => last === null
            ? <span key={id}>{em.paragraph(ordinal)}</span>
            : <button key={id} type="button" aria-label={`${em.paragraph(ordinal)}, ${use.label}`} onClick={() => onPick(last)}>{em.paragraph(ordinal)}</button>)}</span>
        </li>)}
      </ul>}
    </details>
  </>;
}
