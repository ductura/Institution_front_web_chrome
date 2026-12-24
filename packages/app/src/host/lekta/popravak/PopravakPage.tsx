"use client";

import { ActionRow, Button, Card, FileInput, Notice, PageFrame, Select } from "@ductura/ui";
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react";

import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";

import { popravakMessages as t } from "./messages.hr";
import {
  LEKTA, MAX_FILE_MB, defaultUnit, problemOf, profilesOfUnit, repairedName, runPlan, runRepair, unitsOf,
  type Door, type Plan, type PlanOutcome, type Problem, type RepairedView, type RepairOutcome,
} from "./model";

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));
const label = (map: Record<string, string>, key: string): string => map[key] ?? key;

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
  if (checked === null) return <p>{t.result.notChecked}</p>;
  const { resolved, unresolved, broken } = checked;
  const count = resolved.length + unresolved.length;
  const list = (titles: readonly string[]) => <ul>{titles.map((title) => <li key={title}>{title}</li>)}</ul>;
  return (
    <>
      {broken.length > 0 ? <Notice tone="warn"><p>{t.result.broken}</p>{list(broken)}</Notice> : null}
      {count > 0 ? <p>{fill(t.result.solved, { solved: resolved.length, count })}</p> : null}
      {unresolved.length > 0 ? <><p>{t.result.unresolved}</p>{list(unresolved)}</> : null}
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
  const fileId = useId();

  // A run still going when the page closes is stopped, so nothing keeps reading the file.
  useEffect(() => () => { run.current += 1; door.cancel(); }, [door]);

  // A new choice drops what is shown; a run on the old choice is stopped, not left reading the file.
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
    <PageFrame title={title} lede={t.lead} {...(toolsHref ? { back: { href: toolsHref, label: t.back } } : {})}>
      <Card level={2} title={t.profile.heading}>
        <Select label={t.profile.unit} name="unit" value={unitId} options={units.map((u) => ({ value: u.id, label: u.name }))}
          onChange={(e) => { setUnitId(e.target.value); setProfileId(profilesOfUnit(profiles, e.target.value)[0]?.id ?? ""); changed(); }} />
        <Select label={t.profile.study} name="profile" value={profileId} hint={t.profile.hint}
          options={studies.map((p) => ({
            value: p.id,
            label: `${p.programs.join(", ") || p.unitName}: ${p.workTypes.map((w) => label(t.profile.workTypes, w)).join(", ")} (${label(t.profile.status, p.status)})`,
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
        <Button tone="primary" disabled={busy} onClick={check}>{t.check}</Button>
        {busy ? <Button tone="secondary" onClick={stop}>{t.stop}</Button> : null}
      </ActionRow>
      <p role="status">{status}</p>
      {state.phase === "failed" && state.outcome.status === "nothing" ? <Notice>{t.result.nothing}</Notice> : null}
      {(state.phase === "planned" || state.phase === "repairing") ? (
        <Card level={2} title={t.plan.heading}>
          <p>{state.plan.score === null ? "" : fill(t.plan.score, { score: state.plan.score })}</p>
          {state.plan.items.length === 0 ? <p>{t.plan.none}</p> : (
            <>
              <p>{fill(t.plan.some, { count: state.plan.items.length })}</p>
              <ul>{state.plan.items.map((item) => <li key={item.ruleId}>{item.label}</li>)}</ul>
              <p>{t.plan.note}</p>
              <ActionRow>
                <Button tone="primary" disabled={state.phase === "repairing"} onClick={() => void repair(state.plan)}>{t.repair}</Button>
              </ActionRow>
            </>
          )}
        </Card>
      ) : null}
      {state.phase === "repaired" ? (
        <Card level={2} title={t.result.heading}>
          <p>{fill(t.result.changed, { count: state.outcome.view.changed.length })}</p>
          <ul>{state.outcome.view.changed.map((name) => <li key={name}>{name}</li>)}</ul>
          <p>{state.outcome.view.before !== null && state.outcome.view.after !== null
            ? fill(t.result.scoreLine, { before: state.outcome.view.before, after: state.outcome.view.after }) : t.result.scoreUnknown}</p>
          <Checked checked={state.outcome.view.checked} />
          {state.outcome.view.skipped > 0 ? <p>{fill(t.result.skipped, { count: state.outcome.view.skipped })}</p> : null}
          <p>{t.result.fields}</p>
          <ActionRow>
            <Button tone={state.outcome.view.checked?.broken.length ? "secondary" : "primary"} onClick={() => save(file?.name ?? "rad.docx", state.outcome.view.bytes)}>{t.result.download}</Button>
          </ActionRow>
          <Notice>{t.note}</Notice>
        </Card>
      ) : null}
    </PageFrame>
  );
}
