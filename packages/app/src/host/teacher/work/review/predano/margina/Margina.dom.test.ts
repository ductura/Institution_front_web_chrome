// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Margina, MarginParagraph, useMargina, type MarginaProps } from "./index";
import { marginaMessages as t } from "./messages.hr";
import type { MarginBlock, MarginComment, MarginNote, NoteDraft, SaveResult } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(Range.prototype as { getBoundingClientRect?: () => DOMRect }).getBoundingClientRect = () => ({ top: 200, bottom: 220, left: 100, right: 200, width: 100, height: 20, x: 100, y: 200, toJSON: () => ({}) });

const blocks: MarginBlock[] = [
  { id: "a", text: "Metoda je opisana. Uzorak je malen.", chapter: "Metodologija", position: 1, section: 0 },
  { id: "b", text: "Uzorak je malen i nije slučajan.", chapter: "Rasprava", position: 2, section: 1 },
];
const question: MarginNote = { id: "n1", block: "a", version: 2, start: 19, end: 34, quote: "Uzorak je malen", type: "question", text: "Zašto je uzorak malen?" };
const thread: MarginComment = { id: "c1", block: "b", version: 2, start: 0, end: 15, quote: "Uzorak je malen", resolved: false, body: "Dopunite.", replies: [{ role: "student", text: "Dopunjeno." }], href: "/razgovor/c1" };

let host: HTMLElement; let root: Root;
const ok: SaveResult = { ok: true };

function mount(over: Partial<MarginaProps> = {}): void {
  const props: MarginaProps = {
    version: 2, blocks, notes: [], comments: [], onSave: vi.fn(async () => ok), onDelete: vi.fn(async () => true), onLocate: vi.fn(),
    children: blocks.map((b) => h(MarginParagraph, { key: b.id, block: b })), ...over,
  };
  act(() => root.render(h(Margina, props)));
}
const q = <T extends Element>(sel: string): T | null => document.querySelector<T>(sel);
const click = (el: Element | null): void => { if (!el) throw new Error("missing element"); act(() => { (el as HTMLElement).click(); }); };
const typeInto = (el: HTMLTextAreaElement, value: string): void => {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const buttonByText = (text: string): HTMLButtonElement | null => [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(text)) ?? null;

beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); document.body.innerHTML = ""; vi.useRealTimers(); });

function select(paragraph: string, from: number, to: number): void {
  const p = q<HTMLElement>(`[data-p="${paragraph}"]`)!;
  const textNode = [...p.childNodes].find((n) => n.nodeType === 3 && (n.textContent?.length ?? 0) >= to) ?? p.firstChild!;
  const range = document.createRange();
  range.setStart(textNode, from); range.setEnd(textNode, to);
  const selection = window.getSelection()!;
  selection.removeAllRanges(); selection.addRange(range);
}

describe("pin", () => {
  it("is the add control of an empty paragraph and opens the note dialog on the whole paragraph", () => {
    mount();
    const pin = q<HTMLButtonElement>('[data-act="at:a"]')!;
    expect(pin.getAttribute("aria-label")).toBe(t.pinAdd(t.paragraphName("Metodologija", 1)));
    click(pin);
    expect(q("dialog h2")?.textContent).toBe(t.addTitle);
    expect(q("blockquote")?.textContent).toBe(blocks[0]!.text);
  });
  it("shows the count and opens the list for a paragraph with a note and a thread", () => {
    mount({ notes: [{ ...question, block: "b", start: 0, end: 15 }], comments: [thread] });
    const pin = q<HTMLButtonElement>('[data-act="at:b"]')!;
    expect(pin.textContent).toContain("2");
    click(pin);
    expect(q("dialog h2")?.textContent).toBe(t.atTitle("Rasprava"));
    expect(document.querySelectorAll("dialog section")).toHaveLength(2);
    expect(q<HTMLAnchorElement>("dialog a")?.getAttribute("href")).toBe("/razgovor/c1");
  });
  it("draws no add control when saving is not available", () => {
    mount({ onSave: undefined });
    expect(q('[data-act="at:a"]')).toBeNull();
  });
});

describe("list dialog 'Uz tekst'", () => {
  it("has U radu and Dodaj bilješku, and edit opens the edit dialog with the text", () => {
    const onLocate = vi.fn();
    mount({ notes: [question], onLocate });
    click(q('[data-act="at:a"]'));
    expect(buttonByText(t.addNote)).not.toBeNull();
    click(q('[data-act="edit:n1"]'));
    expect(q("dialog h2")?.textContent).toBe(t.editTitle);
    expect(q<HTMLTextAreaElement>("textarea")?.value).toBe(question.text);
    expect(buttonByText(t.deleteNote)).not.toBeNull();
  });
  it("U radu locates the place and closes", () => {
    const onLocate = vi.fn();
    mount({ notes: [question], onLocate });
    click(q('[data-act="at:a"]'));
    click(q('[data-act="locate:n1"]'));
    expect(onLocate).toHaveBeenCalledWith(expect.objectContaining({ block: "a", start: 19, end: 34 }));
  });
});

