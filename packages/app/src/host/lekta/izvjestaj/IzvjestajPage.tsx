"use client";

import { ActionRow, Button, Card, Details, FileInput, Notice, PageFrame, Select } from "@ductura/ui";
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react";

import { Nastavi } from "../nastavi/Nastavi";
import { izvjestajMessages as t } from "./messages.hr";
import {
  LEKTA, MAX_FILE_MB, defaultUnit, problemOf, profilesOfUnit, runReport, unitsOf,
  type Door, type Outcome, type Problem, type View,
} from "./model";

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));

function problemText(problem: Problem): string {
  switch (problem.kind) {
    case "noFile": return t.problem.noFile;
    case "notDocx": return fill(t.problem.notDocx, { name: problem.fileName });
    case "tooBig": return fill(t.problem.tooBig, { name: problem.fileName, mb: MAX_FILE_MB });
    case "noProfile": return t.problem.noProfile;
  }
}

const label = <T extends Record<string, string>>(map: T, key: string): string => (map as Record<string, string>)[key] ?? key;

function Result({ view }: { view: View }) {
  const r = t.result;
  const groups = (["error", "warning", "info"] as const).map((severity) => ({ severity, rows: view.findings.filter((f) => f.severity === severity) }));
  return (
    <Card level={2} title={r.heading}>
      <p>{fill(r.forFile, { name: view.fileName, profile: view.profile })}</p>
      <h3>{r.score}</h3>
      <p>{view.score === null ? r.noScore : <strong>{fill(r.scoreValue, { score: view.score })}</strong>}</p>
      <h3>{r.categoriesHeading}</h3>
      <ul>
        {view.categories.map((c) => (
          <li key={c.key}>{label(r.categories, c.key)}: {fill(r.categoryLine, { earned: c.earned, max: c.max })}</li>
        ))}
      </ul>
      <h3>{r.statsHeading}</h3>
      <table>
        <tbody>{view.stats.map((s) => <tr key={s.key}><th scope="row">{label(r.stats, s.key)}</th><td>{s.value}</td></tr>)}</tbody>
      </table>
      <h3>{r.findingsHeading}</h3>
      {view.findingsTotal === 0 ? <p>{r.findingsNone}</p> : (
        <>
          {groups.filter((g) => g.rows.length > 0).map((g) => (
            <section key={g.severity} aria-label={r.severities[g.severity]}>
              <h4>{r.severities[g.severity]} ({g.rows.length})</h4>
              <ul>
                {g.rows.map((f, i) => (
                  <li key={`${f.title}|${f.where}|${i}`}>
                    <strong>{f.title}</strong>
                    {f.detail ? <><br />{f.detail}</> : null}
                    {f.where ? <><br />{fill(r.where, { where: f.where })}</> : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {view.findingsTotal > view.findings.length ? <p>{fill(r.more, { shown: view.findings.length, total: view.findingsTotal })}</p> : null}
        </>
      )}
      <Details summary={`${r.checksHeading} (${view.checksTotal})`}>
        <ul>
          {view.checks.map((c, i) => (
            <li key={`${c.title}|${i}`}>
              {c.scored
                ? fill(r.checkLine, { title: c.title, status: label(r.status, c.status), earned: c.earned, max: c.max })
                : fill(r.checkLineUnscored, { title: c.title, status: label(r.status, c.status) })}
              {c.detail ? <><br />{c.detail}</> : null}
            </li>
          ))}
        </ul>
        {view.checksTotal > view.checks.length ? <p>{fill(r.more, { shown: view.checks.length, total: view.checksTotal })}</p> : null}
      </Details>
      <Notice>{t.note}</Notice>
    </Card>
  );
}

type State =
  | { phase: "idle" } | { phase: "problem"; problem: Problem } | { phase: "running"; percent: number; text: string }
  | { phase: "stopped" } | { phase: "outcome"; outcome: Outcome };

/**
 * WEB-LEKTA-DOCX: the student's .docx against the rules of the chosen faculty, by Lekta's own analysis (score,
 * categories, every check and finding). The file is read in this browser only, in Lekta's worker where there is one;
 * the report lives in this page's state and is gone when the page closes. Nothing is sent and nothing is stored.
 * Informative only (D-222).
 */
export default function IzvjestajPage({ title = t.title, toolsHref, door = LEKTA, continueInDuctura = false }: { title?: string; toolsHref?: string; door?: Door; continueInDuctura?: boolean }) {
  const profiles = useMemo(() => door.profiles(), [door]);
  const units = useMemo(() => unitsOf(profiles), [profiles]);
  const [unitId, setUnitId] = useState(() => defaultUnit(profiles));
  const studies = useMemo(() => profilesOfUnit(profiles, unitId), [profiles, unitId]);
  const [profileId, setProfileId] = useState(() => profilesOfUnit(profiles, defaultUnit(profiles))[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<State>({ phase: "idle" });
  const run = useRef(0);
  const fileId = useId();

  // A report still being made when the page closes is stopped, so nothing keeps reading the file.
  useEffect(() => () => { run.current += 1; door.cancel(); }, [door]);

  // A new choice drops the shown report; a run on the old choice is stopped, not left reading the file.
  const changed = () => {
    run.current += 1;
    if (state.phase === "running") door.cancel();
    setState({ phase: "idle" });
  };
  const start = async () => {
    const problem = problemOf(file, profileId);
    if (problem !== null || file === null) { setState({ phase: "problem", problem: problem ?? { kind: "noFile" } }); return; }
    const mine = ++run.current;
    setState({ phase: "running", percent: 0, text: "" });
    const outcome = await runReport(file, profileId, door, (percent, text) => setState({ phase: "running", percent, text }), () => run.current === mine);
    if (outcome !== null && run.current === mine) setState({ phase: "outcome", outcome });
  };
  const stop = () => { run.current += 1; door.cancel(); setState({ phase: "stopped" }); };

  const status = state.phase === "problem" ? problemText(state.problem)
    : state.phase === "running" ? (state.text ? fill(t.progress, { text: state.text, percent: Math.round(state.percent) }) : t.running)
    : state.phase === "stopped" ? t.stopped
    : state.phase === "outcome" && state.outcome.status !== "done" ? t.outcome[state.outcome.status] : "";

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
      <Card level={2} title={t.work.heading}>
        <label htmlFor={fileId}>{t.work.file}</label>
        <FileInput id={fileId} name="work" accept=".docx" aria-describedby={`${fileId}-hint`}
          onChange={(e: ChangeEvent<HTMLInputElement>) => { setFile(e.currentTarget.files?.[0] ?? null); changed(); }} />
        <p id={`${fileId}-hint`}>{fill(t.work.hint, { mb: MAX_FILE_MB })}</p>
      </Card>
      <ActionRow>
        <Button tone="primary" disabled={state.phase === "running"} onClick={start}>{t.run}</Button>
        {state.phase === "running" ? <Button tone="secondary" onClick={stop}>{t.stop}</Button> : null}
      </ActionRow>
      <p role="status">{status}</p>
      {state.phase === "outcome" && state.outcome.status === "done" ? <Result view={state.outcome.view} /> : null}
      {continueInDuctura && file !== null && state.phase === "outcome" && state.outcome.status === "done" ? <Nastavi file={file} /> : null}
    </PageFrame>
  );
}
