// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HostContext, type HostValue } from "../../context";
import AssignmentVersionPage from "./assignment-version";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/zadatak/a1/uredi" }, role: "teacher" } as unknown as HostValue;
const current = {
  assignmentId: "a1", versionNo: 3, title: "Ogledni esej", instructions: "Ogledne upute.",
  workType: "essay", evidenceProfile: "basic", importAllowed: false, opensAt: "2099-11-01T08:00:00.000Z",
  dueAt: "2099-11-30T22:59:00.000Z", aiPolicy: "partially_allowed", aiPurposes: ["formatting"], wordMin: 1000, wordMax: 2000,
};
let query = "";
let fresh = false;
vi.mock("@/components/teacher/TeacherSetup/assignment-mutations", () => ({
  publishAssignmentVersion: async () => ({ kind: "published", versionNo: 4 }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query) }));
vi.mock("@/client/teacher-assignment", () => ({ readAssignmentVersion: async () => ({ kind: "ready", value: fresh ? { ...current, versionNo: 4, title: "Novi naslov" } : current }) }));
vi.mock("../assignment-copy/AssignmentCopy", () => ({
  AssignmentCopy: ({ startOpen, current }: { startOpen: boolean; current: { title: string } }) => startOpen ? "Kopiranje " + current.title : "Dupliciraj",
}));
vi.mock("../rubric/RubricLive", () => ({ default: () => "Rubrika" }));
vi.mock("./SubmissionRulesLive", () => ({ default: () => "Pravila" }));
vi.mock("../assignment-milestones/AssignmentMilestones", () => ({ default: () => "Međurokovi" }));
vi.mock("../assignment-form/QuestionField", () => ({ QuestionLive: () => "Izjava" }));

describe("assignment version navigation", () => {
  let root: Root | undefined;
  afterEach(() => {
    act(() => root?.unmount());
    fresh = false;
    document.body.innerHTML = "";
  });
  async function mount(search: string) {
    query = search;
    const host = document.createElement("main");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(AssignmentVersionPage, { assignmentId: current.assignmentId })));
    });
    return host;
  }

  it("places editing and live changes before independent settings, with a working destination for each shortcut", async () => {
    const host = await mount("");
    const form = host.querySelector("form")!;
    expect(form.querySelector('input[maxlength="200"]')?.getAttribute("value")).toBe(current.title);
    expect(form.querySelector("#promjene")).not.toBeNull();
    expect(form.compareDocumentPosition(host.querySelector("#obavijest-zadatka")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const jump = host.querySelector("details")!;
    expect(jump.open).toBe(false);
    await act(async () => jump.querySelector("summary")!.click());
    const links = [...jump.querySelectorAll<HTMLAnchorElement>("nav a")];
    expect(links.map(a => a.hash)).toContain("#medurokovi");
    for (const link of links) expect(host.querySelector(link.hash)).not.toBeNull();
    expect(document.activeElement).not.toBe(host.querySelector("#medurokovi"));
  });

  it("opens settings from a fragment and keeps unpublished text while toggling them", async () => {
    const host = await mount("");
    const panel = host.querySelector("#predaja-zadatka")!.closest("details")!;
    expect(panel.open).toBe(false);
    const title = host.querySelector<HTMLInputElement>('form input[maxlength="200"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(title, "Nacrt izmjene");
      title.dispatchEvent(new Event("input", { bubbles: true }));
      window.history.replaceState(null, "", "#predaja-zadatka");
      window.dispatchEvent(new Event("hashchange"));
    });
    expect(panel.open).toBe(true);
    expect(document.activeElement).toBe(host.querySelector("#predaja-zadatka"));
    await act(async () => panel.querySelector("summary")!.click());
    expect(panel.open).toBe(false);
    expect(title.value).toBe("Nacrt izmjene");
    window.history.replaceState(null, "", window.location.pathname);
  });

  it("refuses a stale copy after publication and refreshes only the copy source on retry", async () => {
    const host = await mount("");
    const milestones = host.querySelector("#medurokovi");
    const title = host.querySelector<HTMLInputElement>('form input[maxlength="200"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(title, "Novi naslov");
      title.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => host.querySelector<HTMLButtonElement>('form button[type="submit"]')!.click());
    const click = async (label: string) => act(async () => [...host.querySelectorAll("button")].find(b => b.textContent === label)!.click());
    await click("Dupliciraj zadatak");
    expect(host.textContent).toContain("Objavljena verzija nije dostupna za dupliciranje.");
    expect(host.textContent).not.toContain("Kopiranje Ogledni esej");
    fresh = true;
    await click("Pokušaj ponovno");
    expect(host.textContent).toContain("Kopiranje Novi naslov");
    expect(host.querySelector("#medurokovi")).toBe(milestones);
  });

  it("focuses milestones on explicit entry only", async () => {
    const host = await mount("medurokovi=1");
    expect(document.activeElement).toBe(host.querySelector("#medurokovi"));
    expect(host.querySelector("#medurokovi")?.textContent).toBe("Međurokovi");
  });

  it("lets a copy request take precedence without moving focus behind its dialog", async () => {
    const host = await mount("kopiraj=1&medurokovi=1");
    expect(host.textContent).toContain("Kopiranje");
    expect(document.activeElement).not.toBe(host.querySelector("#medurokovi"));
  });
});
