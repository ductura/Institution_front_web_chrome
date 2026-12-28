"use client";

import step from "../n04/FirstStep.module.css";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, Card, PageFrame, PageState, RouteLoading, TextArea, TextField } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { readMentoredWorks, type MentoredWork, type MentoredWorksCall } from "../../../../../../src/components/teacher/mentored-works-read";
import { useRegion } from "../../settings/region/use-region";
import { useHost } from "../../context";
import { useTeacherRead } from "../../pages";
import { countText, groupByDate, correctedIds, placementState, signoffsNewestFirst, signedThroughOf, todayOf } from "../../shared/practice-journal/model";
import { DeniedState, LoadAlert } from "../../states/States";
import { mentorJournalText as t } from "./messages.hr";
import { bulkPreview, checkSign, MAX_LISTED_MISSING, missingDays, placementRows, studentIndex, suggestedThrough, waitingFor, type SignError } from "./model";
import styles from "../mentorships/MentorshipsPage.module.css";
import placementStyles from "./PlacementSummary.module.css";
import { OpenPlacementForm } from "./OpenPlacementForm";
import {
  openPlacement, readEntries, readPlacements, signEntries,
  type EntriesRead, type Placement, type PlacementsRead, type SignOutcome,
} from "./read";

type Api = ReturnType<typeof createApi>;
const defaultCall = (): Api => createApi();
const worksCall = (): MentoredWorksCall => createApi();
const HREF = "/nastavnik/radovi-uz-mentora/dnevnik-prakse";

const SIGN_TEXT: Readonly<Record<Exclude<SignOutcome["kind"], "signed" | "signedOut">, string>> = {
  notFound: t.signNotFound, nothingToSign: t.nothingToSign, invalid: t.signInvalid, unknown: t.signUnknown,
};

/**
 * Mentor: "Dnevnik prakse" (WEB-V19-DNEVNIK-MENTOR). The practices of the mentorships the mentor leads, a
 * form to open one, the student's entries of the chosen practice, "Potpiši do datuma" with an optional
 * comment and the history of signatures. It is entered from "Radovi uz mentora" by a link. The list of
 * mentorships and the list of practices are read on their own: a failed read says so and offers a retry, and
 * is never an empty list. `works`, `call` and `now` are for tests.
 */
export default function MentorJournalPage({ works = worksCall, call = defaultCall, now = () => new Date() }:
  { works?: () => MentoredWorksCall; call?: () => Api; now?: () => Date }) {
  const { base } = useHost();
  const [read, retry] = useTeacherRead<readonly MentoredWork[]>(base, async () => {
    const result = await readMentoredWorks(works());
    return result.kind === "ready" ? { kind: "ready", value: result.works } : result;
  });
  if (read?.kind === "notTeacher") {
    return <DeniedState title={t.deniedTitle} backLabel={t.backToOwn} backHref={appHref(base, "/nastavnik/moji-kolegiji")} />;
  }
  const backLink = { href: appHref(base, "/nastavnik/radovi-uz-mentora"), label: t.backToMentorships };
  const frame = (children: ReactNode) => <PageFrame title={t.title} lede={t.summaryLead} back={backLink} align="start"><div className={styles.stack}>{children}</div></PageFrame>;
  if (read === null || read.kind === "signedOut") return frame(<PageState kind="loading" label={t.loading} />);
  if (read.kind === "unavailable") {
    return frame(
      <Card level={2} title={t.title}>
        <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: retry }} />
      </Card>,
    );
  }
  return frame(<Journals works={read.value} call={call} now={now} base={base} />);
}

