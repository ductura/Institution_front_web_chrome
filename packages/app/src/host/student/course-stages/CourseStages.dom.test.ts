// @vitest-environment jsdom
// FUN-ETAPE-PREDAJA-WEB: the student's stages and "Predaj etapu" over stand-ins for the read and the write.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StagesStatus, WorkStages, useCourseStages } from "./CourseStages";
import type { StagesView } from "./read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("../../context", () => ({ useHost: () => ({ base: "" }) }));
const { goToSignIn } = vi.hoisted(() => ({ goToSignIn: vi.fn() }));
vi.mock("@/client/api", () => ({ createApi: () => async () => ({ ok: true, status: 200, body: { versions: [] } }), goToSignIn }));

const ID1 = "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f";
const ID2 = "7a2e4d63-9d2b-4c8f-8e3a-1b2c3d4e5f60";
const ID3 = "8b3f5e74-ae3c-4d90-9f4b-2c3d4e5f6071";
const stage = (id: string, title: string, state: string, extra: Record<string, unknown> = {}) => ({
  id, title, description: "", dueAt: "2026-12-10T22:59:00.000Z", state, everSubmitted: state !== "not_submitted", submittedRevisionId: null,
  submittedAt: null, revisionComment: null, revisionDueAt: null, revisionRequestedAt: null, approvedAt: null, approvalMessage: null, ...extra,
});
const VIEW = (): StagesView => ({ kind: "ready", works: [{ workId: "w1", assignmentId: "a1", title: "Seminar", courseName: "Izmišljeni kolegij", milestones: [
  stage(ID1, "Nacrt", "not_submitted"),
  stage(ID2, "Literatura", "submitted", { submittedAt: "2026-12-05T10:00:00.000Z" }),
  stage(ID3, "Uvod", "revision_requested", { revisionComment: "Dopunite uvod.", revisionDueAt: "2026-12-20T22:59:00.000Z" }),
] }] }) as never;

// DIZ-POPIS-RADOVI: "Moji radovi" reads the stages once and puts each work's stages under its card; this host does the same.
function Host({ read, submit }: { read: () => Promise<StagesView>; submit?: never }) {
  const stages = useCourseStages({ here: "/student/moji-radovi", read: read as never, submit });
  const works = stages.view?.kind === "ready" ? stages.view.works : [];
  return h("section", null, h("h2", null, "Moji radovi"), h(StagesStatus, { stages }), ...works.map((work) => h(WorkStages, { key: work.workId, work, stages })));
}

