"use client";

// ED-77 (paritet, prototip tools.js „DANAŠNJA SESIJA”): the footer of the right panel. Without a session it offers
// "Započni sesiju pisanja"; the dialog sets a small goal; while it runs the footer shows words and minutes against
// the goal, and "Završi" opens the summary by chapter with the last sessions. Kept on this device, per person.
import { useEffect, useRef, useState } from "react";
import { Button, Dialog, SegmentedControl } from "@ductura/ui";
import { useLocalEditor, useLocalSignedOut, useLocalSubmitted } from "@/components/editor/LocalDocument";

import { readReviewDoc } from "../../../../../../src/components/editor/review/model";
import { momentHr } from "../../student/work/frame";
import { registerSessionTasks, type SessionTask, WRITING_SESSION_EVENT } from "./session-request";
import { publishSessionGoal } from "./session-goal";
import { writingSessionHr as t } from "./messages.hr";
import {
  appendLog, DEFAULT_GOAL, loadLog, loadSession, MINUTE_GOALS, minutesOf, recentSessions, saveSession, startSession,
  summarize, totalWords, WORD_GOALS, type LoggedSession, type OpenSession, type SessionStorage, type SessionSummary,
} from "./session-model";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

const browserStorage = (): SessionStorage | null => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };

/** Words of the open work, read again on every change of the text while `live`. */
function useWords(editor: Editor | null | undefined, live: boolean): number | null {
  const [words, setWords] = useState<number | null>(null);
  useEffect(() => {
    if (!live || !editor || editor.isDestroyed) {
      setWords(null);
      return;
    }
    // A stored revision arrives with preventUpdate. Count that transaction too,
    // but skip selection-only transactions that keep the same document.
    let previous: Editor["state"]["doc"] | undefined;
    const update = () => {
      const doc = editor.state.doc;
      if (doc === previous) return;
      previous = doc;
      setWords(totalWords(readReviewDoc(doc)));
    };
    update();
    editor.on("transaction", update);
    return () => { editor.off("transaction", update); };
  }, [editor, live]);
  return words;
}

/** The time now, refreshed every 30 seconds while `live` (the prototype's footer interval). */
function useNow(live: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [live]);
  return now;
}

type Props = {
  editor: Editor | null | undefined;
  /** No row of its own: only the dialogs, asked by "Pronađi alat". */
  quiet?: boolean;
  /** The person's journal scope: what is kept on this device is kept under it. */
  scope: string;
  workId: string;
  /** A submitted work, or a signed-out session: no footer. */
  readOnly: boolean;
};

export function WritingSessionHost(props: Props) {
  if (props.readOnly) return null;
  return <Session key={JSON.stringify([props.scope, props.workId])} {...props} />;
}

