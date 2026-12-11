// NF-KOL-TJEDNI-WEB: the pure part of the weekly plan of a course, without React or a network call. The shapes are the
// ones of the contract of student.course-weekly-plan.get and teacher.course-weekly-plan.get (src/client).
import migrationContracts from "../../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { weeklyPlanText as t } from "./messages.hr";

export type MaterialKind = "presentation" | "literature";
export type Material = {
  materialId: string; kind: MaterialKind; title: string; fileName: string | null;
  mediaType: string | null; byteSize: number | null; url: string | null; addedAt: string;
};
export type PlanAssignment = { assignmentId: string; title: string; dueAt: string };
export type Week = {
  weekNumber: number; title: string | null; startsOn: string | null; note: string | null;
  materials: Material[]; assignments: PlanAssignment[];
};
export type WeeklyPlan = { courseId: string; weeks: Week[] };

export const MAX_WEEK = 60;
export const TITLE_MAX = 200;
export const NOTE_MAX = 2000;
export const ASSIGNMENTS_MAX = 20;
export const MATERIALS_MAX = 30;
export const FILE_MAX_BYTES = 10 * 1024 * 1024;
export const FILE_TYPES: Readonly<Record<string, string>> = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
export const FILE_ACCEPT = Object.values(FILE_TYPES).join(",");

export type Problem = keyof typeof t.problem;

const MATERIAL_FILE = migrationContracts["course.weekly-plan-material.get"];

/** The address of a stored file, from the contract's own path; the browser downloads it (the server decides who may). */
export function materialFilePath(courseId: string, materialId: string): string | null {
  if (courseId.trim() === "" || materialId.trim() === "") return null;
  return MATERIAL_FILE.path.replace("{courseId}", encodeURIComponent(courseId)).replace("{materialId}", encodeURIComponent(materialId));
}

/** Where a material opens: its https link, else the stored file; null when it has neither (nothing is guessed). */
export function materialHref(courseId: string, m: Pick<Material, "materialId" | "url" | "mediaType">): string | null {
  if (m.url !== null) return /^https:\/\/\S+$/.test(m.url) ? m.url : null;
  return m.mediaType === null ? null : materialFilePath(courseId, m.materialId);
}

export function sizeLabel(bytes: number | null): string | null {
  if (bytes === null || bytes < 1) return null;
  if (bytes < 1024 * 1024) return t.sizeKb.replace("{n}", String(Math.max(1, Math.round(bytes / 1024))));
  return t.sizeMb.replace("{n}", (bytes / (1024 * 1024)).toFixed(1).replace(".", ","));
}

export function weekLabel(w: Pick<Week, "weekNumber" | "title">): string {
  return w.title === null ? t.week.replace("{n}", String(w.weekNumber)) : t.weekWithTitle.replace("{n}", String(w.weekNumber)).replace("{title}", w.title);
}

/** Weeks by number, whatever order the server sent them in. */
export const sortedWeeks = (weeks: readonly Week[]): Week[] => [...weeks].sort((a, b) => a.weekNumber - b.weekNumber);

const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (v: string): boolean => DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

export type WeekDraft = { weekNumber: string; title: string; startsOn: string; note: string; assignmentIds: readonly string[] };
export type WeekBody = { title: string | null; startsOn: string | null; note: string | null; assignmentIds: string[] };

/** The week's number and body as the contract takes them, or the one problem to show; blank fields are null. */
export function weekFrom(draft: WeekDraft, taken: readonly number[] = []): { ok: true; weekNumber: number; body: WeekBody } | { ok: false; problem: Problem } {
  const n = draft.weekNumber.trim();
  if (!/^[1-9][0-9]?$/.test(n) || Number(n) > MAX_WEEK) return { ok: false, problem: "weekNumber" };
  if (taken.includes(Number(n))) return { ok: false, problem: "weekTaken" };
  const title = draft.title.trim();
  if (title.length > TITLE_MAX || CONTROL.test(title)) return { ok: false, problem: "titleLong" };
  const day = draft.startsOn.trim();
  if (day !== "" && !validDay(day)) return { ok: false, problem: "date" };
  const note = draft.note.trim();
  if (note.length > NOTE_MAX || CONTROL.test(note.replace(/[\n\r\t]/g, ""))) return { ok: false, problem: "noteLong" };
  if (new Set(draft.assignmentIds).size > ASSIGNMENTS_MAX) return { ok: false, problem: "tooManyAssignments" };
  return { ok: true, weekNumber: Number(n), body: { title: title === "" ? null : title, startsOn: day === "" ? null : day, note: note === "" ? null : note, assignmentIds: [...new Set(draft.assignmentIds)] } };
}

export type MaterialDraft = {
  kind: MaterialKind; title: string; url: string;
  file: { name: string; size: number; type: string } | null;
};
export type MaterialBody = { kind: MaterialKind; title: string; fileName: string | null; fileBase64: string | null; url: string | null };

/** What is sent for a material before the file's bytes are read: the file is judged by name, type and size alone. */
export function materialFrom(draft: MaterialDraft, count: number): { ok: true; kind: MaterialKind; title: string; url: string | null; file: MaterialDraft["file"] } | { ok: false; problem: Problem } {
  if (count >= MATERIALS_MAX) return { ok: false, problem: "materialLimit" };
  const title = draft.title.trim();
  if (title === "" || title.length > TITLE_MAX || CONTROL.test(title)) return { ok: false, problem: "materialTitle" };
  const url = draft.url.trim();
  if ((url === "") === (draft.file === null)) return { ok: false, problem: "materialSource" };
  if (url !== "") {
    if (!/^https:\/\/\S+$/.test(url) || url.length > 2000) return { ok: false, problem: "materialUrl" };
    return { ok: true, kind: draft.kind, title, url, file: null };
  }
  const f = draft.file!;
  const ext = f.name.slice(f.name.lastIndexOf(".") + 1).toLowerCase();
  const expected = FILE_TYPES[ext];
  if (f.name.length > TITLE_MAX || expected === undefined || (f.type !== "" && f.type !== expected)) return { ok: false, problem: "materialType" };
  if (f.size < 1 || f.size > FILE_MAX_BYTES) return { ok: false, problem: "materialSize" };
  return { ok: true, kind: draft.kind, title, url: null, file: f };
}

export const mediaTypeOfName = (name: string): string | undefined => FILE_TYPES[name.slice(name.lastIndexOf(".") + 1).toLowerCase()];
