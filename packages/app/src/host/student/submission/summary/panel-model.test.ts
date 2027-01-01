import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { ProcessSummaryV1 } from "../../../../../../../src/client/process-summary.ts";

import { summaryText as t } from "./messages.hr";
import NoteForm from "./NoteForm";
import { durationText, panelSections } from "./panel-model";
import SummaryPanel, { type SummaryPanelProps } from "./SummaryPanel";

// Invented record: two sessions, one paste above the threshold, one gap.
const SUMMARY: ProcessSummaryV1 = {
  summaryFormat: "ductus-process-summary-v1",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 2, items: [
    { from: "2026-10-20T16:05:00.000Z", to: "2026-10-20T17:40:00.000Z" },
    { from: "2026-11-05T18:00:00.000Z", to: "2026-11-05T20:05:00.000Z" },
  ] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 3, listed: [
    { at: { from: "2026-10-20T16:30:00.000Z", to: "2026-10-20T16:35:00.000Z" }, characters: 640, origin: "not_observed" },
  ] },
  gaps: { evidenceKind: "observed", items: [{ previousEndedAt: "2026-10-20T17:40:00.000Z", nextStartedAt: "2026-11-05T18:00:00.000Z" }] },
  recordState: "has_gaps",
};
const COMPLETE: ProcessSummaryV1 = { ...SUMMARY, gaps: { evidenceKind: "observed", items: [] }, recordState: "complete" };

describe("panelSections", () => {
  it("before the submission: the intro, the range so far and the note hint beside a gap", () => {
    const s = panelSections(SUMMARY, { submitted: false });
    expect(s.intro).toBe(t.beforeSubmit);
    expect(s.period).toEqual({ kind: "rows", rows: [{ label: "Do sada", value: "20. 10. do 5. 11. 2026." }] });
    expect(s.sessions.value).toBe("2 sesije");
    expect(s.sessions.meta).toBe("Sesija je niz promjena bez prekida duljeg od 30 minuta (prag P-01, postavka fakulteta). Raspon praznine nije uračunat.");
    expect(s.sessions.list).toEqual(["20. 10. 2026., 18:05 do 19:40", "5. 11. 2026., 19:00 do 21:05"]);
    expect(s.editing).toEqual({ label: "Zbroj trajanja 2 sesije", value: "3 h 40 min" });
    expect(s.pastes.items).toEqual(["20. 10. 2026., odsječak oko 18:33, 640 znakova"]);
    expect(s.pastes.meta).toContain("dulje od 200 znakova (prag P-02, postavka fakulteta)");
    expect(s.pastes.meta).toContain("Bez zbroja i bez udjela u radu.");
    expect(s.gaps.items).toEqual([expect.stringMatching(/^Od verzije 20\. 10\. 2026\. u 19:40 do verzije 5\. 11\. 2026\. u 19:00\.$/)]);
    expect(s.gaps.hint).toBe(t.gaps.noteHint);
    expect(s.record).toEqual({ state: t.record.hasGaps, unchanged: undefined });
  });

  it("after the submission: first and last event, no hint, the record unchanged since it arrived", () => {
    const s = panelSections(COMPLETE, { submitted: true });
    expect(s.intro).toBeUndefined();
    expect(s.period).toEqual({ kind: "rows", rows: [
      { label: t.period.first, value: "20. 10. 2026. u 18:05" },
      { label: t.period.last, value: "5. 11. 2026. u 21:05" },
    ] });
    expect(s.sessions.meta).not.toContain(t.sessions.gapNotCounted.trim());
    expect(s.gaps).toEqual({ items: [], declared: [], hint: undefined });
    expect(s.record).toEqual({ state: t.record.complete, unchanged: t.record.unchanged });
  });

  it("a record with no session says so instead of a range", () => {
    const empty = { ...COMPLETE, sessions: { ...COMPLETE.sessions, count: 0, items: [] } };
    expect(panelSections(empty, { submitted: false }).period).toEqual({ kind: "none", text: t.period.none });
    expect(panelSections(empty, { submitted: false }).editing.value).toBe("0 min");
  });

  it("formats durations and notes as the prototype does", () => {
    expect(durationText(485)).toBe("8 h 05 min");
    expect(durationText(45)).toBe("45 min");
  });
});

