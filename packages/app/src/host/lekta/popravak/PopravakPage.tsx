"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import { ICONS } from "../../student/look/Look";
import look from "../../student/look/look.module.css";
import { Files, Rules, Run, Sheet, ToolPage, Work, figures, fill } from "../tool/Tool";
import styles from "../tool/tool.module.css";
import { popravakMessages as t } from "./messages.hr";
import {
  LEKTA, MAX_FILE_MB, defaultUnit, problemOf, profilesOfUnit, repairedName, runPlan, runRepair, unitsOf,
  type Door, type Plan, type PlanOutcome, type Problem, type RepairedView, type RepairOutcome,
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

type State =
  | { phase: "idle" } | { phase: "problem"; problem: Problem } | { phase: "checking"; percent: number; text: string }
  | { phase: "planned"; plan: Plan } | { phase: "repairing"; plan: Plan; again: boolean }
  | { phase: "stopped" } | { phase: "failed"; outcome: Exclude<PlanOutcome, { status: "planned" }> | Exclude<RepairOutcome, { status: "repaired" }>; plan?: Plan }
  | { phase: "repaired"; plan: Plan; outcome: Extract<RepairOutcome, { status: "repaired" }> };

function failedText(outcome: Extract<State, { phase: "failed" }>["outcome"]): string {
  switch (outcome.status) {
    case "tooLong": return t.outcome.tooLong;
    case "failed": return t.outcome.failed;
    case "nothing": return t.result.nothing;
    case "integrity": return fill(t.outcome.integrity, { problem: outcome.problem });
  }
}

/** What Lekta's second check says of the repaired copy: solved, not solved, and anything the repair broke. */
function Checked({ checked }: { checked: RepairedView["checked"] }) {
  if (checked === null) return <p className={styles.say}>{t.result.notChecked}</p>;
  const { resolved, unresolved, broken } = checked;
  const count = resolved.length + unresolved.length;
  const list = (titles: readonly string[]) => <ul className={styles.plain}>{titles.map((title) => <li key={title}>{title}</li>)}</ul>;
  return (
    <>
      {broken.length > 0 ? <div className={styles.warn} data-tone="warn"><p>{t.result.broken}</p>{list(broken)}</div> : null}
      {count > 0 ? <p className={styles.say}>{fill(t.result.solved, { solved: resolved.length, count })}</p> : null}
      {unresolved.length > 0 ? <><h3>{t.result.unresolved}</h3>{list(unresolved)}</> : null}
    </>
  );
}

/**
 * WEB-LEKTA-POPRAVAK: Lekta's automatic repair of the form of a .docx by the rules of the chosen faculty. The work is
 * read and repaired in this browser only; the repaired copy is a download, the chosen file is never written, and
 * nothing is sent or stored. Only form is repaired, never a sentence.
 */
export default function PopravakPage({ title = t.title, toolsHref, door = LEKTA }: { title?: string; toolsHref?: string; door?: Door }) {
  const profiles = useMemo(() => door.profiles(), [door]);
  const units = useMemo(() => unitsOf(profiles), [profiles]);
  const [unitId, setUnitId] = useState(() => defaultUnit(profiles));
  const studies = useMemo(() => profilesOfUnit(profiles, unitId), [profiles, unitId]);
  const [profileId, setProfileId] = useState(() => profilesOfUnit(profiles, defaultUnit(profiles))[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<State>({ phase: "idle" });
  const [saved, setSaved] = useState("");
  const run = useRef(0);

  // A run still going when the page closes is stopped, so nothing keeps reading the file.
  useEffect(() => () => { run.current += 1; door.cancel(); }, [door]);

  // A new choice drops what is shown; a run on the old choice is stopped, not left reading the file.
  const keepProfile = useRememberedProfile(profiles, (unit, profile) => { setUnitId(unit); setProfileId(profile); });
  const changed = () => {
    run.current += 1;
    if (state.phase === "checking" || state.phase === "repairing") door.cancel();
    setSaved("");
    setState({ phase: "idle" });
  };
  const check = async () => {
    const problem = problemOf(file, profileId);
    if (problem !== null || file === null) { setState({ phase: "problem", problem: problem ?? { kind: "noFile" } }); return; }
    const mine = ++run.current;
    setSaved("");
    setState({ phase: "checking", percent: 0, text: "" });
    const outcome = await runPlan(file, profileId, door, (percent, text) => setState({ phase: "checking", percent, text }), () => run.current === mine);
    if (outcome === null || run.current !== mine) return;
    setState(outcome.status === "planned" ? { phase: "planned", plan: outcome.plan } : { phase: "failed", outcome });
  };
  const repair = async (plan: Plan) => {
    if (file === null) return;
    const mine = ++run.current;
    setState({ phase: "repairing", plan, again: false });
    const outcome = await runRepair(file, profileId, plan, door, () => run.current === mine, () => setState({ phase: "repairing", plan, again: true }));
    if (outcome === null || run.current !== mine) return;
    setState(outcome.status === "repaired" ? { phase: "repaired", plan, outcome } : { phase: "failed", outcome, plan });
  };
  const stop = () => { run.current += 1; door.cancel(); setState({ phase: "stopped" }); };
  const save = (name: string, bytes: Uint8Array) => {
    try {
      downloadBlob(new Blob([new Uint8Array(bytes)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), repairedName(name, t.fileSuffix));
      setSaved(t.result.downloaded);
    } catch {
      setSaved(t.result.downloadFailed);
    }
  };

  const busy = state.phase === "checking" || state.phase === "repairing";
  const status = state.phase === "problem" ? problemText(state.problem)
    : state.phase === "checking" ? (state.text ? fill(t.progress, { text: state.text, percent: Math.round(state.percent) }) : t.checking)
    : state.phase === "repairing" ? (state.again ? t.checkingAgain : t.repairing)
    : state.phase === "stopped" ? t.stopped
    : state.phase === "failed" ? (state.outcome.status === "nothing" ? "" : failedText(state.outcome))
    : saved;

  return (
    <ToolPage title={title} text={t} toolsHref={toolsHref}>
      <Work kind="repair" form={
        <>
          <div>
            <h2>{t.work.heading}</h2>
            <Files name="work" text={t.work.file} hint={fill(t.work.hint, { mb: MAX_FILE_MB })} onFiles={(files) => { setFile(files[0] ?? null); changed(); }} />
          </div>
          <Rules text={t.profile} units={units} unitId={unitId} studies={studies} profileId={profileId}
            onUnit={(id) => { const first = profilesOfUnit(profiles, id)[0]?.id ?? ""; setUnitId(id); setProfileId(first); keepProfile(first); changed(); }}
            onProfile={(id) => { setProfileId(id); keepProfile(id); changed(); }} />
          <Run text={t.check} busy={busy} onRun={() => void check()} stop={t.stop} onStop={stop} status={status}
            again={state.phase === "repairing" || state.phase === "repaired" || (state.phase === "planned" && state.plan.items.length > 0)} />
          <p className={styles.private}>{t.privacy}</p>
        </>
      }>
        {state.phase === "failed" && state.outcome.status === "nothing" ? <div className={styles.sheet}><p>{t.result.nothing}</p></div> : null}
        {state.phase === "planned" || state.phase === "repairing" ? (
          <>
            <Sheet title={t.plan.heading}>
              {state.plan.score === null ? null : <p>{fill(t.plan.score, { score: state.plan.score })}</p>}
              {state.plan.items.length === 0 ? <p className={styles.say}>{t.plan.none}</p> : (
                <>
                  <h3>{fill(t.plan.some, { count: state.plan.items.length })}</h3>
                  <ul className={styles.plain}>{state.plan.items.map((item) => <li key={item.ruleId}>{item.label}</li>)}</ul>
                  <p className={styles.end}>{t.plan.note}</p>
                </>
              )}
            </Sheet>
            {state.plan.items.length === 0 ? null : (
              <div className={styles.after}>
                <button type="button" className={`${look.btn} ${look.main}`} disabled={state.phase === "repairing"} onClick={() => void repair(state.plan)}>{t.repair}</button>
              </div>
            )}
          </>
        ) : null}
        {state.phase === "repaired" ? (
          <>
            <Sheet title={t.result.heading}>
              <p>{fill(t.result.changed, { count: state.outcome.view.changed.length })}</p>
              <p className={styles.turn}>{state.outcome.view.before !== null && state.outcome.view.after !== null
                ? figures(t.result.scoreLine, { before: state.outcome.view.before, after: state.outcome.view.after }) : t.result.scoreUnknown}</p>
              <ul className={styles.plain}>{state.outcome.view.changed.map((name) => <li key={name}>{name}</li>)}</ul>
              <Checked checked={state.outcome.view.checked} />
              {state.outcome.view.skipped > 0 ? <p className={styles.say}>{fill(t.result.skipped, { count: state.outcome.view.skipped })}</p> : null}
              <p className={styles.say}>{t.result.fields}</p>
              <p className={styles.end}>{t.note}</p>
            </Sheet>
            <div className={styles.after}>
              <button type="button" className={state.outcome.view.checked?.broken.length ? look.btn : `${look.btn} ${look.main}`}
                onClick={() => save(file?.name ?? "rad.docx", state.outcome.view.bytes)}>{t.result.download}{state.outcome.view.checked?.broken.length ? ICONS.arrow : null}</button>
            </div>
          </>
        ) : null}
      </Work>
    </ToolPage>
  );
}
