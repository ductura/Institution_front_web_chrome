// @vitest-environment jsdom
import { act, createElement as h, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext } from "../../context";
import type { Facts } from "./model";
import { workFrameMessages as text } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const facts: Facts = { studentName: "Student A", assignmentId: "a1", state: "nije_predano", previousId: null, nextId: null, receipt: null };
const courses = vi.hoisted(() => ({ read: vi.fn() }));
const frame = vi.hoisted(() => ({ visibleSubmissionId: undefined as string | null | undefined, facts: null as unknown, onChanged: undefined as (() => void) | undefined, reads: 0 }));

vi.mock("./read", () => ({ readFrame: async () => { frame.reads += 1; return { kind: "ready", facts: frame.facts }; } }));
vi.mock("@/client/api", async (importOriginal) => ({ ...(await importOriginal<object>()), createApi: () => () => Promise.reject(new Error("unused")) }));
// StudioFrame navigates to the comparison and the receipt through the router (Studio "Više" window); the test renders it without an app router.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {} }) }));
// F4-NAS-R12: the deadline (NAS-R05) and the title come from one teacher.courses.get read (readContext).
vi.mock("../work/review/read", () => ({ readContext: courses.read }));
vi.mock("../revision", () => ({
  RevisionSection: ({ children, onChanged, visibleSubmissionId }: { visibleSubmissionId?: string | null; children: (r: { action: null; banner: null; dialog: null }) => ReactNode; onChanged?: () => void }) => {
    frame.onChanged = onChanged;
    frame.visibleSubmissionId = visibleSubmissionId;
    return children({ action: null, banner: null, dialog: null });
  },
}));
vi.mock("../../shared/work-page/WorkPage", () => ({ WorkPage: ({ children }: { children: ReactNode }) => h("div", null, children) }));

import WorkFrame from "./WorkFrame";

let root: Root | null = null;
let el: HTMLElement | null = null;

async function show(dueAt: string | null, state: Facts["state"] = "nije_predano", below: ReactNode = null, resumeReturnedWork?: (round: number) => void, edition?: number | "live") {
  frame.facts = { ...facts, state, receipt: edition === undefined ? null : {
    version: 3, submittedAt: "2026-11-02T10:00:00.000Z", dueAt: "2026-11-03T10:00:00.000Z", afterDeadline: false, record: "continuous",
  } };
  courses.read.mockResolvedValue(dueAt === null ? null : { course: "Kolegij", title: "Ogledni seminar", workType: "seminar_paper", dueAt });
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
  await act(async () => {
    root!.render(
      h(HostContext.Provider, { value: { base: "" } as never },
        h(WorkFrame, { ...(edition === undefined ? {} : { readable: true, studioEdition: edition,
          shownSubmission: typeof edition === "number" ? { revision: edition, paragraphWords: 20 } : undefined }),
          liveSubmitted: !!resumeReturnedWork || typeof edition === "number", resumeReturnedWork, documentId: "d1", gaps: [], text: h("p", null, "tekst"), aside: h("p", null, "bočno"), below })),
    );
  });
  return el;
}

afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; vi.clearAllMocks(); vi.unstubAllGlobals(); });

it("only binds a return to the verified submission on screen, even while the edition still matches", async () => {
  HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
  const submissionId = "11111111-1111-4111-8111-111111111111";
  frame.facts = { ...facts, state: "predano", receipt: {
    submissionId, version: 3, submittedAt: "2026-11-02T10:00:00.000Z", dueAt: null, afterDeadline: false, record: "continuous",
  } };
  courses.read.mockResolvedValue(null);
  el = document.body.appendChild(document.createElement("div"));
  root = createRoot(el);
  const render = async (revision: number | null, readable = true, emptyDraft = false) => {
    await act(async () => {
      root!.render(h(HostContext.Provider, { value: { base: "" } as never },
        h(WorkFrame, { documentId: "d1", gaps: [], text: "tekst", aside: null, liveSubmitted: true,
          readable, emptyDraft, studioEdition: 3,
          shownSubmission: revision === null ? undefined : { revision, paragraphWords: 20 } })));
    });
    return frame.visibleSubmissionId;
  };
  expect(await render(3)).toBe(submissionId);
  expect(await render(null)).toBeNull();
  expect(await render(2)).toBeNull();
  expect(await render(3, false)).toBeNull();
  expect(await render(3, true, true)).toBeNull();
  expect(await render(3)).toBe(submissionId);
});

describe("WorkFrame deadline (NAS-R05)", () => {
  it("shows the not-submitted banner and the extension link once the course deadline has passed", async () => {
    const view = await show("2020-01-01T10:00:00.000Z");
    expect(view.textContent).toContain(text.notSubmittedBanner);
    expect(view.querySelector(`a[href*="/nastavnik/zadatak/a1/produljenje"]`)).not.toBeNull();
  });
  it("shows no banner before the deadline", async () => {
    expect((await show("2999-01-01T10:00:00.000Z")).textContent).not.toContain(text.notSubmittedBanner);
  });
  it("shows no banner when the course list is unavailable", async () => {
    expect((await show(null)).textContent).not.toContain(text.notSubmittedBanner);
  });
});

describe("WorkFrame heading (F4-NAS-R12)", () => {
  it("names the student, the kind of work and the assignment's title from the course list", async () => {
    const view = await show("2999-01-01T10:00:00.000Z");
    expect(view.querySelector("h1")?.textContent).toBe("Student A, Seminarski rad „Ogledni seminar”");
    expect(courses.read).toHaveBeenCalledTimes(1);
    expect(courses.read).toHaveBeenCalledWith("a1");
  });
  it("keeps the plain kind and no title when the course list does not name the assignment", async () => {
    expect((await show(null)).querySelector("h1")?.textContent).toBe(`Student A, ${text.workKind}`);
  });
  it("shows no not-submitted banner for a submitted work even after the deadline", async () => {
    const view = await show("2020-01-01T10:00:00.000Z", "predano");
    expect(view.querySelector("h1")?.textContent).toContain("„Ogledni seminar”");
    expect(view.textContent).not.toContain(text.notSubmittedBanner);
  });
});