describe("course stages under the work's card", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (read: () => Promise<StagesView>, submit?: never) => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(Host, { read, submit })));
    await settle();
    return host;
  };
  const byLabel = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

  it("shows each stage's state; only a not sent or returned stage has the button", async () => {
    const host = await mount(async () => VIEW());
    expect(host.querySelector(`[data-testid=course-stage-${ID2}]`)?.textContent).toContain("Predano, čeka nastavnika");
    expect(byLabel("Predaj etapu: Nacrt")?.textContent).toBe("Predaj etapu");
    expect(byLabel("Predaj etapu ponovno: Uvod")?.textContent).toBe("Predaj etapu ponovno");
    expect(byLabel("Predaj etapu: Literatura")).toBeNull();
    expect(host.textContent).toContain("Napomena nastavnika: Dopunite uvod.");
  });

  it("submit sends that stage of that work once (a double click is one request) and reads again", async () => {
    let calls = 0;
    const submit = vi.fn(async () => ({ kind: "saved" as const, milestone: stage(ID1, "Nacrt", "submitted") }));
    const read = vi.fn(async () => { calls += 1; return calls === 1 ? VIEW() : ({ kind: "ready", works: [{ ...(VIEW() as unknown as { works: unknown[] }).works[0] as object, milestones: [stage(ID1, "Nacrt", "submitted")] }] } as never); });
    const host = await mount(read, submit as never);
    await act(async () => { byLabel("Predaj etapu: Nacrt")!.click(); byLabel("Predaj etapu: Nacrt")!.click(); });
    await settle();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledWith("w1", ID1);
    expect(read).toHaveBeenCalledTimes(2);
    expect(host.querySelector("[role=status]")?.textContent).toContain("Etapa je predana");
    expect(byLabel("Predaj etapu: Nacrt")).toBeNull();
  });

  it("409 and an unknown outcome are not shown as done; both read the server's state again", async () => {
    for (const [kind, text] of [["promijenjeno", "promijenila"], ["nepoznato", "Nije potvrđeno"]] as const) {
      const submit = vi.fn(async () => ({ kind }));
      const read = vi.fn(async () => VIEW());
      const host = await mount(read, submit as never);
      await act(async () => { byLabel("Predaj etapu: Nacrt")!.click(); });
      await settle();
      expect(host.querySelector("[role=alert]")?.textContent).toContain(text);
      expect(read).toHaveBeenCalledTimes(2);
      act(() => root?.unmount()); document.body.innerHTML = "";
    }
  });

  it("401 on submit enters the signed-out state: no more submit buttons, the sign-in navigation runs", async () => {
    const submit = vi.fn(async () => ({ kind: "session-expired" as const }));
    const host = await mount(async () => VIEW(), submit as never);
    await act(async () => { byLabel("Predaj etapu: Nacrt")!.click(); });
    await settle();
    expect(host.textContent).toContain("Prijava je istekla");
    expect(byLabel("Predaj etapu: Nacrt")).toBeNull();
    expect(goToSignIn).toHaveBeenCalled();
  });

  it("a failed read is an alert with a retry, never the empty text", async () => {
    let n = 0;
    const host = await mount(async () => (n++ === 0 ? ({ kind: "unavailable" } as StagesView) : VIEW()));
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Etape trenutačno nisu dostupne.");
    expect(host.textContent).not.toContain("Nijedan Vaš rad");
    await act(async () => { [...document.querySelectorAll("button")].find((b) => b.textContent === "Pokušaj ponovno")!.click(); });
    await settle();
    expect(host.textContent).toContain("Nacrt");
  });

  it("no stages adds nothing under the cards and no alert", async () => {
    const host = await mount(async () => ({ kind: "empty" }));
    expect(host.querySelector("[role=alert]")).toBeNull();
    expect(host.querySelector("ul, ol")).toBeNull();
  });

  it("every stage has the files button first and the submit slot after it, in the same order (DIZ-POPIS-RADOVI)", async () => {
    const host = await mount(async () => VIEW());
    const rows = [...host.querySelectorAll<HTMLElement>("[data-testid^=course-stage-]")];
    expect(rows.length).toBeGreaterThan(1);
    for (const row of rows) {
      const files = row.querySelector<HTMLButtonElement>("button[aria-controls]")!;
      expect(files.getAttribute("aria-expanded")).toBe("false");
      expect(files.parentElement!.firstElementChild).toBe(files);
      expect(files.nextElementSibling).not.toBeNull();
      const panel = document.getElementById(files.getAttribute("aria-controls")!)!;
      expect(panel.hidden).toBe(true);
    }
    const first = rows[0]!.querySelector<HTMLButtonElement>("button[aria-controls]")!;
    act(() => first.click());
    expect(first.getAttribute("aria-expanded")).toBe("true");
    const panel = document.getElementById(first.getAttribute("aria-controls")!)!;
    expect(panel.hidden).toBe(false);
    const filled = panel.childElementCount;
    expect(filled).toBeGreaterThan(0);
    // Closed again, the files stay mounted (hidden), so an upload under way keeps its answer.
    act(() => first.click());
    expect(first.getAttribute("aria-expanded")).toBe("false");
    expect(panel.hidden).toBe(true);
    expect(panel.childElementCount).toBe(filled);
  });

  it("axe (WCAG A and AA) finds nothing", async () => {
    await mount(async () => VIEW());
    const r = await axe.run(document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, rules: { "color-contrast": { enabled: false }, "label-content-name-mismatch": { enabled: true } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});
