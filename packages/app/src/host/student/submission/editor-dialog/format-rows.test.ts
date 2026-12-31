// @vitest-environment jsdom
// 5-M20: the form rules in the editor's submission window: every state of the read has its row, a deviation is
// a warning that names what deviates, and none of it holds "Potvrdi predaju". Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../../src/client/api.ts";
import { readDeclarationGate } from "../../../../../../../src/client/declaration.ts";
import { checkFormat, type FormatRules } from "../../../editor/format-check/format-check";
import type { ReadRules } from "../../../editor/format-check/format-rules-port";
import { formatCheckText as f } from "../../../editor/format-check/messages.hr";
import { createStepPorts } from "../declaration/step-ports";
import { ASSIGNMENT, CONFIRMED } from "../summary/declaration-gate.fixture";
import { submitText as st } from "../submit/messages.hr";
import type { TextNode } from "../work-read";
import { formatRows } from "./format-rows";
import { editorSubmitText as t } from "./messages.hr";
import SubmitDialog from "./SubmitDialog";

const readWork = vi.hoisted(() => vi.fn());
const router = { push: vi.fn() };
const hostContext = { base: "" };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../context", () => ({ useHost: () => hostContext }));
vi.mock("../../../../../../../src/client/online-status", () => ({ useOnline: () => true }));
vi.mock("../submit/local-hold", () => ({ deviceHasNewer: async () => false, deviceText: async () => ({ kind: "clear" }), sendLatestFromDevice: async () => null }));
vi.mock("../../../../../../../src/components/student/Submission", async (actual) => ({ ...(await actual<object>()), readWork: () => readWork() }));
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NO_RULES: FormatRules = { wordMin: null, wordMax: null, minSources: 0, requiredSections: [], citationStyle: "fpzg", font: null, size: null, spacing: null };
const node = (text: string, type = "paragraph") => ({ type, children: [{ text }] }) as unknown as TextNode;
const TEXT = [node("Uvod", "heading"), node("Ogledni tekst rada."), node("Literatura", "heading"), node("Ogledni izvor.")];
const read = (rules: Partial<FormatRules>) => ({ kind: "ready" as const, result: checkFormat(TEXT, { ...NO_RULES, ...rules }) });

describe("the rows of the form rules", () => {
  it("names each deviation on its own, without the length, which has its own row", () => {
    const { warns, rest } = formatRows(read({ wordMin: 500, minSources: 3, requiredSections: ["Uvod", "Zaključak"] }));
    expect(rest).toEqual([]);
    expect(warns.map((row) => [row.severity, row.title, row.detail])).toEqual([
      ["warn", f.items.sources, "1 izvora u popisu literature, najmanje 3."],
      ["warn", f.items.sections, "Nedostaje: Zaključak."],
    ]);
  });

  it("says the rules are kept only when something was compared with the text", () => {
    expect(formatRows(read({ minSources: 1 })).rest).toEqual([expect.objectContaining({ severity: "ok", title: f.title, detail: f.allOk })]);
    const other = formatRows(read({ citationStyle: "apa" as FormatRules["citationStyle"], wordMin: 1 }));
    expect(other.warns).toEqual([]);
    expect(other.rest).toEqual([expect.objectContaining({ severity: "info", detail: expect.stringContaining("ne provjerava se") })]);
  });

  it("a read that has not arrived, failed or found no text is never called kept and never a warning about the work", () => {
    expect(formatRows(null)).toEqual({ warns: [], rest: [] });
    for (const [kind, detail, go] of [["loading", f.loading, "facts"], ["noText", f.noText, "facts"], ["unavailable", f.unavailable, "reload"]] as const) {
      expect(formatRows({ kind })).toEqual({ warns: [], rest: [expect.objectContaining({ severity: "info", detail, go: { kind: go } })] });
    }
  });
});

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const row = (title: string) => [...document.querySelectorAll<HTMLButtonElement>("dialog button[data-severity]")].find((b) => b.querySelector("b")?.lastChild?.textContent === title);
const confirm = () => [...document.querySelectorAll("dialog button")].find((b) => b.textContent === t.confirmSubmit) as HTMLButtonElement;

async function show(readFormatRules: ReadRules) {
  readWork.mockImplementation(async () => ({ kind: "ready", documentId: "izmisljeni-dokument-1", revision: 2, nodes: TEXT }));
  const call = createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl: async () => new Response(JSON.stringify(CONFIRMED), { status: 200, headers: { "content-type": "application/json" } }) });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(h(SubmitDialog, {
      assignmentId: ASSIGNMENT, title: "Ogledni rad", stage: { kind: "open" }, dueAt: "2026-12-20T10:00:00.000Z", timing: { kind: "open" },
      open: true, onClose: vi.fn(), declarationGate: (id: string) => readDeclarationGate(call, id), ports: createStepPorts(call),
      attachedConversations: async () => null, sessionMark: async () => null, checks: { places: [], advice: [] },
      readRequirements: async () => ({ kind: "ready" as const, wordRange: null }), readFormatRules,
    }));
  });
  await settle();
}

describe("the form rules in the submission window", () => {
  it("a deviation is a warning and the submission still goes on", async () => {
    await show(async () => ({ ok: true, body: { ...NO_RULES, minSources: 3 } }));
    expect(row(f.items.sources)?.dataset.severity).toBe("warn");
    expect(document.querySelector("dialog")?.textContent).toContain(t.canWithWarnings);
    expect(document.querySelector('dialog [data-severity="block"]')).toBeNull();
    expect(confirm().hasAttribute("aria-disabled")).toBe(false);
    await act(async () => confirm().click());
    await settle();
    expect(document.querySelector("dialog h2")?.textContent).toBe(st.dialogTitle);
  });

  it("rules that could not be read are said so, hold nothing, and are read again from their row", async () => {
    let answers = false;
    const rules = vi.fn<ReadRules>(async () => (answers ? { ok: true, body: { ...NO_RULES, minSources: 1 } } : { ok: false, status: 503 }));
    await show(rules);
    expect(row(f.title)?.dataset.severity).toBe("info");
    expect(row(f.title)?.textContent).toContain(f.unavailable);
    expect(confirm().hasAttribute("aria-disabled")).toBe(false);
    answers = true;
    await act(async () => row(f.title)?.click());
    await settle();
    expect(rules).toHaveBeenCalledTimes(2);
    expect(row(f.title)?.dataset.severity).toBe("ok");
    expect(row(f.title)?.textContent).toContain(f.allOk);
  });
});
