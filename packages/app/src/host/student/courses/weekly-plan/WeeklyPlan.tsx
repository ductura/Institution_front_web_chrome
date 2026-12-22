"use client";

// NF-KOL-TJEDNI-WEB: the weekly plan of a course on the course's page. The student reads it (student.course-weekly-plan.get);
// the teacher of the course edits a week and adds or removes its materials (teacher.course-week.put, ...materials.post,
// ...materials.delete). Everything goes through the port (src/client); a success is said only after the server's answer.
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";

import { Button, FileInput, LinkArrow, TextArea, TextField } from "@ductura/ui";

import { goToSignIn } from "../../../../../../../src/client/api";
import { protoDateTime } from "../../home/format";
import {
  materialFrom, materialHref, sizeLabel, sortedWeeks, weekFrom, weekLabel,
  type Material, type MaterialKind, type Problem, type Week, type WeeklyPlan as Plan,
  FILE_ACCEPT,
} from "./model";
import { fileToBase64, planPort, type PlanPort, type PlanRead, type PlanWrite, type Role } from "./port";
import { weeklyPlanText as t } from "./messages.hr";
import own from "../courses.module.css";
import page from "../coursePage.module.css";

export type PlanAssignmentChoice = { id: string; title: string };
export type WeeklyPlanProps = {
  courseId: string;
  role: Role;
  /** Teacher only: the course's tasks a week can list. */
  assignments?: readonly PlanAssignmentChoice[];
  port?: PlanPort;
  onPublished?: (published: boolean) => void;
  onMaterials?: (available: boolean) => void;
  taskLinks?: ReadonlyMap<string, { href: string; detail: string }>;
};

type Note = { tone: "status" | "alert"; text: string };
const dayHr = (iso: string): string => { const [y, m, d] = iso.split("-"); return `${Number(d)}. ${Number(m)}. ${y}.`; };

function MaterialRow({ courseId, m, onRemove, busy }: { courseId: string; m: Material; onRemove?: () => void; busy?: boolean }) {
  const href = materialHref(courseId, m);
  const size = sizeLabel(m.byteSize);
  return (
    <li data-testid="tjedan-materijal">
      <b>{m.title}</b>{" "}
      <span className={page.muted}>{[t.kind[m.kind], m.fileName, size].filter((x) => x !== null && x !== "").join(", ")}</span>{" "}
      {href === null ? null : /^https?:/i.test(href)
        ? <a href={href} target="_blank" rel="noopener noreferrer" aria-label={t.openNamedNewTab.replace("{title}", m.title)}>{t.open}<LinkArrow external /></a>
        : <a href={href} rel="noopener noreferrer" aria-label={t.openNamed.replace("{title}", m.title)}>{t.open}</a>}
      {onRemove === undefined ? null : <> <Button tone="secondary" busy={busy} onClick={onRemove} aria-label={t.removeNamed.replace("{title}", m.title)}>{busy ? t.removing : t.remove}</Button></>}
    </li>
  );
}

const materialTarget = (week: Week, first?: Week) =>
  week === first ? "kolegij-materijali" : `kolegij-materijali-${week.weekNumber}`;

function MaterialHeading({ week, available }: { week: Week; available: Week[] }) {
  const index = available.indexOf(week);
  if (index < 0) return <h4>{t.materials}</h4>;
  const first = available[0];
  return (
    <div className={page.materialHeading}>
      <h4 id={materialTarget(week, first)} tabIndex={-1} className={page.target}>{t.materials}</h4>
      {available.length > 1 && <div>
        {[available[index - 1], available[index + 1]].map(other => other && (
          <a key={other.weekNumber} href={`#${materialTarget(other, first)}`}
            aria-label={`${t.materials}, ${weekLabel(other)}`}>
            {t.week.replace("{n}", String(other.weekNumber))}
          </a>
        ))}
      </div>}
    </div>
  );
}

