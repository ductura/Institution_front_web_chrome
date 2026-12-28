"use client";

import { Checkbox } from "@ductura/ui";
import { useEffect, useMemo, useRef, useState } from "react";

import { ICONS } from "../../student/look/Look";
import look from "../../student/look/look.module.css";
import { Files, Rules, Run, Sheet, ToolPage, Work, fill, label } from "../tool/Tool";
import styles from "../tool/tool.module.css";
import { povijestMessages as t } from "./messages.hr";
import {
  LEKTA, MAX_FILE_MB, MAX_VERSIONS, MIN_VERSIONS, SHOWN_TASKS, commentsProblemOf, compare, defaultUnit, groupsOf, orderVersions,
  problemOf, profilesOfUnit, readComments, runVersions, setAddressed, unitsOf,
  type CommentTask, type CommentsOutcome, type Door, type Outcome, type PairView, type Problem, type VersionResult,
} from "./model";

function problemText(problem: Problem): string {
  switch (problem.kind) {
    case "noFile": return t.problem.noFile;
    case "tooFew": return t.problem.tooFew;
    case "tooMany": return fill(t.problem.tooMany, { max: MAX_VERSIONS });
    case "noProfile": return t.problem.noProfile;
    case "notDocx": return fill(t.problem.notDocx, { name: problem.fileName });
    case "tooBig": return fill(t.problem.tooBig, { name: problem.fileName, mb: MAX_FILE_MB });
  }
}

function commentsProblemText(problem: Problem): string {
  switch (problem.kind) {
    case "notDocx": return fill(t.comments.problem.notDocx, { name: problem.fileName });
    case "tooBig": return fill(t.comments.problem.tooBig, { name: problem.fileName, mb: MAX_FILE_MB });
    default: return t.comments.problem.noFile;
  }
}

const scoreText = (v: VersionResult) => (v.score === null ? t.result.noScore : fill(t.result.scoreValue, { score: v.score }));

function Pair({ pair, versions, confirmed, onConfirm }: { pair: PairView; versions: VersionResult[]; confirmed: boolean; onConfirm: (on: boolean) => void }) {
  const r = t.result;
  const groups = groupsOf(pair, versions);
  return (
    <section aria-label={fill(r.pairHeading, { from: pair.from + 1, to: pair.to + 1 })}>
      <h3>{fill(r.pairHeading, { from: pair.from + 1, to: pair.to + 1 })}</h3>
      <p className={styles.say}>{label(r.link, pair.verdict)}</p>
      {pair.verdict === "weak" ? <Checkbox label={r.confirm} checked={confirmed} onChange={(e) => onConfirm(e.target.checked)} /> : null}
      {!pair.linked ? <p>{r.unlinked}</p> : null}
      {pair.delta && !pair.delta.comparable ? <p className={styles.warn}>{fill(r.notComparable, { reason: label(r.reasons, pair.reason ?? "other") })}</p> : null}
      <div className={styles.groups}>
        {groups.map((g) => (
          <div key={g.key}>
            <h4>{label(r.groups, g.key)} ({g.total})</h4>
            <p>{label(r.groupHints, g.key)}</p>
            {g.total === 0 ? <p>{r.none}</p> : (
              <ul>
                {g.rows.map((row, i) => <li key={`${row}|${i}`}>{row}</li>)}
              </ul>
            )}
            {g.total > g.rows.length ? <p>{fill(r.more, { shown: g.rows.length, total: g.total })}</p> : null}
          </div>
        ))}
      </div>
    </section>
  );
}

/** The measure of each version, from the oldest to the newest, on a scale of 0 to 100. */
function ScorePath({ scores }: { scores: readonly number[] }) {
  const x = (i: number) => 40 + (scores.length === 1 ? 0 : (i * 560) / (scores.length - 1));
  const y = (score: number) => 140 - score * 1.05;
  return (
    <svg className={styles.path} viewBox="0 0 640 160" aria-hidden="true">
      {[0, 50, 100].map((score) => <line key={score} x1="0" x2="640" y1={y(score)} y2={y(score)} />)}
      <polyline points={scores.map((score, i) => `${x(i)},${y(score)}`).join(" ")} />
      {scores.map((score, i) => <g key={i}><circle cx={x(i)} cy={y(score)} r="5" /><text x={x(i)} y={y(score) - 13}>{score}</text></g>)}
    </svg>
  );
}

