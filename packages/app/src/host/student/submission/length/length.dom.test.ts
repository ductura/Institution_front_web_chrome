// @vitest-environment jsdom
// IDE-F3-WEB-PREDAJA-BLOK: steps 3 and 4, the editor's dialog and the receipt say too few or too many words, and the submission stays open.
// Invented texts, assignments and counts only.
import { act, createElement as h, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { WordRange } from "../../../../../../../src/lib/i18n/length-line";
import { createApi } from "../../../../../../../src/client/api.ts";
import { createStepPorts } from "../declaration/step-ports";
import { editorSubmitText as e } from "../editor-dialog/messages.hr";
import SubmitDialog from "../editor-dialog/SubmitDialog";
import { ASSIGNMENT, CONFIRMED, gateServer } from "../summary/declaration-gate.fixture";
import BeforeSubmitStep from "../summary/BeforeSubmitStep";
import { checksText as c } from "../summary/messages.hr";
import SubmitStep from "../submit/SubmitStep";
import { submitText as t } from "../submit/messages.hr";
import { LengthNote } from "./LengthNote";
import { rememberWarnings, warningsOf } from "./submitted-warnings";

const push = vi.fn();
const submitWork = vi.fn();
const router = { push };
const hostContext = { base: "" };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../context", () => ({ useHost: () => hostContext }));
vi.mock("../../../../../../../src/client/online-status", () => ({ useOnline: () => true }));
vi.mock("../submit/local-hold", () => ({ deviceHasNewer: async () => false, deviceHasPending: async () => false, deviceText: async () => ({ kind: "clear" }), sendLatestFromDevice: async () => null }));
// Five words; the mark inside "drveća" does not make two of it.
const NODES = [{ type: "paragraph", children: [{ text: "Ogledni rad o sadnji drve", marks: [] }, { text: "ća", marks: ["bold"] }] }];
vi.mock("../../../../../../../src/components/student/Submission", async (actual) => ({
  ...(await actual<object>()),
  readWork: async () => ({ kind: "ready", documentId: "izmisljeni-dokument-1", revision: 2, nodes: NODES }),
}));
vi.mock("../../../../../../../src/client/process-summary.ts", () => ({ fetchProcessSummary: async () => ({ kind: "unavailable" }) }));
vi.mock("../../../../../../../src/client/submission", async (actual) => ({ ...(await actual<object>()), submitWork: (...a: unknown[]) => submitWork(...a) }));
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
beforeEach(() => { vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined))); push.mockReset(); submitWork.mockReset(); });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

const settle = () => act(async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); });
async function mount(element: ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(element); });
  await settle();
  return host;
}
const range = (wordRange: WordRange | null) => async () => ({ kind: "ready", wordRange }) as const;
const step3 = (readRequirements: ReturnType<typeof range> | (() => Promise<{ kind: "nepoznato" }>)) => h(BeforeSubmitStep, {
  assignmentId: ASSIGNMENT, stage: { kind: "open" }, hrefOf: (path: string) => path, workHref: "/student/radni-prostor/x",
  onSignIn: () => undefined, declarationGate: gateServer(() => CONFIRMED).read, readRequirements,
});
const step4 = (readRequirements: ReturnType<typeof range> | (() => Promise<{ kind: "nepoznato" }>)) => h(SubmitStep, {
  assignmentId: ASSIGNMENT, title: "Ogledni rad", stage: { kind: "open" }, dueAt: "2026-12-30T10:00:00.000Z",
  declarationGate: gateServer(() => CONFIRMED).read, readRequirements,
});
const button = (at: ParentNode, text: string) => [...at.querySelectorAll("button")].find((b) => b.textContent === text);
const said = (at: ParentNode) => [...at.querySelectorAll("[data-word-range]")].map((n) => [n.getAttribute("data-word-range"), n.textContent]);

describe("step 3", () => {
  it.each([
    [{ min: 10, max: 20 }, "low", "Premalo riječi. Rad ima 5 riječi, a zadatak traži 10–20 riječi. Nedostaje 5 riječi. To ne zaustavlja predaju.", "Dopuni tekst"],
    [{ min: null, max: 4 }, "high", "Previše riječi. Rad ima 5 riječi, a zadatak traži najviše 4 riječi. Višak: 1 riječ. To ne zaustavlja predaju.", "Skrati tekst"],
  ])("%j is said with the way to the text, and Dalje stays open", async (wordRange, kind, text, link) => {
    const host = await mount(step3(range(wordRange)));
    expect(said(host)).toEqual([[kind, text]]);
    expect([...host.querySelectorAll("a")].find((a) => a.textContent === link)?.getAttribute("href")).toBe("/student/radni-prostor/x");
    expect(button(host, c.next)?.hasAttribute("aria-disabled")).toBe(false);
  });

  it("says nothing on the limits or without a range, and that a failed read is not known", async () => {
    for (const wordRange of [{ min: 5, max: 5 }, null]) {
      expect(said(await mount(step3(range(wordRange))))).toEqual([]);
      act(() => root?.unmount());
    }
    const host = await mount(step3(async () => ({ kind: "nepoznato" })));
    expect(host.textContent).toContain("Traženi opseg trenutačno nije dostupan.");
    expect(button(host, c.next)?.hasAttribute("aria-disabled")).toBe(false);
  });
});

