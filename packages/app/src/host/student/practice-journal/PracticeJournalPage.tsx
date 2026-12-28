"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, RouteLoading, Select, TextArea, TextField } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { actionsHr } from "../../shared/actions/messages.hr";
import { hostText } from "../../../text";
import { leafDate, weekdayOf } from "../home/format";
import { homeText } from "../home/messages.hr";
import { ICONS, LookPage } from "../look/Look";
import look from "../look/look.module.css";
import study from "../study/study.module.css";
import styles from "./journal.module.css";
import { StudentConfirmation } from "../StudentConfirmation";
import { runningHours } from "./hours";
import { JournalLeaveGuard } from "./JournalLeaveGuard";
import { practiceJournalText as t } from "./messages.hr";
import {
  MAX_TEXT, hoursOf, recordedHours, checkDraft, correctedIds, countText, groupByDate, isSigned, lastEntryDate, placementState, signoffsNewestFirst,
  activePlacements, copiedDraft, yesterdaysEntry, HOUR_STEPS, todayOf, type Draft, type FieldError,
} from "../../shared/practice-journal/model";
import { addEntry, readEntries, readPlacements, type AddOutcome, type NewEntry, type EntriesRead, type Entry, type Placement, type PlacementsRead } from "../../shared/practice-journal/read";

type SessionDraft = Draft & { readonly unconfirmed?: NewEntry | undefined };
type JournalDraft = { initialDate: string; fresh: SessionDraft; correction?: { entry: Entry; draft: SessionDraft } };
function hasChanges({ fresh, correction, initialDate }: JournalDraft): boolean {
  if (fresh.unconfirmed || correction?.draft.unconfirmed) return true;
  if (fresh.text !== "" || fresh.date !== initialDate || hoursOf(fresh.hours) !== 1) return true;
  if (!correction) return false;
  const { entry, draft } = correction;
  return draft.text !== entry.text || draft.date !== entry.date || hoursOf(draft.hours) !== entry.hours;
}

type Api = ReturnType<typeof createApi>;
const defaultCall = (): Api => createApi();

const OUTCOME_TEXT: Readonly<Record<Exclude<AddOutcome["kind"], "saved" | "signedOut">, string>> = {
  notFound: t.notFound, closed: t.closed, conflict: t.conflict, invalid: t.invalid, unknown: t.unknown,
};
const hoursText = (hours: number) => t.hours.replace("{h}", String(hours).replace(".", ","));
const emptyJournal = (date: string): JournalDraft => ({ initialDate: date, fresh: { date, hours: "1", text: "" } });

/**
 * Student: "Dnevnik prakse" (WEB-V19-DNEVNIK-STUDENT, S-nn). The practices of the student, the entries of one
 * by date, a form for a new entry, a correction as a new entry, and "Potpisano do …" with the mentor's comment.
 * Loading, error, empty and "no active practice" are four different states. A note of success follows only
 * the server's answer (B-6). `call` and `now` are for tests.
 */
