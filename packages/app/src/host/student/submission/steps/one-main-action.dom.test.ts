// @vitest-environment jsdom
// EF-207: every step of the submission has one main action, the one that leads on. What a step opens inside
// itself (the declaration's form, the note, the request for a late submission) saves with a plain button.
// A dialog is counted on its own. Invented work, ids and dates only.
import { act, createElement as h, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../../src/client/api.ts";
import type { ReceiptRead } from "../../../../../../../src/components/predaja/ReceiptPanel";
import { requestText } from "../../courses/extension-request/messages.hr";
import look from "../../look/look.module.css";
import { statementMessages } from "../../statement/messages.hr";
import DeclarationStep from "../declaration/DeclarationStep";
import { declarationStepText } from "../../submission/declaration/messages.hr";
import { createStepPorts } from "../declaration/step-ports";
import ReceiptScreen from "../receipt/ReceiptScreen";
import { receiptText } from "../receipt/messages.hr";
import SubmitStep from "../submit/SubmitStep";
import { submitText } from "../submit/messages.hr";
import BeforeSubmitStep from "../summary/BeforeSubmitStep";
import { ASSIGNMENT, CONFIRMED, DRAFT, gateServer } from "../summary/declaration-gate.fixture";
import { checksText, summaryText } from "../summary/messages.hr";
import StepsShell from "./StepsShell";
import { stepsText } from "./messages.hr";

const router = { push: vi.fn() };
const hostContext = { base: "" };
const WORK = { kind: "ready", documentId: "izmisljeni-dokument-1", revision: 2, nodes: [{ type: "paragraph", children: [{ text: "Ogledni tekst rada.", marks: [] }] }] };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../context", () => ({ useHost: () => hostContext }));
vi.mock("../../../../../../../src/client/online-status", () => ({ useOnline: () => true }));
vi.mock("../../../../../../../src/components/predaja/Declaration.tsx", () => ({ useSessionTag: () => "tag-1", writeConfirmed: () => undefined }));
vi.mock("../../../../../../../src/components/student/Submission", async (actual) => ({ ...(await actual<object>()), readWork: async () => WORK }));
vi.mock("../../../../../../../src/client/process-summary.ts", () => ({ fetchProcessSummary: async () => ({ kind: "error" }) }));
vi.mock("../summary/notes-port", () => ({ NOTES: async () => ({ ok: true, status: 200, body: { notes: [] } }) }));
vi.mock("../submit/local-hold", () => ({ deviceHasNewer: async () => false, deviceText: async () => ({ kind: "clear" }), sendLatestFromDevice: async () => null }));
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
Element.prototype.scrollIntoView ??= () => undefined;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
beforeEach(() => { vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined))); });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); });
async function mount(element: ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(element); });
  await settle();
  return host;
}
const controls = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>("button, a")].filter((el) => el.closest("dialog") === null);
/** The names of the main actions drawn on the page: the gold button, or a link drawn as one. */
const mainActions = (host: HTMLElement) => controls(host)
  .filter((el) => el.dataset.tone === "primary" || el.classList.contains(look.main!)).map((el) => el.textContent);
const press = async (host: HTMLElement, name: string) => {
  const control = controls(host).find((el) => el.textContent?.startsWith(name));
  expect(control, name).toBeDefined();
  await act(async () => { control!.click(); });
  await settle();
};
const has = (host: HTMLElement, name: string) => controls(host).some((el) => el.textContent === name);

function declaration(state: object) {
  const fetchImpl: typeof fetch = async (input) => new Response(
    JSON.stringify(String(input).includes("/assistant-conversations") ? { assignmentId: ASSIGNMENT, conversations: [] } : state),
    { status: 200, headers: { "content-type": "application/json" } });
  const ports = createStepPorts(createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl }));
  return h(DeclarationStep, { assignmentId: ASSIGNMENT, workState: "in_progress", ports, hrefOf: (p: string) => p, onSignIn: () => undefined });
}

