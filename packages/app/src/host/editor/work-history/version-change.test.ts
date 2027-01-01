// @vitest-environment jsdom
// One saved version against the text now: what came, what went and what stayed, and how the window shows it on the editor's sheet.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { replayBlockWith } from "@/components/replay/replay-view";
import type { DocumentNodeV3, DocumentNodeV4 } from "@/domain/document";

import { savedWork, type WorkBlocks } from "../../shared/work-paper/saved-work";
import { fakeBlock, fakeDocument, fakeTimeMachinePort } from "../../student/time-machine/fake-port";
import { workHistoryHr as t } from "./messages.hr";
import { versionChange } from "./version-change";
import { ChangePaper } from "./VersionPaper";
import { WorkHistoryDialog } from "./WorkHistoryDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const roots: Root[] = [];
afterEach(() => {
  act(() => { roots.splice(0).forEach((root) => root.unmount()); });
  document.body.replaceChildren();
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
});
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
/** A work by its paragraphs; the same number is the same paragraph in both. */
const work = (blocks: Record<number, string>): WorkBlocks => savedWork(fakeDocument(Object.entries(blocks).map(([n, text]) => fakeBlock(Number(n), text))))!;

const text = (value: string) => ({ type: "text", text: value, marks: [] });
/** A block of the newest schema: the richer copy beside the plain one. */
const rich = (node: Record<string, unknown>, children: unknown[] = []) =>
  replayBlockWith({ id: node.id, type: "paragraph", children } as unknown as DocumentNodeV3, children as DocumentNodeV3["children"], node as unknown as DocumentNodeV4);
const table = (cell: string) => rich({ id: "t", type: "table", header: true, rows: [["Kvart"], [cell]] });
const said = (id: string, ...children: object[]) => ({ id, type: "paragraph", children }) as unknown as DocumentNodeV3;
const blocks = (...nodes: DocumentNodeV3[]): WorkBlocks => ({ nodes, sources: [] });

/** Each paragraph of the sheet, with what came as +[…] and what went as -[…]. */
function lines({ work: { nodes, marks } }: ReturnType<typeof versionChange>): string[] {
  return nodes.map((node) => {
    const text = node.children.map((child) => (child.type === "text" ? child.text : "")).join("");
    let at = 0;
    const out = (marks.get(node.id) ?? []).map(({ from, to, kind }) => {
      const part = `${text.slice(at, from)}${kind === "added" ? "+" : "-"}[${text.slice(from, to)}]`;
      at = to;
      return part;
    });
    return out.join("") + text.slice(at);
  });
}

describe("versionChange", () => {
  it("keeps equal paragraphs, marks changed words and whole added or removed paragraphs, and counts both sides", () => {
    const change = versionChange(work({ 1: "Isti odlomak.", 2: "Stari tekst ovdje.", 3: "Nestaje." }), work({ 1: "Isti odlomak.", 2: "Novi tekst ovdje." }));
    expect(lines(change)).toEqual(["Isti odlomak.", "-[Stari]+[Novi] tekst ovdje.", "-[Nestaje.]"]);
    expect([change.added, change.removed, change.unchanged.size, change.onlyShape]).toEqual([1, 2, 1, false]);
  });

  it("names only the side that has something", () => {
    const less = versionChange(work({ 1: "Prvi.", 2: "Drugi." }), work({ 1: "Prvi." }));
    expect([less.added, less.removed]).toEqual([0, 1]);
    const same = versionChange(work({ 1: "Prvi." }), work({ 1: "Prvi." }));
    expect([same.added, same.removed, same.onlyShape]).toEqual([0, 0, false]);
  });

  // R4-USPOREDBA-PAR
  it("shows a deleted paragraph as deleted and the reworded one after it by its words", () => {
    expect(lines(versionChange(
      work({ 1: "Uvod.", 2: "Mreža ima tri razine.", 3: "Sudionici su birani slučajno iz popisa." }),
      work({ 1: "Uvod.", 3: "Sudionici su birani slučajno iz javnog popisa." }),
    ))).toEqual(["Uvod.", "-[Mreža ima tri razine.]", "Sudionici su birani slučajno iz +[javnog ]popisa."]);
  });

  it("shows a new paragraph before a reworded one as new", () => {
    expect(lines(versionChange(work({ 3: "Sudionici su birani slučajno iz popisa." }), work({ 2: "Mreža ima tri razine.", 3: "Sudionici su birani slučajno iz javnog popisa." }))))
      .toEqual(["+[Mreža ima tri razine.]", "Sudionici su birani slučajno iz +[javnog ]popisa."]);
  });

  it("does not mix the words of unrelated paragraphs", () => {
    expect(lines(versionChange(work({ 1: "Mreža ima tri razine.", 2: "Uzorak je malen." }), work({ 3: "Zaključak dolazi zadnji." }))).toSorted())
      .toEqual(["+[Zaključak dolazi zadnji.]", "-[Mreža ima tri razine.]", "-[Uzorak je malen.]"]);
  });

  it("does not call works equal when only the order is another, and marks a heading of another level", () => {
    const [a, b] = [fakeBlock(1, "Prvi."), fakeBlock(2, "Drugi.")];
    expect(versionChange(savedWork(fakeDocument([a, b]))!, savedWork(fakeDocument([b, a]))!).onlyShape).toBe(true);
    const level = versionChange(savedWork(fakeDocument([fakeBlock(1, "Uvod", 1)]))!, savedWork(fakeDocument([fakeBlock(1, "Uvod", 2)]))!);
    expect([level.changed, level.unchanged.size, level.onlyShape]).toEqual([1, 0, false]);
  });
});

