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
const frame = vi.hoisted(() => ({ facts: null as unknown, onChanged: undefined as (() => void) | undefined, reads: 0 }));

vi.mock("./read", () => ({ readFrame: async () => { frame.reads += 1; return { kind: "ready", facts: frame.facts }; } }));
vi.mock("@/client/api", () => ({ createApi: () => () => Promise.reject(new Error("unused")) }));
// F4-NAS-R12: the deadline (NAS-R05) and the title come from one teacher.courses.get read (readContext).
vi.mock("../work/review/read", () => ({ readContext: courses.read }));
vi.mock("../revision", () => ({
  RevisionSection: ({ children, onChanged }: { children: (r: { action: null; banner: null; dialog: null }) => ReactNode; onChanged?: () => void }) => {
    frame.onChanged = onChanged;
    return children({ action: null, banner: null, dialog: null });
  },
}));
vi.mock("../n07/WorkPage", () => ({ WorkPage: ({ children }: { children: ReactNode }) => h("div", null, children) }));

import WorkFrame from "./WorkFrame";

// jsdom has no matchMedia; the shell asks it for the drawer breakpoints (wide here).
(window as { matchMedia?: unknown }).matchMedia = () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined });

let root: Root | null = null;
let el: HTMLElement | null = null;

async function show(dueAt: string | null, state: Facts["state"] = "nije_predano", below: ReactNode = null) {
  frame.facts = { ...facts, state };
  courses.read.mockResolvedValue(dueAt === null ? null : { course: "Kolegij", title: "Primjerni seminar", workType: "seminar_paper", dueAt });
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
  await act(async () => {
    root!.render(
      h(HostContext.Provider, { value: { base: "" } as never },
        h(WorkFrame, { documentId: "d1", gaps: [], text: (heading: ReactNode) => h("div", null, heading, h("p", null, "tekst")), aside: h("p", null, "bočno"), below })),
    );
  });
  return el;
}

afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; vi.clearAllMocks(); });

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
    expect(view.querySelector("h1")?.textContent).toBe("Student A, Seminarski rad „Primjerni seminar”");
    expect(courses.read).toHaveBeenCalledTimes(1);
    expect(courses.read).toHaveBeenCalledWith("a1");
  });
  it("keeps the plain kind and no title when the course list does not name the assignment", async () => {
    expect((await show(null)).querySelector("h1")?.textContent).toBe(`Student A, ${text.workKind}`);
  });
  it("shows no not-submitted banner for a submitted work even after the deadline", async () => {
    const view = await show("2020-01-01T10:00:00.000Z", "predano");
    expect(view.querySelector("h1")?.textContent).toContain("„Primjerni seminar”");
    expect(view.textContent).not.toContain(text.notSubmittedBanner);
  });
});

describe("WorkFrame after a revision change (F4-NAS-R16)", () => {
  it("re-reads the facts and shows the new deadline in the sequence without a reload", async () => {
    frame.reads = 0;
    const view = await show(null, "predano");
    expect(view.textContent).not.toContain("Zatražena dorada");
    frame.facts = { ...(frame.facts as Facts), revisionDue: { round: 1, dueAt: "2026-11-20T22:59:00.000Z" } };
    await act(async () => { frame.onChanged!(); });
    expect(frame.reads).toBe(2);
    expect(view.querySelector("ol")!.textContent).toContain("Zatražena dorada, rok 20. studenoga 2026. u 23:59");
  });
});

describe("WorkFrame long cards (below)", () => {
  it("renders them outside the aside, after it in reading order", async () => {
    const view = await show(null, "predano", h("p", null, "ispod"));
    const below = [...view.querySelectorAll("p")].find((p) => p.textContent === "ispod")!;
    const aside = view.querySelector("[data-work-aside]")!;
    expect(aside.contains(below)).toBe(false);
    expect(aside.compareDocumentPosition(below) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("adds no empty wrapper without them", async () => {
    const aside = (await show(null, "predano")).querySelector("[data-work-aside]")!;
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

describe("WorkFrame mentor hint (NAST-1)", () => {
  it("shows the hint once per session: closing it keeps it away on the next mount", async () => {
    window.sessionStorage.clear();
    const first = await show("2999-01-01T10:00:00.000Z");
    expect(first.textContent).toContain(text.hint);
    const close = first.querySelector<HTMLButtonElement>(`button[aria-label="${text.hintClose}"]`);
    expect(close).not.toBeNull();
    await act(async () => { close!.click(); });
    expect(first.textContent).not.toContain(text.hint);
    act(() => root?.unmount()); first.remove();
    expect((await show("2999-01-01T10:00:00.000Z")).textContent).not.toContain(text.hint);
    window.sessionStorage.clear();
  });
});