const props = (over: Partial<SummaryPanelProps> = {}): SummaryPanelProps => ({
  summary: { kind: "ready", summary: SUMMARY },
  notes: { kind: "ready", notes: [] },
  submitted: false,
  confirmed: false,
  online: true,
  workHref: "/aplikacija/student/radni-prostor/a-1",
  onRetry: () => {},
  onAddNote: async () => ({ kind: "nepoznato" }),
  onNoteAdded: () => {},
  ...over,
});
const render = (over?: Partial<SummaryPanelProps>) => renderToStaticMarkup(h(SummaryPanel, props(over)));

describe("SummaryPanel", () => {
  it("labels the local sum as session duration with pauses before and after submission", () => {
    for (const submitted of [false, true]) {
      const html = render({ submitted });
      expect(html).toContain("Trajanje sesija");
      expect(html).toContain("sa stankama, izvan zabilježenih praznina");
      expect(html).not.toContain("Aktivno vrijeme uređivanja");
    }
  });

  it("explains the limits before and after submission, even without the figures", () => {
    for (const html of [render(), render({ submitted: true }), render({ summary: { kind: "unavailable" } })]) {
      expect(html.match(/data-record-limits/g)).toHaveLength(1);
      expect(html).toContain("tko je sjedio za uređajem");
    }
  });

  it("shows all eleven sections, each source marked", () => {
    const html = render();
    for (const title of [t.period.title, t.sessions.title, t.editing.title, t.versions.title, t.pastes.title, t.assistant.title,
      t.gaps.title, t.declaration.title, t.notes.title, t.record.title, t.provenance.title]) expect(html).toContain(title);
    expect(html).toContain(t.observed);
    expect(html).toContain(t.pastes.origin);
    expect(html).toContain(`${t.gaps.why} Uzrok nepoznat.`);
    expect(html).toContain(`href="/aplikacija/student/radni-prostor/a-1"`);
    expect(html).toContain(t.provenance.link);
    expect(html).toContain(t.versions.unavailable);
    expect(html).toContain(t.assistant.unavailable);
  });

  it("the declaration and notes as the step has them", () => {
    expect(render()).toContain(t.declaration.missing);
    expect(render({ confirmed: true })).toContain(t.declaration.confirmed);
    expect(render()).toContain(t.notes.none);
    const note = { id: "n-1", text: "Ogledna napomena", createdAt: "2026-11-01T10:00:00.000Z" };
    const listed = render({ notes: { kind: "ready", notes: [note] } });
    // The note as a line: its text and the time it was added.
    expect(listed).toMatch(/>Ogledna napomena<\/span><small>1\. 11\. 2026\. u 11:00</);
    expect(listed).toContain(t.declared);
    expect(render({ notes: { kind: "unavailable" } })).toContain(t.notes.unavailable);
  });

  it("a submitted work has no note form and says the record is unchanged", () => {
    const html = render({ submitted: true, summary: { kind: "ready", summary: COMPLETE } });
    expect(html).not.toContain(t.beforeSubmit);
    expect(html).toContain(t.record.unchanged);
  });

  it("loading, error and unavailable never hold the step", () => {
    expect(render({ summary: { kind: "loading" } })).toContain(t.loading);
    const error = render({ summary: { kind: "error" } });
    expect(error).toContain(t.error);
    expect(error).toContain(t.retry);
    expect(error).toContain(t.notes.title);
    const unavailable = render({ summary: { kind: "unavailable" } });
    expect(unavailable).toContain(t.unavailable);
    expect(unavailable).not.toContain(t.retry);
  });
});

describe("NoteForm", () => {
  it("has the prototype's label, the 600 character limit and both buttons", () => {
    const html = renderToStaticMarkup(h(NoteForm, { online: true, onAdd: async () => ({ kind: "nepoznato" }) as const, onAdded: () => {}, onCancel: () => {} }));
    expect(html).toContain(t.notes.label);
    expect(html).toContain(`maxLength="600"`);
    expect(html).toContain(t.notes.hint);
    expect(html).toContain(t.notes.add);
    expect(html).toContain(t.notes.cancel);
  });
});

describe("a reversed pair of times", () => {
  it("is written as before the later time, for both kinds", () => {
    const pair = { previousEndedAt: "2026-10-19T12:05:00.000Z", nextStartedAt: "2026-10-19T08:41:00.000Z" };
    const s = panelSections({
      ...SUMMARY, gaps: { evidenceKind: "observed", items: [pair] }, stepsNotReceived: { evidenceKind: "declared", items: [pair] },
    }, { submitted: false });
    for (const row of [...s.gaps.items, ...s.gaps.declared]) {
      expect(row).toMatch(/prije/i);
      expect(row).not.toContain("14:05");
    }
    expect([...s.gaps.items, ...s.gaps.declared]).toHaveLength(2);
  });
});