describe("add and edit dialog", () => {
  it("keeps the typed text when the type changes, disables save when empty, and saves with the anchor", async () => {
    const onSave = vi.fn(async (_d: NoteDraft) => ok);
    mount({ onSave });
    click(q('[data-act="at:a"]'));
    const save = buttonByText(t.save)!;
    expect(save.disabled).toBe(true);
    typeInto(q<HTMLTextAreaElement>("textarea")!, "Provjeriti izvor.");
    expect(buttonByText(t.save)!.disabled).toBe(false);
    click(buttonByText(t.noteTypes.question));
    expect(q<HTMLTextAreaElement>("textarea")!.value).toBe("Provjeriti izvor.");
    expect(q("label")?.textContent).toBe(t.fieldLabel.question);
    await act(async () => { buttonByText(t.save)!.click(); });
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ id: null, block: "a", version: 2, type: "question", text: "Provjeriti izvor.", start: 0, end: blocks[0]!.text.length }));
    expect(q("dialog")).toBeNull();
    expect(q('[role="status"]')?.textContent).toBe(t.savedDraft);
  });
  it("saves with Ctrl+Enter and says the private note stays private", async () => {
    const onSave = vi.fn(async (_d: NoteDraft) => ok);
    mount({ onSave });
    click(q('[data-act="at:a"]'));
    const area = q<HTMLTextAreaElement>("textarea")!;
    typeInto(area, "Moja bilješka");
    await act(async () => { area.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true })); });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(q('[role="status"]')?.textContent).toBe(t.savedPersonal);
  });
  it("limits the text and does not save a draft with only spaces", () => {
    mount();
    click(q('[data-act="at:a"]'));
    expect(q<HTMLTextAreaElement>("textarea")!.maxLength).toBe(3200);
    typeInto(q<HTMLTextAreaElement>("textarea")!, "   ");
    expect(buttonByText(t.save)!.disabled).toBe(true);
  });
  it("on a failed save keeps the dialog and the text, and shows the error", async () => {
    const onSave = vi.fn(async (_d: NoteDraft): Promise<SaveResult> => ({ ok: false }));
    mount({ onSave });
    click(q('[data-act="at:a"]'));
    typeInto(q<HTMLTextAreaElement>("textarea")!, "Ostaje");
    await act(async () => { buttonByText(t.save)!.click(); });
    expect(q("dialog")).not.toBeNull();
    expect(q<HTMLTextAreaElement>("textarea")!.value).toBe("Ostaje");
    expect(q('[role="alert"]')?.textContent).toBe(t.saveFailed);
    expect(buttonByText(t.save)!.disabled).toBe(false);
  });
  it("treats a thrown save as a failure too", async () => {
    mount({ onSave: vi.fn(async () => { throw new Error("mreža"); }) });
    click(q('[data-act="at:a"]'));
    typeInto(q<HTMLTextAreaElement>("textarea")!, "Tekst");
    await act(async () => { buttonByText(t.save)!.click(); });
    expect(q('[role="alert"]')?.textContent).toBe(t.saveFailed);
  });
  it("tags each type with its own field label and hint, and the private hint says it is not shown to the student", () => {
    mount();
    click(q('[data-act="at:a"]'));
    expect(q("label")?.textContent).toBe(t.fieldLabel.personal);
    expect(document.body.textContent).toContain(t.fieldHint.personal);
    click(buttonByText(t.noteTypes.feedback));
    expect(q("label")?.textContent).toBe(t.fieldLabel.feedback);
  });
});

describe("erase confirmation", () => {
  it("cancel returns to the edit dialog with the text intact; Izbriši deletes by id", async () => {
    const onDelete = vi.fn(async (_id: string) => true);
    mount({ notes: [question], onDelete });
    click(q('[data-act="at:a"]'));
    click(q('[data-act="edit:n1"]'));
    typeInto(q<HTMLTextAreaElement>("textarea")!, "Izmijenjeno");
    click(buttonByText(t.deleteNote));
    expect(q("dialog h2")?.textContent).toBe(t.eraseTitle);
    expect(document.body.textContent).toContain(t.eraseBody);
    click(buttonByText(t.cancel));
    expect(q("dialog h2")?.textContent).toBe(t.editTitle);
    expect(q<HTMLTextAreaElement>("textarea")!.value).toBe("Izmijenjeno");
    click(buttonByText(t.deleteNote));
    await act(async () => { buttonByText(t.eraseNow)!.click(); });
    expect(onDelete).toHaveBeenCalledWith("n1");
    expect(q("dialog")).toBeNull();
  });
  it("shows the error and stays when the server refuses", async () => {
    mount({ notes: [question], onDelete: vi.fn(async () => false) });
    click(q('[data-act="at:a"]'));
    click(q('[data-act="edit:n1"]'));
    click(buttonByText(t.deleteNote));
    await act(async () => { buttonByText(t.eraseNow)!.click(); });
    expect(q('[role="alert"]')?.textContent).toBe(t.deleteFailed);
    expect(q("dialog h2")?.textContent).toBe(t.eraseTitle);
  });
  it("draws no erase control without onDelete", () => {
    mount({ notes: [question], onDelete: undefined });
    click(q('[data-act="at:a"]'));
    click(q('[data-act="edit:n1"]'));
    expect(buttonByText(t.deleteNote)).toBeNull();
  });
});

