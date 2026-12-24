"use client";

// ED-OGL-RAD: the windows the Rad rows open in the sample's style (OglModal): "Moj plan" (tools.js `planner`), "Konzultacije"
// (review.js `consultation`), "Predlošci komentara" (app.js `templates`) and "Izmjene i podrijetlo" (app.js `origin`).
// All of it is kept on this device, as in the sample; see work-local.ts for what a server would have to hold.
import { useState } from "react";

import { EMPTY_HELP, helpDocumentOf } from "../../../../packages/app/src/host/editor/left/chapter-help";
import { OglLead } from "../../../../packages/app/src/host/editor/ogl-naredbe-b/OglRow";
import { useDeviceValue } from "../../../../packages/app/src/host/editor/left/use-left";
import { goToStudentPage } from "../commands/palette-sample-a";
import { useLocalEditorIfAny } from "../LocalDocument";
import { requestPanel } from "../layout-prefs/open-panel";
import { OglButton, OglCheck, OglEmpty, OglEntry, OglField, OglFoot, OglModal, OglNote, OglTitleRow, oglStyles } from "../ogl-modal/OglModal";
import { useEditorRead } from "../use-editor-read";
import { workHeadHr as t } from "./work-head.messages.hr";
import {
  EMPTY_PLAN, PRESET_TEMPLATES, dayLabel, parseDiary, parseMinutes, parsePlan, planFromForm, recordDiary, stampLabel,
  type PlanForm,
} from "./work-local";

export type WorkWindow = "planner" | "minutes" | "templates" | "origin";

export function WorkWindows({ assignmentId, open, onClose }: { assignmentId: string; open: WorkWindow | null; onClose: () => void }) {
  if (open === "planner") return <PlanWindow assignmentId={assignmentId} onClose={onClose} />;
  if (open === "minutes") return <MinutesWindow assignmentId={assignmentId} onClose={onClose} />;
  if (open === "templates") return <TemplatesWindow onClose={onClose} />;
  if (open === "origin") return <OriginWindow assignmentId={assignmentId} onClose={onClose} />;
  return null;
}