describe("WorkFrame after a revision change (F4-NAS-R16)", () => {
  it("only releases a submitted reader after work status and an active return agree", async () => {
    const resume = vi.fn();
    await show(null, "predano", null, resume);
    frame.facts = { ...facts, state: "predano", revisionDue: { round: 1, dueAt: null } };
    await act(async () => { frame.onChanged!(); });
    frame.facts = { ...facts, revisionDue: null };
    await act(async () => { frame.onChanged!(); });
    expect(resume).not.toHaveBeenCalled();
    frame.facts = { ...facts, revisionDue: { round: 2, dueAt: null } };
    await act(async () => { frame.onChanged!(); });
    expect(resume).toHaveBeenCalledExactlyOnceWith(2);
  });
  it("drops the submitted overview while waiting for the returned draft", async () => {
    HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
    const resume = vi.fn();
    const view = await show(null, "predano", null, resume, 3);
    expect(view.querySelector('[aria-label="Pregled predanog rada"]')).not.toBeNull();
    frame.facts = { ...facts, revisionDue: { round: 2, dueAt: null } };
    await act(async () => { frame.onChanged!(); });
    expect(resume).toHaveBeenCalledExactlyOnceWith(2);
    expect(view.querySelector("[data-work-pending]")).not.toBeNull();
    expect(view.querySelector('[data-teacher-live], aside[aria-label="Alati pregleda"], [aria-label="Pregled predanog rada"]')).toBeNull();
  });
  it("re-reads the facts and shows the new deadline in the sequence without a reload", async () => {
    frame.reads = 0;
    const view = await show(null, "predano");
    expect(view.textContent).not.toContain("Zatražena dorada");
    frame.facts = { ...(frame.facts as Facts), revisionDue: { round: 1, dueAt: "2026-11-20T22:59:00.000Z" } };
    await act(async () => { frame.onChanged!(); });
    expect(frame.reads).toBe(2);
    expect(view.querySelector("ol")!.textContent).toContain("Zatražena dorada, rok 20.11.2026. u 23:59");
  });
});

describe("WorkFrame long cards (below)", () => {
  it("renders them outside the aside, after it in reading order", async () => {
    const view = await show(null, "predano", h("p", null, "ispod"));
    const below = [...view.querySelectorAll("p")].find((p) => p.textContent === "ispod")!;
    const aside = view.querySelector("aside")!;
    expect(aside.contains(below)).toBe(false);
    expect(aside.compareDocumentPosition(below) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("adds no empty wrapper without them", async () => {
    const aside = (await show(null, "predano")).querySelector("aside")!;
    expect(aside.nextElementSibling).toBeNull();
  });
});

describe("WorkFrame late mark (N-06 variant nakon-roka)", () => {
  it("shows the tag for a work submitted after the deadline", async () => {
    expect((await show("2020-01-01T10:00:00.000Z", "nakon_roka")).textContent).toContain("Nakon roka");
  });
  it("shows no tag for a work submitted in time", async () => {
    expect((await show("2999-01-01T10:00:00.000Z", "predano")).textContent).not.toContain("Nakon roka");
  });
});

it.each([3, 2, "live"] as const)("shows submitted tools only on the receipt edition, open %s", async (edition) => {
  // jsdom does not implement the native close method used by the mounted Studio.
  HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
  const view = await show(null, "predano", null, undefined, edition);
  const overview = view.querySelector('[aria-label="Pregled predanog rada"]');
  expect(!!overview).toBe(edition === 3);
  const review = view.querySelector('aside[aria-label="Alati pregleda"]');
  expect(!!review).toBe(edition !== "live");
  if (edition === 2) expect(view.textContent).toContain("Potvrda V3");
  const replay = view.querySelector(`nav[aria-label="${text.linksLabel}"] a[href*="/reprodukcija"]`);
  expect(replay?.getAttribute("href")).toBe("/nastavnik/rad/d1/reprodukcija" +
    (edition === "live" ? "" : "?predano=" + edition));
  if (edition === 3) expect(overview?.querySelector('a[href$="/reprodukcija?iz=submitted"]')).not.toBeNull();
});

it.each(["ceka", "predano", "nakon_roka"] as const)("keeps %s without a receipt out of the submitted reader", async state => {
  const view = await show(null, state);
  expect(view.querySelector("[data-work-pending]")).not.toBeNull();
  expect(view.querySelector('aside[aria-label="Alati pregleda"], [aria-label="Pregled predanog rada"]')).toBeNull();
  expect(view.querySelector('[data-teacher-live]')).toBeNull();
  expect(view.textContent).toContain("tekst");
});

it.each(["nije_predano", "predano"] as const)("keeps the shared Ductura mark in the %s header", async (state) => {
  HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
  const draft = state === "nije_predano";
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const view = await show(null, state, null, undefined, draft ? "live" : 3);
  const control = view.querySelector(draft ? 'a[aria-label="Ductura: natrag na moje kolegije"]' : 'button[aria-label="Ductura, glavna navigacija"]');
  const logo = control?.querySelector("svg");
  expect(logo?.getAttribute("aria-hidden")).toBe("true");
  expect(logo?.getAttribute("focusable")).toBe("false");
  expect(logo?.getAttribute("viewBox")).toBe("0 0 120 120");
});
