// KOL-WEB-STRANICA: the read of student.course.get and the labels of the course page. Invented data only.
import { describe, expect, it } from "vitest";

import { calendarShort, hoursLabel, literatureItem, pointsTotal, readCourseLiterature, readCoursePage, thresholdLabel, whenLabel, type CoursePageCall, type LiteratureCall } from "./courseRead";

const ID = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d61";
const answer = (r: unknown): (() => CoursePageCall) => () => (async () => r) as unknown as CoursePageCall;
const el = { name: "Kolokvij", points: 30, sharePercent: null, threshold: null, week: null, date: null };

describe("readCoursePage", () => {
  it("asks for the one course by its id", async () => {
    const calls: unknown[] = [];
    const call = (async (...a: unknown[]) => { calls.push(a); return { ok: false, status: 503 }; }) as unknown as CoursePageCall;
    await readCoursePage(() => call, ID);
    expect(calls).toEqual([["student.course.get", { params: { courseId: ID }, query: undefined, body: undefined }]]);
  });

  it("maps the answers to the page states and never throws", async () => {
    const body = { course: { courseId: ID }, assignments: [], passingRules: null };
    expect(await readCoursePage(answer({ ok: true, status: 200, body }), ID)).toEqual({ kind: "ready", page: body });
    expect((await readCoursePage(answer({ ok: false, status: 401 }), ID)).kind).toBe("signedOut");
    expect((await readCoursePage(answer({ ok: false, status: 403 }), ID)).kind).toBe("denied");
    expect((await readCoursePage(answer({ ok: false, status: 404 }), ID)).kind).toBe("notFound");
    expect((await readCoursePage(answer({ ok: false, status: 503 }), ID)).kind).toBe("unavailable");
    expect((await readCoursePage(answer({ ok: true, status: 200, body: {} }), ID)).kind).toBe("unavailable");
    expect((await readCoursePage(() => { throw new Error("x"); }, ID)).kind).toBe("unavailable");
  });
});

describe("course page labels", () => {
  it("writes thresholds, hours and dates as the page shows them", () => {
    expect(thresholdLabel({ value: 15, unit: "points" })).toBe("15");
    expect(thresholdLabel({ value: 50, unit: "percent" })).toBe("50 %");
    expect(thresholdLabel({ value: 16.5, unit: "points" })).toBe("16,5");
    expect(hoursLabel([{ form: "P", hours: 30 }, { form: "S", hours: null }])).toBe("30 P, S");
    expect(hoursLabel([])).toBeNull();
    expect(calendarShort("2026-11-13")).toBe("13. 11.");
    expect(calendarShort("13. 11.")).toBe("");
    expect(whenLabel({ week: 7, date: "2026-11-13" })).toBe("7. tjedan, 13. 11.");
    expect(whenLabel({ week: null, date: "2026-01-22" })).toBe("22. 1.");
    expect(whenLabel({ week: null, date: null })).toBeNull();
  });

  it("totals the points only when every element has points", () => {
    expect(pointsTotal([el, { ...el, points: 20 }])).toBe(50);
    expect(pointsTotal([el, { ...el, points: null }])).toBeNull();
    expect(pointsTotal([])).toBeNull();
  });
});

// DIZ-KOLEGIJ-STRANICA: the course's required literature, read from student.course-literature.get.
describe("readCourseLiterature", () => {
  const lit = (r: unknown): (() => LiteratureCall) => () => (async () => r) as unknown as LiteratureCall;
  const book = { id: "s1", type: "book", authors: [{ kind: "person", family: "Izmišljena", given: "Ana" }, { kind: "organization", name: "Zavod" }], year: 2019, title: "Naslov", publisher: "Naklada" };

  it("asks for the course and keeps the titles with their muted line", async () => {
    const calls: unknown[] = [];
    const call = (async (...a: unknown[]) => { calls.push(a); return { ok: true, status: 200, body: { sources: [{ id: "s1", record: book }] } }; }) as unknown as LiteratureCall;
    expect(await readCourseLiterature(() => call, ID)).toEqual([{ id: "s1", title: "Naslov", detail: "A. Izmišljena, Zavod, Naklada, 2019." }]);
    expect(calls).toEqual([["student.course-literature.get", { params: { courseId: ID }, query: undefined, body: undefined }]]);
  });

  it("is an empty list on any failure, so the section is not drawn", async () => {
    expect(await readCourseLiterature(lit({ ok: false, status: 404 }), ID)).toEqual([]);
    expect(await readCourseLiterature(lit({ ok: true, status: 200, body: {} }), ID)).toEqual([]);
    expect(await readCourseLiterature(() => (async () => { throw new Error("mreža"); }) as unknown as LiteratureCall, ID)).toEqual([]);
  });

  it("skips a record without a title and leaves out what the record does not state", () => {
    expect(literatureItem("s2", { title: " " })).toBeNull();
    expect(literatureItem("s3", { title: "Samo naslov" })).toEqual({ id: "s3", title: "Samo naslov", detail: null });
    expect(literatureItem("s4", { title: "Članak", authors: [{ kind: "person", family: "Primjer", given: "" }], journal: "Časopis" })).toEqual({ id: "s4", title: "Članak", detail: "Primjer, Časopis" });
    expect(literatureItem("s5", { title: "Zavodov", authors: [{ kind: "organization", name: "Zavod" }], publisher: "Zavod", year: 2017 })?.detail).toBe("Zavod, 2017.");
  });
});
