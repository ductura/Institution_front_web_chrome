"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, CalmRow, CalmRows, Dialog, PageState, SearchField, Select, TextField } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/shell/nav";
import { createApi, goToSignIn } from "../../../../../../src/client/api";
import { decideDeadlineRequest, readDeadlineRequests, type DeadlineRequest, type DecisionDraft, type DecisionOutcome } from "../../../../../../src/client/deadline-requests";
import { zagrebInstant } from "../../../../../../src/lib/i18n/zagreb";
import { useHost } from "../../context";
import { actionsHr } from "../../shared/actions/messages.hr";
import { NO_GROUP, personLabels } from "../../shared/person-labels";
import { leafDate } from "../../student/home/format";
import { readLateExceptions, type LateExceptionRecord } from "../assignment-facts/late-exception";
import { whenHr } from "../assignment-facts/model";
import { assignmentFactsMessages as lateText } from "../assignment-facts/messages.hr";
import { momentHr } from "../n12/model";
import type { DeadlineExtension } from "../../../../../../src/client/deadline-extensions";
import { currentDeadline, deadlinePassed, QUICK_DAYS, shiftDeadline, detailText, existingExtensionText, filterByStudent, studentSeesText, leadText, loadN13, noteOf, reasonOptions, recordN13, submissionWarning, unavailablePort, whoText, type N13Port, type N13Read, type Note } from "./model";
import { n13Messages as text } from "./messages.hr";
import styles from "./deadline-extension-layout.module.css";
import { RequestsInbox } from "./Requests";
import { changesLists, decisionNote, type RequestsRead } from "./requests-api";

/**
 * N-13 "Produljenje roka" (WEB-2162): the form (one student or all, the new deadline in Zagreb time, a reason from
 * the closed list) and the list "Produljeni rokovi". A note follows only the server's answer (B-6); after a recorded
 * extension the page reads again. A failed read says so with a button, never an empty list.
 * The student-facing explanation and the previous deadline remain in each disclosure.
 */
export type LateExceptionsRead = (assignmentId: string) => ReturnType<typeof readLateExceptions>;
const readLate: LateExceptionsRead = (assignmentId) => readLateExceptions(createApi(), assignmentId);

/** The students' requests of one assignment (NF-S-PRODULJ-NAST-WEB) and the teacher's decision on one. */
export type RequestsReader = (assignmentId: string) => ReturnType<typeof readDeadlineRequests>;
export type DecideRequestCall = (assignmentId: string, request: Pick<DeadlineRequest, "id" | "kind">, draft: DecisionDraft) => Promise<DecisionOutcome>;
const readRequestsList: RequestsReader = (assignmentId) => readDeadlineRequests(createApi(), assignmentId);
const decideRequestCall: DecideRequestCall = (assignmentId, request, draft) => decideDeadlineRequest(createApi(), assignmentId, request, draft);

/** Folds case and diacritics, so "dakovic" finds "Đaković". */
const fold = (value: string): string => value.toLocaleLowerCase("hr").replace(/đ/g, "d").normalize("NFD").replace(/\p{M}/gu, "");

/** The students whose name holds what was typed; once one is chosen, the whole list is offered again. */
function studentMatches<T extends { studentId: string; name: string | null }>(students: readonly T[], query: string, chosen: string): readonly T[] {
  const q = fold(query.trim());
  if (q === "" || chosen !== "") return students;
  return students.filter((s) => fold(s.name ?? "").includes(q));
}

/**
 * "Student" and "Prikaži produljenja za" (Daniel 8. 12.): the teacher types a name and picks it from the list that
 * narrows under the field, instead of scrolling to it. Changing the text after a pick forgets the pick.
 */
function StudentPick({ label, placeholder, students, chosen, onChoose }: {
  label: string; placeholder: string; students: readonly { studentId: string; name: string | null }[]; chosen: string; onChoose: (studentId: string) => void;
}) {
  const nameOf = (id: string): string => students.find((s) => s.studentId === id)?.name ?? text.unnamed;
  const [query, setQuery] = useState(() => (chosen === "" ? "" : nameOf(chosen)));
  return (
    <div className="field-pick">
      <span className="field-pick-label" aria-hidden="true">{label}</span>
      <SearchField
        label={label}
        placeholder={placeholder}
        fill
        enterChoosesFirst
        value={query}
        onChange={(next) => {
          setQuery(next);
          if (chosen !== "" && nameOf(chosen) !== next) onChoose("");
        }}
        suggestions={[{ id: "students", items: studentMatches(students, query, chosen).map((s) => ({ id: s.studentId, label: s.name ?? text.unnamed })) }]}
        suggestionsLabel={label}
        emptyText={text.studentNone}
        onSelectSuggestion={(item) => { onChoose(item.id); setQuery(nameOf(item.id)); }}
      />
    </div>
  );
}