function PlanWindow({ assignmentId, onClose }: { assignmentId: string; onClose: () => void }) {
  const editor = useLocalEditorIfAny();
  const chapters = useEditorRead(editor, (e) => helpDocumentOf(e.getJSON()), EMPTY_HELP).chapters;
  const [plan, setPlan] = useDeviceValue("plan", assignmentId, parsePlan, EMPTY_PLAN);
  const [diary, setDiary] = useDeviceValue("diary", assignmentId, parseDiary, []);
  const [form, setForm] = useState<PlanForm>(() => ({
    thesis: plan.thesis, hypotheses: plan.hypotheses, goal: plan.goal === null ? "" : String(plan.goal), due: plan.due,
    chapters: Object.fromEntries(chapters.map((c) => [c.id, { goal: plan.targets[c.id] ? String(plan.targets[c.id]) : "", date: plan.milestones[c.id] ?? "" }])),
    done: plan.todos.map((x) => x.done), newTodo: "",
  }));
  const [error, setError] = useState("");
  const set = (patch: Partial<PlanForm>) => { setForm((f) => ({ ...f, ...patch })); };
  const chapter = (id: string) => form.chapters[id] ?? { goal: "", date: "" };
  const save = () => {
    const next = planFromForm(form, plan);
    if (!next) { setError(t.plan.badGoal); return; }
    setError("");
    setPlan(next);
    setDiary(recordDiary(diary, t.plan.saveLog));
    // The sample's `done('Plan je spremljen.')` closes the window once the plan is kept.
    onClose();
  };
  return (
    <OglModal title={t.plan.title} wide onClose={onClose} error={error}>
      <OglField name={t.plan.thesis}><textarea rows={4} value={form.thesis} onChange={(e) => set({ thesis: e.target.value })} /></OglField>
      <OglField name={t.plan.hypotheses}>
        <textarea rows={4} placeholder={t.plan.hypothesesHint} value={form.hypotheses} onChange={(e) => set({ hypotheses: e.target.value })} />
      </OglField>
      <div className={oglStyles.grid2}>
        <OglField name={t.plan.goal}><input type="number" min={1} value={form.goal} onChange={(e) => set({ goal: e.target.value })} /></OglField>
        <OglField name={t.plan.due}><input type="date" value={form.due} onChange={(e) => set({ due: e.target.value })} /></OglField>
      </div>
      <details>
        <summary>{t.plan.perChapter}</summary>
        {chapters.length === 0 ? <OglEmpty>{t.plan.noChapters}</OglEmpty> : chapters.map((c) => (
          <div key={c.id} className={oglStyles.grid2}>
            <OglField name={`${[c.number, c.title].filter(Boolean).join(" ")}: ${t.plan.chapterGoal} (${t.plan.wordsSoFar(c.words)})`}>
              <input type="number" min={1} value={chapter(c.id).goal}
                onChange={(e) => set({ chapters: { ...form.chapters, [c.id]: { ...chapter(c.id), goal: e.target.value } } })} />
            </OglField>
            <OglField name={t.plan.chapterDate}>
              <input type="date" value={chapter(c.id).date}
                onChange={(e) => set({ chapters: { ...form.chapters, [c.id]: { ...chapter(c.id), date: e.target.value } } })} />
            </OglField>
          </div>
        ))}
      </details>
      <OglTitleRow title={t.plan.todos} />
      {plan.todos.map((x, i) => (
        <OglCheck key={`${i}-${x.name}`} label={x.name} checked={form.done[i] ?? x.done}
          onChange={() => set({ done: plan.todos.map((y, j) => (j === i ? !(form.done[j] ?? y.done) : (form.done[j] ?? y.done))) })} />
      ))}
      <OglField name={t.plan.newTodos}><textarea rows={4} value={form.newTodo} onChange={(e) => set({ newTodo: e.target.value })} /></OglField>
      <OglNote>{t.plan.deviceNote}</OglNote>
      <OglFoot><OglButton kind="primary" icon="Check" onClick={save}>{t.plan.save}</OglButton></OglFoot>
    </OglModal>
  );
}

function MinutesWindow({ assignmentId, onClose }: { assignmentId: string; onClose: () => void }) {
  const [minutes] = useDeviceValue("minutes", assignmentId, parseMinutes, []);
  return (
    <OglModal title={t.minutes.title} onClose={onClose}>
      <OglButton kind="soft" icon="MessageCircle" onClick={() => { onClose(); requestPanel("comments"); }}>{t.minutes.ask}</OglButton>
      {minutes.length === 0 ? <OglEmpty>{t.minutes.empty}</OglEmpty>
        : minutes.map((n, i) => <OglLead key={i} title={n.due ? `${dayLabel(n.date)}, ${t.minutes.due(dayLabel(n.due))}` : dayLabel(n.date)}>{n.body}</OglLead>)}
    </OglModal>
  );
}

function TemplatesWindow({ onClose }: { onClose: () => void }) {
  return (
    <OglModal title={t.templates.title} onClose={onClose}>
      <OglNote>{t.templates.note}</OglNote>
      {PRESET_TEMPLATES.map(([name, body]) => <OglLead key={name} title={name}>{body}</OglLead>)}
    </OglModal>
  );
}

function OriginWindow({ assignmentId, onClose }: { assignmentId: string; onClose: () => void }) {
  const [diary] = useDeviceValue("diary", assignmentId, parseDiary, []);
  const base = `/student/radni-prostor/${encodeURIComponent(assignmentId)}`;
  return (
    <OglModal title={t.origin.title} onClose={onClose}>
      <OglNote>{t.origin.note}</OglNote>
      <OglEntry icon="FileClock" title={t.origin.full} small={t.origin.fullHint}
        onClick={() => { onClose(); goToStudentPage(`${base}/podrijetlo-teksta`, "/podrijetlo-teksta"); }} />
      {diary.length === 0 ? <OglEmpty>{t.origin.empty}</OglEmpty> : diary.map((l, i) => <OglLead key={i} title={stampLabel(l.at)}>{l.text}</OglLead>)}
    </OglModal>
  );
}