describe("versionChange, what is not in the words", () => {
  const kept = said("a", text("Ostaje isto."));
  const counts = (from: WorkBlocks, to: WorkBlocks) => {
    const { added, removed, changed, other, unchanged, onlyShape } = versionChange(from, to);
    return { added, removed, changed, other, unchanged: [...unchanged], onlyShape };
  };

  it("counts an added, a removed and a changed table, and never calls it unchanged or a matter of shape", () => {
    expect(counts(blocks(kept), blocks(kept, table("Centar")))).toEqual({ added: 1, removed: 0, changed: 0, other: true, unchanged: ["a"], onlyShape: false });
    expect(counts(blocks(kept, table("Centar")), blocks(kept))).toEqual({ added: 0, removed: 1, changed: 0, other: true, unchanged: ["a"], onlyShape: false });
    expect(counts(blocks(kept, table("Centar")), blocks(kept, table("Sjever")))).toEqual({ added: 0, removed: 0, changed: 1, other: false, unchanged: ["a"], onlyShape: false });
  });

  it("counts a paragraph that lost only a note", () => {
    const note = { type: "footnote", text: "Vidi prilog." };
    expect(counts(blocks(kept, said("b", text("Tvrdnja."), note)), blocks(kept, said("b", text("Tvrdnja.")))))
      .toEqual({ added: 0, removed: 1, changed: 0, other: false, unchanged: ["a"], onlyShape: false });
  });
});