function WeekView({ courseId, w, edit, onEdit, onRemove, removing, taskLinks, available }: {
  available: Week[];
  taskLinks?: WeeklyPlanProps["taskLinks"];
  courseId: string; w: Week; edit?: boolean; onEdit?: () => void; onRemove?: (m: Material) => void; removing?: string | null;
}) {
  const id = useId();
  return (
    <li className={own.course} aria-labelledby={`${id}-h`} data-testid="tjedan" data-week={w.weekNumber}>
      <div className={page.head}>
        <h3 id={`${id}-h`}>{weekLabel(w)}</h3>
        {w.startsOn === null ? null : <span className={page.muted}>{t.startsOn.replace("{date}", dayHr(w.startsOn))}</span>}
        {edit && onEdit !== undefined ? <Button tone="secondary" onClick={onEdit} aria-label={t.editNamed.replace("{week}", weekLabel(w))}>{t.edit}</Button> : null}
      </div>
      {w.note === null ? null : <p>{w.note}</p>}
      <MaterialHeading week={w} available={available} />
      {w.materials.length === 0 ? <p className={own.note}>{t.noMaterials}</p> : (
        <ul className={page.lit}>
          {w.materials.map((m) => <MaterialRow key={m.materialId} courseId={courseId} m={m} busy={removing === m.materialId}
            onRemove={edit && onRemove !== undefined ? () => onRemove(m) : undefined} />)}
        </ul>
      )}
      <h4>{t.assignments}</h4>
      {w.assignments.length === 0 ? <p className={own.note}>{t.noAssignments}</p> : (
        <ul className={page.lit}>
          {w.assignments.map(a => {
            const link = taskLinks?.get(a.assignmentId);
            if (!link) return <li key={a.assignmentId}><b>{a.title}</b> <span className={page.muted}>{t.due.replace("{when}", protoDateTime(a.dueAt))}</span></li>;
            return <li key={a.assignmentId}><a href={link.href}><b>{a.title}</b><LinkArrow /></a>{" "}
              {link.detail && <span className={page.muted}>{link.detail}</span>}</li>;
          })}
        </ul>
      )}
    </li>
  );
}

