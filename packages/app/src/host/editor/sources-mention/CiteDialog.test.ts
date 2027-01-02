// @vitest-environment jsdom
// STUD-6: "Umetni navod" opens one dialog instead of the list at the caret; it inserts through insertCitation
// and tells the sources menu which source was cited. A stub editor and invented sources only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestCiteAtCaret } from "@/components/editor/triggers/TriggerPopover";
import { CiteDialog } from "./CiteDialog";

const insertCitation = vi.fn();
vi.mock("@/components/editor/citations/citation-document", async (actual) => ({
  ...(await actual<object>()),
  citationRange: () => ({ doc: { forEach: () => {} }, from: 3, to: 3 }),
  insertCitation: (...a: unknown[]) => insertCitation(...a),
}));
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const dispatch = vi.fn();
const focus = vi.fn();
const editor = { isDestroyed: false, isEditable: true, state: { config: { pluginsByKey: {} } }, schema: { nodes: {} }, view: { dispatch }, commands: { focus } };
const SOURCES = [
  { id: "s1", label: "Oglednić, 2020", title: "Ogledna knjiga", search: "izmisljena" },
  { id: "s2", label: "Zamišljen, 2019", title: "Zamišljen članak", search: "zamisljen" },
];

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.clearAllMocks(); });

async function show(writable = true, sources = SOURCES, on: object = editor) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const onInserted = vi.fn();
  const onNewSource = vi.fn();
  await act(async () => {
    root!.render(h(CiteDialog, { editor: on as never, sources, recent: ["s2"], writable, onInserted, onNewSource }));
  });
  return { onInserted, onNewSource };
}
const dialog = () => document.querySelector("dialog");
const settle = () => act(async () => { for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 0)); });

describe("CiteDialog (STUD-6)", () => {
  it("points to the available actions when the work has no sources", async () => {
    const { onNewSource } = await show(true, []);
    await act(async () => { requestCiteAtCaret(editor as never); });
    await settle();
    expect(dialog()?.querySelector('[role="status"]')?.textContent).toContain("Odaberite „Dodaj izvor” ili „Uvoz”.");
    const buttons = [...dialog()!.querySelectorAll("button")];
    expect(buttons.some(b => b.textContent === "Uvoz" && !b.disabled)).toBe(true);
    await act(async () => buttons.find(b => b.textContent === "Dodaj izvor")!.click());
    expect(onNewSource).toHaveBeenCalledOnce();
    expect(insertCitation).not.toHaveBeenCalled();
  });

  it("explains how to recover from a filter that hides all sources", async () => {
    await show();
    await act(async () => { requestCiteAtCaret(editor as never); });
    await settle();
    const search = dialog()!.querySelector<HTMLInputElement>('input[type="search"]')!;
    const change = (value: string) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, value);
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    change("Nedostupno");
    expect(dialog()?.querySelector('[role="status"]')?.textContent).toContain("Skratite upit");
    change("");
    expect(dialog()?.textContent).not.toContain("Skratite upit");
    expect(dialog()?.textContent).toContain("Oglednić");
  });

  it("takes the cite request, lists the sources and inserts the chosen one with its page", async () => {
    insertCitation.mockReturnValue({ steps: [] });
    const { onInserted } = await show();
    expect(dialog()).toBeNull();
    let taken = false;
    await act(async () => { taken = requestCiteAtCaret(editor as never); });
    await settle();
    expect(taken).toBe(true);
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Umetni navod");
    expect(dialog()?.textContent).toContain("Zadnje korišteni");
    const search = dialog()!.querySelector<HTMLInputElement>('input[type="search"]')!;
    expect(document.activeElement).toBe(search);
    // The search keeps only the matching sources, also by words that are not shown in the row.
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "IZMISLJENA");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(dialog()?.textContent).not.toContain("Zamišljen");
    const pick = [...dialog()!.querySelectorAll("button, [role=option]")].find((el) => el.textContent?.includes("Oglednić"));
    expect(pick).toBeDefined();
    await act(async () => { (pick as HTMLElement).click(); });
    await settle();
    const insert = [...dialog()!.querySelectorAll("button")].find((b) => b.textContent === "Umetni") as HTMLButtonElement;
    expect(insert).toBeDefined();
    await act(async () => { insert.click(); });
    await settle();
    expect(insertCitation).toHaveBeenCalledTimes(1);
    expect(insertCitation.mock.calls[0]?.slice(2, 4)).toEqual(["s1", ""]);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(onInserted).toHaveBeenCalledWith("s1");
    expect(dialog()).toBeNull();
  });

  it("asks a standard for the point in it and writes what kind of place that is (TEH-18)", async () => {
    insertCitation.mockReturnValue({ steps: [] });
    const held = { ...editor, schema: { nodes: { citation: { spec: { attrs: { locatorKind: {} } } } } },
      state: { config: { pluginsByKey: {} }, doc: { attrs: { sources: [{ id: "s1", type: "standard" }] } } } };
    await show(true, SOURCES, held);
    await act(async () => { requestCiteAtCaret(held as never); });
    await settle();
    const button = (name: string) => [...dialog()!.querySelectorAll("button")].find((b) => b.textContent?.includes(name))!;
    await act(async () => button("Oglednić").click());
    await settle();
    expect(dialog()?.textContent).toContain("Mjesto u normi (neobvezno)");
    expect(dialog()?.querySelector("select")?.value).toBe("point");
    await act(async () => button("Umetni").click());
    expect(insertCitation.mock.calls[0]?.[7]).toBe("point");
  });

  it("leaves the request to others when the sheet cannot be written", async () => {
    await show(false);
    let taken = true;
    await act(async () => { taken = requestCiteAtCaret(editor as never); });
    expect(taken).toBe(false);
    expect(dialog()).toBeNull();
  });
});
