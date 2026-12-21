// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ArchiveOutcome, ArchiveWork } from "../../../../../../src/client/student-archive";
import type { DeletionActionOutcome, DeletionRequest, RequestsOutcome, TrashOutcome } from "../../../../../../src/client/work-deletion";
import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import WorkDeletionPage, { type WorkDeletionDeps } from "./WorkDeletionPage";
import { deletionText as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const work = (workId: string, title: string, submitted = false): ArchiveWork => ({
  workId, assignmentId: `z-${workId}`, assignmentTitle: title, courseId: "k", courseName: "Ogledni kolegij", academicYear: "2026/2027",
  submissions: submitted ? [{ submittedAt: "2026-12-01T09:00:00.000Z", afterDeadline: false, withdrawn: false }] : [], deletesOn: null,
});
const WORKS = [work("n1", "Ogledni nacrt"), work("k1", "Nacrt u košu"), work("p1", "Predani esej", true)];
const request = (state: DeletionRequest["state"]): DeletionRequest => ({
  requestId: "r1", documentId: "p1", reason: "Ogledni razlog", state, createdAt: "2026-12-02T09:00:00.000Z", decidedAt: state === "pending" ? null : "2026-12-05T09:00:00.000Z",
});

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.body.appendChild(document.createElement("div")); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

const ok = async (): Promise<DeletionActionOutcome> => ({ kind: "ok" });
function deps(over: Partial<WorkDeletionDeps> = {}): WorkDeletionDeps {
  return {
    archive: vi.fn(async (): Promise<ArchiveOutcome> => ({ kind: "ok", works: WORKS })),
    trash: vi.fn(async (): Promise<TrashOutcome> => ({ kind: "ok", drafts: [{ documentId: "k1", trashedAt: "2026-12-01T12:00:00.000Z", purgeAfter: "2999-12-31T11:00:00.000Z" }] })),
    requests: vi.fn(async (): Promise<RequestsOutcome> => ({ kind: "ok", requests: [] })),
    move: vi.fn(ok), restore: vi.fn(ok), ask: vi.fn(ok), ...over,
  };
}
async function mount(d: WorkDeletionDeps) {
  await act(async () => {
    root.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page: PAGES[0] as Page, role: "student", institution: null } }, createElement(WorkDeletionPage, { deps: d })));
  });
}
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === label || (b.getAttribute("aria-label") === null && b.textContent?.startsWith(label)));
const press = async (label: string) => { const b = button(label); expect(b, label).toBeTruthy(); await act(async () => { b!.click(); }); };
const write = async (text: string) => {
  const area = host.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, text);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const MOVE = `${t.drafts.move}: Ogledni nacrt`;
const RESTORE = `${t.trash.restore}: Nacrt u košu`;
const ASK = `${t.submitted.ask}: Predani esej`;

