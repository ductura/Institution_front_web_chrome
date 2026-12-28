"use client";

import { backgroundPoll, stagingHost } from "@/client/staging-poll";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@ductura/ui";
import { StudentConfirmation } from "../StudentConfirmation";

import { browserTransport, createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { LookPage } from "../look/Look";
import look from "../look/look.module.css";
import sheet from "../sheet/sheet.module.css";
import { SnapshotReplay } from "./SnapshotReplay";
import styles from "./AddinWordPage.module.css";
import { addinWordText as t } from "./messages.hr";
import { addinWordPath, charactersOf, groupCode, kindOf, sourceOf, stateLine, timeOf } from "./model";
import { confirmationApi } from "./confirm-link";
import { endLink, newCode, readLink, readRecord, type AddinRecord, type LinkView, type Read, type RecordText } from "./read";
import { useRegion } from "../../settings/region/use-region";

type Api = ReturnType<typeof createApi>;
type Call = (signal?: AbortSignal, reportTime?: (time: number) => void) => Api;
const defaultCall: Call = (signal, reportTime) => signal
  ? createApi({ fetchImpl: async (input, init) => {
    const response = await browserTransport(input, { ...init, signal });
    const date = response.headers.get("date");
    if (date && !Number(response.headers.get("age"))) reportTime?.(Date.parse(date));
    return response;
  } })
  : createApi();
/** While a code is shown, the link is read again this often, so pairing in Word shows here without a reload. */
export const WATCH_MS = 5_000;
/** While a document is linked, the records are read again this often, so new snapshots show without a reload. */
export const PAIRED_WATCH_MS = 30_000;

type Shown = { readonly hideAt: number; readonly deadline: number; readonly code: string; readonly until: string; readonly linkId: string };
type Opened = { readonly linkId: string; readonly recordId: string; readonly receivedAt: string; readonly read: Read<RecordText> | null };

/**
 * Student: "Poveži dokument iz Worda" (PROC-DODATAK-WORD, over student.addin-link.* and student.addin-record.get,
 * addin-link-v1). The code that links one Word document to this assignment (shown once, from the server's answer
 * only), the state of the link, ending it after a confirmation, and everything the add-in sent, each snapshot with
 * its text. All of it is marked as text written outside Ductura (C-45). `call` is for tests.
 */
export default function AddinWordPage({ assignmentId, call = defaultCall }: { assignmentId: string; call?: Call }) {
  const { base } = useHost();
  const region = useRegion("hr");
  const here = appHref(base, addinWordPath(assignmentId));
  const [view, setView] = useState<Read<LinkView> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const pairedId = view?.kind === "ok" && view.value.link?.state === "paired" ? view.value.link.linkId : null;
  const linked = pairedId !== null;
  const [refreshFailed, setRefreshFailed] = useState(false);
  const currentRead = useRef<"idle" | "reading" | "crossedExpiry">("idle");
  const [finalDue, setFinalDue] = useState(false);
  const expiryRetries = useRef(0);
  const [expired, setExpired] = useState<number | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [note, setNote] = useState<{ tone: "status" | "alert"; text: string } | null>(null);
  const [busy, setBusy] = useState<"code" | "end" | null>(null);
  const pairedPaused = useRef(false);
  const [canEnd, setCanEnd] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const checkEnd = useRef<AbortController | null>(null);
  const cancelConfirmation = useCallback(() => {
    setConfirming(null);
    if (checkEnd.current) {
      checkEnd.current.abort();
      checkEnd.current = null;
      setBusy(null);
    }
  }, []);
  useEffect(() => () => { checkEnd.current?.abort(); }, [assignmentId]);
  const [opened, setOpened] = useState<Opened | null>(null);

  useEffect(() => {
    if (pairedId !== null && pairedPaused.current) return;
    if (stagingHost() && document.hidden) {
      // No link is known on first mount, so no poller can wake this read.
      const resume = () => {
        if (!document.hidden) setAttempt((n) => n + 1);
      };
      document.addEventListener("visibilitychange", resume);
      return () => document.removeEventListener("visibilitychange", resume);
    }
    const reading = ++generation.current;
    const started = performance.now();
    currentRead.current = "reading";
    const staging = stagingHost();
    const controller = staging ? new AbortController() : undefined;
    let serverTime = NaN;
    void readLink(call(controller?.signal, time => { serverTime = time; }), assignmentId).then((result) => {
      if (reading !== generation.current) return;
      const crossedExpiry = currentRead.current === "crossedExpiry";
      currentRead.current = "idle";
      // A pre-expiry read cannot rule out pairing at the last moment.
      if (crossedExpiry && (result.kind === "unavailable" ||
        (result.kind === "ok" && result.value.link?.state === "pending"))) {
        setFinalDue(true);
        return;
      }
      if (result.kind !== "unavailable") expiryRetries.current = 0;
      // Preserve the last confirmed pairing, including open controls,
      // only while a background read has a transient failure.
      if (staging && pairedId !== null && result.kind === "unavailable") {
        setRefreshFailed(true);
        return;
      }
      setRefreshFailed(false);
      setView(result);
      pairedPaused.current = false;
      setCanEnd(result.kind === "ok" && result.value.link?.state === "paired");
      if (result.kind === "signedOut") { cancelConfirmation(); goToSignIn(here); return; }
      if (result.kind !== "ok" || (pairedId !== null &&
        (result.value.link?.state !== "paired" || result.value.link.linkId !== pairedId))) {
        cancelConfirmation();
        setOpened(null);
      } else {
        const { records, recordCount } = result.value;
        setOpened(old => {
          if (!old) return null;
          const row = records.find(record => record.recordId === old.recordId);
          if (row) return row.linkId === old.linkId && row.kind === "snapshot" ? old : null;
          // New snapshots can push an open one out of the newest page.
          // The assignment history includes earlier links too. The active
          // pairing was checked above, independently of the snapshot's origin.
          return pairedId !== null && recordCount > records.length ? old : null;
        });
      }
      // The code is shown only while its link waits for pairing; paired, expired or replaced, it goes.
      if (result.kind === "ok") {
        const link = result.value.link;
        const received = performance.now();
        setShown((old) => {
          if (!old || link?.state !== "pending" || link.linkId !== old.linkId || link.codeExpiresAt !== old.until) return null;
          // A slow POST may have delayed issuance. Only a check started
          // after the conservative cutoff may confirm another interval.
          if (!staging || started < old.hideAt) return old;
          // A pending result alone cannot extend display. Subtract the
          // entire round trip and HTTP Date's one-second precision.
          if (!Number.isFinite(serverTime) || serverTime < Date.parse(link.createdAt) - 1000) return old;
          const remaining = Date.parse(old.until) - serverTime - 1000;
          const hideAt = Math.min(started + remaining, old.deadline);
          return received < hideAt ? { ...old, hideAt } : old;
        });
      }
    });
    return () => { generation.current++; controller?.abort(); };
    // Capture the pairing at request start. A result changing it must not start another read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, assignmentId]);

  // Supersede a stalled pending read at most once per 30 seconds. The
  // previous transport is aborted by the read effect before its replacement.
  useEffect(() => {
    if (!stagingHost() || finalDue || currentRead.current === "idle") return;
    const reading = generation.current;
    const timer = window.setTimeout(() => {
      if (reading !== generation.current || currentRead.current === "idle") return;
      if (shown) {
        if (!document.hidden && performance.now() < shown.deadline) setAttempt((n) => n + 1);
        return;
      }
      // A slow answer is still useful until another attempt supersedes it.
      // Only a read started before expiry is known to be stale already.
      if (currentRead.current === "crossedExpiry") generation.current++;
      // The next active paired tick may now replace the stalled request.
      currentRead.current = "idle";
      // A timeout consumes the same bounded retry budget as any failed read.
      if (linked) setRefreshFailed(true);
      else setView({ kind: "unavailable" });
    }, 30_000);
    return () => window.clearTimeout(timer);
  }, [attempt, assignmentId, view, shown, finalDue, linked]);

  // Issuance happened somewhere between request and response. Stop showing
  // the code at the earliest expiry, but observe pairing until the latest.
  useEffect(() => {
    if (!shown || !stagingHost()) return;
    const hide = () => setExpired(shown.hideAt);
    const left = shown.hideAt - performance.now();
    if (!(left > 0)) { hide(); return; }
    const timer = window.setTimeout(hide, left);
    return () => window.clearTimeout(timer);
  }, [shown]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    // A scheduled check must not invalidate a slow read on every tick.
    const poll = () => { if (currentRead.current === "idle") reload(); };
    if (!shown) {
      if (!linked) return;
      if (!stagingHost()) return backgroundPoll(reload, PAIRED_WATCH_MS);
      return backgroundPoll(() => {
        pairedPaused.current = false;
        // Confirmation already owns a fresh, uncached link read.
        if (!checkEnd.current) poll();
      }, PAIRED_WATCH_MS, () => {
        pairedPaused.current = true;
        setCanEnd(false);
        cancelConfirmation();
        // On return, let a fresh read supersede even a request that
        // started just before the page went into the background.
        generation.current++;
        currentRead.current = "idle";
      });
    }
    if (!stagingHost()) return backgroundPoll(reload, WATCH_MS);

    // Activity happens in Word, so web inactivity is not a reason to stop
    // waiting. Only a visible tab may poll, bounded by the code's lifetime.
    const expiry = shown.deadline;
    let timer: number | undefined;
    const schedule = () => {
      if (document.hidden) return;
      const left = expiry - performance.now();
      if (!(left > 0)) {
        expiryRetries.current = 2;
        if (currentRead.current === "reading") currentRead.current = "crossedExpiry";
        setShown(null);
        setView(null);
        return;
      }
      timer = window.setTimeout(refresh, Math.min(WATCH_MS, left));
    };
    function refresh() {
      window.clearTimeout(timer);
      if (document.hidden) {
        // Do not redisplay a code until a fresh read confirms the same link.
        generation.current++;
        currentRead.current = "idle";
        setView(null);
        return;
      }
      schedule();
      poll();
    }
    schedule();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [shown, linked, reload, cancelConfirmation]);

  const retry = useCallback(() => { setView(null); setAttempt((n) => n + 1); }, []);

  // Word may have paired just before expiry. Retry only transient failures
  // of that final read, without keeping the code or polling indefinitely.
  useEffect(() => {
    if (!finalDue && (view?.kind !== "unavailable" || expiryRetries.current === 0)) return;
    function recover() {
      window.clearTimeout(timer);
      if (document.hidden || expiryRetries.current === 0) return;
      if (finalDue) setFinalDue(false);
      else expiryRetries.current--;
      retry();
    }
    const timer = document.hidden ? undefined : window.setTimeout(recover, finalDue ? 0 : WATCH_MS);
    document.addEventListener("visibilitychange", recover);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", recover);
    };
  }, [view, retry, finalDue]);

  async function askCode() {
    if (busy !== null || view?.kind !== "ok") return;
    const beforeIssue = view.value;
    setNote(null);
    setBusy("code");
    const requested = performance.now();
    const outcome = await newCode(call(), assignmentId);
    setBusy(null);
    if (outcome.kind === "signedOut") { goToSignIn(here); return; }
    if (outcome.kind === "ok") {
      generation.current++;
      currentRead.current = "idle";
      // Both timestamps use the server clock. A fast client clock must not
      // stop watching while the issued code can still pair in Word.
      const lifetime = Date.parse(outcome.link.codeExpiresAt) - Date.parse(outcome.link.createdAt);
      const received = performance.now();
      const hideAt = requested + lifetime;
      setShown({ hideAt, deadline: received + lifetime, code: outcome.code, until: outcome.link.codeExpiresAt, linkId: outcome.link.linkId });
      if (stagingHost()) {
        setExpired(received >= hideAt ? hideAt : null);
        setRefreshFailed(false);
        setFinalDue(false);
        expiryRetries.current = 0;
        if (document.hidden) { setView(null); return; }
        // The successful POST already confirms this link. Do not wait for
        // another round trip to show the only copy of the issued code.
        setView(old => ({
          kind: "ok",
          value: { ...(old?.kind === "ok" ? old.value : beforeIssue), link: outcome.link },
        }));
        // A fast issuance is already fresh for this tick. Recheck immediately
        // if a tick elapsed during the POST or the code may expire by the next.
        if (received - requested < WATCH_MS && received + WATCH_MS < hideAt) return;
      }
    } else setNote({ tone: "alert", text: outcome.kind === "conflict" ? t.conflict : outcome.kind === "notFound" ? t.gone : t.failed });
    reload();
  }

  async function end() {
    if (pairedPaused.current || busy !== null || !canEnd || !confirming || confirming !== pairedId || document.hidden || checkEnd.current) return;
    setNote(null);
    setBusy("end");
    // DELETE addresses the assignment only. Recheck the confirmed pairing
    // immediately before dispatch, and discard checks invalidated by a pause.
    const check = new AbortController();
    checkEnd.current = check;
    const timeout = window.setTimeout(() => {
      cancelConfirmation();
      setRefreshFailed(true);
    }, 30_000);
    check.signal.addEventListener("abort", () => window.clearTimeout(timeout), { once: true });
    const confirmedCall = call === defaultCall ? confirmationApi(confirming, check.signal) : call(check.signal);
    const status = await readLink(confirmedCall, assignmentId);
    window.clearTimeout(timeout);
    if (check.signal.aborted) return;
    checkEnd.current = null;
    if (document.hidden || status.kind !== "ok" || status.value.link?.state !== "paired" ||
      status.value.link.linkId !== confirming) {
      setBusy(null);
      cancelConfirmation();
      setCanEnd(false);
      generation.current++;
      currentRead.current = "idle";
      if (status.kind === "signedOut") { setView(null); goToSignIn(here); return; }
      if (status.kind === "unavailable") setRefreshFailed(true);
      else {
        setOpened(null);
        setRefreshFailed(false);
        setView(status);
        setCanEnd(!document.hidden && status.kind === "ok" && status.value.link?.state === "paired");
        setNote({ tone: "alert", text: t.endFailed });
      }
      return;
    }
    const outcome = await endLink(confirmedCall, assignmentId);
    setBusy(null);
    cancelConfirmation();
    if (outcome.kind === "ok" || outcome.kind === "notFound" || outcome.kind === "signedOut") {
      generation.current++;
      setView(null);
      setRefreshFailed(false);
      setOpened(null);
    }
    if (outcome.kind === "signedOut") { goToSignIn(here); return; }
    setShown(null);
    setNote(outcome.kind === "ok" ? { tone: "status", text: t.ended } : { tone: "alert", text: outcome.kind === "notFound" ? t.gone : t.endFailed });
    reload();
  }

  async function toggleText(record: AddinRecord) {
    if (opened?.recordId === record.recordId) { setOpened(null); return; }
    setOpened({ linkId: record.linkId, recordId: record.recordId, receivedAt: record.receivedAt, read: null });
    const read = await readRecord(call(), assignmentId, record.recordId);
    if (read.kind === "signedOut") { goToSignIn(here); return; }
    setOpened((now) => (now?.recordId === record.recordId ? { ...now, read } : now));
  }

  const frame = (children: ReactNode) => (
    <LookPage title={t.title} sub={t.lead} back={{ href: appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}`), label: t.back }}>
      <div className={`${sheet.split} ${sheet.full}`}>{children}</div>
    </LookPage>
  );

  if (view === null || view.kind === "signedOut") return frame(<ListSkeleton label={t.loading} />);
  if (view.kind === "notFound") return frame(<LoadAlert body={t.gone} />);
  if (view.kind === "unavailable") return frame(<LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: retry }} />);

  const { link, records, recordCount } = view.value;
  const paired = link?.state === "paired";
  const row = (r: AddinRecord) => {
    const open = opened?.recordId === r.recordId;
    return (
      <tr key={r.recordId} role="row">
        <th role="rowheader" scope="row"><time dateTime={r.receivedAt}>{timeOf(r.receivedAt, region)}</time></th>
        <td role="cell">{kindOf(r)}, {charactersOf(r.characters)}</td>
        <td role="cell">{sourceOf(r.source)}</td>
        <td role="cell">
          {r.kind !== "snapshot" ? null : (
            <button type="button" className={look.link} aria-expanded={open}
              aria-label={open ? t.hideText : t.showTextAria.replace("{when}", timeOf(r.receivedAt, region))} onClick={() => void toggleText(r)}>
              {open ? t.hideText : t.showText}
            </button>
          )}
        </td>
      </tr>
    );
  };

  return frame(
    <>
      <div className={styles.main}>
        {note !== null && (note.tone === "alert" ? <LoadAlert body={note.text} /> : <p role="status">{note.text}</p>)}
        <section className={styles.link} aria-labelledby="word-veza">
          <h2 id="word-veza" className={look.sr}>{t.stateTitle}</h2>
          {paired && refreshFailed && <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: reload }} />}
          <p className={styles.state} data-testid="addin-state">{stateLine(link, region)}</p>
          {shown !== null && expired !== shown.hideAt && link?.state === "pending" && link.linkId === shown.linkId && link.codeExpiresAt === shown.until && (
            <div role="note" className={styles.code}>
              <strong className={sheet.label}>{t.codeTitle}</strong>
              <span data-testid="addin-code" aria-label={t.codeAria.replace("{code}", shown.code.split("").join(" "))}>{groupCode(shown.code)}</span>
              <p>{t.codeSteps}</p>
              <p className={sheet.fine}>{t.codeUntil.replace("{when}", timeOf(shown.until, region))}</p>
            </div>
          )}
          {!paired && (
            <p>
              <button type="button" className={`${look.btn} ${look.main}`} aria-busy={busy === "code" || undefined} disabled={busy !== null} onClick={() => void askCode()}>
                {busy === "code" ? t.creating : link === null ? t.newCode : t.newCodeAgain}
              </button>
            </p>
          )}
          {paired && (
            <p><button type="button" className={look.btn} aria-busy={busy === "end" || undefined} disabled={busy !== null || !canEnd} onClick={() => setConfirming(pairedId)}>{busy === "end" ? t.ending : t.end}</button></p>
          )}
        </section>
        <section className={`${sheet.part} ${styles.records}`} aria-labelledby="word-primljeno">
          <h2 id="word-primljeno">{t.recordsTitle}</h2>
          {pairedId && !opened && !confirming && !busy && !refreshFailed && (
            <SnapshotReplay linkId={pairedId} assignmentId={assignmentId} here={here} records={records} call={call} />
          )}
          {/* Daniel 18. 12.: an empty list is one line under the heading, not a framed table repeating it. */}
          {/* The roles are written out: the narrow layout shows the rows as blocks, which would take them from a table. */}
          {records.length === 0 ? <p className={look.quiet}>{t.recordsEmpty}</p> : (
            <div className={styles.wrap} role="region" aria-label={t.recordsTitle} tabIndex={0}>
              <table role="table" className={styles.table}>
                <thead role="rowgroup"><tr role="row">{[t.colTime, t.colKind, t.colSource, t.showText].map((name) => <th key={name} role="columnheader" scope="col">{name}</th>)}</tr></thead>
                <tbody role="rowgroup">{records.map(row)}</tbody>
              </table>
            </div>
          )}
          {recordCount > records.length && <p className={sheet.fine}>{t.recordsMore.replace("{shown}", String(records.length)).replace("{all}", String(recordCount))}</p>}
          {opened !== null && (
            <section aria-label={t.textLabel.replace("{when}", timeOf(opened.receivedAt, region))} data-testid="addin-text">
              {!records.some(record => record.recordId === opened.recordId) && (
                <button type="button" className={look.link} onClick={() => setOpened(null)}>{t.hideText}</button>
              )}
              {opened.read === null ? <p role="status">{t.textLoading}</p>
                : opened.read.kind === "notFound" ? <LoadAlert body={t.textGone} />
                : opened.read.kind !== "ok" ? <LoadAlert body={t.textFailed} />
                : opened.read.value.text === null || opened.read.value.text === "" ? <p>{t.textEmpty}</p>
                : <p className={`${sheet.sheet} ${styles.text}`}>{opened.read.value.text}</p>}
            </section>
          )}
        </section>
        <RecordLimits flat saysClipboard />
      </div>
      <section className={sheet.side} aria-labelledby="word-sto">
        <h2 id="word-sto" className={sheet.head}>{t.whatTitle}</h2>
        <ul className={`${sheet.rows} ${styles.what}`}>
          <li>{t.whatSent}</li>
          <li>{t.whatNever}</li>
          <li>{t.whatMarked}</li>
          <li>{t.whatYours}</li>
        </ul>
      </section>
      <StudentConfirmation
        open={confirming !== null && confirming === pairedId && canEnd}
        title={t.confirmEnd.title}
        onClose={cancelConfirmation}
        dismissible={busy === null}
        actions={(
          <>
            <Button tone="quiet" disabled={busy !== null} onClick={cancelConfirmation}>{t.confirmEnd.no}</Button>
            <Button tone="danger" busy={busy === "end"} onClick={() => void end()}>{t.confirmEnd.yes}</Button>
          </>
        )}
      >
        <p>{t.confirmEnd.body}</p>
      </StudentConfirmation>
    </>,
  );
}
