"use client";

// "Prati promjene" (REP-5): opened by a click or Enter on a paragraph of the sheet, in the rows of the prototype's dialogs.
// Replays only that paragraph, lists its changes (a click jumps to one) and goes back to the whole work. Only what the record
// holds is shown: no time, no invented names. The words are whole (Daniel, 22 Dec 2026).
import { nodeText } from "@/components/replay/replay-view";
import { useState, type ComponentProps, type ReactNode } from "react";

import { AiTransfers, type AiTransfersView } from "./AiTransfers";
import { canHunt, type ReportedEvent } from "./narrowing";
import { FindMoment } from "./FindMoment";
import { huntMessages } from "./hunt.messages.hr";
import trailStyles from "./SentenceTrail.module.css";
import { ParagraphMoments } from "./ParagraphMoments";
import { SentenceTrail } from "./SentenceTrail";
import { displayMessages as d } from "./display.messages.hr";
import { kindClass, kindTitle, type LookKind } from "./kinds";
import { KindIcon } from "./KindIcon";
import { brief } from "./panel-model";
import { useThreads } from "./made/SessionContext";
import { findFootnote, openFootnote } from "./open-footnote";
import { paragraphComments, paragraphLinks, type LinkSnapshot } from "./paragraph-links";
import { linkMessages as m } from "./paragraph-links.messages.hr";
import { ReplayDialog } from "./ReplayDialog";

export type ParagraphChange = { index: number; kind: LookKind; removed: string; inserted: string; annotation?: string | null; level?: string | null };

/** `at` is the shown change whose state the links and the comments speak of. */
type Links = LinkSnapshot & { at: number; onOpen: (id: string) => void };

/** R-10. `later`: the paragraph's first change after the shown version, null for none, undefined where a gap hides it. */
function ParagraphLinks({ snapshot, later, onJump, onLeave }: { snapshot: Links; later: number | null | undefined; onJump: (index: number) => void; onLeave: () => void }) {
  const links = paragraphLinks(snapshot);
  const threads = useThreads();
  const all = threads instanceof Map ? [...threads.values()].flat() : [];
  const comments = links && snapshot.revision != null ? paragraphComments(links.node, snapshot.revision, all) : [];
  const [source, setSource] = useState<string | null>(null);
  const [opened, setOpened] = useState<number | null>(null);
  // A footnote the sheet does not show leads nowhere and stays plain text.
  const footnote = (n: number) => () => {
    const target = findFootnote(snapshot.id, n);
    if (!target) return;
    onLeave();
    requestAnimationFrame(() => openFootnote(target));
  };
  const direction = (title: string, places: NonNullable<typeof links>["incoming"]) => places.length > 0 && <>
    <h4 className="pod">{title}</h4>
    <ul className="popis">
      {places.map(({ node, position }) => <li key={node.id}>
        <button type="button" className="red" onClick={() => snapshot.onOpen(node.id)}>
          <span className="ik"><KindIcon name="link" /></span>
          <b>{m.position(position)}</b><small className="izvod">{brief(nodeText(node), 64)}</small>
        </button>
      </li>)}
    </ul>
  </>;
  return <>
    <h3 className="pod">{m.title}</h3>
    {!links ? <p className="nema">{m.unavailable}</p> : <>
      <p className="nema">{m.position(links.position)}. {m.scope}</p>
      {snapshot.revision == null ? <p className="nema">{m.unconfirmed}</p> : <>
        <p className="nema">{m.revision(snapshot.revision)}</p>
        {!(threads instanceof Map) && <p className="nema" role="status">{threads === "loading" ? m.loading : m.unavailableComments}</p>}
      </>}
      {links.broken > 0 && <p className="nema">{m.broken(links.broken)}</p>}
      {links.unknown > 0 && <p className="nema">{m.unknown(links.unknown)}</p>}
      {links.sameBlock && <p className="nema">{m.sameBlock}</p>}
      {!links.citations.length && !links.notes.length && !comments.length && !links.sameBlock && !links.broken && !links.unknown && !links.incoming.length && !links.outgoing.length && <p className="nema">{m.none}</p>}
      {links.citations.length + links.missing > 0 && <>
        <h4 className="pod">{m.citations}</h4>
        <ul className="popis" data-citations="">
          {links.citations.map(({ sourceId, label, title }, i) => <li key={i}>
            {links.literature.some(entry => entry.sourceId === sourceId)
              ? <button type="button" className="red" aria-controls="rp-literature" onClick={() => {
                setSource(sourceId);
                requestAnimationFrame(() => document.getElementById(`rp-source-${sourceId}`)?.focus());
              }}><span className="ik"><KindIcon name="link" /></span><b>{label}</b><small className="izvod">{title}</small></button>
              : <p className="nema">{label} {title}</p>}
          </li>)}
          {Array.from({ length: links.missing }, (_, i) => <li key={`missing-${i}`}>
            <p className="nema" data-broken="">{snapshot.complete ? m.missingSource : m.unconfirmedSource}</p>
          </li>)}
        </ul>
        {links.literature.length > 0 && <div id="rp-literature">
          <h4 className="pod">{m.literature}</h4>
          <ul className="popis">
            {links.literature.map(entry => <li key={entry.sourceId} id={`rp-source-${entry.sourceId}`} tabIndex={-1}
              aria-current={source === entry.sourceId ? "true" : undefined}>
              <p className="nema">{source === entry.sourceId ? <b>{entry.text}</b> : entry.text}</p>
            </li>)}
          </ul>
        </div>}
      </>}
      {links.notes.length > 0 && <>
        <h4 className="pod">{m.notes}</h4>
        <ul className="popis" data-notes-links="">
          {links.notes.map((note, i) => <li key={i}>
            <button type="button" className="red" onClick={footnote(i)}><span className="ik"><KindIcon name="link" /></span><b>{note}</b></button>
          </li>)}
        </ul>
      </>}
      {comments.length > 0 && <>
        <h4 className="pod">{m.comments}</h4>
        <ul className="popis" data-comments="">
          {comments.map(number => <li key={number}>
            <button type="button" className="red" aria-expanded={opened === number} onClick={() => setOpened(opened === number ? null : number)}>
              <span className="ik"><KindIcon name="link" /></span><b>{m.comment(number)}</b>
            </button>
            {opened === number && all.find(thread => thread.number === number)?.comments.map(comment => <p key={comment.id} className="nema">
              <b>{comment.role === "teacher" ? m.teacher : m.student}</b>{": "}{comment.body ?? m.deleted}
            </p>)}
          </li>)}
        </ul>
        {later === null && <p className="nema">{m.noLater}</p>}
        {later != null && <ul className="popis" data-later="">
          <li><button type="button" className="red" onClick={() => onJump(later)}><span className="ik"><KindIcon name="replace" /></span><b>{m.later(later)}</b></button></li>
        </ul>}
      </>}
      {direction(m.outgoing, links.outgoing)}
      {direction(m.incoming, links.incoming)}
    </>}
  </>;
}

