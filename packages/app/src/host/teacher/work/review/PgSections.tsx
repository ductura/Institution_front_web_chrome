"use client";

import { Button, Card, LinkArrow, type DataTableColumn } from "@ductura/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { createPortal } from "react-dom";
import MiniSessions from "../../n06/MiniSessions";
import { agreesWith, charactersGenitive } from "../../n10/model";
import TaskLine from "../../work-overview/TaskLine";
import { sessionRows } from "../../n06/timeline-model";

import type { ListOutcome } from "../../../../../../../src/client/comments";
import type { DisputeListOutcome } from "../../../../../../../src/client/event-disputes";
import type { TabId } from "../../../shared/work-review/tabs";
import { replayLink } from "../../../shared/replay-entry/entry";
import type { DraftsRead } from "../../comment-bank/model";
import type { OriginRead } from "../../../shared/provenance/origin";
import { useRegion } from "../../../settings/region/use-region";
import { givenRows, hasUnknown, seenComments, seenText, compositionRows, importantPlaces, noteRows, type CompositionRow, type GivenRow, type NoteRow, type Place } from "./pg-model";
import type { Stamp } from "../../../settings/region/region";
import { pgMessages as t } from "./pg-messages.hr";
import type { ReviewReads } from "./read";
import type { InterviewStatus, ReviewExtras, SeenRead } from "./extras";
import { CardTable } from "./CardTable";
import stack from "../card-stack.module.css";

/** Reads once per key; a retry reads again. A read that throws is an error, never a blank. */
function useRead<T>(read: () => Promise<T>, key: string, failed: T): [T | null, () => void] {
  const [value, setValue] = useState<T | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setValue(null);
    void read().then((next) => { if (live) setValue(next); }, () => { if (live) setValue(failed); });
    return () => { live = false; };
    // `read` is rebuilt on every render; the key names what it reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  return [value, () => setAttempt((n) => n + 1)];
}

const Retry = ({ onRetry }: { onRetry: () => void }) => <Button tone="secondary" size="small" onClick={onRetry}>{t.retry}</Button>;

// ---- PG-3 ----

const COMPOSITION_COLUMNS: readonly DataTableColumn<CompositionRow>[] = [
  { id: "kind", header: t.colKind, cell: (row) => row.label },
  { id: "share", header: t.colShare, cell: (row) => row.share },
  { id: "means", header: t.colMeans, cell: (row) => row.means },
  { id: "notMeans", header: t.colNotMeans, cell: (row) => row.notMeans },
];

export function CompositionView({ read, onRetry }: { read: OriginRead | null; onRetry: () => void }) {
  let body: ReactNode;
  if (read === null) body = <p className="meta" role="status">{t.compositionLoading}</p>;
  else if (read.kind === "empty") body = <p className="note">{t.compositionEmpty}</p>;
  else if (read.kind === "notFound") body = <p className="note">{t.compositionNotGiven}</p>;
  else if (read.kind === "signedOut") body = null;
  else if (read.kind === "unavailable") body = <><p className="note" role="alert">{t.compositionUnavailable}</p><Retry onRetry={onRetry} /></>;
  else body = (
    <>
      <CardTable caption={t.compositionCaption} columns={COMPOSITION_COLUMNS} rows={compositionRows(read.composition)} rowKey={(row) => row.kind} empty={t.compositionEmpty} />
      {hasUnknown(read.composition) && <p className="note" data-unknown-notice>{t.unknownNotice}</p>}
    </>
  );
  return (
    <div data-nf5="PG-3" data-state={read === null ? "loading" : read.kind}>
      <Card level={2} title={t.compositionHeading}>
        <div className={stack.stack}>
          <p className="note">{t.compositionIntro}</p>
          {body}
          <details data-help>
            <summary>{t.helpSummary}</summary>
            {t.helpBody.map((line) => <p key={line}>{line}</p>)}
          </details>
        </div>
      </Card>
    </div>
  );
}

export function Composition({ documentId, extras }: { documentId: string; extras: ReviewExtras }) {
  const [read, retry] = useRead(() => extras.composition(documentId), `composition:${documentId}`, { kind: "unavailable" });
  return <CompositionView read={read} onRetry={retry} />;
}

// ---- PG-7 ----

const NOTE_COLUMNS: readonly DataTableColumn<NoteRow>[] = [
  { id: "event", header: t.colEvent, cell: (row) => row.event },
  { id: "head", header: t.colWritten, cell: (row) => row.head },
  { id: "text", header: t.colWhat, cell: (row) => row.text },
];

function Interview({ documentId, read }: { documentId: string; read: NonNullable<ReviewExtras["interview"]> }) {
  const [status, retry] = useRead<InterviewStatus>(() => read(documentId), documentId, "unavailable");
  if (status === null) return <p role="status">{t.interviewLoading}</p>;
  if (status === "unavailable") return <><p role="status">{t.interviewUnknown}</p><Retry onRetry={retry} /></>;
  const message = status === "held" ? t.interviewHeld : status === "invited" ? t.interviewInvited : t.interviewNoRecord;
  return <p className="note">{message} {t.interviewScope}</p>;
}

