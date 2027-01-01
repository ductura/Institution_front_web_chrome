"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Card, RouteLoading } from "@ductura/ui";
import { createApi, goToSignIn } from "@/client/api";
import { watchSessionEnd } from "@/client/session-end";
import { browserMarkStore, currentSession, type SessionMark } from "@/client/session-marks";

import { useLocale } from "../../../i18n";
import { oneDot } from "../../../i18n/date-dot";
import { LoadAlert } from "../../states/States";
import { readNotedAssessment, type NotedAssessmentRead } from "./notes";
import { ObjectionPanel } from "../../shared/objection/ObjectionPanel";
import { spacedDate } from "../../settings/region/region";
import { useRegion } from "../../settings/region/use-region";
import { readJournalScope } from "../../../../../../src/components/editor/EditorPage.scope.ts";
import { readSelfCheck, selfCheckKey } from "./self-check";
import { compareSelf, type Comparison } from "./self-compare";

/** The card over a finished read (`null` while it loads). Before a publication it says so; it never shows a level the teacher did not publish. */
export function AssessmentView({ read, retry, objection, ownMarks }: { read: NotedAssessmentRead | null; retry: () => void; objection?: ReactNode; ownMarks?: Comparison }) {
  const { publishedAssessment: t } = useLocale().app;
  const region = useRegion("hr");
  if (read === null || read.kind === "signedOut") return <Card level={2} title={t.heading}><RouteLoading label={t.loading} /></Card>;
  if (read.kind === "unavailable") {
    return <Card level={2} title={t.heading}><div data-testid="assessment-state">
      <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: retry }} /></div></Card>;
  }
  if (read.kind === "empty" || read.kind === "notFound") {
    return <Card level={2} title={t.heading}>
      <p role="status" data-testid="assessment-state">{read.kind === "empty" ? t.empty : t.gone}</p></Card>;
  }
  const byId = new Map([...read.selections, ...read.notes].map((c) => [c.id, c.title]));
  const rows = [...byId].sort((a, b) => a[1].localeCompare(b[1], "hr")).map(([id, title]) => ({
    id, title, level: read.selections.find((s) => s.id === id), note: read.notes.find((n) => n.id === id),
  }));
  return <Card level={2} title={t.heading}>
    <p data-appearance-element="assessment-published" data-testid="assessment-published">{oneDot(t.published.replace("{date}", spacedDate(region.date(read.publishedAt))))}</p>
    {read.corrected && <p data-testid="assessment-corrected">{t.corrected}</p>}
    {rows.length > 0 && <ul data-testid="assessment-levels">
      {rows.map(({ id, title, level: s, note }) => { const own = ownMarks?.get(id); return <li key={id} data-appearance-element="assessment-level" data-testid="assessment-level">
        <strong>{title}</strong>
        {s === undefined ? null : <p>{t.levelOf.replace("{n}", String(s.level + 1))}: <b>{s.label}</b>{s.descriptor === "" ? null : ` ${s.descriptor}`}</p>}
        {note?.notApplicable ? <p>{t.notApplicable}</p> : null}
        {note === undefined || note.explanation === "" ? null : <p style={{ whiteSpace: "pre-wrap" }} data-testid="assessment-note">{note.explanation}</p>}
        {own === undefined ? null : <p data-testid="assessment-self">{t.mine.replace("{status}", t[`mine_${own.status}`])}
          {own.differs ? <> <strong data-testid="assessment-differs">{t.differs}</strong></> : null}</p>}
      </li>; })}
    </ul>}
    {read.feedback !== null && <section data-appearance-element="assessment-feedback" aria-label={t.feedbackHeading}>
      <h4>{t.feedbackHeading}</h4>
      <p style={{ whiteSpace: "pre-wrap" }} data-testid="assessment-feedback">{read.feedback}</p>
    </section>}
    {objection}
  </Card>;
}

/** The signed-in student's own self-check of the published rubric version, kept in this browser (OC-37). */
function useOwnCheck(read: NotedAssessmentRead | null, assignmentId: string | undefined): Comparison | undefined {
  const [found, setFound] = useState<{ read: NotedAssessmentRead; marks: Comparison } | null>(null);
  useEffect(() => {
    if (assignmentId === undefined || read?.kind !== "ready") return;
    let live = true;
    void readJournalScope().then((who) => {
      if (!live || who.kind !== "scope") return;
      const check = readSelfCheck(window.localStorage, selfCheckKey(who.scope, assignmentId, read.rubricVersion));
      setFound({ read, marks: compareSelf(read.selections, check) });
    }).catch(() => undefined);
    return () => { live = false; };
  }, [read, assignmentId]);
  return found !== null && found.read === read ? found.marks : undefined;
}

/** What the teacher published for one work, read once the work is confirmed; signs in again when the session is gone. */
export function PublishedAssessment({ documentId, here, session, assignmentId }: { documentId: string; here: string; session?: SessionMark; assignmentId?: string }) {
  const { exerciseRubricDefaults } = useLocale().app;
  const [state, setState] = useState<{ documentId: string; read: NotedAssessmentRead } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const api = useMemo(() => createApi(), []);
  // Stable: the objection panel reads again, emptying its form, whenever this changes.
  const signIn = useCallback(() => goToSignIn(here), [here]);
  useEffect(() => {
    let live = true;
    setState(null);
    // When the session ends (another tab signs out, another account signs in) the loaded assessment goes and a late answer is dropped.
    const watcher = watchSessionEnd(session ?? currentSession(browserMarkStore()), () => {
      setState({ documentId, read: { kind: "signedOut" } });
    });
    if (!watcher.ended()) {
      void readNotedAssessment(createApi(), documentId, exerciseRubricDefaults).then((read) => {
        if (!live || watcher.ended()) return;
        if (read.kind === "signedOut") return goToSignIn(here);
        setState({ documentId, read });
      });
    }
    return () => { live = false; watcher.close(); };
  }, [documentId, here, attempt, exerciseRubricDefaults, session]);
  const read = state?.documentId === documentId ? state.read : null;
  const ownMarks = useOwnCheck(read, assignmentId);
  // Stable, or every re-render of this card would make the objection panel read again.
  if (read?.kind === "signedOut") return null;
  const criteria = read?.kind === "ready" ? read.selections.map((s) => ({ id: s.id, title: s.title })) : [];
  // NF-N-PRIGOVOR-WEB: the objection belongs to the published assessment, so it is offered only once one is shown.
  const objection = read?.kind === "ready"
    ? <ObjectionPanel key={`${documentId}:${read.publishedAt}`} documentId={documentId} call={api} criteria={criteria} onSignedOut={signIn} /> : undefined;
  return <AssessmentView read={read} retry={() => setAttempt((n) => n + 1)} objection={objection} ownMarks={ownMarks} />;
}
