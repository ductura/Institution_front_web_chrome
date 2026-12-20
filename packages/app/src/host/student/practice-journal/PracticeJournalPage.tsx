"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Card, PageFrame, PageState, RouteLoading, Select, Tag, TaskCard, TaskCardList, TextArea, TextField } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { LoadAlert } from "../../states/States";
import { hostText } from "../../../text";
import { practiceJournalText as t } from "./messages.hr";
import {
  checkDraft, correctedIds, countText, groupByDate, isSigned, lastEntryDate, placementState, signedThroughOf, signoffsNewestFirst,
  activePlacements, copiedDraft, yesterdaysEntry, HOUR_STEPS, todayOf, type Draft, type FieldError,
} from "./model";
import { addEntry, readEntries, readPlacements, type AddOutcome, type EntriesRead, type Entry, type Placement, type PlacementsRead } from "./read";

type Api = ReturnType<typeof createApi>;
const defaultCall = (): Api => createApi();

const OUTCOME_TEXT: Readonly<Record<Exclude<AddOutcome["kind"], "saved" | "signedOut">, string>> = {
  notFound: t.notFound, closed: t.closed, conflict: t.conflict, invalid: t.invalid, unknown: t.unknown,
};
const EMPTY_DRAFT = (date: string): Draft => ({ date, hours: "1", text: "" });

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

  if (placements === null || placements.kind === "signedOut") {
    return <PageFrame title={t.title} lede={t.lead} back={backLink}><PageState kind="loading" label={t.loading} /></PageFrame>;
  }
  if (placements.kind === "unavailable") {
    return (
      <PageFrame title={t.title} lede={t.lead} back={backLink}>
        <Card level={2} title={t.title}>
          <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: reload }} />
        </Card>
      </PageFrame>
    );
  }
  if (placements.placements.length === 0) {
    return <PageFrame title={t.title} lede={t.lead} back={backLink}><Card level={2} title={t.noPlacements.title}><p>{t.noPlacements.body}</p></Card></PageFrame>;
  }
  const list = placements.placements;
  const current = list.find((p) => p.placementId === selected) ?? list[0]!;
  const hasActive = activePlacements(list, today).length > 0;
  return (
    <PageFrame title={t.title} lede={t.lead} back={backLink}>
      <Card level={2} title={t.placementsTitle}>
        {!hasActive && <p role="status" data-testid="no-active-placement">{t.noActive}</p>}
        <TaskCardList>
          {list.map((p) => (
            <TaskCard key={p.placementId} as="li" marks={{ "data-testid": "placement" }} title={p.organisationName}
              meta={(
                <>
                  <Tag tone={placementState(p, today) === "active" ? "accent" : "neutral"}>{t.state[placementState(p, today)]}</Tag>{" "}
                  <Tag>{countText(p.entryCount, t.entryCount)}</Tag>{" "}
                  <Tag tone={p.signedThrough === null ? "neutral" : "accent"}>
                    {p.signedThrough === null ? t.notSigned : t.signedThrough.replace("{date}", region.date(p.signedThrough))}
                  </Tag>{" "}
                  <span>{t.period.replace("{from}", region.date(p.startsOn)).replace("{to}", region.date(p.endsOn))}</span>
                </>
              )}
              action={p.placementId === current.placementId ? <span>{t.currentPlacement}</span> : (
                <Button tone="quiet" aria-label={`${t.openPlacement}: ${p.organisationName}`} onClick={() => setSelected(p.placementId)}>{t.openPlacement}</Button>
              )} />
          ))}
        </TaskCardList>
      </Card>
      <Journal key={current.placementId} placement={current} today={today} call={call} here={here} onChanged={reload} />
    </PageFrame>
  );
}

