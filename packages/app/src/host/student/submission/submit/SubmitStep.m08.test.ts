// @vitest-environment jsdom
// POKRET-M08 (ductura/.github docs/plan/globalne-animacije/04_PROVJERE.md, M08): step 4 sends one request per attempt,
// however quickly "Predaj rad" is pressed again, and goes to the receipt only on the server's confirmed submission.
// Invented work, title and deadline only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { endSessions, type SessionMark } from "../../../../../../../src/client/session-marks";
import type { SubmitOutcome } from "../../../../../../../src/client/submission";
import { ASSIGNMENT, CONFIRMED, gateServer } from "../summary/declaration-gate.fixture";
import { submitText as t } from "./messages.hr";
import { OUTCOME_ID } from "./OutcomePanel";
import SubmitStep from "./SubmitStep";

const push = vi.fn();
const submitWork = vi.fn();
const router = { push };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../context", () => ({ useHost: () => ({ base: "" }) }));
vi.mock("../../../../../../../src/client/online-status", () => ({ useOnline: () => true }));
vi.mock("../../../ProblemReportHelp", () => ({ default: () => h("button", { type: "button" }, "Prijavi problem") }));
const device = { newer: false };
vi.mock("./local-hold", () => ({
  deviceHasNewer: async () => device.newer,
  deviceText: async () => ({ kind: device.newer ? "pending" : "clear" }),
  sendLatestFromDevice: async () => ({ documentId: "izmisljeni-dokument-1", revision: 3 }),
}));
vi.mock("../../../../../../../src/components/student/Submission", async (actual) => ({
  ...(await actual<object>()),
  readWork: async () => ({ kind: "ready", documentId: "izmisljeni-dokument-1", revision: 2, nodes: [{ type: "paragraph", children: [{ text: "Ogledni tekst rada.", marks: [] }] }] }),
}));
vi.mock("../../../../../../../src/client/submission", async (actual) => ({
  ...(await actual<object>()),
  submitWork: (...a: unknown[]) => submitWork(...a),
  readSubmissionState: async () => ({ kind: "none" }),
}));
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.parse("2026-11-30T12:00:00.000Z");
const TAG = "izmisljena-oznaka-sesije-0001";
/** The page's session as profile.me.get gives it; `tags` in turn, the last one after. */
const marks = { tags: [TAG] as (string | null)[], reads: 0 };
const sessionMark = async (): Promise<SessionMark | null> => {
  const tag = marks.tags[Math.min(marks.reads, marks.tags.length - 1)] ?? null;
  marks.reads += 1;
  return tag === null ? null : { tag, at: NOW };
};
let root: Root | null = null;
beforeEach(() => {
  push.mockReset(); submitWork.mockReset(); device.newer = false;
  marks.tags = [TAG]; marks.reads = 0;
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(NOW);
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers(); });

const settle = () => act(async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); });
async function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(h(SubmitStep, { assignmentId: ASSIGNMENT, title: "Ogledni rad", stage: { kind: "open" }, dueAt: "2026-12-12T22:59:00.000Z", declarationGate: gateServer(() => CONFIRMED).read, sessionMark }));
  });
  await settle();
  return host;
}
const button = (host: ParentNode, text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);


/** Opens the dialog and presses its "Predaj rad" `presses` times in one task, as a quick double click can. */
async function press(host: HTMLElement, presses: number) {
  await act(async () => { button(host, t.submit)?.click(); });
  const dialog = document.querySelector("dialog") as HTMLElement;
  await act(async () => { for (let i = 0; i < presses; i++) button(dialog, t.submit)?.click(); });
  await settle();
}
const receipt = () => push.mock.calls.filter(([to]) => String(to).includes("/predaja/potvrda")).length;

describe("POKRET-M08 step 4: one request per attempt, the receipt only after a confirmed submission", () => {
  it("a double click sends one request and, on the server's predano, goes to the receipt once", async () => {
    let answer: (o: SubmitOutcome) => void = () => {};
    submitWork.mockImplementation(() => new Promise<SubmitOutcome>((resolve) => { answer = resolve; }));
    const host = await mount();
    await press(host, 2);
    expect(submitWork).toHaveBeenCalledTimes(1);
    // The second press neither ends the attempt nor says anything of its outcome.
    expect(document.querySelector("dialog")?.hasAttribute("open")).toBe(true);
    expect(receipt()).toBe(0);
    await act(async () => answer({ kind: "predano", receipt: {
      payload: { assignmentId: ASSIGNMENT, documentId: "izmisljeni-dokument-1", revision: 2 },
    } as never }));
    await settle();
    expect(receipt()).toBe(1);
  });

  for (const [name, outcome] of [
    ["a check that fails", { kind: "greska", code: "invalid" }],
    ["a refused answer", { kind: "odbijeno", reason: "record_discontinuous" }],
    ["a dropped connection", { kind: "nepoznato" }],
  ] as const) {
    it(`${name}: one request, no receipt, and the step stays to say why`, async () => {
      submitWork.mockResolvedValue(outcome);
      const host = await mount();
      await press(host, 2);
      expect(submitWork).toHaveBeenCalledTimes(1);
      expect(receipt()).toBe(0);
      expect(document.getElementById(OUTCOME_ID)).not.toBeNull();
      expect(document.querySelector("dialog[open]")).toBeNull();
    });
  }
});
