"use client";

import { ActionRow, Button, Card, Checkbox, FileInput, Notice, PageFrame, Select, Tag } from "@ductura/ui";
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react";

import { povijestMessages as t } from "./messages.hr";
import {
  LEKTA, MAX_FILE_MB, MAX_VERSIONS, MIN_VERSIONS, SHOWN_TASKS, commentsProblemOf, compare, defaultUnit, groupsOf, orderVersions,
  problemOf, profilesOfUnit, readComments, runVersions, setAddressed, unitsOf,
  type CommentTask, type CommentsOutcome, type Door, type Outcome, type PairView, type Problem, type VersionResult,
} from "./model";

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));
const label = <T extends Record<string, string>>(map: T, key: string): string => (map as Record<string, string>)[key] ?? key;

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
      <h4>{fill(r.pairHeading, { from: pair.from + 1, to: pair.to + 1 })}</h4>
      <p>{label(r.link, pair.verdict)}</p>
      {pair.verdict === "weak" ? <Checkbox label={r.confirm} checked={confirmed} onChange={(e) => onConfirm(e.target.checked)} /> : null}
      {!pair.linked ? <p>{r.unlinked}</p> : null}
      {pair.delta && !pair.delta.comparable ? <Notice>{fill(r.notComparable, { reason: label(r.reasons, pair.reason ?? "other") })}</Notice> : null}
      {groups.map((g) => (
        <div key={g.key}>
          <h5>{label(r.groups, g.key)} ({g.total})</h5>
          <p>{label(r.groupHints, g.key)}</p>
          {g.total === 0 ? <p>{r.none}</p> : (
            <ul>
              {g.rows.map((row, i) => <li key={`${row}|${i}`}>{row}</li>)}
            </ul>
          )}
          {g.total > g.rows.length ? <p>{fill(r.more, { shown: g.rows.length, total: g.total })}</p> : null}
        </div>
      ))}
    </section>
  );
}

function Result({ versions }: { versions: VersionResult[] }) {
  const r = t.result;
  const [confirmed, setConfirmed] = useState<ReadonlySet<number>>(new Set());
  const view = useMemo(() => compare(versions, confirmed), [versions, confirmed]);
  const p = view.progress;
  return (
    <Card level={2} title={r.heading}>
      <h3>{r.versionsHeading}</h3>
      <ol aria-label={t.versions.order}>
        {versions.map((v, i) => <li key={`${v.fileName}|${i}`}>{fill(r.versionLine, { n: i + 1, name: v.fileName, score: scoreText(v) })}</li>)}
      </ol>
      <h3>{r.progressHeading}</h3>
      {p === null ? <p>{r.noProgress}</p> : (
        <>
          <p>{fill(r.progressLine, { first: p.firstScore, latest: p.latestScore, best: p.bestScore })}</p>
          <p><Tag tone={p.trend === "down" ? "warn" : "neutral"}>{fill(label(r.trend, p.trend), { delta: Math.abs(p.delta) })}</Tag></p>
        </>
      )}
      {view.pairs.map((pair) => (
        <Pair key={pair.from} pair={pair} versions={versions} confirmed={confirmed.has(pair.from)}
          onConfirm={(on) => setConfirmed((prev) => { const next = new Set(prev); if (on) next.add(pair.from); else next.delete(pair.from); return next; })} />
      ))}
      <Notice>{t.note}</Notice>
    </Card>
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
  const fileId = useId();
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
    <Card level={2} title={c.heading}>
      <p>{c.lead}</p>
      <label htmlFor={fileId}>{c.file}</label>
      <FileInput id={fileId} name="commented" accept=".docx" aria-describedby={`${fileId}-hint`}
        onChange={(e: ChangeEvent<HTMLInputElement>) => { run.current += 1; setReading(false); setFile(e.currentTarget.files?.[0] ?? null); setProblem(null); setOutcome(null); setTasks([]); }} />
      <p id={`${fileId}-hint`}>{fill(c.hint, { mb: MAX_FILE_MB })}</p>
      <ActionRow><Button tone="secondary" disabled={reading} onClick={read}>{c.read}</Button></ActionRow>
      <p role="status" data-part="comments">{status}</p>
      {tasks.length > 0 ? (
        <>
          <ul aria-label={c.listLabel}>
            {tasks.slice(0, SHOWN_TASKS).map((task) => (
              <li key={task.id}>
                <p>{task.text || "—"}</p>
                <p>{task.authorLabel ? fill(c.author, { author: task.authorLabel }) : c.noAuthor}</p>
                <p>{task.anchorKey ? c.anchorFound : c.anchorMissing}</p>
                {task.unsupported ? <p>{c.unsupported}</p> : (
                  <>
                    <p><Tag tone={task.userStatus === "addressed" ? "neutral" : "open"}>{task.userStatus === "addressed" ? c.addressed : c.open}</Tag></p>
                    <p>{c.verification}</p>
                    <Button tone="secondary" onClick={() => setTasks((prev) => setAddressed(prev, task.id, task.userStatus !== "addressed"))}>
                      {task.userStatus === "addressed" ? c.reopen : c.markAddressed}
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
          {tasks.length > SHOWN_TASKS ? <p>{fill(c.more, { shown: SHOWN_TASKS, total: tasks.length })}</p> : null}
          <Notice>{c.note}</Notice>
        </>
      ) : null}
    </Card>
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
  const fileId = useId();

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
    <PageFrame title={title} lede={t.lead} {...(toolsHref ? { back: { href: toolsHref, label: t.back } } : {})}>
      <Card level={2} title={t.profile.heading}>
        <Select label={t.profile.unit} name="unit" value={unitId} options={units.map((u) => ({ value: u.id, label: u.name }))}
          onChange={(e) => { setUnitId(e.target.value); setProfileId(profilesOfUnit(profiles, e.target.value)[0]?.id ?? ""); changed(); }} />
        <Select label={t.profile.study} name="profile" value={profileId} hint={t.profile.hint}
          options={studies.map((p) => ({
            value: p.id,
            label: `${p.programs.join(", ") || p.unitName} · ${p.workTypes.map((w) => label(t.profile.workTypes, w)).join(", ")} (${label(t.profile.status, p.status)})`,
          }))}
          onChange={(e) => { setProfileId(e.target.value); changed(); }} />
      </Card>
      <Card level={2} title={t.versions.heading}>
        <label htmlFor={fileId}>{t.versions.file}</label>
        <FileInput id={fileId} name="versions" accept=".docx" multiple aria-describedby={`${fileId}-hint`}
          onChange={(e: ChangeEvent<HTMLInputElement>) => { setFiles(orderVersions([...(e.currentTarget.files ?? [])])); changed(); }} />
        <p id={`${fileId}-hint`}>{fill(t.versions.hint, { min: MIN_VERSIONS, max: MAX_VERSIONS, mb: MAX_FILE_MB })}</p>
      </Card>
      <ActionRow>
        <Button tone="primary" disabled={state.phase === "running"} onClick={start}>{t.run}</Button>
        {state.phase === "running" ? <Button tone="secondary" onClick={stop}>{t.stop}</Button> : null}
      </ActionRow>
      <p role="status" data-part="versions">{status}</p>
      {state.phase === "outcome" && state.outcome.status === "done" ? <Result versions={state.outcome.versions} /> : null}
      <Comments door={door} />
    </PageFrame>
  );
}
