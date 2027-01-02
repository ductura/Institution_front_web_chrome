// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import ProcessBrief, { type ProcessBriefProps } from "./ProcessBrief";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const summary = {
  summaryFormat: "ductus.process-summary.v1",
  sessions: { evidenceKind: "direct_record", breakAboveMinutes: 30, count: 2, items: [
    { from: "2026-10-21T08:00:00Z", to: "2026-10-21T09:00:00Z" }, { from: "2026-10-24T08:00:00Z", to: "2026-10-24T09:00:00Z" }] },
  pastes: { evidenceKind: "direct_record", listedAboveCharacters: 200, listed: [
    { at: { from: "2026-10-24T08:10:00Z", to: "2026-10-24T08:10:00Z" }, characters: 900, origin: "unknown" }], smallerCount: 2 },
  gaps: { evidenceKind: "direct_record", items: [] },
  recordState: "complete",
} as never;

const port = () => ({
  summary: vi.fn(async () => ({ kind: "ok" as const, summary })),
  details: vi.fn(async () => ({ kind: "unavailable" as const })),
  versions: vi.fn(async () => ({ kind: "unavailable" as const })),
});

let root: Root | undefined;
let box: HTMLElement;
async function show(props: Partial<ProcessBriefProps> & Pick<ProcessBriefProps, "port">) {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root!.render(h(ProcessBrief, { documentId: "d1", summaryHref: "/rad/d1/sazetak", receiptHref: "/rad/d1/predaja",
    replayHref: "/rad/d1/reprodukcija", assignmentId: null, comments: 1, statement: async () => "AI nije korišten", ...props })));
}
afterEach(async () => {
  await act(async () => root?.unmount());
  box.remove();
  vi.unstubAllGlobals();
});

describe("how the work came about, beside the rubric (OC-49)", () => {
  it("shows the summary's own numbers, each leading to the summary or to its moment in the replay", async () => {
    await show({ port: port() });
    const links = [...box.querySelectorAll("a")];
    const paste = links.find((a) => a.dataset.kind === "paste")!;
    expect(paste.textContent).toContain("3");
    expect(paste.getAttribute("href")).toBe("/rad/d1/sazetak");
    expect(links.some((a) => a.getAttribute("href")?.startsWith("/rad/d1/reprodukcija"))).toBe(true);
    expect(box.textContent).toContain("2 sesije");
    expect(box.textContent).toContain("1 komentar");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(expect.arrayContaining(["/rad/d1/predaja", "/rad/d1/sazetak#sm-granice"]));
    // Nothing to press that would filter a list this page does not have, and nothing about points.
    expect(box.querySelector("button")).toBeNull();
    expect(box.textContent).not.toMatch(/bod|ocjen/i);
  });

  it("reads nothing until it is on screen, so a closed tool group leaves no read on record", async () => {
    let show_: (entries: { isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: typeof show_) { show_ = callback; }
      observe() {}
      disconnect() {}
    });
    const p = port();
    await show({ port: p });
    expect(p.summary).not.toHaveBeenCalled();
    await act(async () => show_([{ isIntersecting: true }]));
    expect(p.summary).toHaveBeenCalledWith("d1");
  });

  it("says when the summary cannot be read and keeps the ways to it", async () => {
    await show({ port: { ...port(), summary: vi.fn(async () => ({ kind: "unavailable" as const })) } });
    expect(box.textContent).toContain("trenutačno nije moguće učitati");
    expect(box.querySelectorAll("a")).toHaveLength(2);
  });

  const sent = (revision: number, savedMinute: string | null) => ({ kind: "submission" as const, revision, savedMinute });
  const withVersions = (versions: ReturnType<typeof sent>[]) => ({ ...port(), versions: vi.fn(async () => ({ kind: "ready" as const, versions })) });
  const facts = () => [...box.querySelectorAll("li")].map((li) => li.textContent);

  it("counts the sessions, versions and comments and says what the declaration states", async () => {
    await show({ port: withVersions([sent(3, "2026-10-21T09:00Z"), sent(7, "2026-10-24T09:00Z")]), comments: 3, statement: async () => "AI je korišten: lektura" });
    expect([...box.querySelectorAll("a")].find((a) => a.dataset.kind === "versions")!.textContent).toBe("2Verzije");
    expect(facts()).toEqual(expect.arrayContaining(["2 sesije", "3 komentara", "Izjava o AI: AI je korišten: lektura"]));
    expect(box.textContent).not.toContain("nije zabilježeno");
  });

  it("counts versions whose time is hidden, and none as none", async () => {
    await show({ port: withVersions([sent(3, null), sent(7, null)]) });
    expect(facts()).toContain("2 poslane verzije");
    await act(async () => root!.render(null));
    await show({ port: withVersions([]) });
    expect(facts()).toContain("0 poslanih verzija");
  });

  it("writes that a fact is not recorded where it cannot be read, and nothing while it is being read", async () => {
    await show({ port: port(), comments: null, statement: async () => null });
    expect(facts()).toEqual(expect.arrayContaining(["2 sesije", "Verzije: nije zabilježeno", "Komentari: nije zabilježeno", "Izjava o AI: nije zabilježeno"]));
    await act(async () => root!.unmount());
    box.remove();
    await show({ port: { ...port(), summary: vi.fn(async () => ({ kind: "unavailable" as const })) }, comments: undefined, statement: () => new Promise(() => {}) });
    expect(facts()).toEqual(["Sesije: nije zabilježeno", "Verzije: nije zabilježeno"]);
  });
});