export function NotesView({ read, onRetry, interview, revision }: { revision?: number; read: DisputeListOutcome | null; onRetry: () => void; interview?: ReactNode }) {
  const region = useRegion("hr");
  let body: ReactNode;
  if (read === null) body = <p className="meta" role="status">{t.notesLoading}</p>;
  else if (read.kind === "forbidden") body = <p className="note">{t.notesForbidden}</p>;
  else if (read.kind === "signedOut") body = null;
  else if (read.kind === "unavailable") body = <><p className="note" role="alert">{t.notesUnavailable}</p><Retry onRetry={onRetry} /></>;
  else if (read.kind !== "ok") body = null;
  else if (read.disputes.length === 0) body = <p className="note">{t.notesNone}</p>;
  else body = (
    <>
      <p>{t.notesCount(read.disputes.length)}</p>
      {read.disputes.some((d) => d.kind === "dispute") && interview}
      <CardTable caption={t.notesCaption} columns={NOTE_COLUMNS} rows={noteRows(read.disputes, region, revision)} rowKey={(row) => row.key} empty={t.notesNone} />
    </>
  );
  return (
    <div data-nf5="PG-7" data-state={read === null ? "loading" : read.kind}>
      <Card level={2} title={t.notesHeading}>
        <div className={stack.stack}>
          <p className="note">{t.notesIntro}</p>
          {body}
          <p className="meta">{t.eventNote}</p>
          <p className="meta">{t.notesFindingWhere}</p>
        </div>
      </Card>
    </div>
  );
}

type NotesProps = { revision?: number; documentId: string; extras: ReviewExtras; withheld?: boolean };

export function Notes(props: NotesProps) {
  return <DocumentNotes key={props.documentId} {...props} />;
}

function DocumentNotes({ documentId, extras, withheld, revision }: NotesProps) {
  const [read, retry] = useRead(() => extras.disputes(documentId), `notes:${documentId}`, { kind: "unavailable" });
  const interview = !withheld && extras.interview && <Interview documentId={documentId} read={extras.interview} />;
  return <NotesView revision={revision} read={read} onRetry={retry} interview={interview} />;
}

// ---- PG-5 ----

const PLACE_COLUMNS = (jumpHref: string): readonly DataTableColumn<Place>[] => [
  { id: "when", header: t.colWhen, cell: (row) => row.when },
  { id: "what", header: t.colWhat, cell: (row) => row.what },
  { id: "jump", header: t.colJump, cell: (row) => <a href={replayLink(jumpHref, "review", { kind: "place", at: row.at })} data-jump={row.at}>{t.placesJump}<LinkArrow /></a> },
];

/** „Važna mjesta”: no automatic playback, no live region; a place can locate the containing session only. */
export function Places({ documentId, reads, replayHref, timelineSlot, reviewTab }: {
  documentId: string; reads: ReviewReads; replayHref: string; timelineSlot?: HTMLDivElement | null; reviewTab?: TabId;
}) {
  const region = useRegion("hr");
  const [summary, retrySummary] = useRead(() => reads.summary(documentId), `pg5s:${documentId}`, { kind: "unavailable" });
  const [details, retryDetails] = useRead(() => reads.details(documentId), `pg5d:${documentId}`, { kind: "unavailable" });
  const section = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (summary?.kind !== "ok" || details === null || !section.current) return;
    const requested = new URLSearchParams(window.location.search).get("mjesto");
    if (!requested) return;
    const links = Array.from(section.current.querySelectorAll<HTMLAnchorElement>("a[data-jump]"));
    const matching = links.filter((link) => link.dataset.jump === requested);
    if (matching.length === 1) matching[0]?.focus();
  }, [summary, details]);
  let body: ReactNode;
  if (summary === null || details === null) body = <p className="meta" role="status">{t.placesLoading}</p>;
  else if (summary.kind === "notFound") body = <p className="note">{t.placesNotGiven}</p>;
  else if (summary.kind === "signedOut") body = null;
  else if (summary.kind === "unavailable") body = <><p className="note" role="alert">{t.placesError}</p><Retry onRetry={retrySummary} /></>;
  else if (summary.kind === "ok") {
    // Without the details the transfers and imports are unknown: an empty list is never shown as „nema”.
    const detailsOk = details.kind === "ok" && agreesWith(summary.value, details.value);
    const retry = () => {
      if (details.kind === "ok") retrySummary();
      retryDetails();
    };
    const rows = importantPlaces(summary.value, detailsOk ? details.value.details : null, region);
    body = (
      <>
        {!detailsOk && <><p className="note" role="alert" data-details-unavailable>{t.placesDetailsUnavailable}</p><Retry onRetry={retry} /></>}
        {rows.length === 0 ? (detailsOk ? <p className="note">{t.placesNone}</p> : null)
          : <CardTable caption={t.placesCaption} columns={PLACE_COLUMNS(replayHref)} rows={rows} rowKey={(row) => row.key} empty={t.placesNone} />}
      </>
    );
  } else body = null;
  return (
    <div ref={section} data-nf5="PG-5" data-state={summary === null || details === null ? "loading" : summary.kind}>
      {/* All tabs stay mounted. Reuse this read in the review header without fetching a second copy. */}
      {timelineSlot && summary?.kind === "ok" && details !== null && details.kind !== "signedOut" && summary.value.sessions.items.length > 0 &&
        createPortal(<MiniSessions rows={sessionRows(summary.value.sessions.items, summary.value.pastes.listed)}
          replayHref={replayHref} replayOrigin="review" reviewTab={reviewTab} />, timelineSlot)}
      <Card level={2} title={t.placesHeading}>
        <div className={stack.stack}>
          <p className="note">{t.placesIntro}</p>
          {summary?.kind === "ok" && <>
            <TaskLine documentId={documentId} />
            <p className="meta">{t.placesThreshold(charactersGenitive(summary.value.pastes.listedAboveCharacters))}</p>
          </>}
          {body}
          <p className="meta">{t.placesJumpNote}</p>
          <p className="meta">{t.placesKeys}</p>
        </div>
      </Card>
    </div>
  );
}