function Journals({ works, call, now, base }: { works: readonly MentoredWork[]; call: () => Api; now: () => Date; base: string }) {
  const region = useRegion("hr");
  const here = appHref(base, HREF);
  const today = todayOf(now());
  const students = useMemo(() => studentIndex(works), [works]);
  const mentorships = useMemo(() => [...students].map(([mentorshipId, s]) => ({ mentorshipId, name: s.name })), [students]);
  const [placements, setPlacements] = useState<PlacementsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const journal = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void readPlacements(call()).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      setPlacements(result);
      if (result.kind === "ok") {
        const requested = window.location.hash.match(/^#praksa-([a-z0-9-]+)$/i)?.[1];
        setSelected((id) => {
          const target = id ?? requested;
          return target && result.placements.some((p) => p.placementId === target) ? target : null;
        });
      }
    });
    return () => { live = false; };
    // `call` and `here` are stable per visit; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!selected || !journal.current) return;
    journal.current.focus({ preventScroll: true });
    const reduced = document.documentElement.matches('[data-animation="off"],[data-animation="less"],[data-display-motion="reduce"]')
      || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    journal.current.scrollIntoView?.({ block: "start", behavior: reduced ? "instant" : "smooth" });
  }, [selected]);

  const openForm = mentorships.length === 0 ? null : (
    <OpenPlacementForm mentorships={mentorships} onChanged={reload}
      open={async (body) => {
        const outcome = await openPlacement(call(), body);
        if (outcome.kind === "signedOut") goToSignIn(here);
        return outcome;
      }} />
  );

  let list;
  if (placements === null || placements.kind === "signedOut") list = <RouteLoading label={t.loading} />;
  else if (placements.kind === "unavailable") {
    list = (
      <Card level={2} title={t.placementsTitle}>
        <LoadAlert body={t.placementsUnavailable} retry={{ label: t.retry, onRetry: reload }} />
      </Card>
    );
  } else if (mentorships.length === 0 && placements.placements.length === 0) {
    list = (
      <section className={step.start} aria-labelledby="practice-first-mentorship">
        <h2 id="practice-first-mentorship">{t.noMentorships.title}</h2>
        <p>{t.noMentorships.body}</p>
        <a className="btn" href={appHref(base, "/nastavnik/radovi-uz-mentora") + "#zahtjevi"}>{t.requests}</a>
      </section>
    );
  } else {
    const rows = placementRows(placements.placements, students);
    list = (
      <Card level={2} title={t.placementsTitle}>
        {rows.length === 0 ? <p>{t.noPlacements}</p> : (
          <ul className={placementStyles.list}>
            {rows.map(({ placement: p, student }) => (
              <li key={p.placementId} className={placementStyles.placement} data-testid="placement">
                <div>
                  <h3>{student ?? t.unnamedStudent}</h3>
                  <p>{p.organisationName}</p>
                  <p className={placementStyles.period}>{t.period.replace("{from}", region.date(p.startsOn)).replace("{to}", region.date(p.endsOn))}</p>
                </div>
                <div data-appearance-element="placement-summary" className={placementStyles.summary}>
                  <span className={placementStyles.status}>
                    <span>{t.state[placementState(p, today)]}</span>
                    <span className={placementStyles.count}>{countText(p.entryCount, t.entryCount)}</span>
                  </span>
                  <span>{p.signedThrough === null ? t.notSigned : t.signedThrough.replace("{date}", region.date(p.signedThrough))}</span>
                </div>
                {p.placementId === selected ? <span className={styles.current}>{t.current}</span> : (
                  <Button tone="quiet" aria-label={t.openAria.replace("{student}", student ?? t.unnamedStudent).replace("{organisation}", p.organisationName)}
                    onClick={() => setSelected(p.placementId)}>{t.open}</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  }

  const chosen = placements?.kind === "ok" ? placements.placements.find((p) => p.placementId === selected) : undefined;
  return (
    <>
      {list}
      {chosen !== undefined && (
        <div ref={journal} className={styles.journal} tabIndex={-1} role="region" aria-label={t.entriesTitle}>
          <PlacementJournal key={chosen.placementId} placement={chosen} call={call} here={here} onChanged={reload} today={today} />
        </div>
      )}
      {openForm}
    </>
  );
}

function PlacementJournal({ placement, call, here, onChanged, today }: { placement: Placement; call: () => Api; here: string; onChanged: () => void; today: string }) {
  const region = useRegion("hr");
  const [read, setRead] = useState<EntriesRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [through, setThrough] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<{ field: string; error: SignError } | null>(null);
  const [note, setNote] = useState<{ tone: "status" | "alert"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void readEntries(call(), placement.placementId).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      setRead(result);
    });
    return () => { live = false; };
    // `call` and `here` are stable per visit; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, placement.placementId]);

  if (read === null || read.kind === "signedOut") return <RouteLoading label={t.loadingEntries} />;
  if (read.kind === "notFound") return <Card level={2} title={t.entriesTitle}><LoadAlert body={t.placementGone} /></Card>;
  if (read.kind === "unavailable") {
    return (
      <Card level={2} title={t.entriesTitle}>
        <LoadAlert body={t.entriesUnavailable} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />
      </Card>
    );
  }

  const { entries, signoffs } = read;
  const waiting = waitingFor(entries, signoffs);
  const waitingIds = new Set(waiting.map((e) => e.entryId));
  const corrected = correctedIds(entries);
  const hours = entries.reduce((sum, entry) => corrected.has(entry.entryId) ? sum : sum + entry.hours, 0);
  const history = signoffsNewestFirst(signoffs);
  const throughValue = through ?? suggestedThrough(entries, signoffs);
  const preview = bulkPreview(entries, signoffs, throughValue);
  const missing = missingDays(placement, entries, throughValue, today);
  const listed = missing.slice(0, MAX_LISTED_MISSING).map((d) => region.date(d)).join(", ");
  const fieldError = (field: string) => (error?.field === field ? t.signErrors[error.error] : undefined);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setNote(null);
    const checked = checkSign({ throughDate: throughValue, comment }, entries, signoffs);
    if (!checked.ok) { setError({ field: checked.field, error: checked.error }); return; }
    setError(null);
    setBusy(true);
    const outcome = await signEntries(call(), placement.placementId, checked.value);
    setBusy(false);
    if (outcome.kind === "signedOut") { goToSignIn(here); return; }
    if (outcome.kind === "signed") {
      setNote({ tone: "status", text: t.signed.replace("{n}", String(outcome.entryCount)) });
      setThrough(null);
      setComment("");
    } else {
      setNote({ tone: "alert", text: SIGN_TEXT[outcome.kind] });
    }
    // The server may know something the page did not (a new entry, a lost answer): read again either way.
    setAttempt((n) => n + 1);
    onChanged();
  }

  return (
    <>
      <Card level={2} title={t.entriesTitle}>
        {entries.length === 0 ? <p>{t.noEntries}</p> : (
          <>
            <div data-appearance-element="placement-totals" className={placementStyles.totals}>
              <strong>{countText(entries.length, t.entryCount)}, {t.hours.replace("{h}", hours.toLocaleString("hr-HR"))}</strong>
              <span className={styles.current}>{t.pendingSummary.replace("{n}", String(waiting.length))}</span>
            </div>
            {corrected.size > 0 && <p>{t.hoursHint}</p>}
            {groupByDate(entries).map((day, dayIndex) => day.entries.map((entry, index) => (
              <details key={entry.entryId} className={placementStyles.entry}
                open={dayIndex === 0 && index === 0} data-testid="entry">
                <summary>
                  <span>{region.date(day.date)}</span>
                  <strong>{t.hours.replace("{h}", String(entry.hours).replace(".", ","))}</strong>
                  <span className={waitingIds.has(entry.entryId) ? styles.current : undefined}>{waitingIds.has(entry.entryId) ? t.unsignedMark : t.signedMark}</span>
                </summary>
                {corrected.has(entry.entryId) && <p>{t.corrected}</p>}
                {entry.correctsEntryId !== null && <p>{t.correction.replace("{date}", region.date(entries.find((e) => e.entryId === entry.correctsEntryId)?.date ?? entry.date))}</p>}
                <p>{entry.text}</p>
              </details>
            )))}
            {signedThroughOf(signoffs) !== null && <p>{t.signedThrough.replace("{date}", region.date(signedThroughOf(signoffs)!))}</p>}
          </>
        )}
      </Card>
      <Card level={2} title={t.signoffTitle}>
        <p>{t.signatureNote}</p>
        <p>{t.signoffLead}</p>
        {note !== null && (note.tone === "alert" ? <p role="alert">{note.text}</p> : <p role="status">{note.text}</p>)}
        <form onSubmit={(event) => void send(event)} noValidate>
          {error?.field === "form" && <p role="alert">{t.signErrors[error.error]}</p>}
          <TextField label={t.fieldThrough} type="date" busy={busy} value={throughValue} error={fieldError("throughDate")}
            onChange={(e) => setThrough(e.target.value)} />
          {throughValue !== "" && (
            <div data-testid="bulk-confirm">
              <p role="status">{preview.count === 0 ? t.bulkPreviewNone
                : t.bulkPreview.replace("{n}", String(preview.count)).replace("{h}", preview.hours.toLocaleString("hr-HR"))}</p>
              <section aria-label={t.missingTitle} data-testid="missing-days">
                <h3>{t.missingTitle}</h3>
                {missing.length === 0 ? <p>{t.missingNone}</p> : (
                  <p>{t.missingLead.replace("{n}", String(missing.length))} {t.missingList.replace("{days}", listed)}
                    {missing.length > MAX_LISTED_MISSING && ` ${t.missingMore.replace("{n}", String(missing.length - MAX_LISTED_MISSING))}`}</p>
                )}
                <p>{t.missingNote}</p>
              </section>
            </div>
          )}
          <TextArea label={t.fieldComment} hint={t.fieldCommentHint} busy={busy} value={comment} error={fieldError("comment")}
            onChange={(e) => setComment(e.target.value)} />
          <p><Button type="submit" busy={busy}>{busy ? t.signing : t.signSubmit}</Button></p>
        </form>
      </Card>
      <Card level={2} title={t.signoffsTitle}>
        {history.length === 0 ? <p>{t.noSignoffs}</p> : (
          <ul className={placementStyles.list}>
            {history.map((s) => (
              <li key={s.signoffId} data-testid="signoff">
                <strong>{t.signoffLine
                  .replace("{mentor}", `${s.mentor.givenName} ${s.mentor.familyName}`.trim() || t.mentorUnnamed)
                  .replace("{date}", region.date(s.throughDate)).replace("{signedAt}", region.dateTime(s.signedAt))}</strong>
                <p>{t.signoffCount.replace("{n}", String(s.entryCount))}</p>
                {s.comment !== null && <p>{t.signoffComment.replace("{comment}", s.comment)}</p>}
              </li>
            ))}
          </ul>
        )}
        <p>{t.privateNote}</p>
      </Card>
    </>
  );
}