describe("paragraph picker", () => {
  it("lists the open chapter first and opens the note dialog on the chosen paragraph", () => {
    function Opener(): ReturnType<typeof h> {
      const api = useMargina();
      return h("button", { type: "button", "data-testid": "open-picker", onClick: () => api?.openPicker() }, "Odaberi");
    }
    mount({ activeSection: 1, children: [h(Opener, { key: "o" }), ...blocks.map((b) => h(MarginParagraph, { key: b.id, block: b }))] });
    click(q('[data-testid="open-picker"]'));
    expect(q("dialog h2")?.textContent).toBe(t.pickTitle);
    const picks = [...document.querySelectorAll('dialog [data-act^="note:"]')];
    expect(picks.map((p) => p.getAttribute("data-act"))).toEqual(["note:b", "note:a"]);
    click(picks[0]!);
    expect(q("dialog h2")?.textContent).toBe(t.addTitle);
    expect(q("blockquote")?.textContent).toBe(blocks[1]!.text);
  });
});
describe("marks in the text", () => {
  it("draws a mark by type, and a click on it with no selection opens the edit dialog", () => {
    mount({ notes: [question] });
    const mark = q<HTMLElement>('mark[data-note="n1"]')!;
    expect(mark.textContent).toBe("Uzorak je malen");
    window.getSelection()?.removeAllRanges();
    click(mark);
    expect(q("dialog h2")?.textContent).toBe(t.editTitle);
  });
  it("draws the highlight of the place the reader was sent to", () => {
    mount({ focus: { block: "b", version: 2, start: 0, end: 6, quote: "Uzorak" } });
    expect(q("#para-b mark")?.textContent).toBe("Uzorak");
  });
});

describe("selection menu", () => {
  it("appears over a selection inside one paragraph, with the three actions, and opens the dialog on that range", () => {
    vi.useFakeTimers();
    mount();
    select("a", 19, 34);
    act(() => { document.dispatchEvent(new Event("selectionchange")); vi.advanceTimersByTime(200); });
    const bar = q('[role="toolbar"]')!;
    expect(bar).not.toBeNull();
    expect([...bar.querySelectorAll("button")].map((b) => b.textContent)).toEqual([t.floatNames.personal, t.floatNames.feedback, t.floatNames.question]);
    click(bar.querySelector('[data-act="sel:question"]'));
    expect(q('[role="toolbar"]')).toBeNull();
    expect(q("blockquote")?.textContent).toBe("Uzorak je malen");
    expect(q("label")?.textContent).toBe(t.fieldLabel.question);
  });
  it("anchors by position: the same phrase in the other paragraph is another place", async () => {
    vi.useFakeTimers();
    const onSave = vi.fn(async (_d: NoteDraft) => ok);
    mount({ onSave });
    select("b", 0, 15);
    act(() => { document.dispatchEvent(new Event("selectionchange")); vi.advanceTimersByTime(200); });
    click(q('[data-act="sel:personal"]'));
    typeInto(q<HTMLTextAreaElement>("textarea")!, "Druga pojava");
    await act(async () => { buttonByText(t.save)!.click(); });
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ block: "b", start: 0, end: 15, quote: "Uzorak je malen" }));
  });
  it("hides on Escape, on scroll and when the selection collapses", () => {
    vi.useFakeTimers();
    mount();
    const show = (): void => { select("a", 0, 6); act(() => { document.dispatchEvent(new Event("selectionchange")); vi.advanceTimersByTime(200); }); };
    show(); expect(q('[role="toolbar"]')).not.toBeNull();
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(q('[role="toolbar"]')).toBeNull();
    show(); act(() => { window.dispatchEvent(new Event("scroll")); });
    expect(q('[role="toolbar"]')).toBeNull();
    show(); window.getSelection()?.removeAllRanges();
    act(() => { document.dispatchEvent(new Event("selectionchange")); vi.advanceTimersByTime(200); });
    expect(q('[role="toolbar"]')).toBeNull();
  });
  it("does not offer it when saving is not available", () => {
    vi.useFakeTimers();
    mount({ onSave: undefined });
    select("a", 0, 6);
    act(() => { document.dispatchEvent(new Event("selectionchange")); vi.advanceTimersByTime(200); });
    expect(q('[role="toolbar"]')).toBeNull();
  });
  it("ignores a selection that crosses two paragraphs", () => {
    vi.useFakeTimers();
    mount();
    const a = q<HTMLElement>('[data-p="a"]')!.firstChild!; const b = q<HTMLElement>('[data-p="b"]')!.firstChild!;
    const range = document.createRange(); range.setStart(a, 5); range.setEnd(b, 5);
    window.getSelection()!.removeAllRanges(); window.getSelection()!.addRange(range);
    act(() => { document.dispatchEvent(new Event("selectionchange")); vi.advanceTimersByTime(200); });
    expect(q('[role="toolbar"]')).toBeNull();
  });
});