describe("steps not received (OS-2)", () => {
  const summary = {
    ...COMPLETE, recordState: "has_gaps",
    stepsNotReceived: { evidenceKind: "declared", items: [{ nextStartedAt: "2026-10-19T12:05:00.000Z" }] },
  } as ProcessSummaryV1;

  it("counts them apart, offers no note beside them and keeps the record state", () => {
    const s = panelSections(summary, { submitted: false });
    expect(s.gaps.items).toEqual([]);
    expect(s.gaps.declared).toHaveLength(1);
    expect(s.gaps.declared[0]).toContain("Dio ranijih koraka nije stigao na poslužitelj: prije");
    expect(s.gaps.hint).toBeUndefined();
    expect(s.record.state).toBe(t.record.hasGaps);
  });

  it("lists them among the gaps as declared, without the observed note", () => {
    const html = render({ summary: { kind: "ready", summary } });
    expect(html).toContain("Vrsta dokaza: izjavljeno.");
    expect(html).toContain(t.gaps.count.replace("{n}", "1"));
    expect(html).not.toContain(t.gaps.why);
    expect(html).not.toContain(t.gaps.none);
  });
});

describe("active editing time agrees with process-summary details", () => {
  const minute = (hm: string) => `2026-11-20T${hm}:00.000Z`;
  const span = (start: string, end: string) => ({ from: minute(start), to: minute(end) });
  const gap = (start: string, end: string) => ({ previousEndedAt: minute(start), nextStartedAt: minute(end) });
  const five = span("08:40", "08:45");
  const breakInWork = gap("08:40", "08:45");
  const active = (sessions: typeof five[], gaps: typeof breakInWork[], reported = false) => {
    const summary: ProcessSummaryV1 = {
      ...COMPLETE, sessions: { ...COMPLETE.sessions, count: sessions.length, items: sessions },
      gaps: { evidenceKind: "observed", items: gaps },
      ...(reported && { stepsNotReceived: { evidenceKind: "declared", items: [breakInWork] } }),
      recordState: gaps.length || reported ? "has_gaps" : "complete",
    };
    return panelSections(summary, { submitted: true }).editing.value;
  };

  it("subtracts observed time only, even when the browser also reported the break", () => {
    expect(active([five], [], true)).toBe("5 min");
    expect(active([five], [breakInWork])).toBe("0 min");
    expect(active([five], [breakInWork], true)).toBe("0 min");
  });

  // Same overlapping, external and reversed gaps as the server's process-summary/details.test.ts.
  it("clips the union of observed gaps to each session independently of order", () => {
    const sessions = [span("10:00", "10:05"), span("09:00", "09:20")];
    const gaps = [gap("09:10", "09:15"), gap("08:55", "09:12"), gap("09:18", "09:16"), gap("09:30", "09:50")];
    expect(active(sessions, gaps)).toBe("10 min");
    expect(active(sessions, [gap("09:10", "10:03")])).toBe("12 min");
  });

  it("preserves overlapping session contributions and ignores empty or duplicate breaks", () => {
    const sessions = [span("09:00", "09:10"), span("09:05", "09:15")];
    const gaps = [gap("09:06", "09:08"), gap("09:06", "09:08"), gap("09:09", "09:09")];
    expect(active(sessions, gaps)).toBe("16 min");
    expect(active([], gaps)).toBe("0 min");
  });
});

it("distinguishes the repeated Zagreb hour in the submitted period, session and observed break", () => {
  const from = "2026-10-25T00:55:00.000Z", to = "2026-10-25T01:06:00.000Z";
  const s = panelSections({
    ...SUMMARY, sessions: { ...SUMMARY.sessions, count: 1, items: [{ from, to }] },
    gaps: { evidenceKind: "observed", items: [{ previousEndedAt: from, nextStartedAt: to }] },
  }, { submitted: true });
  const first = "25. 10. 2026. u 02:55 (UTC+2)", last = "25. 10. 2026. u 02:06 (UTC+1)";
  expect(s.period).toEqual({ kind: "rows", rows: [{ label: t.period.first, value: first }, { label: t.period.last, value: last }] });
  expect(s.sessions.list).toEqual(["25. 10. 2026., 2:55 (UTC+2) do 2:06 (UTC+1)"]);
  expect(s.gaps.items).toEqual([`Od verzije ${first} do verzije ${last}.`]);
});
