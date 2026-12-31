// @vitest-environment jsdom
// How the submitted work came about, as the student sees it: the teacher's own figures, without a link to the teacher's page.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const summaryRead = vi.hoisted(() => vi.fn());
const projectionRead = vi.hoisted(() => vi.fn());
const notesRead = vi.hoisted(() => vi.fn());
const thresholdsRead = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", async (original) => ({
  ...(await original<object>()),
  createApi: () => async (operation: string, input: { params?: { assignmentId?: string }; body?: { documentId?: string } }) =>
    operation === "projection.process-summary.post" ? summaryRead(input.body?.documentId)
      : operation === "projection.process-summary-details.post" && projectionRead.getMockImplementation() ? projectionRead()
      : operation === "work.origin-thresholds-second.get" && thresholdsRead.getMockImplementation() ? thresholdsRead()
      : operation === "student.submission-notes.get" && notesRead.getMockImplementation() ? notesRead(input.params?.assignmentId) : { ok: false, status: 404, code: "not_found" },
}));

import { indicatorNotes as meaning } from "../shared/work-review/indicator-notes.hr";
import { n10Messages } from "../teacher/n10/messages.hr";
import { originMessages } from "../teacher/work-origin/messages.hr";
import { DraftFigures, SubmittedFigures } from "./WorkFigures";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const summary = (characters: number) => ({ ok: true, status: 200, body: {
  sessions: { count: 0, items: [] }, gaps: { items: [] }, recordState: "complete",
  pastes: { listedAboveCharacters: 200, listed: [{ at: { from: "2026-12-10T10:00:00.000Z", to: "2026-12-10T10:00:00.000Z" }, characters }], smallerCount: 0 },
} });

let root: Root;
let host: HTMLDivElement;
const show = (documentId: string) => act(async () => root.render(createElement(SubmittedFigures, { documentId, assignmentId: "zadatak-1", submittedAt: "2026-12-11T13:32:00Z", replayHref: "/reprodukcija" })));

