// @vitest-environment jsdom
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const editor = vi.hoisted(() => ({ isDestroyed: false, isEditable: true }));
const api = vi.hoisted(() => ({
  read: vi.fn(), confirm: vi.fn(), plan: vi.fn(), insert: vi.fn(), capture: vi.fn(),
}));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({ useLocalEditor: () => editor, useLocalIsolatedEditIfAny: () => ({ run: async () => ({ kind: "unchanged", before: { revision: 1 } }) }), useLocalUnconfirmed: () => ({ unconfirmed: false, now: () => false, edits: () => 0 }) }));
const point = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("../../../../../../src/client/time-machine.ts", () => ({ postTimeMachineCheckpoint: point.save }));
vi.mock("./studio-package", () => ({ readStudioFile: api.read }));
vi.mock("./studio-client", () => ({ confirmStudioImport: api.confirm }));
vi.mock("./studio-insert", () => ({ captureStudioTarget: api.capture, preflightStudio: api.plan, insertStudio: api.insert }));
vi.mock("./CloudVersions", () => ({ CloudVersions: () => null }));

import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { ImportHost } from "./ImportHost";
import { preloadLazyParts } from "../../lazy-part";

beforeAll(preloadLazyParts);

const block = { id: "paragraph", kind: "text", title: "Ulaz", assets: [],
  data: { paragraphs: [{ text: "Ulaz prema moru" }] }, history: [{ at: "2026-01-03T08:30:00Z" }] };
const code = { id: "code", kind: "code", title: "Graf", assets: [{ name: "kod.ipynb" }],
  data: { files: [{ name: "primjer.py", body: "<script>primjer</script>" }] }, history: null, historyOmitted: true };
