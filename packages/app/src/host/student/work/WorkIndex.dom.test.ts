// @vitest-environment jsdom
// DIZ-KARTICE-RADOVI: "/student/nastavi-pisati" with several works in progress shows each as its sheet of paper:
// one named link per work to its editor, the course and the deadline in the meta, no axe violations. Invented data only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation, useSearchParams: () => new URLSearchParams() }));

const A1 = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c01";
const A2 = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c02";
const ASSIGNMENTS = { courses: [
  { name: "Ogledni kolegij", assignments: [{ id: A1, title: "Ogledni esej", dueAt: "2099-01-10T12:00:00.000Z", noticeFirst: false }] },
  { name: "Drugi ogledni kolegij", assignments: [{ id: A2, title: "Ogledni seminar", dueAt: "2099-02-10T12:00:00.000Z", noticeFirst: false }] },
] };
const data = { prior: null as string | null, only: false };
import { readReturnsByAssignment } from "../submission/revision/contract";
vi.mock("../submission/revision/contract", () => ({ readReturnsByAssignment: vi.fn(async () => null) }));
vi.mock("../../../../../../src/client/api.ts", async (original) => ({
  ...(await original<object>()),
  createApi: () => async (op: string) => {
    const work = { assignments: [
      { assignmentId: A1, workState: data.prior ? "submitted" : "in_progress" },
      ...(data.only ? [] : [{ assignmentId: A2, workState: "in_progress" }]),
    ] };
    const receipts = { assignments: [{ assignmentId: A1, submittedAt: data.prior, afterDeadline: false }] };
    return { ok: true, status: 200, body: op === "student.assignments.get" ? ASSIGNMENTS
      : op === "student.assignment-submissions.get" ? receipts : work };
  },
  goToSignIn: () => undefined,
}));
import { HostContext, type HostValue } from "../../context";
import { WorkIndex } from "./WorkIndex";
import { workText as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const HOST = { base: "/aplikacija", page: { path: "/student/nastavi-pisati" }, role: "student" } as unknown as HostValue;

let root: Root | undefined;
afterEach(() => { data.prior = null; data.only = false; navigation.replace.mockClear(); act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

async function mount() {
  const host = document.createElement("main");
  host.setAttribute("lang", "hr");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(WorkIndex))); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return host;
}

describe("/student/nastavi-pisati with several works in progress", () => {
  it("shows each work as its sheet with one named link to its editor", async () => {
    const host = await mount();
    const list = host.querySelector<HTMLElement>(`ul[aria-label="${t.inProgress}"]`)!;
    expect(list).not.toBeNull();
    const cards = Array.from(list.querySelectorAll(":scope > li"));
    expect(cards).toHaveLength(2);
    const links = Array.from(list.querySelectorAll<HTMLAnchorElement>("a:not([aria-hidden])"));
    expect(links.map((a) => a.getAttribute("aria-label"))).toEqual([
      t.openFor.replace("{title}", "Ogledni esej"), t.openFor.replace("{title}", "Ogledni seminar"),
    ]);
    expect(links.map((a) => a.getAttribute("href"))).toEqual([`/aplikacija/student/radni-prostor/${A1}`, `/aplikacija/student/radni-prostor/${A2}`]);
    // The link is described by the line beside it: the course and the deadline.
    const meta = document.getElementById(links[0]!.getAttribute("aria-describedby")!)!;
    expect(meta.textContent).toContain("Ogledni kolegij");
    expect(meta.textContent).toContain(t.due);
  });

  it("opens at the last place and says what changed since (STE-NAS-1)", async () => {
    window.localStorage.setItem(`ductura.resume.${A1}`, JSON.stringify({ blockId: "b-7", offset: 12, leftWords: 100, leftComments: 0, nowWords: 520, nowComments: 2 }));
    try {
      const host = await mount();
      const links = Array.from(host.querySelectorAll<HTMLAnchorElement>("a:not([aria-hidden])"));
      expect(links[0]!.getAttribute("href")).toBe(`/aplikacija/student/radni-prostor/${A1}?mjesto=b-7.12`);
      expect(links[1]!.getAttribute("href")).toBe(`/aplikacija/student/radni-prostor/${A2}`);
      expect(document.getElementById(links[0]!.getAttribute("aria-describedby")!)!.textContent).toContain(`${t.sinceLast} +420 riječi, 2 nova komentara`);
      expect(document.getElementById(links[1]!.getAttribute("aria-describedby")!)!.textContent).not.toContain(t.sinceLast);
    } finally { window.localStorage.clear(); }
  });

  it("shows a revision instead of the original deadline and preserves the saved writing place", async () => {
    vi.mocked(readReturnsByAssignment).mockResolvedValueOnce(new Map([[A1, { createdAt: "2099-01-11T12:00:00Z", dueAt: null }]]));
    window.localStorage.setItem(`ductura.resume.${A1}`, JSON.stringify({ blockId: "b-7", offset: 12, leftWords: 100, leftComments: 0, nowWords: 520, nowComments: 2 }));
    try {
      const host = await mount();
      const link = host.querySelector('a[aria-label="Nastavi doradu: Ogledni esej"]');
      expect(link?.getAttribute("href")).toBe(`/aplikacija/student/radni-prostor/${A1}?mjesto=b-7.12`);
      expect(document.getElementById(`rad-${A1}`)?.textContent).not.toContain(t.due);
      expect(host.querySelector('a[href$="/predaja/potvrda"]')).toBeNull();
      expect(document.getElementById(`rad-${A2}`)?.textContent).toContain(t.due);
    } finally { window.localStorage.removeItem(`ductura.resume.${A1}`); }
  });

  it("identifies the revision deadline and offers its confirmed prior receipt separately", async () => {
    data.prior = "2099-01-09T12:00:00Z";
    vi.mocked(readReturnsByAssignment).mockResolvedValueOnce(new Map([[A1, { createdAt: "2099-01-11T12:00:00Z", dueAt: "2099-01-20T12:00:00Z" }]]));
    const host = await mount();
    const meta = document.getElementById(`rad-${A1}`)!;
    expect(meta.textContent).toContain("Vraćeno na doradu");
    expect(meta.textContent).toContain("Rok za doradu: 20.");
    expect(meta.querySelector('a[aria-label="Prethodna predaja: Ogledni esej"]')?.getAttribute("href"))
      .toBe(`/aplikacija/student/radni-prostor/${A1}/predaja/potvrda`);
    expect(host.querySelector('a[aria-label="Nastavi doradu: Ogledni esej"]')?.getAttribute("href"))
      .toBe(`/aplikacija/student/radni-prostor/${A1}`);
  });

  it("automatically opens a single revision with the saved position", async () => {
    data.only = true;
    data.prior = "2099-01-09T12:00:00Z";
    vi.mocked(readReturnsByAssignment).mockResolvedValueOnce(new Map([[A1, { createdAt: "2099-01-11T12:00:00Z", dueAt: null }]]));
    window.localStorage.setItem(`ductura.resume.${A1}`, JSON.stringify({ blockId: "b-9", offset: 4, leftWords: 120, leftComments: 1 }));
    try {
      await mount();
      expect(navigation.replace).toHaveBeenCalledWith(expect.stringContaining(`/student/radni-prostor/${A1}?mjesto=b-9.4`));
    } finally { window.localStorage.removeItem(`ductura.resume.${A1}`); }
  });

  it("has no axe violations", async () => {
    const host = await mount();
    const result = await axe.run(host, { runOnly: { type: "tag", values: TAGS }, rules: { "color-contrast": { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