describe("EF-207: one main action on every step", () => {
  it("step 1 and a submitted work: the way into the work, the way to the receipt", async () => {
    const shell = (state: string) => h(StepsShell, {
      step: "declaration", work: { kind: "ready", course: "Ogledni kolegij", title: "Ogledni rad", workState: state } as never,
      workHref: "/w", receiptHref: "/r", onRetry: () => undefined, label: "Izjava", children: null,
    });
    expect(mainActions(await mount(shell("not_started")))).toEqual([stepsText.openWorkspace]);
    act(() => root?.unmount());
    expect(mainActions(await mount(shell("submitted")))).toEqual([stepsText.openReceipt]);
  });

  it.each([["drafted", DRAFT], ["confirmed", CONFIRMED]])("step 2, %s: 'Dalje', also while the declaration is being filled in", async (_name, state) => {
    const host = await mount(declaration(state));
    expect(mainActions(host)).toEqual([declarationStepText.next]);
    await press(host, declarationStepText.editDeclaration);
    expect(has(host, statementMessages.save)).toBe(true);
    expect(has(host, statementMessages.tools.save)).toBe(true);
    expect(mainActions(host)).toEqual([declarationStepText.next]);
  });

  it("step 3: 'Dalje', also while a note is being written", async () => {
    const host = await mount(h(BeforeSubmitStep, {
      assignmentId: ASSIGNMENT, stage: { kind: "open" } as never, hrefOf: (p: string) => p, workHref: "/w",
      onSignIn: () => undefined, declarationGate: gateServer(() => CONFIRMED).read, hasNewer: async () => false,
    }));
    expect(mainActions(host)).toEqual([checksText.next]);
    await press(host, checksText.note);
    expect(has(host, summaryText.notes.add)).toBe(true);
    expect(mainActions(host)).toEqual([checksText.next]);
  });

  it("step 4: 'Predaj rad', also while a late submission is being asked for", async () => {
    const dueAt = "2026-11-12T22:59:00.000Z";
    const requestPort = {
      read: async () => ({ kind: "ready", requests: [] }) as const,
      file: async () => ({ kind: "nepoznato" }) as const, withdraw: async () => ({ kind: "nepoznato" }) as const,
    };
    const step = (timing?: object) => h(SubmitStep, {
      assignmentId: ASSIGNMENT, title: "Ogledni rad", stage: { kind: "open" }, dueAt, requestPort,
      declarationGate: gateServer(() => CONFIRMED).read, timing: timing as never,
    });
    expect(mainActions(await mount(step()))).toEqual([submitText.submit]);
    act(() => root?.unmount());
    const host = await mount(step({ kind: "forbidden", dueAt }));
    expect(mainActions(host)).toEqual([submitText.submit]);
    await press(host, requestText.openLate);
    expect(has(host, requestText.send)).toBe(true);
    expect(mainActions(host)).toEqual([submitText.submit]);
  });

  it("step 5: the receipt's PDF, or the check while the receipt is not signed", async () => {
    const signed = { kind: "potvrdeno", receipt: { payload: {
      submissionId: "5b1f0c7e-3d2a-4c8e-9a41-0f6e2d7b8c13", assignmentId: ASSIGNMENT, requestedAt: "2026-11-12T20:15:00.123456Z",
      dueAt: "2026-11-12T22:00:00.000000Z", signedAt: "2026-11-12T20:16:00.000000Z", afterDeadline: false,
      documentId: "izmisljeni-dokument-1", evidenceRecord: "continuous", artifactSha256: "0123456789abcdef".repeat(4), revision: 3, assignmentVersion: 1,
    } } } as unknown as ReceiptRead;
    const screen = (read: ReceiptRead) => h(ReceiptScreen, { read, retryHref: "/r", workHref: "/w", homeHref: "/" });
    expect(mainActions(await mount(screen(signed)))).toEqual([receiptText.pdf]);
    act(() => root?.unmount());
    expect(mainActions(await mount(screen({ kind: "ceka", revision: 3, requestedAt: "2026-11-12T20:15:00.123456Z" })))).toEqual([receiptText.check]);
  });
});
