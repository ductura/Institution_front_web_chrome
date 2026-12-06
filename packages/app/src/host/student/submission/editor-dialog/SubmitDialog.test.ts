// @vitest-environment jsdom
// ED-PREDAJA: the editor's submission dialog (Provjera, Izjava, Potvrda) over step 4's submission and the
// declaration's ports, on a recorded server. It moves between steps, holds the submission while a check
// blocks it or the declaration is not confirmed, and sends through submitWork exactly once. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../../src/client/api.ts";
import { readDeclarationGate } from "../../../../../../../src/client/declaration.ts";
import { createStepPorts } from "../declaration/step-ports";
import { declarationStepText as dt } from "../../submission/declaration/messages.hr";
import { submitText as st } from "../submit/messages.hr";
import { ASSIGNMENT, CONFIRMED, DRAFT } from "../summary/declaration-gate.fixture";
import type { Timing } from "../submit/timing";
import { editorSubmitText as t } from "./messages.hr";
import SubmitDialog, { EDITOR_CONFIRM_ID } from "./SubmitDialog";

const push = vi.fn();
const submitWork = vi.fn();
const net = { online: true };
const router = { push };
const hostContext = { base: "" };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../context", () => ({ useHost: () => hostContext }));
vi.mock("../../../../../../../src/client/online-status", () => ({ useOnline: () => net.online }));
vi.mock("../submit/local-hold", () => ({ deviceHasNewer: async () => false, sendLatestFromDevice: async () => null }));
vi.mock("../../../../../../../src/components/student/Submission", async (actual) => ({
  ...(await actual<object>()),
  readWork: async () => ({ kind: "ready", documentId: "izmisljeni-dokument-1", revision: 2, nodes: [{ children: [{ text: "Izmišljen tekst rada." }] }] }),
}));
vi.mock("../../../../../../../src/client/submission", async (actual) => ({ ...(await actual<object>()), submitWork: (...a: unknown[]) => submitWork(...a) }));
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** One recorded server for the declaration's ports and its gate, as the dialog reads both. */
function server(start: Record<string, unknown>) {
  let state = { ...start };
  const puts: unknown[] = [];
  const fetchImpl: typeof fetch = async (_input, init) => {
    if ((init?.method ?? "GET") === "GET") return json(200, state);
    const body = JSON.parse(String(init?.body)) as { confirm: boolean };
    puts.push(body);
    const payload = body.confirm ? { ...(CONFIRMED.payload as object), revision: state.currentRevision } : null;
    state = { ...state, version: (state.version as number) + 1, state: body.confirm ? "confirmed" : "draft", payload };
    return json(200, state);
  };
  const call = createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl });
  return { puts, ports: createStepPorts(call), gate: (id: string) => readDeclarationGate(call, id) };
}

let root: Root | null = null;
beforeEach(() => { push.mockReset(); submitWork.mockReset(); net.online = true; });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; window.sessionStorage.clear(); });

const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const OPEN: Timing = { kind: "open" };

async function show(s: ReturnType<typeof server>, options: { timing?: Timing; places?: readonly string[] } = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const onClose = vi.fn();
  await act(async () => {
    root!.render(h(SubmitDialog, {
      assignmentId: ASSIGNMENT, title: "Izmišljeni rad", stage: { kind: "open" }, dueAt: "2026-12-20T10:00:00.000Z",
      timing: options.timing ?? OPEN, open: true, onClose, declarationGate: s.gate, ports: s.ports,
      attachedConversations: async () => null, sessionMark: async () => null,
      checks: { places: options.places ?? [], advice: [] },
    }));
  });
  await settle();
  return { onClose };
}

const dialog = () => document.querySelector("dialog")!;
const title = () => dialog().querySelector("h2")?.textContent;
const button = (text: string) => [...dialog().querySelectorAll("button")].find((b) => b.textContent === text) as HTMLButtonElement | undefined;
const current = () => dialog().querySelector('[aria-current="step"]')?.textContent;
const click = async (el: HTMLElement | undefined | null) => { await act(async () => { el?.click(); }); await settle(); };