export default function N13Extensions({ assignmentId, port = unavailablePort, readLate: readLateList = readLate, readRequests = readRequestsList, decideRequest = decideRequestCall }: {
  assignmentId: string; port?: N13Port; readLate?: LateExceptionsRead; readRequests?: RequestsReader; decideRequest?: DecideRequestCall;
}) {
  const { base } = useHost();
  const [read, setRead] = useState<N13Read | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** The assignment whose list is on the page; a failed re-read keeps it and the note of the last action, and says so. */
  const shownFor = useRef<string | null>(null);
  const [stale, setStale] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [scope, setScope] = useState<"one" | "all">("one");
  const [studentId, setStudentId] = useState("");
  const [dueLocal, setDueLocal] = useState("");
  const [reasonId, setReasonId] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [filter, setFilter] = useState("");
  /** null: not read yet; "unavailable": the read failed (said so, never an empty list). */
  const [late, setLate] = useState<readonly LateExceptionRecord[] | "unavailable" | null>(null);
  /** The students' requests: null until read, "unavailable" when the read failed (never "none"). */
  const [requests, setRequests] = useState<RequestsRead>(null);
  const [requestNote, setRequestNote] = useState<Note | null>(null);

  useEffect(() => {
    let live = true;
    void loadN13(port, assignmentId).then((next) => {
      if (!live) return;
      if (next.kind === "signedOut") goToSignIn(appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/produljenje`));
      if (next.kind === "unavailable" && shownFor.current === assignmentId) return setStale(true);
      shownFor.current = next.kind === "ready" ? assignmentId : null;
      setStale(false);
      setRead(next);
    });
    void readLateList(assignmentId).then((next) => {
      if (live) setLate(next.kind === "ready" ? next.exceptions : "unavailable");
    }, () => { if (live) setLate("unavailable"); });
    void readRequests(assignmentId).then((next) => {
      if (!live) return;
      if (next.kind === "session-expired") return goToSignIn(appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/produljenje`));
      setRequests(next.kind === "ready" ? next.requests : "unavailable");
    }, () => { if (live) setRequests("unavailable"); });
    return () => { live = false; };
  }, [port, readLateList, readRequests, assignmentId, attempt, base]);

  const data = read?.kind === "ready" ? read.data : null;
  const roster = data?.students ?? null;
  // One name per student everywhere on the page: the choice, the confirmation, the requests and the note.
  const students = useMemo(() => {
    if (roster === null) return null;
    const labels = personLabels(roster.flatMap(({ studentId: key, name, groupName }) =>
      name === null ? [] : [{ key, name, detail: groupName ?? NO_GROUP }]));
    return roster.map((student) => ({ ...student, name: labels.get(student.studentId) ?? null }));
  }, [roster]);
  const canPickOne = students !== null && students.length > 0;
  const effective = canPickOne ? scope : "all";
  // A refresh can restore the student list without firing a scope change.
  const selectedReason = effective === "one" && reasonId === "all" ? "" : reasonId;

  async function submit() {
    if (busy) return;
    const dueAt = zagrebInstant(dueLocal);
    if (dueAt === null || selectedReason === "" || (effective === "one" && studentId === "")) {
      setNote({ tone: "alert", bold: text.missing, rest: null });
      return;
    }
    setBusy(true);
    setNote(null);
    const outcome = await recordN13(port, assignmentId, { scope: effective, studentId, dueAt, reasonId: selectedReason });
    setBusy(false);
    if (outcome.kind === "session-expired") return goToSignIn(appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/produljenje`));
    setNote(noteOf(outcome, students));
    if (outcome.kind === "zabiljezeno") {
      setExpanded(false);
      setDueLocal("");
      setReasonId("");
      setAttempt((n) => n + 1);
    }
  }

  /** One decision; the lists are read again after it, so an approval shows at once in "Produljeni rokovi" and the exceptions. */
  async function decide(request: Pick<DeadlineRequest, "id" | "kind">, draft: DecisionDraft): Promise<DecisionOutcome> {
    setRequestNote(null);
    let outcome: DecisionOutcome;
    try {
      outcome = await decideRequest(assignmentId, request, draft);
    } catch {
      outcome = { kind: "nepoznato" };
    }
    if (outcome.kind === "session-expired") {
      goToSignIn(appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/produljenje`));
      return outcome;
    }
    setRequestNote(decisionNote(outcome));
    if (changesLists(outcome)) setAttempt((n) => n + 1);
    return outcome;
  }
  const requestName = (id: string): string => (students ?? []).find((s) => s.studentId === id)?.name ?? text.unnamed;

  const sharedDue = data === null ? null : currentDeadline(data.context, data.extensions, "all", "");
  const context = data && sharedDue ? { ...data.context, dueAt: sharedDue } : data?.context;
  const quickBase = data === null ? null : currentDeadline(data.context, data.extensions, effective, studentId);
  const quickBaseText = quickBase === null ? null : momentHr(quickBase);

  const existingText = data === null ? null : existingExtensionText(studentId, data.extensions);
  const warning = data === null ? null : submissionWarning(effective, studentId, students, data.submissions);

  return (
    <div className={styles.frame}>
      <a className={styles.back} href={appHref(base, "/nastavnik/moji-kolegiji")}>← {text.back}</a>
      <header className={styles.hero}>
        <div>
          <h1>{text.title}</h1>
          {context && <p>{[context.course, context.task].filter(Boolean).join(" / ") || leadText(context)}</p>}
        </div>
        {data && <Button aria-haspopup="dialog" disabled={busy}
          onClick={() => { setNote(null); setExpanded(true); }}>{text.formTitle}</Button>}
      </header>
      {(read === null || read.kind === "signedOut") && <PageState kind="loading" label={text.loading} />}
      {read?.kind === "unavailable" && <PageState kind="error" text={text.unavailable} retryLabel={text.retry} onRetry={() => setAttempt((n) => n + 1)} />}
      {data !== null && (
        <>
          {context && deadlinePassed(context, Date.now()) && (
            <div className={styles.passed} role="status">
              <p><b>{text.passedTitle}</b> {text.passedBody}</p>
              <p className="note">{text.exceptionNote}</p>
            </div>
          )}
          {!expanded && note !== null && (
            <div className="banner" role={note.tone}>
              <p><b>{note.bold}</b>{note.rest === null ? null : ` ${note.rest}`}</p>
            </div>
          )}
          {requestNote !== null && (
            <div className="banner" role={requestNote.tone} data-testid="n13-request-note">
              <p><b>{requestNote.bold}</b>{requestNote.rest === null ? null : ` ${requestNote.rest}`}</p>
            </div>
          )}
          {stale && (
            <div className="banner" role="alert" data-testid="n13-stale">
              <p>{actionsHr.stale}</p>
              <p><Button tone="quiet" onClick={() => setAttempt((n) => n + 1)}>{actionsHr.reload}</Button></p>
            </div>
          )}
          <Dialog sheet title={text.formTitle} open={expanded} closeLabel={text.close} dismissible={!busy}
            onClose={() => { if (!busy) { setExpanded(false); setNote(null); } }}>
            <section aria-label={text.formTitle} className={styles.editor}>
              <fieldset className="plain">
                <legend>{text.scope}</legend>
                {canPickOne && (
                  <label className="opt"><input type="radio" name="za" value="one" checked={effective === "one"} onChange={() => { setScope("one"); if (reasonId === "all") setReasonId(""); }} /> {text.scopeOne}</label>
                )}
                <label className="opt"><input type="radio" name="za" value="all" checked={effective === "all"} onChange={() => setScope("all")} /> {text.scopeAll(students === null ? null : students.length)}</label>
              </fieldset>
              {students === null && <p className="meta">{text.studentsUnavailable}</p>}
              {effective === "all" ? <p className="note">{text.allNote}</p> : (
                <StudentPick label={text.student} placeholder={text.studentPlaceholder} students={students ?? []} chosen={studentId} onChoose={setStudentId} />
              )}
              {effective === "one" && existingText !== null && <p className="note" data-testid="n13-existing-extension">{existingText}</p>}
              {warning !== null && <div className="banner" role={warning.tone} data-testid="n13-existing-submission"><p><b>{warning.bold}</b>{warning.rest === null ? null : ` ${warning.rest}`}</p></div>}
              <TextField label={text.due} hint={text.dueHint} type="datetime-local" value={dueLocal} onChange={(e) => setDueLocal(e.target.value)} />
              <div className="field-pick" role="group" aria-label={text.quickLabel} data-testid="n13-quick">
                {quickBase === null || quickBaseText === null ? <p className="meta">{text.quickNone}</p> : (
                  <>
                    <p className="meta">{text.quickHint(quickBaseText)}</p>
                    <div className={styles.quick}>
                      {QUICK_DAYS.map((days) => (
                        <Button key={days} tone="secondary" aria-label={text.quickStepLabel(days, quickBaseText)} disabled={busy || (effective === "one" && studentId === "")}
                          onClick={() => setDueLocal(shiftDeadline(quickBase, days) ?? "")}>{text.quickStep(days)}</Button>
                      ))}
                    </div>
                  </>
                )}
              </div>
              <Select
                label={text.reason}
                placeholder={text.reasonPlaceholder}
                hint={text.reasonHint(effective === "all")}
                value={selectedReason}
                options={reasonOptions(effective)}
                onChange={(e) => setReasonId(e.target.value)}
              />
              {note && <p role={note.tone}><b>{note.bold}</b>{note.rest && ` ${note.rest}`}</p>}
              <div className={styles.actions}>
                <Button onClick={() => void submit()} busy={busy}>{busy ? text.saving : text.save}</Button>
                <a className="btn secondary" href={appHref(base, "/nastavnik/moji-kolegiji")}>{text.cancel}</a>
              </div>
            </section>
          </Dialog>
          <div className={styles.overview}>
            <RequestsInbox read={requests} nameOf={requestName} decide={decide} onRetry={() => setAttempt((n) => n + 1)} disabled={busy} />
            {sharedDue !== null && <div className={styles.deadline}>
              <span>{text.sharedDeadline}</span>
              <time dateTime={sharedDue}>{momentHr(sharedDue)}</time>
              <p>{text.sharedNote}</p>
            </div>}
          </div>
          <section className={styles.records} aria-label={text.listTitle}>
            <div className={styles.heading}>
              <h2>{text.decisions}</h2>
              {canPickOne && data.extensions && data.extensions.length > 0 && (
                <StudentPick label={text.filter} placeholder={text.filterAll} students={students ?? []} chosen={filter} onChoose={setFilter} />
              )}
            </div>
              {data.extensions === null ? (
                <>
                  <p className="note" role="alert">{text.listUnavailable}</p>
                  <div className="sb-acts"><Button tone="secondary" onClick={() => setAttempt((n) => n + 1)}>{text.retry}</Button></div>
                </>
              ) : data.extensions.length === 0 ? <p className="note">{text.empty}</p> : (
                <>
                  {filterByStudent(data.extensions, filter).length === 0 ? <p className="note">{text.filterEmpty}</p> : (
                    <ul className={styles.rows} aria-label={text.listTitle}>
                      {filterByStudent(data.extensions, filter).map((e) => (
                        <li key={e.id} data-testid="n13-extension">
                          <details className={styles.record}>
                            <summary>
                              <strong>{whoText(e, students)}</strong>
                              <time dateTime={e.dueAt}><span className={styles.sr}>{text.due} </span>{momentHr(e.dueAt)}</time>
                            </summary>
                            <div>
                              <p>{text.oldDue} {momentHr(e.previousDueAt)}</p>
                              <p>{detailText(e)}</p>
                              <p>{studentSeesText(e)}</p>
                              {e.reasonId === null && <p>{text.studentSeesHidden}</p>}
                            </div>
                          </details>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="meta">{text.keptNote}</p>
                </>
              )}
          </section>
          <section className={styles.records} aria-label={text.lateTitle}>
            <h2>{text.lateTitle}</h2>
              {late === null ? <p className="note" role="status">{text.loading}</p> : late === "unavailable" ? (
                <>
                  <p className="note" role="alert">{text.lateUnavailable}</p>
                  <div className="sb-acts"><Button tone="secondary" onClick={() => setAttempt((n) => n + 1)}>{text.retry}</Button></div>
                </>
              ) : late.length === 0 ? <p className="note">{text.lateEmpty}</p> : (
                <CalmRows label={text.lateTitle}>
                  {late.map((e) => {
                    const name = (students ?? []).find((s) => s.studentId === e.studentId)?.name ?? text.unnamed;
                    const leaf = leafDate(e.untilAt);
                    return (
                      <CalmRow key={e.id} lead={leaf === null ? undefined : <b>{leaf.day}</b>}
                        title={<>{name} <span className="badge">{text.lateMark}</span></>}
                        meta={`${text.lateUntil} ${whenHr(e.untilAt) ?? e.untilAt}, ${text.reasonLabel}: ${e.reasonId === null ? text.reasonHidden : lateText.late.reasons[e.reasonId]}, ${text.recordedBy} ${e.reasonId === null ? text.byOther : text.byYou}, ${whenHr(e.createdAt) ?? e.createdAt}`} />
                    );
                  })}
                </CalmRows>
              )}
          </section>
        </>
      )}
    </div>
  );
}