// ---- PG-9 ----

function givenColumns(seen: ReadonlyMap<string, string> | null, stamp: Stamp): readonly DataTableColumn<GivenRow>[] {
  return [
    { id: "when", header: t.colGivenWhen, cell: (row) => row.when },
    { id: "who", header: t.colGivenWhat, cell: (row) => <><b>{row.who}</b>{": "}{row.what}</> },
    { id: "state", header: t.colGivenState, cell: (row) => {
      const base = row.state === "draft" ? t.givenDraft : row.state === "student" ? t.givenStudentState : t.givenPublished;
      const line = seenText(row, seen, stamp);
      return line === null ? base : <>{base}<br /><span data-seen={line === t.seenNot ? "no" : "yes"}>{line}</span></>;
    } },
  ];
}

export function GivenView({ comments, drafts, seen = null, onRetry }: { comments: ListOutcome | null; drafts: DraftsRead | null; seen?: SeenRead | null; onRetry: () => void }) {
  const region = useRegion("hr");
  const seenMap = seen !== null && seen.kind === "ready" ? seenComments(seen.items) : null;
  let body: ReactNode;
  if (comments === null || drafts === null) body = <p className="meta" role="status">{t.givenLoading}</p>;
  else if (comments.kind === "signedOut" || drafts.kind === "signedOut") body = null;
  else if (comments.kind !== "ok") body = <><p className="note" role="alert">{t.givenUnavailable}</p><Retry onRetry={onRetry} /></>;
  else {
    // A failed draft read leaves the published comments in place and says so.
    const rows = givenRows(comments.threads, drafts.kind === "ready" ? drafts.drafts : [], region);
    body = (
      <>
        {drafts.kind === "unavailable" && <><p className="note" role="alert">{t.givenUnavailable}</p><Retry onRetry={onRetry} /></>}
        {rows.length === 0 ? <p className="note">{t.givenNone}</p>
          : <CardTable caption={t.givenCaption} columns={givenColumns(seenMap, region)} rows={rows} rowKey={(row) => row.key} empty={t.givenNone} />}
      </>
    );
  }
  return (
    <div data-nf5="PG-9" data-state={comments === null ? "loading" : comments.kind}>
      <Card level={2} title={t.givenHeading}>
        <div className={stack.stack}>
          <p className="note">{t.givenIntro}</p>
          {body}
          {seen !== null && (seen.kind === "unavailable" || seen.kind === "notFound") && <p className="note" role="alert" data-seen-state="unavailable">{t.givenSeenUnavailable}</p>}
          <p className="meta">{t.givenSeenScope}</p>
          <p className="meta">{t.givenOther}</p>
        </div>
      </Card>
    </div>
  );
}

export function Given({ documentId, extras }: { documentId: string; extras: ReviewExtras }) {
  const [comments, retryComments] = useRead(() => extras.comments(documentId), `pg9c:${documentId}`, { kind: "unavailable" });
  const [drafts, retryDrafts] = useRead(() => extras.drafts(documentId), `pg9d:${documentId}`, { kind: "unavailable" });
  const [seen, retrySeen] = useRead(() => extras.seen(documentId), `pg9s:${documentId}`, { kind: "unavailable" } as SeenRead);
  return <GivenView comments={comments} drafts={drafts} seen={seen} onRetry={() => { retryComments(); retryDrafts(); retrySeen(); }} />;
}
