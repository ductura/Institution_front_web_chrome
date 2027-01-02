// FAK-20: the title page of the sheet fills itself in. The faculty, the kind of work, the mentor and the author come
// from student.assignment-title-page.get, the order and the type of the lines from the faculty's Lekta template.
// Without either the sheet keeps the general title page. Nothing is written to the work.
import { useEffect, useState } from "react";

import type { FacultyCover } from "./FacultyCoverPage";
import { DEFAULT_COVER_FIELDS, buildCover, monthYearOf, type Cover } from "@/components/editor/pages/cover";
import { createApi } from "../../../../../../src/client/api";
import type { TitlePageTemplate, TitleRole } from "../export/local-lekta.mjs";
import { facultyPlace } from "./faculty-places";
import { pagedHr as t } from "./messages.hr";
import { useRulesVersion } from "../rules/work-rules/rules-changed";

/** The kinds of work of the server and the level under which Lekta keeps the template of each. */
const LEVELS = {
  short_paper: "seminar", essay: "seminar", seminar_paper: "seminar", bachelor_thesis: "final",
  master_thesis: "graduate", specialist_thesis: "specialist", doctoral_thesis: "doctoral",
} as const;
type WorkType = keyof typeof LEVELS;

export type TitlePageValues = {
  readonly university: string | null; readonly faculty: string; readonly workType: WorkType;
  readonly mentor: string | null; readonly author: string | null; readonly year: number;
};

type Answer = { ok: true; body: unknown } | { ok: false };
export type ReadTitlePage = (assignmentId: string) => Promise<Answer>;
const viaClient: ReadTitlePage = (assignmentId) =>
  createApi()("student.assignment-title-page.get", { params: { assignmentId }, query: {}, body: undefined });

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const textOrNull = (v: unknown): v is string | null => v === null || (typeof v === "string" && v.trim() !== "");

/** The values of the answer; null when it is not the contract's shape. */
export function titlePageValuesOf(body: unknown): TitlePageValues | null {
  const v = isRecord(body) ? body.titlePageValues : null;
  if (!isRecord(v) || !textOrNull(v.university) || !textOrNull(v.mentor) || !textOrNull(v.author)) return null;
  if (typeof v.faculty !== "string" || v.faculty.trim() === "" || !Number.isInteger(v.year)) return null;
  if (typeof v.workType !== "string" || !Object.hasOwn(LEVELS, v.workType)) return null;
  const { university, faculty, workType, mentor, author, year } = v;
  return { university, faculty, workType, mentor, author, year } as TitlePageValues;
}

export type Lekta = typeof import("../export/local-lekta.mjs");
export type TitlePage = {
  readonly values: TitlePageValues;
  /** The faculty's template and the module that lays it out; null for the general title page. */
  readonly layout: { readonly template: TitlePageTemplate; readonly reused: boolean; readonly provenance: "official" | "derived" | "generic"; readonly lekta: Lekta } | null;
};

/** Reads the values and the template. A failed read is null: the general title page, never made-up data. */
export async function readTitlePage(
  assignmentId: string, templateId: string | null,
  read: ReadTitlePage = viaClient, load: () => Promise<Lekta> = () => import("../export/local-lekta.mjs"),
): Promise<TitlePage | null> {
  const answer = await read(assignmentId).catch((): Answer => ({ ok: false }));
  const values = answer.ok ? titlePageValuesOf(answer.body) : null;
  if (!values) return null;
  if (templateId === null) return { values, layout: null };
  try {
    const lekta = await load();
    const unitId = lekta.TITLE_PAGE_TEMPLATES.find((one) => one.id === templateId)?.unitId;
    if (!unitId) return { values, layout: null };
    await lekta.ensureTemplatesHeavy();
    // The profile names one template of the faculty; the work takes the one of its own kind.
    const { template, levelReused, provenance } = lekta.selectTemplate(unitId, LEVELS[values.workType]);
    return { values, layout: template && { template, reused: levelReused === true, provenance, lekta } };
  } catch {
    return { values, layout: null };
  }
}

/** The general title page with the values of the work on it; what the student typed stays. */
export function withTitlePageValues(cover: Cover, values: TitlePageValues, typedDate?: string): Cover {
  return {
    ...cover,
    university: values.university ?? "",
    unit: values.faculty,
    kind: t.workTypes[values.workType],
    student: values.author ?? cover.student,
    mentor: cover.mentor || (values.mentor ?? ""),
    date: typedDate || `${values.year}.`,
  };
}