function Journal({ placement, today, call, here, onChanged }: { placement: Placement; today: string; call: () => Api; here: string; onChanged: () => void }) {
  const region = useRegion("hr");
  const [read, setRead] = useState<EntriesRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT(lastEntryDate(placement, today)));
  const [correcting, setCorrecting] = useState<Entry | null>(null);
  const [error, setError] = useState<{ field: string; error: FieldError } | null>(null);
  const [note, setNote] = useState<{ tone: "status" | "alert"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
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

  const fieldError = (field: string) => (error?.field === field ? t.errors[error.error] : undefined);
  // The answer of the server sits inside a card (the form's, or the entries' when the form is not offered).
  const noteEl = note === null ? null : note.tone === "alert" ? <p role="alert">{note.text}</p> : <p role="status">{note.text}</p>;

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setNote(null);
    const checked = checkDraft(draft, placement, today);
    if (!checked.ok) { setError({ field: checked.field, error: checked.error }); return; }
    setError(null);
    setBusy(true);
    const outcome = await addEntry(call(), placement.placementId, { ...checked.value, ...(correcting === null ? {} : { correctsEntryId: correcting.entryId }) });
    setBusy(false);
    if (outcome.kind === "signedOut") { goToSignIn(here); return; }
    if (outcome.kind === "saved") {
      setNote({ tone: "status", text: correcting === null ? t.saved : t.savedCorrection });
      setDraft(EMPTY_DRAFT(lastEntryDate(placement, today)));
      setCorrecting(null);
    } else {
      setNote({ tone: "alert", text: OUTCOME_TEXT[outcome.kind] });
    }
    // The server may know something the page did not (a conflict, a lost answer): read again either way.
    setAttempt((n) => n + 1);
    onChanged();
  }

  function startCorrection(entry: Entry) {
    setCorrecting(entry);
    setError(null);
    setNote(null);
    setDraft({ date: entry.date, hours: String(entry.hours).replace(".", ","), text: entry.text });
    formRef.current?.scrollIntoView?.({ block: "center" });
    formRef.current?.querySelector("textarea")?.focus();
  }

  const yesterday = open && read?.kind === "ok" && correcting === null ? yesterdaysEntry(read.entries, placement, today) : null;
  function copyYesterday() {
    if (yesterday === null) return;
    setError(null);
    setDraft(copiedDraft(yesterday, placement, today));
    setNote({ tone: "status", text: t.copied });
  }

  let body;
  if (read === null || read.kind === "signedOut") body = <RouteLoading label={t.loadingEntries} />;
  else if (read.kind === "notFound") body = <Card level={2} title={t.entriesTitle}><LoadAlert body={t.placementGone} /></Card>;
  else if (read.kind === "unavailable") {
    body = (
      <Card level={2} title={t.entriesTitle}>
        <LoadAlert body={t.entriesUnavailable} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />
      </Card>
    );
  } else {
    const corrected = correctedIds(read.entries);
    const signoffs = signoffsNewestFirst(read.signoffs);
    const through = signedThroughOf(read.signoffs);
    body = (
      <>
        <Card level={2} title={t.entriesTitle}>
          {!open && noteEl}
          {read.kind === "ok" && placementState(placement, today) === "ended" && <p role="status">{t.endedNote}</p>}
          {read.entries.length === 0 ? <p>{t.noEntries}</p> : groupByDate(read.entries).map((day) => (
            <section key={day.date} aria-label={region.date(day.date)}>
              <h3>{region.date(day.date)}</h3>
              <TaskCardList>
                {day.entries.map((entry) => (
                  <TaskCard key={entry.entryId} as="li" marks={{ "data-testid": "entry" }}
                    title={t.hours.replace("{h}", String(entry.hours).replace(".", ","))}
                    meta={(
                      <>
                        <Tag tone={isSigned(entry, read.signoffs) ? "accent" : "neutral"}>{isSigned(entry, read.signoffs) ? t.signedMark : t.unsignedMark}</Tag>{" "}
                        {corrected.has(entry.entryId) && <Tag tone="warn">{t.corrected}</Tag>}
                        {entry.correctsEntryId !== null && (
                          <>{" "}<em>{t.correction.replace("{date}", region.date(read.entries.find((e) => e.entryId === entry.correctsEntryId)?.date ?? entry.date))}</em></>
                        )}
                      </>
                    )}
                    action={open ? (
                      <Button tone="quiet" disabled={busy} aria-label={t.correctAria.replace("{date}", region.date(entry.date))} onClick={() => startCorrection(entry)}>{t.correct}</Button>
                    ) : undefined}
                    foot={<p>{entry.text}</p>} />
                ))}
              </TaskCardList>
            </section>
          ))}
          {through !== null && <p>{t.signedThrough.replace("{date}", region.date(through))}</p>}
        </Card>
        <Card level={2} title={t.signoffsTitle}>
          {signoffs.length === 0 ? <p>{t.noSignoffs}</p> : (
            <TaskCardList>
              {signoffs.map((s) => (
                <TaskCard key={s.signoffId} as="li" marks={{ "data-testid": "signoff" }}
                  title={t.signoffLine
                    .replace("{mentor}", `${s.mentor.givenName} ${s.mentor.familyName}`.trim() || t.mentorUnnamed)
                    .replace("{date}", region.date(s.throughDate)).replace("{signedAt}", region.dateTime(s.signedAt))}
                  meta={t.signoffCount.replace("{n}", String(s.entryCount))}
                  foot={s.comment !== null ? <p>{t.signoffComment.replace("{comment}", s.comment)}</p> : undefined} />
              ))}
            </TaskCardList>
          )}
        </Card>
      </>
    );
  }

  return (
    <>
      {open && (
        <Card level={2} title={correcting === null ? t.formTitle : t.formTitleCorrection.replace("{date}", region.date(correcting.date))}>
          {noteEl}
          <form ref={formRef} onSubmit={(event) => void send(event)} noValidate>
            {error?.field === "form" && <p role="alert">{t.errors[error.error]}</p>}
            <TextField label={t.fieldDate} type="date" value={draft.date} busy={busy} min={placement.startsOn} max={lastEntryDate(placement, today)}
              error={fieldError("date")} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            <Select label={t.fieldHours} disabled={busy} error={fieldError("hours")} value={draft.hours.replace(",", ".")} options={HOUR_STEPS.map((h) => ({ value: String(h), label: String(h).replace(".", ",") }))}
              onChange={(e) => setDraft({ ...draft, hours: e.target.value })} />
            <TextArea label={t.fieldText} busy={busy} hint={t.fieldTextHint} value={draft.text} error={fieldError("text")}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
            <p>
              <Button type="submit" busy={busy}>{busy ? t.saving : t.save}</Button>{" "}
              {yesterday !== null && <Button tone="quiet" disabled={busy} onClick={copyYesterday}>{t.copyYesterday}</Button>}{" "}
              {correcting !== null && <Button tone="quiet" disabled={busy} onClick={() => { setCorrecting(null); setDraft(EMPTY_DRAFT(lastEntryDate(placement, today))); }}>{t.cancelCorrection}</Button>}
            </p>
          </form>
        </Card>
      )}
      {body}
    </>
  );
}