export function ParagraphDialog({ ordinal, links, trail, moments, reports = [], transfers, without, changes, isScoped, narrowed, onOnly, onWhole, onJump, onClose, onHunt, huntTotal }: {
  reports?: readonly ReportedEvent[];
  huntTotal?: number;
  onHunt?: () => void;
  links?: Links;
  transfers?: AiTransfersView | undefined;
  /** The insertions that can be left out of the picture of the work (R-43). */
  without?: ReactNode;
  moments?: Omit<ComponentProps<typeof ParagraphMoments>, "onJump"> | undefined;
  trail?: Omit<ComponentProps<typeof SentenceTrail>, "onJump">;
  ordinal: number | null; changes: readonly ParagraphChange[];
  /** This paragraph is the one already replayed alone, so only the way back is offered. */
  isScoped: boolean;
  /** Some paragraph is replayed alone (this one or another): "back to the whole work" is offered. */
  narrowed: boolean;
  onOnly: () => void; onWhole: () => void; onJump: (index: number) => void; onClose: () => void;
}) {
  return (
    <ReplayDialog id="rp-paragraph" title={d.paragraphTitle(ordinal)} onClose={onClose}>
      <ul className="popis">
        {!isScoped && (
          <li><button type="button" className="red" data-act="only" disabled={changes.length === 0} onClick={onOnly}>
            <span className="ik"><KindIcon name="tree" /></span><b>{d.paragraphOnly}</b><small>{d.paragraphOnlyNote}</small>
          </button></li>
        )}
        {narrowed && (
          <li><button type="button" className="red" data-act="whole" onClick={onWhole}>
            <span className="ik"><KindIcon name="work" /></span><b>{d.paragraphWhole}</b><small>{d.paragraphWholeNote}</small>
          </button></li>
        )}
      </ul>
      {trail && <SentenceTrail {...trail} onJump={onJump} />}
      {moments && <ParagraphMoments {...moments} onJump={onJump} />}
      {trail && <FindMoment history={trail.history} reports={reports} at={trail.at} onJump={onJump} />}
      {trail && onHunt && canHunt(trail.history, huntTotal ?? changes.at(-1)?.index ?? trail.at) && (
        <div className={trailStyles.trail} data-hunt-open=""><button type="button" onClick={onHunt}>{huntMessages.open}</button></div>
      )}
      {transfers && transfers.places.length > 0 && <AiTransfers {...transfers} onJump={onJump} />}
      {without}
      {links && <ParagraphLinks snapshot={links} onLeave={onClose} onJump={onJump}
        later={links.complete ? changes.find(c => c.index > links.at)?.index ?? null : undefined} />}
      <h3 className="pod">{d.paragraphChanges}</h3>
      {changes.length === 0 ? <p className="nema">{d.paragraphNone}</p> : (
        <ul className="popis" data-changes="">
          {changes.map((c) => {
            const gone = c.inserted.trim() === "";
            return (
              <li key={c.index}>
                <button type="button" className="red" onClick={() => onJump(c.index)}
                  aria-describedby={c.level ? `rp-paragraph-level-${c.index}` : undefined}>
                  <span className={`ik ${kindClass(c.kind)}`}><KindIcon name={c.kind} /></span>
                  <b className={kindClass(c.kind)}>{c.annotation ?? kindTitle(c.kind)}</b>{" "}<i>{c.index}</i>{" "}
                  <small className={gone ? "izvod van" : "izvod"}>{brief(gone ? c.removed : c.inserted, 64)}</small>
                  {c.level && <small id={`rp-paragraph-level-${c.index}`} aria-hidden="true">{c.level}</small>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </ReplayDialog>
  );
}