describe("WorkHistoryDialog, comparison with the current text", () => {
  const mount = async (readCurrent?: () => WorkBlocks | null) => {
    const el = document.createElement("div");
    document.body.append(el);
    const root = createRoot(el);
    roots.push(root);
    await act(async () => {
      root.render(createElement(WorkHistoryDialog, { open: true, onClose: () => undefined, documentId: "dok-1", port: fakeTimeMachinePort(),
        onCompare: () => undefined, replayHref: "/r", ...(readCurrent ? { readCurrent } : {}) }));
    });
    await settle();
    return el;
  };
  const buttons = (el: HTMLElement) => [...el.querySelectorAll<HTMLButtonElement>("[data-work-history] li button")];
  const now = (text: string) => () => savedWork(fakeDocument([fakeBlock(1, "Uvod", 1), fakeBlock(2, text)]))!;
  const openVersion3 = async (el: HTMLElement) => { await act(async () => { buttons(el)[1]!.click(); }); await settle(); };

  it("opens the version text, not a comparison, without a current text", async () => {
    const el = await mount();
    await act(async () => { buttons(el)[0]!.click(); });
    await settle();
    expect(el.querySelector("[data-version-text]")).not.toBeNull();
    expect(el.querySelector("[data-current-comparison]")).toBeNull();
  });

  it("shows the difference to the current text on the editor's sheet, opens at the first change, then goes back", async () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) { scrolled.push(this); });
    const el = await mount(now("Ogledni odlomak novog teksta."));
    expect(buttons(el)).toHaveLength(3);
    await openVersion3(el);
    const sheet = el.querySelector("[data-current-comparison='3'] article.sheet[data-sheet-theme] [role=document]")!;
    expect(sheet.getAttribute("aria-label")).toBe(t.compareCurrentTitle("Verzija 3"));
    expect([...sheet.querySelectorAll("del")].map((d) => d.textContent).join("")).toContain("verzije");
    expect([...sheet.querySelectorAll("ins")].map((d) => d.textContent).join("")).toContain("novog");
    expect(scrolled[0]).toBe(sheet.querySelector("[data-diff]"));
    const back = [...el.querySelectorAll("button")].find((b) => b.textContent === t.back)!;
    await act(async () => { back.click(); });
    expect(el.querySelector("dialog h2")?.textContent).toBe(t.title);
  });

  it("opens at a changed table and says so when not a word is another", async () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) { scrolled.push(this); });
    const el = document.createElement("div");
    document.body.append(el);
    const root = createRoot(el);
    roots.push(root);
    await act(async () => {
      root.render(createElement(ChangePaper, { change: versionChange(blocks(table("Centar")), blocks(table("Sjever"))), name: "Verzija 1", revision: 1, format: undefined, tools: null }));
    });
    expect(el.querySelector("[data-diff-legend]")?.textContent).toBe(`${t.changed} 1 dio`);
    expect(el.querySelector("table")?.textContent).toContain("Sjever");
    expect(scrolled[0]).toBe(el.querySelector("[data-diff-block='changed']"));
  });

  it("says when the version equals the current text, and when only its shape is another", async () => {
    const el = await mount(now("Ogledni odlomak verzije 3."));
    await openVersion3(el);
    expect(el.textContent).toContain(t.compareCurrentNoChanges);
    const other = await mount(() => savedWork(fakeDocument([fakeBlock(2, "Ogledni odlomak verzije 3."), fakeBlock(1, "Uvod", 1)]))!);
    await openVersion3(other);
    expect(other.textContent).toContain(t.compareCurrentOnlyShape);
    expect(other.textContent).not.toContain(t.compareCurrentNoChanges);
  });

  it("says that a text it cannot read cannot be shown", async () => {
    const el = await mount(() => null);
    await openVersion3(el);
    expect(el.querySelector("[role=alert]")?.textContent).toBe(t.unreadable);
    expect(el.querySelector("[role=document]")).toBeNull();
  });

  it("'Samo promijenjeno' leaves unchanged paragraphs off the sheet and says how many; off, nothing changes", async () => {
    const el = await mount(now("Ogledni odlomak novog teksta."));
    await openVersion3(el);
    const shown = el.querySelector("[data-current-comparison='3']")!;
    const box = shown.querySelector<HTMLInputElement>("input[type=checkbox]")!;
    expect(box.checked).toBe(false);
    expect(shown.querySelectorAll("[data-node-id]")).toHaveLength(2);
    const before = shown.innerHTML;
    await act(async () => { box.click(); });
    expect(shown.textContent).toContain("1 nepromijenjeni odlomak");
    expect(shown.querySelectorAll("[data-node-id]")).toHaveLength(1);
    expect(shown.querySelector("[data-node-id] del")).not.toBeNull();
    expect(shown.querySelector("[data-node-id] ins")).not.toBeNull();
    await act(async () => { box.click(); });
    expect(shown.innerHTML).toBe(before);
  });
});

// ED-POB-142: the scale and the marks of a picture are part of it, though the sheet does not draw them yet.
describe("a picture whose marks differ", () => {
  const picture = (fields: object) => blocks(rich({
    id: "i", type: "image", widthPercent: 50, align: "center", landscape: false,
    attachmentId: "00000000-0000-4000-8000-000000000007", attachmentSha256: "b".repeat(64), ...fields,
  }));
  const marks = { scale: { width: 2500, unit: "um" }, annotations: [{ kind: "number", color: "red", at: { x: 1, y: 1 }, value: 1 }] };

  it("is not the same as before", () => {
    const change = versionChange(picture({}), picture(marks));
    expect(change.changed > 0 || change.onlyShape).toBe(true);
    const same = versionChange(picture(marks), picture(marks));
    expect([same.changed, same.added, same.removed, same.onlyShape]).toEqual([0, 0, 0, false]);
  });
});