export default function PracticeJournalPage({ call = defaultCall, now = () => new Date() }: { call?: () => Api; now?: () => Date }) {
  const { base } = useHost();
  const region = useRegion("hr");
  const here = appHref(base, "/student/dnevnik-prakse");
  const today = todayOf(now());
  const [placements, setPlacements] = useState<PlacementsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Session only. Never write private journal text to browser storage.
  const [drafts, setDrafts] = useState<ReadonlyMap<string, JournalDraft>>(new Map());
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void readPlacements(call()).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      setPlacements(result);
      if (result.kind === "ok") {
        setSelected((id) => (id !== null && result.placements.some((p) => p.placementId === id) ? id
          : (activePlacements(result.placements, today)[0] ?? result.placements[0])?.placementId ?? null));
      }
    });
    return () => { live = false; };
    // `call`, `here` and `today` are stable per visit; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const backLink = { href: appHref(base, "/student/moji-zadaci"), label: t.back };

  const unsaved = new Set([...drafts].filter(([, draft]) => hasChanges(draft)).map(([id]) => id));
  const guard = unsaved.size > 0 ? <JournalLeaveGuard /> : null;
  const page = (children: ReactNode) => <LookPage title={t.title} sub={t.lead} back={backLink}>{guard}{children}</LookPage>;
  if (placements === null || placements.kind === "signedOut") return page(<div className={look.state}><ListSkeleton label={t.loading} /></div>);
  if (placements.kind === "unavailable") {
    return page(<div className={look.state}><LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: reload }} /></div>);
  }
  if (placements.placements.length === 0) {
    return page(<div className={look.state}><p><strong>{t.noPlacements.title}</strong></p><p className={look.quiet}>{t.noPlacements.body}</p></div>);
  }
  const list = placements.placements;
  const current = list.find((p) => p.placementId === selected) ?? list[0]!;
  const hasActive = activePlacements(list, today).length > 0;
  const choice = (
    <section className={look.items} aria-label={t.placementsTitle}>
      <h2>{t.placementsTitle}</h2>
      {!hasActive && <p role="status" data-testid="no-active-placement" className={styles.told}>{t.noActive}</p>}
      <ul>
        {list.map((p) => {
          const open = p.placementId === current.placementId;
          return (
            <li key={p.placementId} data-testid="placement" className={`${look.row} ${styles.placement}`} data-open={open || undefined} aria-current={open || undefined}>
              <Notebook />
              <span>
                <strong>{p.organisationName}</strong>
                <span className={study.fine}>{t.period.replace("{from}", region.date(p.startsOn)).replace("{to}", region.date(p.endsOn))}</span>
                <span className={study.fine}>{countText(p.entryCount, t.entryCount)}. {p.signedThrough === null ? `${t.notSigned}.` : t.signedThrough.replace("{date}", region.date(p.signedThrough))}</span>
                {unsaved.has(p.placementId) && <span className={styles.unsaved}>{t.unsaved}</span>}
              </span>
              <span className={look.end}>
                <span>{t.state[placementState(p, today)]}</span>
                {open ? <><span className={look.sr}>{t.currentPlacement}</span><span className={styles.arrow} aria-hidden="true" /></> : (
                  <button type="button" className={`${look.link} ${styles.open}`} disabled={busy} aria-label={`${t.openPlacement}: ${p.organisationName}`} onClick={() => setSelected(p.placementId)}>{t.openPlacement}</button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
  return page(
    <Journal key={current.placementId} choice={choice} placement={current} today={today} call={call} here={here} onChanged={reload}
      busy={busy} setBusy={setBusy} session={drafts.get(current.placementId) ?? emptyJournal(lastEntryDate(current, today))}
      remember={next => setDrafts(previous => {
        const updated = new Map(previous);
        if (next.correction || hasChanges(next)) updated.set(current.placementId, next);
        else updated.delete(current.placementId);
        return updated;
      })} />,
  );
}

/** The closed notebook of one practice. */
const Notebook = () => (
  <svg className={styles.notebook} viewBox="0 0 28 34" aria-hidden="true">
    <rect x="1" width="26" height="34" rx="2.500" /><path d="M6.500 0V34" /><rect x="11" y="7" width="11.500" height="7" rx="1" />
  </svg>
);

function Journal({ choice, placement, today, call, here, onChanged, session, remember, busy, setBusy }: {
  choice: ReactNode; placement: Placement; today: string; call: () => Api; here: string; onChanged: () => void;
  session: JournalDraft; remember: (next: JournalDraft) => void; busy: boolean; setBusy: (busy: boolean) => void;
}) {
  const region = useRegion("hr");
  const [read, setRead] = useState<EntriesRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const draft = session.correction?.draft ?? session.fresh;
  const correcting = session.correction?.entry ?? null;
  const [duplicate, setDuplicate] = useState(false);
  const [confirmCopy, setConfirmCopy] = useState(false);
  const [error, setError] = useState<{ field: string; error: FieldError } | null>(null);
  const [note, setNote] = useState<{ tone: "status" | "alert"; text: string } | null>(null);
  const submitting = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  // Entries are added only while the practice lasts (the message says so); a past one is read-only.
  const open = placementState(placement, today) === "active" && read?.kind === "ok";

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

  // Mobile keyboards resize the visual viewport without always resizing the page.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!open || !viewport) return;
    const reveal = () => {
      const field = document.activeElement;
      if (viewport.scale !== 1 || !(field instanceof HTMLTextAreaElement) || !formRef.current?.contains(field)) return;
      const rect = field.getBoundingClientRect();
      if (rect.height + 60 <= viewport.height && rect.bottom > viewport.offsetTop + viewport.height) {
        field.scrollIntoView?.({ block: "start", inline: "nearest" });
      }
    };
    viewport.addEventListener("resize", reveal);
    return () => viewport.removeEventListener("resize", reveal);
  }, [open]);

  function edit(next: SessionDraft) {
    setError(null);
    setConfirmCopy(false);
    setNote(null);
    remember(correcting ? { ...session, correction: { entry: correcting, draft: next } } : { initialDate: session.initialDate, fresh: next });
  }
  useEffect(() => {
    if (error) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.focus();
  }, [error]);
  const fieldError = (field: string) => (error?.field === field ? t.errors[error.error] : undefined);
  // The answer of the server sits with the form, or with the entries when the form is not offered.
  const noteEl = note === null ? null : note.tone === "alert" ? <p role="alert">{note.text}</p> : <p role="status">{note.text}</p>;

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || submitting.current || confirmCopy || duplicate) return;
    setNote(null);
    // A check reads the original request, even if the current form is incomplete or the journal is full.
    const checked = draft.unconfirmed ? { ok: true as const, value: draft.unconfirmed } : checkDraft(draft, placement, today);
    if (!checked.ok) { setError({ field: checked.field, error: checked.error }); return; }
    setError(null);
    submitting.current = true;
    setBusy(true);
    try {
      await saveOrCheck(checked.value);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function saveOrCheck(value: NewEntry) {
    if (draft.unconfirmed) {
      // A lost response is not a failed write. A retry only reads, even when no match is found.
      const current = await readEntries(call(), placement.placementId);
      if (current.kind === "signedOut") { goToSignIn(here); return; }
      if (current.kind !== "ok") {
        setNote({ tone: "alert", text: current.kind === "notFound" ? t.placementGone : t.checkFailed });
        return;
      }
      setRead(current);
      const { date, hours, text } = value;
      if (current.entries.some(e => e.date === date && e.hours === hours && e.text.normalize("NFC") === text
        && e.correctsEntryId === (value.correctsEntryId ?? null))) {
        if (draft.date === date && hoursOf(draft.hours) === hours && draft.text.normalize("NFC") === text) {
          setDuplicate(true);
        } else {
          // A matching earlier submission must never offer to delete a newer draft.
          edit({ ...draft, unconfirmed: undefined });
          setNote({ tone: "status", text: t.previousMatched });
        }
      } else {
        edit({ ...draft, unconfirmed: undefined });
        setNote({ tone: "status", text: t.notMatched });
      }
      return;
    }
    const sent = correcting ? { ...value, correctsEntryId: correcting.entryId } : value;
    const outcome = await addEntry(call(), placement.placementId, sent);
    if (outcome.kind === "signedOut") { goToSignIn(here); return; }
    if (outcome.kind === "unknown") {
      // Keep the form mounted during an outage and carry the check with this placement's draft.
      edit({ ...draft, unconfirmed: sent });
      setNote({ tone: "alert", text: outcome.why === undefined ? t.unknown : actionsHr.afterUnknown[outcome.why] });
      return;
    }
    if (outcome.kind === "saved") {
      setNote({ tone: "status", text: correcting === null ? t.saved : t.savedCorrection });
      remember(correcting ? { initialDate: session.initialDate, fresh: session.fresh } : emptyJournal(lastEntryDate(placement, today)));
    } else {
      setNote({ tone: "alert", text: OUTCOME_TEXT[outcome.kind] });
    }
    // Refresh on a confirmed change or refusal.
    setAttempt((n) => n + 1);
    onChanged();
  }

  function startCorrection(entry: Entry) {
    setConfirmCopy(false);
    setError(null);
    setNote(null);
    remember({ ...session, correction: { entry, draft: { date: entry.date, hours: String(entry.hours).replace(".", ","), text: entry.text } } });
    formRef.current?.scrollIntoView?.({ block: "center" });
    formRef.current?.querySelector("textarea")?.focus();
  }

  const yesterday = open && read?.kind === "ok" && correcting === null ? yesterdaysEntry(read.entries, placement, today) : null;
  function copyYesterday() {
    if (yesterday === null) return;
    if (!confirmCopy && (draft.text !== "" || draft.hours !== "1" || draft.date !== session.initialDate)) {
      setConfirmCopy(true);
      return;
    }
    edit({ ...copiedDraft(yesterday, placement, today), unconfirmed: draft.unconfirmed });
    setNote({ tone: "status", text: t.copied });
  }

  let body: ReactNode;
  if (read === null || read.kind === "signedOut") body = <RouteLoading label={t.loadingEntries} />;
  else if (read.kind === "notFound") body = <LoadAlert body={t.placementGone} />;
  else if (read.kind === "unavailable") {
    body = <LoadAlert body={t.entriesUnavailable} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />;
  } else {
    const corrected = correctedIds(read.entries);
    const signoffs = signoffsNewestFirst(read.signoffs);
    const sums = runningHours(read.entries);
    body = (
      <>
        <section className={styles.target} id="praksa-zapisi" tabIndex={-1} aria-label={t.entriesTitle}>
          {!open && noteEl}
          {placementState(placement, today) === "ended" && <p role="status" className={study.fine}>{t.endedNote}</p>}
          {read.entries.length === 0 ? <p className={styles.none}>{t.noEntries}</p> : groupByDate(read.entries).map((day) => {
            const noon = `${day.date}T12:00:00Z`;
            return (
              <section key={day.date} className={styles.day} aria-label={region.date(day.date)}>
                <h3>
                  <span className={look.sr}>{region.date(day.date)}</span>
                  <b aria-hidden="true">{leafDate(noon)?.day}.</b>
                  <small aria-hidden="true">{homeText.monthsShort[Number(day.date.slice(5, 7)) - 1]}, {weekdayOf(noon)?.short}</small>
                </h3>
                <ul>
                  {day.entries.map((entry) => {
                    const signed = isSigned(entry, read.signoffs);
                    return (
                      <li key={entry.entryId} data-testid="entry" data-corrected={corrected.has(entry.entryId) || undefined}>
                        <p className={styles.text}>{entry.text}</p>
                        <b className={styles.hours}>{hoursText(entry.hours)}</b>
                        <div className={styles.marks}>
                          <span data-signed={signed || undefined}>{signed ? ICONS.tick : null}{signed ? t.signedMark : t.unsignedMark}</span>
                          {corrected.has(entry.entryId) && <span>{t.corrected}</span>}
                          {entry.correctsEntryId !== null && <span>{t.correction.replace("{date}", region.date(read.entries.find((e) => e.entryId === entry.correctsEntryId)?.date ?? entry.date))}</span>}
                          {open && (
                            <button type="button" className={look.link} disabled={busy || correcting !== null} aria-label={t.correctAria.replace("{date}", region.date(entry.date))} onClick={() => startCorrection(entry)}>{t.correct}</button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <p className={styles.sum}>{t.sum} <b>{hoursText(sums.byDay.get(day.date)!)}</b></p>
              </section>
            );
          })}
        </section>
        <section className={styles.target} id="praksa-potpisi" tabIndex={-1} aria-label={t.signoffsTitle}>
          <h3 className={styles.head}>{t.signoffsTitle}</h3>
          {signoffs.length === 0 ? <p className={styles.none}>{t.noSignoffs}</p> : (
            <ul>
              {signoffs.map((s) => (
                <li key={s.signoffId} data-testid="signoff" className={styles.signoff}>
                  <p className={styles.stamp}>
                    <b>{t.signedThrough.replace("{date}", region.date(s.throughDate))}</b>
                    <span>{`${s.mentor.givenName} ${s.mentor.familyName}`.trim() || t.mentorUnnamed}</span>
                    <time dateTime={s.signedAt}>{region.dateTime(s.signedAt)}</time>
                  </p>
                  <div>
                    {s.comment !== null ? <><p className={study.fine}>{t.signoffComment}</p><p className={styles.comment}>{s.comment}</p></> : null}
                    <p className={study.fine}>{t.signoffCount.replace("{n}", String(s.entryCount))}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </>
    );
  }

  return (
    <>
      {read?.kind === "ok" && <nav aria-label={t.journalNavigation} className={styles.jumps}>
        {open && <a href="#praksa-unos">{correcting ? t.correct : t.formTitle}</a>}
        <a href="#praksa-zapisi">{t.entriesTitle}</a>
        <a href="#praksa-potpisi">{t.signoffsTitle}</a>
      </nav>}
      <div className={look.desk}>
        <div className={styles.left}>
          {choice}
          {open && (
            <section className={styles.target} id="praksa-unos" tabIndex={-1} aria-labelledby="praksa-unos-naslov">
              <h2 id="praksa-unos-naslov" className={styles.head}>{correcting === null ? t.formTitle : t.formTitleCorrection.replace("{date}", region.date(correcting.date))}</h2>
              <form className={`${study.fields} ${styles.form}`} ref={formRef} data-not-kept onSubmit={(event) => void send(event)} noValidate>
                {error?.field === "form" && <p role="alert" tabIndex={-1}>{t.errors[error.error]}</p>}
                <div className={styles.fields}>
                  <TextField label={t.fieldDate} type="date" value={draft.date} busy={busy} min={placement.startsOn} max={lastEntryDate(placement, today)}
                    error={fieldError("date")} onChange={(e) => edit({ ...draft, date: e.target.value })} />
                  <Select label={t.fieldHours} disabled={busy} error={fieldError("hours")} value={draft.hours.replace(",", ".")} options={HOUR_STEPS.map((h) => ({ value: String(h), label: String(h).replace(".", ",") }))}
                    onChange={(e) => edit({ ...draft, hours: e.target.value })} />
                </div>
                {draft.date && <p className={study.fine}>{t.selectedDay}: <b>{hoursText(recordedHours(read.entries, draft.date))}</b></p>}
                <TextArea label={t.fieldText} rows={5} busy={busy} hint={t.fieldTextHint.replace("{count}", String([...draft.text.normalize("NFC")].length)).replace("{max}", String(MAX_TEXT))} value={draft.text} error={fieldError("text")}
                  onChange={(e) => edit({ ...draft, text: e.target.value })} />
                {noteEl ?? (draft.unconfirmed && <p role="status">{t.unknown}</p>)}
                <div className={study.row}>
                  <button type="submit" className={`${look.btn} ${look.main}`} aria-disabled={busy || undefined} aria-busy={busy || undefined}>{draft.unconfirmed ? (busy ? t.checking : t.check) : (busy ? t.saving : t.save)}</button>
                  {yesterday !== null && <button type="button" className={look.btn} disabled={busy} onClick={copyYesterday}>{t.copyYesterday}</button>}
                  {correcting !== null && <button type="button" className={look.btn} disabled={busy} onClick={() => { setError(null); setNote(null); remember({ initialDate: session.initialDate, fresh: session.fresh }); }}>{t.cancelCorrection}</button>}
                </div>
              </form>
              <StudentConfirmation open={duplicate} title={t.matchTitle} onClose={() => setDuplicate(false)}
                actions={<>
                  <Button onClick={() => setDuplicate(false)}>{t.keep}</Button>
                  <Button tone="quiet" onClick={() => {
                    setDuplicate(false);
                    setNote({ tone: "status", text: t.removed });
                    remember(correcting ? { initialDate: session.initialDate, fresh: session.fresh } : emptyJournal(lastEntryDate(placement, today)));
                  }}>{t.removeDraft}</Button>
                </>}>
                <p>{t.matchBody}</p>
              </StudentConfirmation>
              <StudentConfirmation open={confirmCopy} title={t.replaceQuestion} onClose={() => setConfirmCopy(false)}
                actions={<>
                  <Button onClick={() => setConfirmCopy(false)}>{t.keep}</Button>
                  <Button tone="quiet" onClick={copyYesterday}>{t.replace}</Button>
                </>}>
                <p>{t.replaceBody}</p>
              </StudentConfirmation>
            </section>
          )}
        </div>
        <div className={`${study.sheet} ${styles.sheet}`}>
          <header>
            <h2>{placement.organisationName}</h2>
            {read?.kind === "ok" ? <p><b>{hoursText(runningHours(read.entries).total)}</b><span>{t.total}</span></p> : null}
          </header>
          {body}
        </div>
      </div>
    </>
  );
}