describe("the editor's submission dialog (ED-PREDAJA)", () => {
  it("moves Provjera → Izjava → Natrag, with the step strip, the announcement and the focus", async () => {
    await show(server(CONFIRMED));
    expect(dialog().getAttribute("aria-modal")).toBe("true");
    expect(title()).toBe(t.checkTitle);
    expect([...dialog().querySelectorAll("ol li")].map((li) => li.textContent)).toEqual(["1 Provjera", "2 Izjava", "3 Potvrda"]);
    expect(current()).toBe("1 Provjera");
    expect(dialog().textContent).toContain(t.nothingBlocks);
    await click(button(t.next));
    expect(title()).toBe(t.declarationTitle);
    expect(current()).toBe("2 Izjava");
    expect(dialog().querySelector('[aria-live="polite"]')?.textContent).toBe("Korak 2 od 3: Izjava");
    expect(document.activeElement?.textContent).toBe(t.tools);
    await click(button(t.back));
    expect(title()).toBe(t.checkTitle);
    expect(current()).toBe("1 Provjera");
  });

  it("Odustani and Escape close the dialog", async () => {
    const view = await show(server(CONFIRMED));
    await click(button(t.cancel));
    expect(view.onClose).toHaveBeenCalledTimes(1);
    await act(async () => { dialog().dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(view.onClose).toHaveBeenCalledTimes(2);
  });

  it("Dalje holds while a check blocks the submission: no connection, a deadline that takes no submission", async () => {
    net.online = false;
    await show(server(CONFIRMED));
    expect(dialog().textContent).toContain(t.blocked);
    expect(dialog().textContent).toContain(st.offline);
    expect(button(t.next)?.getAttribute("aria-disabled")).toBe("true");
    await click(button(t.next));
    expect(title()).toBe(t.checkTitle);
    act(() => root?.unmount());
    root = null;

    net.online = true;
    await show(server(CONFIRMED), { timing: { kind: "forbidden", dueAt: "2026-11-01T10:00:00.000Z" } });
    expect(button(t.next)?.getAttribute("aria-disabled")).toBe("true");
    await click(button(t.next));
    expect(title()).toBe(t.checkTitle);
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("places left for later are a warning and do not hold the submission (PRODUCT §5 rule 11)", async () => {
    await show(server(CONFIRMED), { places: ["Izmišljeno mjesto za provjeru."] });
    expect(dialog().textContent).toContain(t.nothingBlocks);
    expect(dialog().textContent).toContain(t.warningsDontBlock);
    expect(dialog().textContent).toContain("Izmišljeno mjesto za provjeru.");
    expect(button(t.next)?.hasAttribute("aria-disabled")).toBe(false);
  });

  it("Predaj rad holds while the declaration is not confirmed, and nothing is sent", async () => {
    await show(server({ ...DRAFT, draft: null }));
    await click(button(t.next));
    const submit = button(st.submit);
    expect(submit?.getAttribute("aria-disabled")).toBe("true");
    await click(submit);
    expect(title()).toBe(t.declarationTitle);
    expect(document.querySelector<HTMLInputElement>(`#${EDITOR_CONFIRM_ID}`)?.disabled).toBe(true);
    expect(dialog().textContent).toContain(dt.fillFirst);
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("a confirmation made here opens sending, and the last step calls submitWork exactly once", async () => {
    submitWork.mockResolvedValue({ kind: "nepoznato" });
    const s = server({ ...CONFIRMED, state: "confirmed", currentRevision: 3 });
    await show(s);
    await click(button(t.next));
    expect(button(st.submit)?.getAttribute("aria-disabled")).toBe("true");
    const box = document.querySelector<HTMLInputElement>(`#${EDITOR_CONFIRM_ID}`)!;
    expect(box.checked).toBe(false);
    await click(box);
    expect(s.puts).toEqual([expect.objectContaining({ confirm: true })]);
    expect(document.querySelector<HTMLInputElement>(`#${EDITOR_CONFIRM_ID}`)?.checked).toBe(true);
    expect(button(st.submit)?.hasAttribute("aria-disabled")).toBe(false);
    await click(button(st.submit));
    expect(title()).toBe(st.dialogTitle);
    expect(current()).toBe("3 Potvrda");
    expect(document.activeElement?.textContent).toBe(st.submit);
    expect(submitWork).not.toHaveBeenCalled();
    await click(button(st.submit));
    expect(submitWork).toHaveBeenCalledTimes(1);
    // The outcome stands in the dialog; nothing there sends again.
    await click(button(st.submit));
    expect(submitWork).toHaveBeenCalledTimes(1);
    expect(submitWork.mock.calls[0]?.[0]).toEqual({ assignmentId: ASSIGNMENT, documentId: "izmisljeni-dokument-1", revision: 2 });
  });

  it("a declaration the server already holds goes straight through; Natrag on Potvrda sends nothing", async () => {
    submitWork.mockResolvedValue({ kind: "nepoznato" });
    await show(server(CONFIRMED));
    await click(button(t.next));
    expect(document.querySelector<HTMLInputElement>(`#${EDITOR_CONFIRM_ID}`)?.checked).toBe(true);
    await click(button(st.submit));
    expect(title()).toBe(st.dialogTitle);
    await click(button(t.back));
    expect(title()).toBe(t.declarationTitle);
    expect(submitWork).not.toHaveBeenCalled();
    await click(button(st.submit));
    await click(button(st.submit));
    expect(submitWork).toHaveBeenCalledTimes(1);
  });
});