function Result({ versions }: { versions: VersionResult[] }) {
  const r = t.result;
  const [confirmed, setConfirmed] = useState<ReadonlySet<number>>(new Set());
  const view = useMemo(() => compare(versions, confirmed), [versions, confirmed]);
  const p = view.progress;
  return (
    <Sheet title={r.heading}>
      <h3>{r.versionsHeading}</h3>
      <ol className={styles.versions} aria-label={t.versions.order}>
        {versions.map((v, i) => <li key={`${v.fileName}|${i}`}>{fill(r.versionLine, { n: i + 1, name: v.fileName, score: scoreText(v) })}</li>)}
      </ol>
      <h3>{r.progressHeading}</h3>
      {p === null ? <p className={styles.say}>{r.noProgress}</p> : (
        <>
          <ScorePath scores={versions.flatMap((v) => v.score === null ? [] : [v.score])} />
          <p className={styles.say}>{fill(r.progressLine, { first: p.firstScore, latest: p.latestScore, best: p.bestScore })}</p>
          <p><strong>{fill(label(r.trend, p.trend), { delta: Math.abs(p.delta) })}</strong></p>
        </>
      )}
      {view.pairs.map((pair) => (
        <Pair key={pair.from} pair={pair} versions={versions} confirmed={confirmed.has(pair.from)}
          onConfirm={(on) => setConfirmed((prev) => { const next = new Set(prev); if (on) next.add(pair.from); else next.delete(pair.from); return next; })} />
      ))}
      <p className={styles.end}>{t.note}</p>
    </Sheet>
  );
}

type State =
  | { phase: "idle" } | { phase: "problem"; problem: Problem } | { phase: "running"; n: number; total: number; percent: number; text: string }
  | { phase: "stopped" } | { phase: "outcome"; outcome: Outcome };

