"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button, CalmGroup, CalmRow, CalmRows, PageFrame, PageState, SearchField, Select, TextField } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/shell/nav";
import { createApi, goToSignIn } from "../../../../../../src/client/api";
import { decideDeadlineRequest, readDeadlineRequests, type DecisionDraft, type DecisionOutcome } from "../../../../../../src/client/deadline-requests";
import { zagrebInstant } from "../../../../../../src/lib/i18n/zagreb";
import { useHost } from "../../context";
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
 * DIZ-KARTICE-PRODULJENJA (Daniel 8. 12.): each extension and each exception is a card of "Moji zadaci": the
 * student in their own hue, the new deadline on the leaf and in the line, and the reason behind the chevron.
 */
export type LateExceptionsRead = (assignmentId: string) => ReturnType<typeof readLateExceptions>;
const readLate: LateExceptionsRead = (assignmentId) => readLateExceptions(createApi(), assignmentId);

/** The students' requests of one assignment (NF-S-PRODULJ-NAST-WEB) and the teacher's decision on one. */
export type RequestsReader = (assignmentId: string) => ReturnType<typeof readDeadlineRequests>;
export type DecideRequestCall = (assignmentId: string, requestId: string, draft: DecisionDraft) => Promise<DecisionOutcome>;
const readRequestsList: RequestsReader = (assignmentId) => readDeadlineRequests(createApi(), assignmentId);
const decideRequestCall: DecideRequestCall = (assignmentId, requestId, draft) => decideDeadlineRequest(createApi(), assignmentId, requestId, draft);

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
  const formId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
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
  const students = data?.students ?? null;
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
      toggle.current?.focus();
      setDueLocal("");
      setReasonId("");
      setAttempt((n) => n + 1);
    }
  }

  /** One decision; the lists are read again after it, so an approval shows at once in "Produljeni rokovi" and the exceptions. */
  async function decide(requestId: string, draft: DecisionDraft): Promise<DecisionOutcome> {
    setRequestNote(null);
    let outcome: DecisionOutcome;
    try {
      outcome = await decideRequest(assignmentId, requestId, draft);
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
    <PageFrame align="start" title={text.title} lede={context && leadText(context)}>
      {(read === null || read.kind === "signedOut") && <PageState kind="loading" label={text.loading} />}
      {read?.kind === "unavailable" && <PageState kind="error" text={text.unavailable} retryLabel={text.retry} onRetry={() => setAttempt((n) => n + 1)} />}
      {data !== null && (
        <>
          {context && deadlinePassed(context, Date.now()) && (
            <div className="banner" role="status">
              <p><b>{text.passedTitle}</b> {text.passedBody}</p>
              <p className="note">{text.exceptionNote}</p>
            </div>
          )}
          {note !== null && (
            <div className="banner" role={note.tone}>
              <p><b>{note.bold}</b>{note.rest === null ? null : ` ${note.rest}`}</p>
            </div>
          )}
          {requestNote !== null && (
            <div className="banner" role={requestNote.tone} data-testid="n13-request-note">
              <p><b>{requestNote.bold}</b>{requestNote.rest === null ? null : ` ${requestNote.rest}`}</p>
            </div>
          )}
          <div className={styles.toggle}>
            <Button ref={toggle} aria-expanded={expanded} aria-controls={formId} disabled={busy}
              onClick={() => setExpanded(!expanded)}>{expanded ? text.hideForm : text.formTitle}</Button>
          </div>
          <section id={formId} aria-label={text.formTitle} hidden={!expanded} className={styles.editor}>
            <CalmGroup foldable={false} headingLevel={2} heading={text.formTitle}>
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
              <div className="sb-acts">
                <Button onClick={() => void submit()} busy={busy}>{busy ? text.saving : text.save}</Button>
                <a className="btn secondary" href={appHref(base, "/nastavnik/moji-kolegiji")}>{text.cancel}</a>
              </div>
            </CalmGroup>
          </section>
          <div className={styles.overview}>
            <RequestsInbox read={requests} nameOf={requestName} decide={decide} onRetry={() => setAttempt((n) => n + 1)} disabled={busy} />
            {sharedDue !== null && <div className={styles.deadline}>
              <span>{text.sharedDeadline}</span>
              <time dateTime={sharedDue}>{momentHr(sharedDue)}</time>
              <p>{text.sharedNote}</p>
            </div>}
          </div>
          <section aria-label={text.listTitle}>
            <CalmGroup foldable={false} headingLevel={2} heading={text.listTitle}>
              {data.extensions === null ? (
                <>
                  <p className="note" role="alert">{text.listUnavailable}</p>
                  <div className="sb-acts"><Button tone="secondary" onClick={() => setAttempt((n) => n + 1)}>{text.retry}</Button></div>
                </>
              ) : data.extensions.length === 0 ? <p className="note">{text.empty}</p> : (
                <>
                  {canPickOne && (
                    <StudentPick label={text.filter} placeholder={text.filterAll} students={students ?? []} chosen={filter} onChoose={setFilter} />
                  )}
                  {filterByStudent(data.extensions, filter).length === 0 ? <p className="note">{text.filterEmpty}</p> : (
                    <CalmRows label={text.listTitle}>
                      {filterByStudent(data.extensions, filter).map((e) => {
                        const who = whoText(e, students);
                        const leaf = leafDate(e.dueAt);
                        return (
                          <CalmRow key={e.id} marks={{ "data-testid": "n13-extension" }} lead={leaf === null ? undefined : <b>{leaf.day}</b>}
                            title={who} meta={`${text.due} ${momentHr(e.dueAt)}, ${text.wasDue} ${momentHr(e.previousDueAt)}`}
                            details={(
                              <>
                                <p className="meta">{detailText(e)}</p>
                                <p className="meta">{studentSeesText(e)}</p>
                                {e.reasonId === null && <p className="meta">{text.studentSeesHidden}</p>}
                              </>
                            )} />
                        );
                      })}
                    </CalmRows>
                  )}
                  <p className="meta">{text.keptNote}</p>
                </>
              )}
            </CalmGroup>
          </section>
          <section aria-label={text.lateTitle}>
            <CalmGroup foldable={false} headingLevel={2} heading={text.lateTitle}>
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
            </CalmGroup>
          </section>
        </>
      )}
    </PageFrame>
  );
}