function Session({ editor, scope, workId, quiet = false }: Props) {
  const [task, setTask] = useState<SessionTask | null>(null);
  const [session, setSession] = useState<OpenSession | null>(null);
  const [log, setLog] = useState<readonly LoggedSession[]>([]);
  const [asking, setAsking] = useState(false);
  const [goal, setGoal] = useState<{ words: number; minutes: number }>({ ...DEFAULT_GOAL });
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  useEffect(() => {
    const storage = browserStorage();
    setSession(loadSession(storage, scope, workId));
    setLog(loadLog(storage, scope, workId));
  }, [scope, workId]);
  useEffect(() => {
    setTask(null);
    setAsking(false);
    setSummary(null);
  }, [editor]);
  useEffect(() => {
    if (!editor || editor.isDestroyed || summary) return;
    return registerSessionTasks(editor, session ? { activeId: task?.id ?? null } : {
      offer: (candidate) => {
        if (asking || editor.isDestroyed || !editor.isEditable) return;
        setTask(candidate);
        setAsking(true);
      },
    });
  }, [editor, asking, summary, session, task]);
  // The palette's request: with no session it opens the goal dialog, with one running it ends it.
  const act = useRef<(kind: unknown) => void>(() => undefined);
  useEffect(() => {
    const on = (event: Event) => act.current((event as CustomEvent<unknown>).detail);
    window.addEventListener(WRITING_SESSION_EVENT, on);
    return () => window.removeEventListener(WRITING_SESSION_EVENT, on);
  }, []);
  const words = useWords(editor, session !== null);
  const now = useNow(session !== null);
  // STUD-2: the rail's meter reads the words written in the session against its goal ("Današnji cilj").
  const written = session && words !== null ? words - session.startWords : null;
  useEffect(() => {
    publishSessionGoal(session && written !== null ? { written, goal: session.goalWords } : null);
  }, [session, written]);
  useEffect(() => () => publishSessionGoal(null), []);
  const cancel = () => {
    setAsking(false);
    setTask(null);
  };
  const closeSummary = () => {
    setSummary(null);
    setTask(null);
  };

  const begin = () => {
    if (!editor || editor.isDestroyed || session || (task && !editor.isEditable)) return;
    const existing = loadSession(browserStorage(), scope, workId);
    if (existing) {
      cancel();
      setSession(existing);
      return;
    }
    const next = startSession(readReviewDoc(editor.state.doc), goal, Date.now());
    saveSession(browserStorage(), scope, workId, next);
    setSession(next);
    setAsking(false);
  };
  const finish = () => {
    if (!session || !editor || editor.isDestroyed) return;
    const at = Date.now();
    const done = summarize(session, readReviewDoc(editor.state.doc), at);
    const storage = browserStorage();
    setLog(appendLog(storage, scope, workId, { endedAt: at, words: done.words, minutes: done.minutes }));
    saveSession(storage, scope, workId, null);
    setSession(null);
    setSummary(done);
  };

  act.current = (kind) => {
    if (kind === "start" && !session && editor) setAsking(true);
    if (kind === "end" && session) finish();
  };

  const taskDetails = task && <div style={{ overflowWrap: "anywhere" }}>
    <h3>{t.taskTitle}</h3>
    <p>{task.text}</p>
    <p>{t.taskHint}</p>
  </div>;
  const dialogs = <>
      <Dialog sheet open={asking} title={t.dialogTitle} onClose={cancel}
        actions={<><Button tone="quiet" onClick={cancel}>{t.cancel}</Button><Button tone="primary" onClick={begin}>{t.confirm}</Button></>}>
        <p>{t.dialogIntro}</p>
        {asking && taskDetails}
        <h3>{t.words}</h3>
        <SegmentedControl label={t.words} value={String(goal.words)} onChange={(v) => setGoal((g) => ({ ...g, words: Number(v) }))}
          options={WORD_GOALS.map((n) => ({ value: String(n), label: t.wordGoal(n) }))} />
        <h3>{t.time}</h3>
        <SegmentedControl label={t.time} value={String(goal.minutes)} onChange={(v) => setGoal((g) => ({ ...g, minutes: Number(v) }))}
          options={MINUTE_GOALS.map((n) => ({ value: String(n), label: t.minuteGoal(n) }))} />
      </Dialog>
      <Dialog sheet open={summary !== null} title={t.doneTitle} onClose={closeSummary}>
        {summary !== null && <>
          <p>
            <b>{t.doneLead(summary.words, summary.minutes)}</b>
            {summary.goalWords > 0 && ` ${summary.words >= summary.goalWords ? t.goalReached(summary.goalWords) : t.goalLeft(summary.goalWords - summary.words)}`}
          </p>
          {taskDetails}
          <h3>{t.byChapter}</h3>
          {summary.chapters.length === 0 ? <p>{t.noChapterChange}</p> : <ul style={{ listStyle: "none", padding: 0 }}>
            {summary.chapters.map((c) => <li key={c.title} style={{ display: "flex", gap: 8 }}>
              <b style={{ flex: 1 }}>{c.title}</b><span style={{ fontVariantNumeric: "tabular-nums" }}>{t.chapterDelta(c.delta)}</span>
            </li>)}
          </ul>}
          <h3>{t.previous}</h3>
          <ul style={{ listStyle: "none", padding: 0 }}>
            {recentSessions(log).map((s, i) => <li key={`${s.endedAt}-${i}`} style={{ display: "flex", gap: 8 }}>
              <span style={{ flex: 1 }}>{momentHr(new Date(s.endedAt).toISOString()) ?? ""}</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{t.previousRow(s.words, s.minutes)}</span>
            </li>)}
          </ul>
          <p>{t.private}</p>
        </>}
      </Dialog>
  </>;
  // The sample has no session row at the foot of the right panel: "Pronađi alat" starts and ends the session, and the
  // rail's "Današnji cilj" shows its words against the goal. Only the two dialogs are drawn then.
  if (quiet) return dialogs;

  return (
    <div data-writing-session="" role="group" aria-label={t.footer}
      style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", width: "100%" }}>
      {session === null ? <>
        <Button tone="quiet" onClick={() => setAsking(true)} disabled={!editor}>{t.start}</Button>
        <span style={{ color: "var(--ink-3)" }}>{t.startHint}</span>
      </> : <>
        <span data-session-progress="" role="status">
          <b style={{ fontWeight: 600, marginRight: 4 }}>{t.label}</b>
          {t.running((words ?? session.startWords) - session.startWords, session.goalWords, minutesOf(session, now), session.goalMinutes)}
        </span>
        <span style={{ flex: 1 }} />
        <Button onClick={finish}>{t.end}</Button>
      </>}
      {dialogs}
    </div>
  );
}

/**
 * ED-OGL: the session without a row of its own, mounted beside the page's other quiet hosts. It reads the open editor
 * from the page's document provider; a submitted work or a signed-out session has no session.
 */
export function QuietWritingSession({ scope, workId }: { scope: string; workId: string }) {
  const editor = useLocalEditor();
  const signedOut = useLocalSignedOut();
  const submitted = useLocalSubmitted();
  return <WritingSessionHost editor={editor} scope={scope} workId={workId} readOnly={signedOut || submitted} quiet />;
}
