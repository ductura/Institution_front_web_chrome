"use client";

// F4-EDI-R14: /rad/<assignmentId>/nastavnik, the student's own published text in the shared teacher reader.
import { notFound, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { appHref } from "../../../../../../../src/components/index.ts";
import EditorPage, { SheetNote, SheetRetry } from "../../../../../../../src/components/editor/EditorPage.tsx";
import { assignmentIdOf, editorWorkRead, type EditorWorkRead } from "../../../../../../../src/components/editor/EditorPage.read.ts";
import WorkspaceTopBar from "../../../../../../../src/components/editor/WorkspaceTopBar.tsx";
import TeacherViewSheet from "../../../../../../../src/components/student/TeacherViewSheet.tsx";
import { createApi, goToSignIn } from "../../../../../../../src/client/api.ts";
import type { SessionMark } from "../../../../../../../src/client/session-marks.ts";
import { withMentoredAssignments } from "../../../../../../../src/components/student/mentored-assignments.ts";
import { messagesHr as shared } from "../../../../../../../src/lib/i18n/messages.hr.ts";

import { nextPath } from "../../../../bases";
import { useHost } from "../../../context";
import { ShellView } from "../../../editor/shell/ShellView";
import { DeniedState } from "../../../states/States";
import { ReadOnlySheetText } from "../../../editor/readonly/ReadOnlySheetText";
import { momentHr } from "../frame";
import heading from "./heading.module.css";
import { teacherViewText as t } from "./messages.hr";
import { publishedDocumentIdOf, rowsOf } from "./model";
import StudentFacts, { StudentTimeline, useStudentSummary } from "./StudentFacts";

const NONE = { params: undefined, query: undefined, body: undefined } as const;
const UNREACHED = { ok: false, status: 0 } as const;

type PreviewRead = {
  readonly assignmentId: string;
  readonly work: EditorWorkRead;
  readonly reader?: { readonly documentId: string; readonly session: SessionMark };
};

export default function TeacherViewPage({ assignmentId: raw }: { assignmentId: string }) {
  const { base } = useHost();
  const router = useRouter();
  const id = assignmentIdOf(raw);
  const [loaded, setLoaded] = useState<PreviewRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (id === null) return;
    let live = true;
    setLoaded(null);
    void (async () => {
      const client = withMentoredAssignments(createApi());
      const [assignments, state] = await Promise.all([
        client("student.assignments.get", NONE).catch(() => UNREACHED),
        client("student.assignment-work.get", NONE).catch(() => UNREACHED),
      ]);
      if (!live) return;
      const work = editorWorkRead(id, assignments as never, state as never, { refusals: true });
      if (work.kind !== "ready" || work.workState === "not_started") {
        setLoaded({ assignmentId: id, work });
        return;
      }

      // Bind the live reader to this session before looking up its own document.
      const at = Date.now();
      const me = await client("profile.me.get", NONE).catch(() => UNREACHED);
      if (!live) return;
      if (!me.ok) {
        setLoaded({ assignmentId: id, work: me.status === 401 ? { kind: "signedOut" } : work });
        return;
      }

      const works = await client("student-work.works.get", NONE).catch(() => UNREACHED);
      if (!live) return;
      if (!works.ok && (works.status === 401 || works.status === 403)) {
        setLoaded({ assignmentId: id, work: { kind: works.status === 401 ? "signedOut" : "denied" } });
        return;
      }
      const documentId = works.ok ? publishedDocumentIdOf(id, works.body.works) : null;
      setLoaded({
        assignmentId: id, work,
        ...(documentId === null ? {} : { reader: { documentId, session: { tag: me.body.sessionTag, at } } }),
      });
    })();
    return () => { live = false; };
  }, [id, attempt]);

  const current = loaded?.assignmentId === id ? loaded : null;
  const read = current?.work ?? null;
  const summary = useStudentSummary(current?.reader?.documentId ?? null);
  if (id === null || read?.kind === "notFound") notFound();
  const here = appHref(base, `/student/radni-prostor/${id}/kako-vidi-nastavnik`);
  const writeHref = appHref(base, `/student/radni-prostor/${id}`);
  if (read?.kind === "signedOut") { goToSignIn(here); return null; }
  if (read?.kind === "noticeFirst") { router.replace(nextPath(base, `/student/zadatak/${id}`)); return null; }
  // Design alignment 27. 11. 2026. (A3): a 403 is not a read error; the heading and the way back to one's own space.
  if (read?.kind === "denied") {
    return <main className="page" id="sadrzaj" tabIndex={-1}>
      <DeniedState title={shared.access.deniedTitle} backLabel={shared.access.backToOwn} backHref={appHref(base, "/")} />
    </main>;
  }
  const back = <p><a href={writeHref}>{t.back}</a></p>;
  const replayHref = appHref(base, `/student/radni-prostor/${id}/reprodukcija`);
  const rows = read === null ? null : rowsOf(read);
  const reader = current?.reader;
  const facts = rows === null ? null : (
    <div className="page">
      {reader !== undefined && <StudentFacts assignmentId={id} documentId={reader.documentId} summary={summary} replayHref={replayHref} />}
      <section aria-labelledby="tv-facts">
        <h2 id="tv-facts">{t.facts}</h2>
        <dl>
          <dt>{t.task}</dt><dd>{rows.title}</dd>
          <dt>{t.course}</dt><dd>{rows.course}</dd>
          <dt>{t.due}</dt><dd>{momentHr(rows.dueAt) ?? "—"}</dd>
          <dt>{t.state}</dt><dd>{t.states[rows.workState]}</dd>
        </dl>
      </section>
      <section aria-labelledby="tv-seen">
        <h2 id="tv-seen">{t.seen}</h2>
        <p>{t.seenLead}</p>
        <ul>
          <li><a href={appHref(base, `/student/radni-prostor/${id}/podrijetlo-teksta`)}>{t.origin}</a></li>
          <li><a href={appHref(base, `/student/radni-prostor/${id}/reprodukcija`)}>{t.replay}</a></li>
        </ul>
      </section>
    </div>
  );
  const topBar = (
    <ShellView mode="teacher" editable={false} teacherHref={here} writeHref={writeHref}>
      <WorkspaceTopBar assignmentId={id} base={base} title={rows?.title ?? null} subtitle={rows?.course} compact readOnly />
    </ShellView>
  );
  if (reader !== undefined) {
    return <TeacherViewSheet key={reader.documentId} documentId={reader.documentId} session={reader.session}
      heading={<><header className={heading.bar}>
        <a className={heading.back} href={writeHref}><span aria-hidden="true">←</span>{t.back}</a>
        <h1>{rows?.title ?? t.title}</h1>
        <span className={heading.view}>{t.title}</span>
      </header><StudentTimeline documentId={reader.documentId} summary={summary} replayHref={replayHref} /></>} workspace={{ header: topBar, details: facts, rail: {
        heading: rows?.title ?? t.title, sub: rows?.course, panelLabel: t.panelWork,
        rows: [{ key: "origin", label: t.origin, href: appHref(base, `/student/radni-prostor/${id}/podrijetlo-teksta`) },
          { key: "replay", label: t.replay, href: replayHref }],
        foot: { key: "back", label: t.back, href: writeHref },
      } }}
      renderText={(document, marks) => <ReadOnlySheetText document={document} marks={marks} />} />;
  }
  const retry = <SheetRetry label={t.retry} onRetry={() => setAttempt((n) => n + 1)} />;
  return (
    <EditorPage course={rows?.course ?? null} title={t.title} topBar={topBar} status={null} aside={facts}>
      {back}
      {read === null ? <p role="status">{t.loading}</p>
        : rows === null ? <><p role="alert">{t.unavailable}</p>{retry}</>
        : rows.workState === "not_started" ? <SheetNote>{t.states.not_started}</SheetNote>
        : <><SheetNote>{t.textUnavailable}</SheetNote>{retry}</>}
    </EditorPage>
  );
}
