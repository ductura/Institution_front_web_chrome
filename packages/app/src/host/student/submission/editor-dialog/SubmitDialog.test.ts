// @vitest-environment jsdom
// ED-PREDAJA: the editor's submission dialog (Provjera, Izjava, Potvrda) over step 4's submission and the
// declaration's ports, on a recorded server. It moves between steps, holds the submission while a check
// blocks it or the declaration is not confirmed, and sends through submitWork exactly once. Invented data only.
import { getSchema } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../../src/client/api.ts";
import { readDeclarationGate } from "../../../../../../../src/client/declaration.ts";
import { createStepPorts } from "../declaration/step-ports";
import { declarationStepText as dt } from "../../submission/declaration/messages.hr";
import { submitText as st } from "../submit/messages.hr";
import { beforeSubmission } from "../summary/declaration-gate";
import { ASSIGNMENT, CONFIRMED, DRAFT } from "../summary/declaration-gate.fixture";
import type { LateRule } from "../submit/late-rule";
import type { Timing } from "../submit/timing";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../../editor-core/src/editor/schema";
import { editorChecksOf, type EditorChecks } from "./model";
import { editorSubmitText as t } from "./messages.hr";
import { formatCheckText } from "../../../editor/format-check/messages.hr";
import { missingNoteText } from "./missing-note.hr";
import SubmitDialog, { EDITOR_CONFIRM_ID } from "./SubmitDialog";

