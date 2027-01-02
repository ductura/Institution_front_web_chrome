"use client";

import { Button, Checkbox, OptionGroup, TextField } from "@ductura/ui";
import { useEffect, useMemo, useState } from "react";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "@/components/shell/nav";

import { useHost } from "../../context";
import { deductionLine, pointsRuleHr } from "./messages.hr";
import { readSettings, saveSettings, type Call, type Deduction, type Settings } from "./port";

const t = pointsRuleHr.settings;
type Form = { sum: boolean; late: boolean; kind: Deduction["kind"]; percent: string; afterHours: string };

const formOf = ({ sumPoints, lateDeduction: d }: Settings): Form => ({
  sum: sumPoints, late: d !== null, kind: d?.kind ?? "per_day", percent: d === null ? "" : String(d.percent),
  afterHours: d?.kind === "threshold" ? String(d.afterHours) : "0",
});

const whole = (text: string, min: number, max: number): number | null => {
  const value = /^\d{1,3}$/.test(text.trim()) ? Number(text) : NaN;
  return value >= min && value <= max ? value : null;
};

/** The deduction the form says; undefined when its numbers do not fit. */
export function deductionOf(form: Form): Deduction | null | undefined {
  if (!form.late) return null;
  const percent = whole(form.percent, 1, 100);
  if (percent === null) return undefined;
  if (form.kind === "per_day") return { kind: "per_day", percent };
  const afterHours = whole(form.afterHours, 0, 720);
  return afterHours === null ? undefined : { kind: "threshold", afterHours, percent };
}

/** The two settings of a published assignment, both off until its teacher switches them on. */
export default function AssignmentPointsRule({ assignmentId, client }: { assignmentId: string; client?: Call }) {
  const { base } = useHost();
  const call = useMemo(() => client ?? createApi(), [client]);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    void readSettings(call, assignmentId).then((found) => { if (live) setForm(found && formOf(found)); });
    return () => { live = false; };
  }, [call, assignmentId]);

  if (form === null) return null;
  const change = (next: Partial<Form>) => { setForm({ ...form, ...next }); setNote(null); };
  const deduction = deductionOf(form);

  async function save() {
    if (form === null || busy) return;
    if (deduction === undefined) return setNote({ ok: false, text: t.invalid });
    setBusy(true); setNote(null);
    const saved = await saveSettings(call, assignmentId, { sumPoints: form.sum, lateDeduction: deduction });
    setBusy(false);
    if (saved === "signedOut") return goToSignIn(appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/uredi`));
    if (saved === null) return setNote({ ok: false, text: t.failed });
    setForm(formOf(saved)); setNote({ ok: true, text: t.saved });
  }

  return (
    <details data-setting="">
      <summary>{t.heading}</summary>
      <div className="card">
        <Checkbox label={t.sum} checked={form.sum} disabled={busy} onChange={(e) => change({ sum: e.target.checked })} />
        <Checkbox label={t.late} hint={t.lateHint} checked={form.late} disabled={busy} onChange={(e) => change({ late: e.target.checked })} />
        {form.late && <>
          <OptionGroup legend={t.kind} name="points-rule-kind" value={form.kind} disabled={busy}
            options={[{ value: "per_day", label: t.perDay }, { value: "threshold", label: t.threshold }]}
            onChange={(kind) => change({ kind: kind === "threshold" ? "threshold" : "per_day" })} />
          <TextField label={t.percent} inputMode="numeric" value={form.percent} disabled={busy} onChange={(e) => change({ percent: e.target.value })} />
          {form.kind === "threshold" && <TextField label={t.afterHours} inputMode="numeric" value={form.afterHours} disabled={busy} onChange={(e) => change({ afterHours: e.target.value })} />}
          {deduction && <p className="note">{deductionLine(deduction)}</p>}
        </>}
        <Button type="button" tone="secondary" busy={busy} onClick={() => void save()}>{t.save}</Button>
        {note && <p role={note.ok ? "status" : "alert"}>{note.text}</p>}
      </div>
    </details>
  );
}
