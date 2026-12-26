"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { Nastavi } from "../nastavi/Nastavi";
import { Files, Fold, Rules, Run, Sheet, ToolPage, Work, figures, fill, label } from "../tool/Tool";
import styles from "../tool/tool.module.css";
import { ICONS } from "../../student/look/Look";
import look from "../../student/look/look.module.css";
import { izvjestajMessages as t } from "./messages.hr";
import {
  LEKTA, MAX_FILE_MB, defaultUnit, problemOf, profilesOfUnit, runReport, unitsOf,
  type Door, type Outcome, type Problem, type View,
} from "./model";
import { useRememberedProfile } from "../tool/remember";

function problemText(problem: Problem): string {
  switch (problem.kind) {
    case "noFile": return t.problem.noFile;
    case "notDocx": return fill(t.problem.notDocx, { name: problem.fileName });
    case "tooBig": return fill(t.problem.tooBig, { name: problem.fileName, mb: MAX_FILE_MB });
    case "noProfile": return t.problem.noProfile;
  }
}

const share = (earned: number, max: number) => ({ "--part": `${max > 0 ? Math.round((earned / max) * 100) : 0}%` }) as CSSProperties;

/** A detail in which Lekta strings several requests after one another is a list. */
function Detail({ text }: { text: string }) {
  const parts = text.split("•").map((part) => part.trim()).filter((part) => part !== "");
  return parts.length < 2 ? <p>{text}</p> : <ul className={styles.plain}>{parts.map((part) => <li key={part}>{part}</li>)}</ul>;
}

/** "Preuzmi kao PDF" is the browser's own print window over the sheet alone (tool.module.css); nothing is sent. */
function savePdf(sheet: Element | null | undefined): void {
  // What is folded belongs in the file too: every group of findings and the list of all checks.
  sheet?.querySelectorAll("details").forEach((part) => part.setAttribute("open", ""));
  window.print();
}

function Result({ view }: { view: View }) {
  const r = t.result;
  const paper = useRef<HTMLDivElement>(null);
  const groups = (["error", "warning", "info"] as const).map((severity) => ({ severity, rows: view.findings.filter((f) => f.severity === severity) })).filter((g) => g.rows.length > 0);
  // The findings fold by severity. On a wide window the heaviest group is open; on a phone the student opens one with a tap.
  const wide = typeof window.matchMedia === "function" && window.matchMedia("(min-width: 641px)").matches;
  return (
    <div ref={paper} className={styles.printable}>
    <Sheet title={r.heading}>
      <p>{fill(r.forFile, { name: view.fileName, profile: view.profile })}</p>
      <div className={styles.measure}>
        <div>
          <h3>{r.score}</h3>
          <p className={styles.score}>{view.score === null ? r.noScore : figures(r.scoreValue, { score: view.score })}</p>
        </div>
        <div>
          <h3>{r.categoriesHeading}</h3>
          <ul className={styles.parts}>
            {view.categories.map((c) => (
              <li key={c.key}><span>{label(r.categories, c.key)}</span> <i style={share(c.earned, c.max)} /> <span>{fill(r.categoryLine, { earned: c.earned, max: c.max })}</span></li>
            ))}
          </ul>
        </div>
      </div>
      <h3>{r.statsHeading}</h3>
      <dl className={styles.stats}>{view.stats.map((s) => <div key={s.key}><dt>{label(r.stats, s.key)}</dt><dd>{s.value}</dd></div>)}</dl>
      <h3>{r.findingsHeading}</h3>
      {view.findingsTotal === 0 ? <p className={styles.say}>{r.findingsNone}</p> : (
        <>
          {groups.map((g, i) => (
            <Fold key={g.severity} open={wide && i === 0} name={<h4 data-severity={g.severity}>{r.severities[g.severity]} <span>{g.rows.length}</span></h4>}>
              <ul className={styles.found}>
                {g.rows.map((f, i) => (
                  <li key={`${f.title}|${f.where}|${i}`}>
                    <strong>{f.title}</strong>
                    {f.detail ? <Detail text={f.detail} /> : null}
                    {f.where ? <small>{fill(r.where, { where: f.where })}</small> : null}
                  </li>
                ))}
              </ul>
            </Fold>
          ))}
          {view.findingsTotal > view.findings.length ? <p>{fill(r.more, { shown: view.findings.length, total: view.findingsTotal })}</p> : null}
        </>
      )}
      <Fold className={styles.checks} name={`${r.checksHeading} (${view.checksTotal})`}>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead><tr><th scope="col">{r.checkColumns.title}</th><th scope="col">{r.checkColumns.status}</th><th scope="col">{r.checkColumns.points}</th></tr></thead>
            <tbody>
              {view.checks.map((c, i) => (
                <tr key={`${c.title}|${i}`}>
                  <th scope="row">{c.title}{c.detail ? <small>{c.detail}</small> : null}</th>
                  <td>{label(r.status, c.status)}</td>
                  <td>{c.scored ? fill(r.checkPoints, { earned: c.earned, max: c.max }) : r.checkUnscored}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {view.checksTotal > view.checks.length ? <p>{fill(r.more, { shown: view.checks.length, total: view.checksTotal })}</p> : null}
      </Fold>
      <p className={styles.end}>{t.note}</p>
    </Sheet>
    <div className={styles.save}>
      <button type="button" className={look.btn} onClick={() => savePdf(paper.current)}>{r.savePdf}{ICONS.arrow}</button>
      <p>{r.savePdfHint}</p>
    </div>
    </div>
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

  // A report still being made when the page closes is stopped, so nothing keeps reading the file.
  useEffect(() => () => { run.current += 1; door.cancel(); }, [door]);

  // A new choice drops the shown report; a run on the old choice is stopped, not left reading the file.
  const keepProfile = useRememberedProfile(profiles, (unit, profile) => { setUnitId(unit); setProfileId(profile); });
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

  const done = state.phase === "outcome" && state.outcome.status === "done" ? state.outcome.view : null;
  return (
    <ToolPage title={title} text={t} toolsHref={toolsHref}>
      <Work kind="report" form={
        <>
          <div>
            <h2>{t.work.heading}</h2>
            <Files name="work" text={t.work.file} hint={fill(t.work.hint, { mb: MAX_FILE_MB })} onFiles={(files) => { setFile(files[0] ?? null); changed(); }} />
          </div>
          <Rules text={t.profile} units={units} unitId={unitId} studies={studies} profileId={profileId}
            onUnit={(id) => { const first = profilesOfUnit(profiles, id)[0]?.id ?? ""; setUnitId(id); setProfileId(first); keepProfile(first); changed(); }}
            onProfile={(id) => { setProfileId(id); keepProfile(id); changed(); }} />
          <Run text={t.run} busy={state.phase === "running"} onRun={() => void start()} stop={t.stop} onStop={stop} status={status} />
          {continueInDuctura && file !== null && done !== null ? <Nastavi file={file} /> : null}
          <p className={styles.private}>{t.privacy}</p>
        </>
      }>
        {done === null ? null : <Result view={done} />}
      </Work>
    </ToolPage>
  );
}