const receipt = { payload: { assignmentId: ASSIGNMENT.toLowerCase(), documentId: "izmisljeni-dokument-1", revision: 2, submissionId: "00000000-0000-4000-8000-0000000000c1" } };
const OUTSIDE = [
  [{ min: 10, max: 20 }, "low", "Premalo riječi. Rad ima 5 riječi, a zadatak traži 10–20 riječi. Nedostaje 5 riječi. To ne zaustavlja predaju.", [{ rule: "word_min", required: 10, actual: 5 }]],
  [{ min: null, max: 4 }, "high", "Previše riječi. Rad ima 5 riječi, a zadatak traži najviše 4 riječi. Višak: 1 riječ. To ne zaustavlja predaju.", [{ rule: "word_max", required: 4, actual: 5 }]],
] as const;

describe("step 4", () => {
  it.each(OUTSIDE)("%j is said before the click and in the confirmation, and the work is still sent", async (wordRange, kind, text, warnings) => {
    submitWork.mockResolvedValue({ kind: "predano", receipt, warnings });
    const host = await mount(step4(range(wordRange)));
    expect(said(host)).toContainEqual([kind, text]);
    const send = button(host, t.submit);
    expect(send?.hasAttribute("aria-disabled")).toBe(false);
    await act(async () => { send?.click(); });
    const dialog = document.querySelector("dialog[open]")!;
    expect(said(dialog)).toEqual([[kind, text]]);
    await act(async () => { button(dialog, t.submit)?.click(); });
    await settle();
    expect(submitWork).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(expect.stringContaining("/predaja/potvrda"));
    // The server's warnings wait for exactly this submission's receipt.
    expect(warningsOf(receipt.payload.submissionId)).toEqual(warnings);
    expect(warningsOf("00000000-0000-4000-8000-0000000000c2")).toBeUndefined();
  });

  it("a range that cannot be read is said and does not close the submission", async () => {
    const host = await mount(step4(async () => ({ kind: "nepoznato" })));
    expect(host.textContent).toContain("Traženi opseg trenutačno nije dostupan.");
    expect(button(host, t.submit)?.hasAttribute("aria-disabled")).toBe(false);
  });
});

describe("the editor's submission dialog", () => {
  it.each(OUTSIDE)("%j is said among the checks and in the confirmation, and the work is still sent", async (wordRange, kind, text, warnings) => {
    submitWork.mockResolvedValue({ kind: "predano", receipt, warnings });
    const fetchImpl: typeof fetch = async () => new Response(JSON.stringify(CONFIRMED), { status: 200, headers: { "content-type": "application/json" } });
    await mount(h(SubmitDialog, {
      assignmentId: ASSIGNMENT, title: "Ogledni rad", stage: { kind: "open" }, dueAt: "2026-12-30T10:00:00.000Z", timing: { kind: "open" },
      open: true, onClose: () => undefined, checks: null, declarationGate: gateServer(() => CONFIRMED).read,
      ports: createStepPorts(createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl })),
      attachedConversations: async () => null, sessionMark: async () => null, readRequirements: range(wordRange),
    }));
    const dialog = () => document.querySelector("dialog[open]")!;
    const [title, detail] = [text.slice(0, text.indexOf(".")), text.slice(text.indexOf(".") + 2)];
    const row = [...dialog().querySelectorAll('[data-severity="warn"]')].find((r) => r.textContent?.includes(title));
    expect(row?.textContent).toContain(detail);
    expect(dialog().querySelector('[data-severity="block"]')).toBeNull();
    expect(button(dialog(), e.confirmSubmit)?.hasAttribute("aria-disabled")).toBe(false);
    await act(async () => { button(dialog(), e.confirmSubmit)?.click(); });
    await settle();
    expect(said(dialog())).toEqual([[kind, text]]);
    await act(async () => { button(dialog(), t.submit)?.click(); });
    await settle();
    expect(submitWork).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(expect.stringContaining("/predaja/potvrda"));
  });
});

describe("the warnings kept for the receipt", () => {
  it("a submission without warnings clears those of the one before", () => {
    const receipt = { payload: { submissionId: "s-1" } } as never;
    rememberWarnings({ kind: "predano", receipt, warnings: [{ rule: "word_max", required: 4, actual: 5 }] });
    expect(warningsOf("s-1")).toHaveLength(1);
    rememberWarnings({ kind: "predano", receipt });
    expect(warningsOf("s-1")).toBeUndefined();
  });

  it("the note without a way to the text has no link", async () => {
    const host = await mount(h(LengthNote, { notice: { kind: "high", title: "Previše riječi", text: "Ogledni tekst." } }));
    expect(host.querySelector("a")).toBeNull();
    expect(host.textContent).toBe("Previše riječi. Ogledni tekst.");
  });
});