describe("Brisanje radova", () => {
  it("shows the drafts, the trash with the restore deadline and the submitted works", async () => {
    await mount(deps());
    expect([...host.querySelectorAll("h2")].map((x) => x.textContent)).toEqual([t.drafts.title, t.trash.title, t.submitted.title]);
    expect([...host.querySelectorAll("li")]).toHaveLength(3);
    expect(host.textContent).toContain("Možete ga vratiti do 31.12.2999. u 12:00");
    expect(host.textContent).toContain(t.submitted.none);
  });

  it("moves a draft to the trash, waits for the server, reads again and moves the focus to the outcome", async () => {
    let finish!: (o: DeletionActionOutcome) => void;
    const d = deps({ move: vi.fn(() => new Promise<DeletionActionOutcome>((r) => { finish = r; })) });
    await mount(d);
    await press(MOVE);
    expect(d.move).toHaveBeenCalledWith("n1");
    expect(host.textContent).not.toContain(t.drafts.moved("Ogledni nacrt"));
    expect((button(RESTORE) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => finish({ kind: "ok" }));
    expect(d.trash).toHaveBeenCalledTimes(2);
    expect(document.activeElement?.textContent).toBe(t.drafts.moved("Ogledni nacrt"));
    expect(document.activeElement?.getAttribute("role")).toBe("status");
  });

  it("restores a draft, and says when the deadline has passed meanwhile", async () => {
    const d = deps({ restore: vi.fn(async () => ({ kind: "late" as const })) });
    await mount(d);
    await press(RESTORE);
    expect(d.restore).toHaveBeenCalledWith("k1");
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.trash.late);
  });

  it("explains a team's work, which the server answers as not found", async () => {
    await mount(deps({ move: async () => ({ kind: "gone" }) }));
    await press(MOVE);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.failed.gone);
    expect(t.failed.gone).toContain("zajednički rad tima");
    expect(button(MOVE)).toBeTruthy();
  });

  it("offers no restore for a draft past its deadline", async () => {
    await mount(deps({ trash: async () => ({ kind: "ok", drafts: [{ documentId: "k1", trashedAt: "2026-01-01T12:00:00.000Z", purgeAfter: "2026-01-31T12:00:00.000Z" }] }) }));
    expect(button(RESTORE)).toBeUndefined();
    expect(host.textContent).toContain("Rok za vraćanje istekao je 31.01.2026. u 13:00");
  });

  it("asks for the deletion of a submitted work with a reason", async () => {
    const d = deps();
    await mount(d);
    await press(ASK);
    expect(button(ASK)?.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(host.querySelector("textarea"));
    await press(t.submitted.send);
    expect(host.textContent).toContain(t.submitted.reasonMissing);
    await write("x".repeat(1001));
    await press(t.submitted.send);
    expect(host.textContent).toContain(t.submitted.reasonLong);
    expect(d.ask).not.toHaveBeenCalled();
    await write("Ogledni razlog");
    await press(t.submitted.send);
    expect(d.ask).toHaveBeenCalledWith("p1", "Ogledni razlog");
    expect(host.querySelector("textarea")).toBeNull();
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.submitted.sent("Predani esej"));
  });

  it("keeps the form and the reason when the server refuses", async () => {
    await mount(deps({ ask: async () => ({ kind: "refused" }) }));
    await press(ASK);
    await write("Ogledni razlog");
    await press(t.submitted.send);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.submitted.refused);
    expect(host.querySelector("textarea")?.value).toBe("Ogledni razlog");
  });

  it.each([
    ["pending", t.submitted.pending("02.12.2026."), undefined],
    ["approved", t.submitted.approved("05.12.2026."), undefined],
    ["rejected", t.submitted.rejected("05.12.2026."), `${t.submitted.askAgain}: Predani esej`],
  ] as const)("shows the state of a %s request", async (state, text, again) => {
    await mount(deps({ requests: async () => ({ kind: "ok", requests: [request(state)] }) }));
    expect(host.textContent).toContain(text);
    expect(button(ASK)).toBeUndefined();
    expect(button(`${t.submitted.askAgain}: Predani esej`)?.getAttribute("aria-label")).toBe(again);
  });

  it("says why each section is empty", async () => {
    await mount(deps({ archive: async () => ({ kind: "ok", works: [] }), trash: async () => ({ kind: "ok", drafts: [] }) }));
    for (const text of [t.drafts.empty, t.trash.empty, t.submitted.empty]) expect(host.textContent).toContain(text);
  });

  it("shows no list when one read fails, and reads again on request", async () => {
    let fail = true;
    await mount(deps({ requests: async () => (fail ? { kind: "unavailable" } : { kind: "ok", requests: [] }) }));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.unavailable);
    expect(host.querySelector("li")).toBeNull();
    fail = false;
    await press(t.retry);
    expect(host.querySelectorAll("li")).toHaveLength(3);
  });

  it("sends a signed-out student back to this page", async () => {
    await mount(deps({ trash: async () => ({ kind: "signedOut" }) }));
    expect(host.querySelector("a.btn")?.getAttribute("href")).toContain(encodeURIComponent("/student/moji-radovi/brisanje"));
  });
});