function Comments({ door }: { door: Door }) {
  const c = t.comments;
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [reading, setReading] = useState(false);
  const [outcome, setOutcome] = useState<CommentsOutcome | null>(null);
  const [tasks, setTasks] = useState<CommentTask[]>([]);
  const run = useRef(0);
  useEffect(() => () => { run.current += 1; }, []);

  const read = async () => {
    const p = commentsProblemOf(file);
    if (p !== null || file === null) { setProblem(p ?? { kind: "noFile" }); return; }
    const mine = ++run.current;
    setProblem(null); setOutcome(null); setTasks([]); setReading(true);
    const result = await readComments(file, door, () => run.current === mine);
    if (result === null) return;
    setReading(false);
    setOutcome(result);
    if (result.status === "tasks") setTasks(result.tasks);
  };
  const status = problem ? commentsProblemText(problem) : reading ? c.reading
    : outcome?.status === "none" ? c.none : outcome?.status === "failed" ? fill(c.failed, { name: outcome.fileName })
    : outcome?.status === "tasks" ? fill(c.count, { count: tasks.length }) : "";

  return (
    <section className={styles.under} aria-label={c.heading}>
      <h2>{c.heading}</h2>
      <p>{c.lead}</p>
      <Work kind="comments" form={
        <>
          <Files name="commented" text={c.file} hint={fill(c.hint, { mb: MAX_FILE_MB })}
            onFiles={(files) => { run.current += 1; setReading(false); setFile(files[0] ?? null); setProblem(null); setOutcome(null); setTasks([]); }} />
          <div className={styles.run}>
            <button type="button" className={look.btn} disabled={reading} onClick={() => void read()}>{c.read}{ICONS.arrow}</button>
            <p role="status" data-part="comments">{status}</p>
          </div>
        </>
      }>
        {tasks.length > 0 ? (
          <>
            <ul className={styles.tasks} aria-label={c.listLabel}>
              {tasks.slice(0, SHOWN_TASKS).map((task) => (
                <li key={task.id}>
                  <p>{task.text || c.noText}</p>
                  <small>{task.authorLabel ? fill(c.author, { author: task.authorLabel }) : c.noAuthor}</small>
                  <small>{task.anchorKey ? c.anchorFound : c.anchorMissing}</small>
                  <small>{task.unsupported ? c.unsupported : c.verification}</small>
                  {task.unsupported ? null : (
                    <div>
                      <strong>{task.userStatus === "addressed" ? c.addressed : c.open}</strong>
                      <button type="button" className={look.btn} onClick={() => setTasks((prev) => setAddressed(prev, task.id, task.userStatus !== "addressed"))}>
                        {task.userStatus === "addressed" ? c.reopen : c.markAddressed}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {tasks.length > SHOWN_TASKS ? <p>{fill(c.more, { shown: SHOWN_TASKS, total: tasks.length })}</p> : null}
            <p className={styles.private}>{c.note}</p>
          </>
        ) : null}
      </Work>
    </section>
  );
}

/**
 * WEB-LEKTA-POVIJEST: the student's own versions of a work (.docx) measured one after another by Lekta under one set of
 * rules, with the score through them and what was resolved, stayed or appeared between neighbours; and the mentor's Word
 * comments of one file as the student's tasks. Files are read in this browser only; everything lives in this page's state
 * and is gone when the page closes. Nothing is sent and nothing is stored. Informative only (D-222).
 */
export default function PovijestPage({ title = t.title, toolsHref, door = LEKTA }: { title?: string; toolsHref?: string; door?: Door }) {
  const profiles = useMemo(() => door.profiles(), [door]);
  const units = useMemo(() => unitsOf(profiles), [profiles]);
  const [unitId, setUnitId] = useState(() => defaultUnit(profiles));
  const studies = useMemo(() => profilesOfUnit(profiles, unitId), [profiles, unitId]);
  const [profileId, setProfileId] = useState(() => profilesOfUnit(profiles, defaultUnit(profiles))[0]?.id ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [state, setState] = useState<State>({ phase: "idle" });
  const run = useRef(0);

  // A comparison still being made when the page closes is stopped, so nothing keeps reading the files.
  useEffect(() => () => { run.current += 1; door.cancel(); }, [door]);

  // A new choice drops the shown comparison; a run on the old choice is stopped, not left reading the files.
  const changed = () => {
    run.current += 1;
    if (state.phase === "running") door.cancel();
    setState({ phase: "idle" });
  };
  const start = async () => {
    const problem = problemOf(files, profileId);
    if (problem !== null) { setState({ phase: "problem", problem }); return; }
    const mine = ++run.current;
    const total = files.length;
    setState({ phase: "running", n: 1, total, percent: 0, text: "" });
    const outcome = await runVersions(files, profileId, door,
      (index, percent, text) => setState({ phase: "running", n: index + 1, total, percent, text }), () => run.current === mine);
    if (outcome !== null && run.current === mine) setState({ phase: "outcome", outcome });
  };
  const stop = () => { run.current += 1; door.cancel(); setState({ phase: "stopped" }); };

  const status = state.phase === "problem" ? problemText(state.problem)
    : state.phase === "running" ? (state.text ? fill(t.progress, { n: state.n, total: state.total, text: state.text, percent: Math.round(state.percent) }) : fill(t.progressBare, { n: state.n, total: state.total }))
    : state.phase === "stopped" ? t.stopped
    : state.phase === "outcome" && state.outcome.status !== "done" ? fill(t.outcome[state.outcome.status], { name: state.outcome.fileName }) : "";

  return (
    <ToolPage title={title} text={t} toolsHref={toolsHref}>
      <Work kind="history" form={
        <>
          <div>
            <h2>{t.versions.heading}</h2>
            <Files name="versions" text={t.versions.file} hint={fill(t.versions.hint, { min: MIN_VERSIONS, max: MAX_VERSIONS, mb: MAX_FILE_MB })} multiple
              onFiles={(chosen) => { setFiles(orderVersions(chosen)); changed(); }} />
          </div>
          <Rules text={t.profile} units={units} unitId={unitId} studies={studies} profileId={profileId}
            onUnit={(id) => { setUnitId(id); setProfileId(profilesOfUnit(profiles, id)[0]?.id ?? ""); changed(); }}
            onProfile={(id) => { setProfileId(id); changed(); }} />
          <Run text={t.run} busy={state.phase === "running"} onRun={() => void start()} stop={t.stop} onStop={stop} status={status} part="versions" />
          <p className={styles.private}>{t.privacy}</p>
        </>
      }>
        {state.phase === "outcome" && state.outcome.status === "done" ? <Result versions={state.outcome.versions} /> : null}
      </Work>
      <Comments door={door} />
    </ToolPage>
  );
}