const PLACEHOLDER = buildCover(DEFAULT_COVER_FIELDS, {}, new Date(0)).student;

/** Whether the faculty asks for the month beside the year: its template or the quoted rule says so. */
const asksForMonth = (template: TitlePageTemplate) => {
  const label = template.elements.find((el) => el.role === "placeyear")?.label;
  return /mjesec|\b(?:sije|velja|ožuj|trav|svib|lip|srp|kolov|ruj|listopad|studen|prosin)\p{L}*\s+\d{4}/iu.test(
    [label, template.provenance.quote].filter(Boolean).join(" "));
};

/** FAK-20: where the layout of the title page comes from and what is not on it, said beside the fields, not on the paper. */
export function coverNoteOf(page: TitlePage, cover: Cover): string {
  const { layout } = page;
  const from = !layout || layout.provenance === "generic" ? t.layoutGeneral : layout.provenance === "official" ? t.layoutFaculty : t.layoutDerived;
  const missing = [cover.student === PLACEHOLDER || cover.student === "" ? t.missingAuthor : "", cover.mentor === "" ? t.missingMentor : ""].filter(Boolean);
  return [from, layout?.reused ? t.layoutReused : "", missing.length ? `${t.missing} ${missing.join(", ")}.` : ""].filter(Boolean).join(" ");
}

/** The month and year of the deadline in Croatia, null when it is not known. */
function deadlineMonth(dueAt: string | undefined): string | null {
  const due = new Date(dueAt ?? "");
  if (Number.isNaN(due.getTime())) return null;
  const [month, year] = new Intl.DateTimeFormat("en", { timeZone: "Europe/Zagreb", year: "numeric", month: "numeric" }).format(due).split("/");
  return monthYearOf(Number(month), Number(year));
}

/** What the last line of the page needs: the date the student wrote for the cover and the deadline of the work. */
export type CoverDate = { readonly typed?: string; readonly dueAt?: string };

/**
 * The lines of the faculty's title page. `cover` already holds the facts and the values of the work. The last line is the
 * faculty's: its seat and the year, with the month only where the faculty asks for it. What the student wrote comes first.
 */
export function facultyCoverOf(cover: Cover, page: TitlePage, course: string | undefined, date: CoverDate): FacultyCover | null {
  if (!page.layout) return null;
  const { values, layout: { template, reused, lekta } } = page;
  const fixed = (role: TitleRole) => template.elements.some((el) => el.role === role && el.fixedText);
  // The faculty's own wording holds; the kind of work only on the template of exactly that kind.
  const ownKind = !reused && template.level !== null && values.workType !== "essay" && values.workType !== "short_paper";
  const month = asksForMonth(template) ? date.typed || deadlineMonth(date.dueAt) : null;
  return lekta.buildTitlePage({
    university: fixed("university") ? "" : cover.university,
    faculty: fixed("faculty") ? "" : cover.unit,
    workType: ownKind && fixed("worktype") ? "" : t.workTypes[values.workType],
    study: cover.study,
    author: cover.student === PLACEHOLDER ? "" : cover.student,
    title: cover.title,
    mentor: cover.mentor,
    course: LEVELS[values.workType] === "seminar" ? course : "",
    place: cover.place || (facultyPlace(template.unitId) ?? ""),
    year: month ?? /\d{4}/u.exec(date.typed ?? "")?.[0] ?? String(values.year),
  }, template).lines;
}

/** The title page of the work; null while it is read, without an assignment, and when it cannot be read. */
export function useTitlePage(assignmentId: string | undefined, templateId: string | null | undefined): TitlePage | null {
  const [kept, setKept] = useState<{ key: string; page: TitlePage | null } | null>(null);
  const version = useRulesVersion();
  // An undefined template means the rules are still being read: wait, so the page is laid out once.
  const key = assignmentId && templateId !== undefined ? JSON.stringify([assignmentId, templateId]) : null;
  useEffect(() => {
    if (!key || !assignmentId) return;
    let live = true;
    void readTitlePage(assignmentId, templateId ?? null).then((page) => { if (live) setKept({ key, page }); });
    return () => { live = false; };
  }, [key, assignmentId, templateId, version]);
  return kept && kept.key === key ? kept.page : null;
}