const push = vi.fn();
const submitWork = vi.fn();
const net = { online: true };
const router = { push };
const hostContext = { base: "" };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../context", () => ({ useHost: () => hostContext }));
vi.mock("../../../../../../../src/client/online-status", () => ({ useOnline: () => net.online }));
vi.mock("../submit/local-hold", () => ({ deviceHasNewer: async () => false, deviceText: async () => ({ kind: "clear" }), sendLatestFromDevice: async () => null }));
vi.mock("../../../../../../../src/components/student/Submission", async (actual) => ({
  ...(await actual<object>()),
  readWork: async () => ({ kind: "ready", documentId: "izmisljeni-dokument-1", revision: 2, nodes: [{ children: [{ text: "Ogledni tekst rada." }] }] }),
}));
vi.mock("../../../../../../../src/client/submission", async (actual) => ({ ...(await actual<object>()), submitWork: (...a: unknown[]) => submitWork(...a) }));
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** One recorded server for the declaration's ports and its gate, as the dialog reads both. */
function server(start: Record<string, unknown>, hold?: Promise<void>) {
  let state = { ...start };
  const puts: unknown[] = [];
  const fetchImpl: typeof fetch = async (_input, init) => {
    if ((init?.method ?? "GET") === "GET") return json(200, state);
    const body = JSON.parse(String(init?.body)) as { confirm: boolean };
    puts.push(body);
    if (hold) await hold;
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

async function show(s: ReturnType<typeof server>, options: { checks?: EditorChecks; timing?: Timing | null; places?: readonly string[]; range?: { min: number | null; max: number | null }; onGoToPos?: (pos: number) => void; lateRule?: LateRule } = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const onClose = vi.fn();
  await act(async () => {
    root!.render(h(SubmitDialog, {
      assignmentId: ASSIGNMENT, title: "Ogledni rad", stage: { kind: "open" }, dueAt: "2026-12-20T10:00:00.000Z",
      timing: options.timing === undefined ? OPEN : options.timing, open: true, onClose, declarationGate: s.gate, ports: s.ports,
      attachedConversations: async () => null, sessionMark: async () => null,
      checks: options.checks ?? { places: options.places ?? [], advice: [], lengthPos: { low: 42, high: 7 } }, onGoToPos: options.onGoToPos,
      readRequirements: async () => ({ kind: "ready" as const, wordRange: options.range ?? null }),
      readLateRule: async () => options.lateRule ?? { kind: "ready", allowed: true, consequence: null },
    }));
  });
  await settle();
  return { onClose };
}

const dialog = () => document.querySelector("dialog")!;
const verdict = () => dialog().querySelector('[aria-live="polite"][aria-atomic="true"]')?.textContent?.trim();
const title = () => dialog().querySelector("h2")?.textContent;
const heading = title;
const button = (text: string) => [...dialog().querySelectorAll("button")].find((b) => b.textContent === text) as HTMLButtonElement | undefined;
const click = async (el: HTMLElement | undefined | null) => { await act(async () => { el?.click(); }); await settle(); };

function description(control: HTMLElement | undefined) {
  const ids = control?.getAttribute("aria-describedby")?.split(/\s+/) ?? [];
  return ids.map(id => {
    const target = document.getElementById(id);
    expect(target).not.toBeNull();
    return target?.textContent;
  }).join(" ");
}

describe("the editor's submission dialog (ED-PREDAJA)", () => {
  it("is one wide dialog: the info box, the checks and the declaration stand together, with no step strip", async () => {
    await show(server(CONFIRMED));
    expect(dialog().getAttribute("aria-modal")).toBe("true");
    expect(title()).toBe(st.submit);
    expect(dialog().querySelector('[aria-current="step"]')).toBeNull();
    expect(dialog().textContent).toContain("Ogledni rad");
    expect(dialog().textContent).toContain(t.nothingBlocks);
    expect(dialog().textContent).toContain(t.authorship);
    expect(button(t.confirmSubmit)).toBeDefined();
    expect(button(t.next)).toBeUndefined();
  });

  it("5-M21: says the rule for a late submission, and beside a late one its consequence before it is sent", async () => {
    const consequence = "Najviša ocjena je dobar.";
    const lateRule: LateRule = { kind: "ready", allowed: true, consequence };
    const lines = () => [...dialog().querySelectorAll("[data-late-rule]")].map((el) => el.textContent);
    const said = `${st.lateRule.consequence} ${consequence}`;
    await show(server(CONFIRMED), { lateRule });
    expect(lines()).toEqual([st.lateRule.allowed, said]);
    act(() => root?.unmount());
    document.body.innerHTML = "";
    await show(server(CONFIRMED), { lateRule, timing: { kind: "late", dueAt: "2026-11-12T22:59:00.000Z", allowed: true } });
    expect(lines()).toEqual([said]);
    await click(button(t.confirmSubmit));
    expect(document.getElementById("sb-late-ok")).not.toBeNull();
    expect(lines()).toEqual([said]);
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("5-M21: a rule that cannot be read is said and does not hold the submission", async () => {
    await show(server(CONFIRMED), { lateRule: { kind: "unavailable" } });
    expect(dialog().textContent).toContain(st.lateRule.unavailable);
    expect(button(t.confirmSubmit)?.getAttribute("aria-disabled")).not.toBe("true");
  });

  it("E12: draws the check of the sources once, and it does not hold Potvrdi predaju", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await show(server(CONFIRMED));
    expect(dialog().querySelectorAll("[data-source-check]")).toHaveLength(1);
    expect(errors.mock.calls.filter(([text]) => String(text).includes("same key"))).toEqual([]);
    expect(button(t.confirmSubmit)?.getAttribute("aria-disabled")).toBeNull();
    errors.mockRestore();
  });

  it("Odustani and Escape close the dialog", async () => {
    const view = await show(server(CONFIRMED));
    await click(button(t.cancel));
    expect(view.onClose).toHaveBeenCalledTimes(1);
    await act(async () => { dialog().dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(view.onClose).toHaveBeenCalledTimes(2);
  });

  it("Potvrdi predaju holds while a check blocks the submission: no connection, a deadline that takes no submission", async () => {
    net.online = false;
    await show(server(CONFIRMED));
    expect(dialog().textContent).toContain(t.blocked);
    expect(dialog().textContent).toContain(st.offline);
    expect(button(t.confirmSubmit)?.getAttribute("aria-disabled")).toBe("true");
    await click(button(t.confirmSubmit));
    expect(title()).toBe(st.submit);
    act(() => root?.unmount());
    root = null;

    net.online = true;
    await show(server(CONFIRMED), { timing: { kind: "forbidden", dueAt: "2026-11-01T10:00:00.000Z" } });
    expect(button(t.confirmSubmit)?.getAttribute("aria-disabled")).toBe("true");
    await click(button(t.confirmSubmit));
    expect(title()).toBe(st.submit);
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("too few or too many words are a warning with the way to the text, said again in the confirmation (IDE-F3-WEB-PREDAJA-BLOK)", async () => {
    for (const [range, title, pos] of [[{ min: 100, max: 200 }, "Premalo riječi", 42], [{ min: null, max: 1 }, "Previše riječi", 7]] as const) {
      const onGoToPos = vi.fn();
      const view = await show(server(CONFIRMED), { range, onGoToPos });
      expect(dialog().textContent).toContain(t.canWithWarnings);
      const row = [...dialog().querySelectorAll<HTMLButtonElement>('button[data-severity="warn"]')].find((b) => b.textContent?.includes(title));
      expect(row?.textContent).toContain("To ne zaustavlja predaju.");
      await click(button(t.confirmSubmit));
      expect(heading()).toBe(st.dialogTitle);
      expect(dialog().querySelector("[data-word-range]")?.textContent).toContain(title);
      expect(description(button(st.submit))).toContain(title);
      await click(button(t.back));
      await click([...dialog().querySelectorAll<HTMLButtonElement>('button[data-severity="warn"]')].find((b) => b.textContent?.includes(title)));
      expect(onGoToPos).toHaveBeenCalledWith(pos);
      expect(view.onClose).toHaveBeenCalled();
      act(() => root?.unmount());
      root = null;
    }
  });

  it("IDE-P7: warns about missing v5 descriptions even with captions, without blocking submission", async () => {
    const read = (v5: boolean, descriptions: string[]) => {
      const schema = getSchema(v5 ? createEditorExtensionsV5() : createEditorExtensionsV4());
      const images = descriptions.map((alt) => schema.node("image", { widthPercent: 100, align: "center", landscape: false, title: "Vrt", alt }));
      return editorChecksOf(schema.node("doc", null, images));
    };
    expect(read(false, [""]).missingAlt).toBeUndefined();
    expect(read(true, ["Tri gredice uz zid"]).missingAlt).toBeUndefined();
    const checks = read(true, ["Tri gredice uz zid", "", "  "]);
    expect(checks.missingAlt).toEqual({ count: 2, pos: 1 });
    const onGoToPos = vi.fn();
    await show(server(CONFIRMED), { checks, onGoToPos });
    const row = [...dialog().querySelectorAll<HTMLButtonElement>('[data-severity="warn"]')].find((b) => b.textContent?.includes(t.missingAlt));
    expect(row?.textContent).toContain(t.missingAltDetail.replace("{count}", "2"));
    expect(dialog().textContent).toContain(t.canWithWarnings);
    expect(button(t.confirmSubmit)?.hasAttribute("aria-disabled")).toBe(false);
    await click(row);
    expect(onGoToPos).toHaveBeenCalledWith(1);
  });

  it("places left for later are a warning and do not hold the submission (PRODUCT §5 rule 11)", async () => {
    await show(server(CONFIRMED), { places: ["Ogledno mjesto za provjeru."] });
    expect(dialog().textContent).toContain(t.canWithWarnings);
    expect(dialog().textContent).not.toContain(t.blocked);
    expect(dialog().querySelector('[data-severity="warn"]')?.textContent).toContain(t.warns);
    expect(dialog().querySelector('[data-severity="block"]')).toBeNull();
    expect(dialog().textContent).toContain("Ogledno mjesto za provjeru.");
    expect(button(t.confirmSubmit)?.hasAttribute("aria-disabled")).toBe(false);
  });

  it("GR-107: an unfinished work offers what is missing; text left unadded is said again and does not hold the submission", async () => {
    await show(server(CONFIRMED), { places: ["Ogledno mjesto za provjeru."] });
    await click(button(missingNoteText.open));
    const field = dialog().querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "Nedostaje zaključak.");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(button(t.confirmSubmit)?.hasAttribute("aria-disabled")).toBe(false);
    await click(button(t.confirmSubmit));
    expect(description(button(st.submit))).toContain(missingNoteText.unsent);
    expect(button(st.submit)?.hasAttribute("aria-disabled")).toBe(false);
    await click(button(t.back));
    expect(dialog().querySelector("textarea")?.value).toBe("Nedostaje zaključak.");
  });

  it("a blocking item stands before a warning, each says which it is with its own icon, and each leads to its place", async () => {
    net.online = false;
    const onGoToPos = vi.fn();
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(h(SubmitDialog, {
        assignmentId: ASSIGNMENT, title: "Rad", stage: { kind: "open" }, dueAt: "2026-12-20T10:00:00.000Z",
        timing: OPEN, open: true, onClose: vi.fn(), declarationGate: server(CONFIRMED).gate, ports: server(CONFIRMED).ports,
        attachedConversations: async () => null, sessionMark: async () => null,
        checks: { places: ["Mjesto."], placePos: [42], advice: [] }, onGoToPos,
      }));
    });
    await settle();
    const text = dialog().textContent ?? "";
    expect(text).toContain(t.blocked);
    expect(text).not.toContain(t.nothingBlocks);
    expect([...dialog().querySelectorAll("[data-severity]")].map((row) => row.getAttribute("data-severity"))).toEqual(["block", "warn", "info"]);
    expect(dialog().querySelector('[data-severity="block"] b')?.firstChild?.textContent).toBe(t.blocks);
    expect(dialog().querySelector('[data-severity="warn"] b')?.textContent).toContain(t.warns);
    // ED-OGL-6: the sample's icons (CircleAlert for a stop, Info for a warning), hidden from assistive technology.
    const iconOf = (severity: string) => dialog().querySelector(`[data-severity="${severity}"] svg[aria-hidden="true"]`)?.innerHTML;
    expect(iconOf("block")).toBeTruthy();
    expect(iconOf("warn")).toBeTruthy();
    expect(iconOf("block")).not.toBe(iconOf("warn"));
    // The sample's whole-row button.entry; its name still says where it leads.
    const place = dialog().querySelector<HTMLButtonElement>('button[data-go="pos"]');
    expect(place?.textContent).toContain(t.goToPlace);
    await click(place);
    expect(onGoToPos).toHaveBeenCalledWith(42);
  });

  it("lists what is in order too, as the sample does, and claims a kept length only when the assignment sets one", async () => {
    await show(server(CONFIRMED), { range: { min: 1, max: 5000 } });
    const rows = () => [...dialog().querySelectorAll("[data-severity]")].map((row) => [row.getAttribute("data-severity"), row.querySelector("b")?.lastChild?.textContent]);
    expect(rows()).toEqual([["ok", t.extent], ["ok", t.placesTitle], ["info", formatCheckText.title]]);
    expect(dialog().textContent).toContain("unutar zadanog opsega");
    expect(dialog().textContent).toContain(t.nothingBlocks);
    act(() => root?.unmount());
    root = null;
    await show(server(CONFIRMED));
    expect(rows()).toEqual([["info", t.extent], ["ok", t.placesTitle], ["info", formatCheckText.title]]);
    expect(dialog().textContent).not.toContain("unutar zadanog opsega");
  });

  it("an optional declaration with an available form does not block explicit submission", async () => {
    const s = server({ ...DRAFT, declarationRequired: false, state: "none", draft: null });
    await show(s);
    expect(dialog().textContent).not.toContain(dt.fillFirst);
    expect(verdict()).toBe(t.nothingBlocks);
    expect(button(t.confirmSubmit)?.hasAttribute("aria-disabled")).toBe(false);
    await click(button(t.confirmSubmit));
    expect(title()).toBe(st.dialogTitle);
    expect(submitWork).not.toHaveBeenCalled();
    submitWork.mockResolvedValue({ kind: "nepoznato" });
    await click(button(st.submit));
    expect(submitWork).toHaveBeenCalledTimes(1);
    expect(s.puts).toEqual([]);
  });

  it("an optional draft keeps voluntary confirmation available and still respects offline mode", async () => {
    net.online = false;
    await show(server({ ...DRAFT, declarationRequired: false }));
    expect(document.getElementById(EDITOR_CONFIRM_ID)).not.toBeNull();
    expect(button(t.confirmSubmit)?.getAttribute("aria-disabled")).toBe("true");
    await click(button(t.confirmSubmit));
    expect(title()).toBe(st.submit);
    expect(submitWork).not.toHaveBeenCalled();
  });

  it.each([false, true])("shows the rehearsal's declaration blocker even with warnings (%s)", async (withWarning) => {
    const s = server(DRAFT);
    const rehearsal = beforeSubmission(await s.gate(ASSIGNMENT), null);
    expect(rehearsal.items).toEqual([expect.objectContaining({ id: "declaration", blocks: true })]);
    await show(s, { places: withWarning ? ["Ogledno mjesto za provjeru."] : [] });
    expect(verdict()).toBe(rehearsal.items[0]?.text);
    expect(!!dialog().querySelector('[data-severity="warn"]')).toBe(withWarning);
    expect(button(t.confirmSubmit)?.getAttribute("aria-disabled")).toBe("true");
    await click(button(t.confirmSubmit));
    expect(s.puts).toEqual([]);
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("does not announce a clear review when the declaration cannot be verified", async () => {
    const gate = { kind: "unavailable" } as const;
    await show({ ...server(DRAFT), gate: async () => gate });
    expect(verdict()).toBe(beforeSubmission(gate, null).items[0]?.text);
    expect(button(t.confirmSubmit)?.getAttribute("aria-disabled")).toBe("true");
    expect(button(st.declarationRetry)).toBeDefined();
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("Predaj rad holds while the declaration is not confirmed, and nothing is sent", async () => {
    await show(server({ ...DRAFT, draft: null }));
    const submit = button(t.confirmSubmit);
    expect(submit?.getAttribute("aria-disabled")).toBe("true");
    await click(submit);
    expect(title()).toBe(st.submit);
    expect(document.querySelector<HTMLInputElement>(`#${EDITOR_CONFIRM_ID}`)?.disabled).toBe(true);
    expect(dialog().textContent).toContain(dt.fillFirst);
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("a confirmation made here opens sending, and the last step calls submitWork exactly once", async () => {
    submitWork.mockResolvedValue({ kind: "nepoznato" });
    const s = server({ ...CONFIRMED, state: "confirmed", currentRevision: 3 });
    await show(s);
    expect(button(t.confirmSubmit)?.getAttribute("aria-disabled")).toBe("true");
    const box = document.querySelector<HTMLInputElement>(`#${EDITOR_CONFIRM_ID}`)!;
    expect(box.checked).toBe(false);
    await click(box);
    expect(s.puts).toEqual([expect.objectContaining({ confirm: true })]);
    expect(document.querySelector<HTMLInputElement>(`#${EDITOR_CONFIRM_ID}`)?.checked).toBe(true);
    expect(button(t.confirmSubmit)?.hasAttribute("aria-disabled")).toBe(false);
    await click(button(t.confirmSubmit));
    expect(title()).toBe(st.dialogTitle);
    expect(document.activeElement?.textContent).toBe(st.submit);
    expect(submitWork).not.toHaveBeenCalled();
    await click(button(st.submit));
    expect(submitWork).toHaveBeenCalledTimes(1);
    // The outcome stands in the dialog; nothing there sends again.
    await click(button(st.submit));
    expect(submitWork).toHaveBeenCalledTimes(1);
    expect(submitWork.mock.calls[0]?.[0]).toEqual({ assignmentId: ASSIGNMENT, documentId: "izmisljeni-dokument-1", revision: 2, attemptId: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/) });
  });

  it("the focus stays on the declaration box after the server confirms (WCAG 2.4.3)", async () => {
    const s = server(DRAFT);
    await show(s);
    const box = document.querySelector<HTMLInputElement>(`#${EDITOR_CONFIRM_ID}`)!;
    box.focus();
    await click(box);
    expect(s.puts).toEqual([expect.objectContaining({ confirm: true })]);
    expect(box.checked).toBe(true);
    expect(verdict()).toBe(t.nothingBlocks);
    expect(box.disabled).toBe(false);
    expect(document.activeElement).toBe(box);
  });

  it("a declaration the server already holds goes straight through; Natrag on Potvrda sends nothing", async () => {
    submitWork.mockResolvedValue({ kind: "nepoznato" });
    await show(server(CONFIRMED));
    expect(document.querySelector<HTMLInputElement>(`#${EDITOR_CONFIRM_ID}`)?.checked).toBe(true);
    await click(button(t.confirmSubmit));
    expect(title()).toBe(st.dialogTitle);
    await click(button(t.back));
    expect(title()).toBe(st.submit);
    expect(submitWork).not.toHaveBeenCalled();
    await click(button(t.confirmSubmit));
    await click(button(st.submit));
    expect(submitWork).toHaveBeenCalledTimes(1);
  });

  it("while the work is sent, the sheet's close X is disabled and neither it nor Escape closes the dialog", async () => {
    let finish: (v: unknown) => void = () => undefined;
    submitWork.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const view = await show(server(CONFIRMED));
    const closeX = () => dialog().querySelector<HTMLButtonElement>(":scope > header button")!;
    expect(closeX().disabled).toBe(false);
    await click(button(t.confirmSubmit));
    await click(button(st.submit));
    expect(submitWork).toHaveBeenCalledTimes(1);
    expect(closeX().disabled).toBe(true);
    await click(closeX());
    await act(async () => { dialog().dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(view.onClose).not.toHaveBeenCalled();
    await act(async () => { finish({ kind: "nepoznato" }); });
    await settle();
    expect(closeX().disabled).toBe(false);
  });

  it("while the declaration's confirmation is being sent, Escape does not close the dialog", async () => {
    let release: () => void = () => undefined;
    const s = server({ ...CONFIRMED, state: "confirmed", currentRevision: 3 }, new Promise<void>((r) => { release = r; }));
    const view = await show(s);
    await click(document.querySelector<HTMLInputElement>(`#${EDITOR_CONFIRM_ID}`));
    expect(s.puts).toHaveLength(1);
    await act(async () => { dialog().dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(view.onClose).not.toHaveBeenCalled();
    await act(async () => { release(); });
    await settle();
  });

  it("a blocking check (no connection) holds Potvrdi predaju but Escape still closes the dialog", async () => {
    net.online = false;
    const view = await show(server(CONFIRMED));
    expect(button(t.confirmSubmit)?.getAttribute("aria-disabled")).toBe("true");
    await act(async () => { dialog().dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(view.onClose).toHaveBeenCalledTimes(1);
  });

  it("while the work is read, the focus starts on Odustani, not on the sheet's close X", async () => {
    await show(server(CONFIRMED), { timing: null });
    expect(document.activeElement?.textContent).toBe(t.cancel);
  });
});


describe("submission sheet accessibility", () => {
  it("announces the first blocking reason even when warnings separate it from the action", async () => {
    net.online = false;
    await show(server(CONFIRMED), { places: ["Uvod"] });
    expect(dialog().querySelector('[data-submit-stage="review"] [aria-live="polite"]')?.textContent).toContain(t.blocked);
    expect(description(button(t.confirmSubmit))).toContain(st.offline);
    expect(description(button(t.confirmSubmit))).not.toContain("Uvod");
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("connects the deadline refusal to the blocked action", async () => {
    await show(server(CONFIRMED), { timing: { kind: "forbidden", dueAt: "2026-11-01T10:00:00.000Z" } });
    expect(description(button(t.confirmSubmit))).toContain(st.late.forbiddenMeta);
  });

  it("reads the work and editing restriction on the focused action and returns to the review", async () => {
    await show(server(CONFIRMED));
    await click(button(t.confirmSubmit));
    expect(dialog().querySelector('[data-submit-stage="confirm"]')).not.toBeNull();
    expect(document.activeElement).toBe(button(st.submit));
    expect(description(button(st.submit))).toContain("Ogledni rad");
    expect(description(button(st.submit))).toContain(st.noLonger);
    await click(button(t.back));
    expect(document.activeElement).toBe(dialog().querySelector('[aria-live="polite"][tabindex="-1"]'));
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("explains the extra late confirmation before describing the final action", async () => {
    await show(server(CONFIRMED), { timing: { kind: "late", allowed: true, dueAt: "2026-11-01T10:00:00.000Z" } });
    await click(button(t.confirmSubmit));
    const box = document.getElementById("sb-late-ok");
    expect(document.activeElement).toBe(box);
    expect(description(button(st.submit))).toBe(st.lateConfirmWhy);
    await click(box);
    expect(description(button(st.submit))).toContain(st.noLonger);
    expect(submitWork).not.toHaveBeenCalled();
  });

  it.each([
    ["not open", { kind: "greska", code: "not_open" }, false],
    ["a newer version", { kind: "greska", code: "stale_revision" }, false],
    ["no evidence", { kind: "odbijeno", reason: "no_evidence" }, false],
    ["unknown", { kind: "nepoznato" }, true],
  ])("offers the receipt only where the work may be submitted: %s", async (_, answer, offered) => {
    submitWork.mockResolvedValue(answer);
    await show(server(CONFIRMED));
    await click(button(t.confirmSubmit));
    await click(button(st.submit));
    expect(submitWork).toHaveBeenCalledTimes(1);
    expect([...dialog().querySelectorAll("a")].some((a) => a.textContent === t.receiptPage)).toBe(offered);
    expect(dialog().textContent?.includes(st.notSubmitted)).toBe(!offered);
  });
});