function WeekForm({ courseId, week, plan, choices, port, onDone, onCancel }: {
  courseId: string; week: Week | null; plan: Plan; choices: readonly PlanAssignmentChoice[]; port: PlanPort;
  onDone: (next: Plan, note: Note) => void; onCancel: () => void;
}) {
  const id = useId();
  const [number, setNumber] = useState(week === null ? "" : String(week.weekNumber));
  const [title, setTitle] = useState(week?.title ?? "");
  const [starts, setStarts] = useState(week?.startsOn ?? "");
  const [note, setNote] = useState(week?.note ?? "");
  const [picked, setPicked] = useState<string[]>(week?.assignments.map((a) => a.assignmentId) ?? []);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<MaterialKind>("presentation");
  const [mTitle, setMTitle] = useState("");
  const [mUrl, setMUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [mProblem, setMProblem] = useState<Problem | null>(null);
  const [mBusy, setMBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const known = week !== null || plan.weeks.some((w) => w.weekNumber === Number(number));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const made = weekFrom({ weekNumber: number, title, startsOn: starts, note, assignmentIds: picked }, week === null ? plan.weeks.map((w) => w.weekNumber) : []);
    if (!made.ok) return setProblem(made.problem);
    setProblem(null); setBusy(true);
    const out = await port.saveWeek(courseId, made.weekNumber, made.body);
    if (!live.current) return;
    setBusy(false);
    reply(out, t.saved, t.notSaved, t.unconfirmed);
  }
  function reply(out: PlanWrite, ok: string, bad: string, unsure: string) {
    if (out.kind === "saved") return onDone(out.plan, { tone: "status", text: ok });
    if (out.kind === "signedOut") return onDone(plan, { tone: "alert", text: t.signedOut });
    if (out.kind === "forbidden") return onDone(plan, { tone: "alert", text: t.forbidden });
    if (out.kind === "unconfirmed") return onDone(plan, { tone: "alert", text: unsure });
    return onDone(plan, { tone: "alert", text: bad });
  }
  async function upload() {
    if (mBusy || week === null) return;
    const made = materialFrom({ kind, title: mTitle, url: mUrl, file: file === null ? null : { name: file.name, size: file.size, type: file.type } }, week.materials.length);
    if (!made.ok) return setMProblem(made.problem);
    setMProblem(null); setMBusy(true);
    let fileBase64: string | null = null;
    if (file !== null) {
      fileBase64 = await fileToBase64(file);
      if (fileBase64 === null) { if (live.current) { setMBusy(false); setMProblem("materialRead"); } return; }
    }
    const out = await port.addMaterial(courseId, week.weekNumber, { kind: made.kind, title: made.title, fileName: file?.name ?? null, fileBase64, url: made.url });
    if (!live.current) return;
    setMBusy(false);
    reply(out, t.materialSaved, t.materialNotSaved, t.materialUnconfirmed);
  }

  return (
    <form noValidate aria-label={week === null ? t.addWeek : t.editNamed.replace("{week}", weekLabel(week))} onSubmit={(e) => void save(e)} data-testid="tjedan-obrazac">
      <TextField label={t.weekNumber} hint={t.weekNumberHint} value={number} disabled={week !== null} inputMode="numeric"
        onChange={(e) => setNumber(e.target.value)} error={problem === "weekNumber" || problem === "weekTaken" ? t.problem[problem] : undefined} />
      <TextField label={t.weekTitle} value={title} onChange={(e) => setTitle(e.target.value)} error={problem === "titleLong" ? t.problem.titleLong : undefined} />
      <TextField label={t.weekStarts} type="date" value={starts} onChange={(e) => setStarts(e.target.value)} error={problem === "date" ? t.problem.date : undefined} />
      <TextArea label={t.weekNote} hint={t.weekNoteHint} rows={3} value={note} onChange={(e) => setNote(e.target.value)} invalid={problem === "noteLong"} />
      {choices.length === 0 ? null : (
        <fieldset>
          <legend>{t.assignmentsField}</legend>
          <p className="meta">{t.assignmentsHint}</p>
          {choices.map((c) => (
            <label key={c.id} htmlFor={`${id}-${c.id}`}>
              <input id={`${id}-${c.id}`} type="checkbox" checked={picked.includes(c.id)}
                onChange={(e) => setPicked((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))} /> {c.title}
            </label>
          ))}
        </fieldset>
      )}
      {problem === "tooManyAssignments" ? <p className="note" role="alert">{t.problem.tooManyAssignments}</p> : null}
      <div className="sb-acts">
        <Button type="submit" busy={busy}>{busy ? t.saving : t.save}</Button>
        <Button type="button" tone="secondary" onClick={onCancel}>{t.cancel}</Button>
      </div>
      {week !== null && known ? (
        <fieldset data-testid="tjedan-materijal-obrazac">
          <legend>{t.addMaterial}</legend>
          <label htmlFor={`${id}-vrsta`}>{t.materialKind}</label>
          <select id={`${id}-vrsta`} value={kind} onChange={(e) => setKind(e.target.value as MaterialKind)}>
            <option value="presentation">{t.kind.presentation}</option>
            <option value="literature">{t.kind.literature}</option>
          </select>
          <TextField label={t.materialTitle} value={mTitle} onChange={(e) => setMTitle(e.target.value)} error={mProblem === "materialTitle" ? t.problem.materialTitle : undefined} />
          <label htmlFor={`${id}-datoteka`}>{t.materialFile}</label>
          <FileInput id={`${id}-datoteka`} ref={fileInput} accept={FILE_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <TextField label={t.materialUrl} hint={t.materialUrlHint} value={mUrl} onChange={(e) => setMUrl(e.target.value)}
            error={mProblem === "materialUrl" ? t.problem.materialUrl : undefined} />
          {mProblem !== null && mProblem !== "materialTitle" && mProblem !== "materialUrl" ? <p className="note" role="alert">{t.problem[mProblem]}</p> : null}
          <Button type="button" tone="secondary" busy={mBusy} onClick={() => void upload()}>{mBusy ? t.uploading : t.upload}</Button>
        </fieldset>
      ) : null}
    </form>
  );
}

/** The weekly plan of one course: read-only for the student, editable for the teacher of the course. */
export function WeeklyPlan({ courseId, role, assignments = [], port = planPort, onPublished, onMaterials, taskLinks }: WeeklyPlanProps) {
  const [read, setRead] = useState<PlanRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const live = useRef(true);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => {
    let current = true;
    setRead(null);
    void port.read(role, courseId).then((r) => { if (current) setRead(r); });
    return () => { current = false; };
  }, [courseId, role, port, attempt]);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const plan = read?.kind === "ready" ? read.plan : null;
  const here = () => (typeof window === "undefined" ? "/" : `${window.location.pathname}${window.location.search}`);

  async function remove(m: Material) {
    if (removing !== null) return;
    setRemoving(m.materialId); setNote(null);
    const out = await port.removeMaterial(courseId, m.materialId);
    if (!live.current) return;
    setRemoving(null);
    if (out.kind === "saved") { setRead({ kind: "ready", plan: out.plan }); setNote({ tone: "status", text: t.removed }); }
    else setNote({ tone: "alert", text: out.kind === "signedOut" ? t.signedOut : out.kind === "forbidden" ? t.forbidden : out.kind === "unconfirmed" ? t.removeUnconfirmed : t.notRemoved });
  }
  const done = (next: Plan, n: Note) => { setRead({ kind: "ready", plan: next }); setNote(n); if (n.tone === "status") setEditing(null); };
  const teacher = role === "teacher";
  const weeks = plan === null ? [] : sortedWeeks(plan.weeks);
  useEffect(() => { onPublished?.(weeks.length > 0); }, [onPublished, weeks.length]);
  // Only link to weeks containing a usable student resource. No second request or duplicate file list.
  const available = teacher ? [] : weeks.filter(w => w.materials.some(m => materialHref(courseId, m) !== null));
  useEffect(() => { onMaterials?.(available.length > 0); }, [onMaterials, available.length]);
  const editedWeek = plan !== null && typeof editing === "number" ? plan.weeks.find((w) => w.weekNumber === editing) ?? null : null;

  return (
    <section className={own.course} aria-labelledby="kolegij-tjedni-plan" data-testid="tjedni-plan" data-role={role}>
      <div className={page.head}><h2 id="kolegij-tjedni-plan" className={teacher ? undefined : page.target} tabIndex={teacher ? undefined : -1}>{t.title}</h2></div>
      {read === null ? <p className={own.note} role="status">{t.loading}</p> : null}
      {read?.kind === "signedOut" ? (
        <>
          <p className={own.note} role="alert">{t.signedOut}</p>
          <Button tone="secondary" onClick={() => goToSignIn(here())}>{t.signIn}</Button>
        </>
      ) : null}
      {read?.kind === "forbidden" ? <p className={own.note} role="alert">{t.forbidden}</p> : null}
      {read?.kind === "missing" ? <p className={own.note} role="alert">{t.missing}</p> : null}
      {read?.kind === "unavailable" ? (
        <>
          <p className={own.note} role="alert">{t.unavailable}</p>
          <Button tone="secondary" onClick={reload}>{t.retry}</Button>
        </>
      ) : null}
      {note === null ? null : <p className={own.note} role={note.tone === "alert" ? "alert" : "status"} data-testid="tjedni-plan-poruka">{note.text}</p>}
      {note?.text === t.unconfirmed || note?.text === t.materialUnconfirmed || note?.text === t.removeUnconfirmed ? <Button tone="secondary" onClick={reload}>{t.reload}</Button> : null}
      {plan === null ? null : (
        <>
          {weeks.length === 0 ? <p className={own.note}>{teacher ? t.emptyTeacher : t.empty}</p> : (
            <ol className={teacher ? page.tasks : `${page.tasks} ${page.studentWeeks}`} aria-label={t.title}>
              {weeks.map((w) => editing === w.weekNumber
                ? <li key={w.weekNumber}><WeekForm courseId={courseId} week={editedWeek} plan={plan} choices={assignments} port={port} onDone={done} onCancel={() => setEditing(null)} /></li>
                : <WeekView key={w.weekNumber} available={available} taskLinks={teacher ? undefined : taskLinks} courseId={courseId} w={w} edit={teacher} onEdit={() => { setEditing(w.weekNumber); setNote(null); }} onRemove={(m) => void remove(m)} removing={removing} />)}
            </ol>
          )}
          {teacher && editing === "new" ? <WeekForm courseId={courseId} week={null} plan={plan} choices={assignments} port={port} onDone={done} onCancel={() => { setEditing(null); opener.current?.focus(); }} /> : null}
          {teacher && editing === null ? <Button ref={opener} tone="secondary" onClick={() => { setEditing("new"); setNote(null); }}>{t.addWeek}</Button> : null}
        </>
      )}
    </section>
  );
}
