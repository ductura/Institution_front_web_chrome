import { useMemo } from "react";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { changeSourceLabel } from "@/components/replay/replay-view";
import { changedCharacters, placesOf, sourceUses, type FinishedWork } from "./event-facts";
import { openFactsOf, OpenReading } from "../../shared/open-reading/OpenReading";
import { eventMessages as em } from "./event.messages.hr";
import { recordGaps } from "./moment-window";
import type { Histories } from "./video";
import css from "./EventFacts.module.css";

const shown = 5;

type Props = {
  change: ReplayPlayerChange;
  edits: readonly { removed: string; inserted: string }[];
  histories: Histories;
  onPick: (step: number) => void;
  session: string | null;
  what: string;
  work: FinishedWork;
};

/** R-79: one change in five questions, and the way each source runs through paragraphs into the finished work. */
export function EventFacts({ change, edits, histories, onPick, session, what, work }: Props) {
  const places = useMemo(() => placesOf(work.nodes), [work]);
  const uses = useMemo(() => sourceUses(work, histories), [work, histories]);
  const { added, removed } = changedCharacters(edits);
  const ids = [...new Set(change.blockIds)];
  const kept = ids.flatMap((id) => places.get(id) ?? []).sort((a, b) => a.ordinal - b.ordinal);
  const gone = ids.length - kept.length;
  const cited = uses.filter((use) => use.paragraphs.some((p) => ids.includes(p.id)));
  const facts = useMemo(() => openFactsOf(change, recordGaps(histories).includes(change.index - 1)), [change, histories]);
  return <>
    <details className={css.facts}>
      <summary>{em.title}</summary>
      <dl>
        <div><dt>{em.what}</dt><dd>{what}. {em.characters(added, removed)}</dd></div>
        <div><dt>{em.when}</dt><dd>{em.moment(session, change.index)}</dd></div>
        <div><dt>{em.where}</dt><dd>
          {kept.slice(0, shown).map((place) => <p key={place.ordinal}>{em.place(place)}</p>)}
          {kept.length > shown && <p>{em.more(kept.length - shown)}</p>}
          {gone > 0 && <p>{ids.length === 1 ? em.gone : em.goneMany(gone)}</p>}
          {!ids.length && <p>{em.noPlace}</p>}
        </dd></div>
        <div><dt>{em.why}</dt><dd>{em.noReason}</dd></div>
        <div><dt>{em.how}</dt><dd>{em.sentence(changeSourceLabel(change))}</dd></div>
        {cited.length > 0 && <div><dt>{em.cited}</dt><dd>
          {cited.map((use) => <p key={use.sourceId}>{use.label}</p>)}
          <p>{em.citedNote}</p>
        </dd></div>}
      </dl>
    </details>
    <OpenReading facts={facts} className={css.facts} />
    <details className={css.facts}>
      <summary>{em.sourcesTitle}</summary>
      <p>{uses.length ? em.sourcesLead : em.sourcesNone} {em.sourcesLimit}</p>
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