beforeEach(() => {
  vi.resetAllMocks();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe("how the submitted work came about", () => {
  it("reads the submitted document and shows its figures, the replay and no page of the teacher's", async () => {
    summaryRead.mockResolvedValue(summary(431));
    await show("rad-1");
    expect(summaryRead.mock.calls).toEqual([["rad-1"]]);
    expect(host.querySelector('[data-figure="record"] [data-meaning]')?.textContent).toBe(meaning.record);
    // 3-R10: the student sees the same card, and its moments lead into the student's own replay.
    const moments = [...host.querySelectorAll("[data-glimpse] ol a")].map((a) => a.getAttribute("href")!);
    expect(moments.length).toBeGreaterThan(0);
    for (const href of moments) expect(href).toMatch(/^\/reprodukcija\?iz=submitted&mjesto=/);
    expect(host.querySelector('[data-figure="time"] [data-meaning]')).toBeNull();
    expect(host.querySelector('section[aria-label="Činjenice o radu"]')!.textContent).toContain("431");
    expect(host.querySelector('section[aria-label="Činjenice o radu"]')!.textContent).toContain("Popisuju se umetci dulji od 200 znakova");
    expect([...host.querySelectorAll("a")].filter((a) => !a.closest("[data-glimpse]")).map((a) => a.getAttribute("href"))).toEqual(["#sm-mjera-record", "/reprodukcija?iz=submitted", "/reprodukcija?iz=submitted&mjesto=2026-12-10T10%3A00%3A00.000Z"]);
  });

  it("says that the figures are not available instead of showing none", async () => {
    summaryRead.mockResolvedValue({ ok: false, status: 503, code: "unavailable" });
    await show("rad-1");
    // Origin, versions, sessions, submission and inserts: each part says so for itself.
    expect(host.textContent!.split("Trenutačno nije dostupno.")).toHaveLength(6);
    expect(host.textContent).not.toContain("Još nema sesija.");
  });

  it.each([
    [20, "in_line", "Uspoređeni udio jednak je pragu."],
    [20.04, "exceeded", "Uspoređeni udio veći je od praga."],
    [19.96, "in_line", "Uspoređeni udio manji je od praga."],
  ] as const)("R-113: explains the same boundary to the student at %s", async (measuredPercent, state, explanation) => {
    summaryRead.mockResolvedValue(summary(431));
    const row = { origin: "pasted_unknown", state, measuredPercent, thresholdPercent: 20 };
    thresholdsRead.mockResolvedValue({ ok: true, status: 200, body: { comparison: [row] } });
    await show("rad-1");
    const facts = host.querySelector('section[aria-label="Činjenice o radu"]')!.textContent!;
    expect(facts).toContain(explanation);
    expect(facts).toContain("nije dokaz autorstva");
    expect(facts).toContain(n10Messages.rulesLimits);
  });

  it("R-155: tells the student, as the teacher, that the rules of the submission hold, or that they are not known", async () => {
    const facts = () => host.querySelector('section[aria-label="Činjenice o radu"]')!.textContent;
    summaryRead.mockResolvedValue(summary(431));
    const row = { origin: "pasted_unknown", state: "exceeded", measuredPercent: 12, thresholdPercent: 10 };
    thresholdsRead.mockImplementation(async () => ({ ok: true, status: 200, body: { comparison: [row], rules: { basis: "submission", changedSince: true } } }));
    await show("rad-1");
    expect(facts()).toContain(`${n10Messages.rulesAtSubmission} ${n10Messages.rulesChangedSince}`);
    thresholdsRead.mockImplementation(async () => ({ ok: true, status: 200, body: { comparison: [], rules: { basis: "unknown" } } }));
    await show("rad-2");
    expect(facts()).toContain(n10Messages.rulesUnknown);
    expect(facts()).not.toContain(n10Messages.rulesAtSubmission);
  });

  it("ends with what the record does not show, while the work is written and after it is submitted", async () => {
    summaryRead.mockResolvedValue(summary(431));
    await show("rad-1");
    const limits = () => host.querySelectorAll("details[data-record-limits]");
    expect(limits()).toHaveLength(1);
    expect(host.lastElementChild!.contains(limits()[0]!)).toBe(true);
    await act(async () => root.render(createElement(DraftFigures, { documentId: "rad-1", assignmentId: null, replayHref: null })));
    expect(limits()).toHaveLength(1);
    expect(host.lastElementChild!.contains(limits()[0]!)).toBe(true);
  });

  it("drops the figures of the previous work while the next one is read", async () => {
    summaryRead.mockResolvedValueOnce(summary(431)).mockReturnValueOnce(new Promise(() => {}));
    await show("rad-1");
    await show("rad-2");
    expect(host.textContent).not.toContain("431");
  });
});

describe("the work while it is written", () => {
  const draft = (assignmentId: string | null) => act(async () => root.render(createElement(DraftFigures, { documentId: "rad-1", assignmentId, replayHref: "/reprodukcija" })));
  const talk = () => host.querySelector('section[aria-labelledby="za-razgovor"]')!.textContent;

  it("shows the student's notes of a returned work, as the teacher sees them", async () => {
    summaryRead.mockResolvedValue(summary(431));
    notesRead.mockImplementation(async () => ({ ok: true, status: 200, body: { notes: [{ id: "n1", text: "Ogledna napomena.", createdAt: "2026-12-11T09:00:00.000Z" }] } }));
    await draft("zadatak-1");
    expect(notesRead.mock.calls).toEqual([["zadatak-1"]]);
    expect(talk()).toContain("Ogledna napomena.");
  });

  it("never says there are no notes when they were not read", async () => {
    summaryRead.mockResolvedValue({ ...summary(0), body: { ...summary(0).body, pastes: { listedAboveCharacters: 200, listed: [], smallerCount: 0 } } });
    await draft(null);
    expect(talk()).not.toContain("Nema zabilježenih");
    expect(talk()).toContain(originMessages.notesUnread);
  });

  it("offers no replay of a session while the record does not say where it is", async () => {
    const one = summary(431);
    summaryRead.mockResolvedValue({ ...one, body: { ...one.body, sessions: { count: 1, items: [{ from: "2026-12-10T09:30:00.000Z", to: "2026-12-10T10:10:00.000Z" }] } } });
    await draft(null);
    await act(async () => host.querySelector<HTMLButtonElement>('[role="group"] button')!.click());
    expect(host.querySelector('section[aria-labelledby="kako-je-nastao"]')!.textContent).not.toContain("Pokreni ovu sesiju");
  });
});

it.each([true, false])("limits time and imports to this summary, including its paste sizes (%s)", async aligned => {
  const from = "2026-12-10T09:55:00.000Z";
  const read = (size: number) => ({ ...summary(size).body, sessions: { count: 1, items: [{ from, to: "2026-12-10T10:01:00.000Z" }] } });
  summaryRead.mockResolvedValue({ ...summary(431), body: read(431) });
  projectionRead.mockResolvedValue({ ok: true, status: 200, body: {
    summary: read(aligned ? 431 : 432), activeEditingMinutes: 5, keyEvents: [{ kind: "import", at: { from, to: from } }],
  } });
  await show("rad-1");
  expect(!!host.querySelector('[data-figure="time"] [data-meaning]')).toBe(aligned);
  const links = [...host.querySelectorAll<HTMLAnchorElement>("a[href]")].filter(a => new URL(a.href).searchParams.get("mjesto") === from);
  expect(links.some(link => link.closest('[aria-labelledby="za-razgovor"]'))).toBe(aligned);
});

it("removes old figures and ignores an earlier pending read on resubmission of the same work", async () => {
  let finish!: (value: ReturnType<typeof summary>) => void;
  summaryRead.mockResolvedValueOnce(summary(431)).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(summary(527));
  const open = (submittedAt: string) => act(async () => root.render(createElement(SubmittedFigures, {
    documentId: "rad-1", assignmentId: "zadatak-1", submittedAt, replayHref: "/reprodukcija",
  })));
  await open("2026-12-11T13:32:00Z");
  expect(host.textContent).toContain("431");
  await open("2026-12-11T13:33:00Z");
  expect(host.textContent).not.toContain("431");
  expect(host.querySelector('a[href*="mjesto="]')).toBeNull();
  await open("2026-12-11T13:34:00Z");
  await act(async () => finish(summary(642)));
  expect(host.textContent).toContain("527");
  expect(host.textContent).not.toContain("642");
});