const target = { options: [{ id: "cursor", label: "Na mjestu pokazivača" }, { id: "chapter-4", label: "Izvedba" }] };
const ok = { ok: true, accepted: [block.id], skipped: [] };
const receipt = { acceptedIds: [block.id], skippedIds: [], repeated: false, attachments: {} };
const by = (s: string) => document.querySelector<HTMLElement>(s)!;
const checks = () => [...document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!;
const click = async (item: HTMLElement) => { await act(async () => item.click()); };

let root: Root;
let host: HTMLDivElement;
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
  vi.resetAllMocks();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  point.save.mockResolvedValue({ kind: "saved", revision: 1 });
  api.read.mockResolvedValue([block, code]);
  api.capture.mockReturnValue(target);
  api.plan.mockReturnValue(ok);
  api.insert.mockReturnValue(ok);
  api.confirm.mockResolvedValue(receipt);
  act(() => root.render(h(ImportHost, { documentId: "work", assignmentId: "assignment" })));
  act(() => { requestDialog("import"); });
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

async function choose(name = "rad.ductura", direct = false) {
  if (!direct) await click(button("Uvezi iz Studija"));
  const file = by("input[type=file]");
  Object.defineProperty(file, "files", { value: [new File(["test"], name)] });
  if (direct) await click(button("Pregledaj uvoz"));
  else await act(async () => { file.dispatchEvent(new Event("change", { bubbles: true })); });
}

describe("Studio import into the open work", () => {
  it("keeps the earlier state first, and sends nothing when it cannot (R-139)", async () => {
    await choose();
    await click(checks()[0]!);
    point.save.mockResolvedValueOnce({ kind: "unavailable" });
    await click(button("Potvrdi uvoz"));
    expect(document.querySelector('[role="alert"]')!.textContent).toContain("Nismo uspjeli sačuvati stanje prije uvoza");
    expect(api.confirm).not.toHaveBeenCalled();
    expect(api.insert).not.toHaveBeenCalled();
    await click(button("Potvrdi uvoz"));
    expect(point.save).toHaveBeenLastCalledWith("work", "Prije uvoza", undefined, 1);
    expect(point.save.mock.invocationCallOrder.at(-1)!).toBeLessThan(api.confirm.mock.invocationCallOrder[0]!);
  });

  it.each(["checkpoint", "confirmation"])("stops when the editor becomes read-only during %s", async step => {
    await choose();
    await click(checks()[0]!);
    let release!: (answer: unknown) => void;
    const pending = new Promise(resolve => { release = resolve; });
    const request = step === "checkpoint" ? point.save : api.confirm;
    request.mockReturnValueOnce(pending);
    await click(button("Potvrdi uvoz"));
    expect(request).toHaveBeenCalledOnce();
    editor.isEditable = false;
    try {
      await act(async () => release(step === "checkpoint" ? { kind: "saved", revision: 1 } : receipt));
      expect(api.confirm).toHaveBeenCalledTimes(step === "checkpoint" ? 0 : 1);
      expect(api.insert).not.toHaveBeenCalled();
    } finally { editor.isEditable = true; }
  });

  it("shows what is stated about an AI tool before anything is sent, as plain text", async () => {
    const picture = { id: "krug", kind: "image", title: "Krug", assets: [], history: null, data: { ai: [
      { tool: "<b>Primjer alata</b>", at: "2026-12-22T10:15:00.000Z", prompt: "Prvi redak\n<img src=x> https://primjer.hr" },
      { tool: "Bez upita", at: "2026-12-22T10:15:00.000Z" }, { tool: 1 }] } };
    api.read.mockResolvedValue([block, picture]);
    await choose();
    const text = by("fieldset").textContent!;
    expect(text).toContain("Navedeno: iz AI alata, <b>Primjer alata</b>, 22. prosinca 2026. u 11:15");
    expect(text).toContain("Prvi redak\n<img src=x> https://primjer.hr");
    expect(text).toContain("Upit nije sačuvan.");
    expect(text).toContain("Podatak o AI alatu nije čitljiv.");
    expect(document.querySelector("fieldset :is(b, a, img)")).toBeNull();
    expect(document.body.textContent).not.toContain("Uz odabrane crteže šalju se");
    await click(checks()[1]!);
    expect(document.body.textContent).toContain("Uz odabrane crteže šalju se i naziv AI alata, vrijeme i sačuvani upit.");
    expect(api.confirm).not.toHaveBeenCalled();
    expect((await axe.run(by("dialog"), { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  });
  it("only sends the checked part after confirmation and preserves the chapter", async () => {
    await choose();
    expect(button("Potvrdi uvoz").disabled).toBe(true);
    await click(checks()[0]!);
    expect(checks()[2]?.checked).toBe(false);
    const select = by("select") as HTMLSelectElement;
    act(() => { select.value = "chapter-4"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(api.confirm).not.toHaveBeenCalled();
    expect(api.insert).not.toHaveBeenCalled();
    await click(button("Potvrdi uvoz"));
    expect(api.confirm).toHaveBeenCalledWith("work", [block], false, "assignment", undefined, expect.any(Object));
    expect(api.insert).toHaveBeenCalledWith(editor, target, "chapter-4", [{ ...block, history: null }], receipt);
    expect(document.querySelector("dialog")).toBeNull();
  });
  it("opens a .ductura from the ordinary chooser, escapes code, resets consent on changes and cancels locally", async () => {
    await choose("pokus.DUCTURA", true);
    await click(checks()[0]!);
    await click(checks()[2]!);
    expect(checks()[2]!.checked).toBe(true);
    await click(checks()[1]!);
    expect(checks()[2]!.checked).toBe(false);
    expect(by("dialog").textContent).toContain("IPYNB");
    expect(by("dialog").textContent).toContain("Izostavljena je povijest");
    const detail = document.querySelectorAll("details")[1]!;
    act(() => { detail.open = true; detail.dispatchEvent(new Event("toggle")); });
    expect(by("pre").textContent).toContain("<script>primjer</script>");
    expect(detail.querySelector("script")).toBeNull();
    await click(button("Odustani"));
    expect(api.confirm).not.toHaveBeenCalled();
    expect(api.insert).not.toHaveBeenCalled();
  });
  it("never confirms a rejected personal backup", async () => {
    api.read.mockRejectedValue(new Error("Osobnu kopiju otvorite u Studiju."));
    await choose("osobno.dkopija", true);
    expect(by('[role="alert"]').textContent).toContain("kopiju");
    expect(api.confirm).not.toHaveBeenCalled();
    expect(button("Potvrdi uvoz")).toBeUndefined();
  });
  it("rejects a stale destination before transmission and rejects an unrelated receipt", async () => {
    await choose();
    await click(checks()[0]!);
    api.plan.mockReturnValueOnce({ ok: false, message: "Izmjena rada" });
    await click(button("Potvrdi uvoz"));
    expect(api.confirm).not.toHaveBeenCalled();
    api.confirm.mockResolvedValue({ ...receipt, acceptedIds: ["unexpected"] });
    await click(button("Potvrdi uvoz"));
    expect(api.insert).not.toHaveBeenCalled();
  });
  it("reuses the exact receipt when the document changed in flight", async () => {
    await choose();
    await click(checks()[0]!);
    await click(checks()[2]!);
    api.insert.mockReturnValueOnce({ ok: false, message: "Provjerite odredište." });
    await click(button("Potvrdi uvoz"));
    expect(api.confirm).toHaveBeenCalledWith("work", [block], true, "assignment", undefined, expect.any(Object));
    expect(checks()).toHaveLength(0);
    point.save.mockResolvedValueOnce({ kind: "unavailable" });
    await click(button("Umetni u rad"));
    expect(api.insert).toHaveBeenCalledTimes(1);
    expect(by('[role="alert"]').textContent).toContain("Nismo uspjeli sačuvati stanje");
    await click(button("Umetni u rad"));
    expect(api.confirm).toHaveBeenCalledTimes(1);
    expect(api.insert).toHaveBeenLastCalledWith(editor, target, "cursor", [block], receipt);
  });
  it("skips existing blocks without sending anything", async () => {
    await choose();
    await click(checks()[0]!);
    api.plan.mockReturnValue({ ok: true, accepted: [], skipped: [block.id] });
    await click(button("Potvrdi uvoz"));
    expect(by('[role="alert"]').textContent).toContain("već su u radu");
    expect(api.confirm).not.toHaveBeenCalled();
  });
  it("distinguishes a server record from a block visible in this document", async () => {
    await choose();
    await click(checks()[0]!);
    api.confirm.mockResolvedValue({ ...receipt, acceptedIds: [], skippedIds: [block.id] });
    await click(button("Potvrdi uvoz"));
    expect(by('[role="alert"]').textContent).toContain("već zabilježeni na poslužitelju");
    expect(api.insert).not.toHaveBeenCalled();
  });
  it("only inserts confirmed blocks and explains skipped server records separately", async () => {
    await choose();
    await click(checks()[0]!);
    await click(checks()[1]!);
    api.plan.mockReturnValue({ ...ok, accepted: [block.id, code.id] });
    const partial = { ...receipt, skippedIds: [code.id] };
    api.confirm.mockResolvedValue(partial);
    await click(button("Potvrdi uvoz"));
    expect(api.insert).toHaveBeenCalledWith(editor, target, "cursor", [{ ...block, history: null }], partial);
    expect(by("dialog").textContent).toContain("Preskočeno na poslužitelju · 1");
    expect(by("dialog").textContent).not.toContain("Već u radu");
    await click(button("Zatvori"));
    expect(api.confirm).toHaveBeenCalledTimes(1);
    expect(document.querySelector("dialog")).toBeNull();
  });
  it("resumes a confirmed transfer without changing selection or consent", async () => {
    await choose();
    await click(checks()[0]!);
    await click(checks()[2]!);
    api.confirm.mockImplementationOnce(async (...args) => {
      args[5].checkpoint = { receipt };
      throw new Error("Prekinuta veza");
    });
    await click(button("Potvrdi uvoz"));
    expect(by("fieldset").matches(":disabled")).toBe(true);
    expect(checks()[2]!.disabled).toBe(true);
    expect(button("Promijeni paket").disabled).toBe(true);
    expect(api.insert).not.toHaveBeenCalled();
    await click(button("Nastavi prijenos"));
    expect(api.confirm.mock.calls[0]?.[5]).toBe(api.confirm.mock.calls[1]?.[5]);
    expect(api.confirm.mock.calls[1]?.[2]).toBe(true);
    expect(api.insert).toHaveBeenCalledTimes(1);
  });
  it("keeps the selection after a lost response and coalesces rapid confirmations", async () => {
    await choose();
    await click(checks()[0]!);
    api.confirm.mockRejectedValueOnce(new Error("Prekinuta veza"));
    await act(async () => { button("Potvrdi uvoz").click(); button("Potvrdi uvoz").click(); });
    expect(api.confirm).toHaveBeenCalledTimes(1);
    expect(api.insert).not.toHaveBeenCalled();
    expect(checks()[0]!.checked).toBe(true);
    await click(button("Potvrdi uvoz"));
    expect(api.confirm.mock.calls[1]?.[1]).toEqual([block]);
    expect(api.insert).toHaveBeenCalledTimes(1);
  });
  it("never inserts after the user has left the work", async () => {
    await choose();
    await click(checks()[0]!);
    let resolve!: (response: typeof receipt) => void;
    api.confirm.mockReturnValue(new Promise((done) => { resolve = done; }));
    await click(button("Potvrdi uvoz"));
    act(() => root.render(null));
    await act(async () => { resolve(receipt); });
    expect(api.insert).not.toHaveBeenCalled();
  });
  it("has labelled preview, target, and consent controls", async () => {
    await choose();
    await click(checks()[0]!);
    const result = await axe.run(by("dialog"), { rules: { "color-contrast": { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
