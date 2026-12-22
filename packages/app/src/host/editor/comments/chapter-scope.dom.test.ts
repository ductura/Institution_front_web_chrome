// @vitest-environment jsdom
// ED-97 (prototype right.js scopeBar, vCmt): "Ovo poglavlje / Cijeli rad" and "Još N komentara u drugim poglavljima".
// Invented texts only.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { PREFERENCES_KEY } from "@/components/editor/layout-prefs/preferences";
import { createEditorExtensionsV3, NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema";
import { chapterAt, chapterNameAt } from "./chapter-scope";
import { requestCommentMore } from "./comment-more";
import { CommentsPanel, type ChapterScope } from "./CommentsPanel";
import { fakeCommentsPort } from "./fake-port";
import type { Comment } from "./model";
import { commentsHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

describe("comments in this chapter (ED-97)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const mount = async (chapter: ChapterScope | undefined) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(CommentsPanel, { workId: "w", role: "student", port: fakeCommentsPort(), selection: () => null, docSize: () => 100, onJump: () => {}, chapter }));
    });
    return host;
  };
  const press = async (label: string) => { await act(async () => { ([...document.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement).click(); }); };
  const ids = (host: HTMLElement) => [...host.querySelectorAll("li[data-cid]")].map((li) => li.getAttribute("data-cid"));
  // Daniel 18. 12.: the scope and where it points are in the card's "⋯" window (MoreWindow).
  const openMore = async () => { if (!document.querySelector("dialog")) await act(async () => { requestCommentMore(); }); };
  const where = async () => { await openMore(); return document.querySelector("dialog [data-more-where]")?.textContent ?? null; };
  const scopeSelect = async () => {
    await openMore();
    const field = [...document.querySelectorAll("dialog label")].find((l) => l.firstElementChild?.textContent === t.scope);
    return (field?.querySelector("select") ?? null) as HTMLSelectElement | null;
  };
  const pickScope = async (value: "chapter" | "work") => {
    const select = (await scopeSelect())!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  };

  const CHAPTER_FIRST = JSON.stringify({ left: { layout: "a", mobile: "c" }, right: { layout: "a", mobile: "same", scope: "chapter" } });
  afterEach(() => window.localStorage.removeItem(PREFERENCES_KEY));

  it("shows this chapter first when the settings say so and links to the comments elsewhere", async () => {
    window.localStorage.setItem(PREFERENCES_KEY, CHAPTER_FIRST);
    const host = await mount({ title: "2. Metoda", from: 50, to: 100 });
    expect(await where()).toBe("2. Metoda");
    expect(ids(host)).toEqual(["c2"]);
    expect(host.textContent).toContain(t.moreElsewhere(2));
    await press(t.moreElsewhere(2));
    expect(ids(host)).toEqual(["c1", "c2", "c3"]);
    expect(await where()).toBeNull();
    expect((await scopeSelect())!.value).toBe("work");
    await pickScope("chapter");
    expect(ids(host)).toEqual(["c2"]);
  });

  it("opens on the whole work, as the sample, and on the chapter once picked (ED-116)", async () => {
    const host = await mount({ title: "2. Metoda", from: 50, to: 100 });
    expect(ids(host)).toEqual(["c1", "c2", "c3"]);
    await pickScope("chapter");
    expect(ids(host)).toEqual(["c2"]);
  });

  it("says when the chapter has no comments", async () => {
    window.localStorage.setItem(PREFERENCES_KEY, CHAPTER_FIRST);
    const host = await mount({ title: "3. Zaključak", from: 200, to: 300 });
    expect(ids(host)).toEqual([]);
    expect(host.textContent).toContain(t.emptyHere);
    expect(host.textContent).toContain(t.moreElsewhere(3));
  });

  it("outside every chapter shows the whole work and says so; without the text there is no scope", async () => {
    window.localStorage.setItem(PREFERENCES_KEY, CHAPTER_FIRST);
    const host = await mount(null);
    expect(ids(host)).toEqual(["c1", "c2", "c3"]);
    expect(await where()).toBe(t.noChapter);
    act(() => root?.unmount());
    document.body.innerHTML = "";
    const plain = await mount(undefined);
    expect(await scopeSelect()).toBeNull();
    expect(document.querySelector("dialog")!.textContent).not.toContain(t.scopeChapter);
    expect(ids(plain)).toEqual(["c1", "c2", "c3"]);
  });

  it("a general comment shows in the chapter scope without the text-gone message; a deleted passage still says so", async () => {
    window.localStorage.setItem(PREFERENCES_KEY, CHAPTER_FIRST);
    const base = { role: "student", kind: "must", also: [], resolved: false, confirmed: null, round: 1, ts: 1, replies: [], template: null } as const;
    const seed: Comment[] = [
      { ...base, id: "g1", text: "Cjelina je dobra.", general: true, place: { from: 0, to: 0, quote: "", lost: true } },
      { ...base, id: "x1", text: "Ovdje je nešto falilo.", place: { from: 0, to: 0, quote: "Obrisani odlomak.", lost: true } },
      { ...base, id: "a1", text: "Pogledaj ovo.", place: { from: 60, to: 90, quote: "Izvor kaže drugačije.", lost: false } },
    ];
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(CommentsPanel, { workId: "w", role: "student", port: fakeCommentsPort(seed), selection: () => null, docSize: () => 100, onJump: () => {}, chapter: { title: "2. Metoda", from: 50, to: 100 } }));
    });
    expect(ids(host)).toEqual(["g1", "a1"]);
    expect(host.textContent).toContain(t.generalNote);
    expect(host.textContent).not.toContain(t.textGone);
    await press(t.moreElsewhere(1));
    expect(ids(host)).toEqual(["g1", "x1", "a1"]);
    expect(host.querySelectorAll("li[data-cid='g1']")[0]!.textContent).not.toContain(t.textGone);
    expect(host.querySelectorAll("li[data-cid='x1']")[0]!.textContent).toContain(t.textGone);
  });

  // Sample workspace.js (comment card): a comment on a passage quotes it and offers "Doradi", which goes to the passage;
  // a general comment has neither.
  it("quotes the passage and offers Doradi on a comment in the text, not on a general one", async () => {
    const base = { role: "student", kind: "q", also: [], resolved: false, confirmed: null, round: 1, ts: 1, replies: [], template: null } as const;
    const place = { from: 60, to: 90, quote: "Izvor kaže drugačije.", lost: false };
    const seed: Comment[] = [
      { ...base, id: "g1", text: "Cjelina je dobra.", general: true, place: { from: 0, to: 0, quote: "", lost: true } },
      { ...base, id: "a1", text: "Pogledaj ovo.", place },
    ];
    const jumps: unknown[] = [];
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(CommentsPanel, { workId: "w", role: "student", port: fakeCommentsPort(seed), selection: () => null, docSize: () => 100, onJump: (p) => { jumps.push(p); } }));
    });
    const card = (id: string) => host.querySelector(`li[data-cid='${id}']`)!;
    expect(card("a1").querySelector("[data-card-quote]")?.textContent).toBe("„Izvor kaže drugačije.”");
    expect(card("g1").querySelector("[data-card-quote]")).toBeNull();
    expect(card("g1").querySelector("[data-act='rework']")).toBeNull();
    const rework = card("a1").querySelector<HTMLButtonElement>("[data-act='rework']")!;
    expect(rework.textContent).toBe(t.rework);
    await act(async () => { rework.click(); });
    expect(jumps).toEqual([place]);
  });

  // Prototype app.js `plural(n, 'komentar', 'komentara', 'komentara')`: only 1, 21, 31 ... (not 11) take the singular.
  it("says \"Još N komentara u drugim poglavljima\" with the prototype's plural", () => {
    expect(t.moreElsewhere(1)).toBe("Još 1 komentar u drugim poglavljima");
    expect(t.moreElsewhere(21)).toBe("Još 21 komentar u drugim poglavljima");
    for (const n of [2, 4, 5, 11, 12, 14, 20]) expect(t.moreElsewhere(n)).toBe(`Još ${n} komentara u drugim poglavljima`);
  });

  it("finds the chapter under the cursor from the level 2 headings", () => {
    const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
    const node = (type: string, n: number, text: string, level?: number) => ({ type, attrs: { [NODE_ID_ATTRIBUTE]: id(n), ...(level ? { level } : {}) }, content: [{ type: "text", text }] });
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content: [
      node("paragraph", 1, "Prije."), node("heading", 2, "Uvod", 2), node("paragraph", 3, "Tekst."), node("heading", 4, "Metoda", 2), node("paragraph", 5, "Još."),
    ] } });
    const doc = editor.state.doc;
    expect(chapterAt(doc, 2)).toBeNull();
    const intro = chapterAt(doc, 10)!;
    expect(intro.title).toBe("1. Uvod");
    const method = chapterAt(doc, doc.content.size - 2)!;
    expect(method).toMatchObject({ title: "2. Metoda", from: intro.to, to: doc.content.size });
    // STUD-4: the card head names the heading a place lies under, without the number; null before the first heading.
    expect(chapterNameAt(doc, 2)).toBeNull();
    expect(chapterNameAt(doc, 10)).toBe("Uvod");
    expect(chapterNameAt(doc, doc.content.size - 2)).toBe("Metoda");
    editor.destroy();
  });

  it("starts a fresh scope at each H1 or H2, including after a nested section", () => {
    const heading = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content: [
      heading(1, "Uvod"), heading(2, "Cilj"), heading(3, "Pitanje"), heading(1, "Metoda"), heading(1, "Zaključak"),
    ] } });
    const doc = editor.state.doc;
    const goal = doc.child(0).nodeSize;
    const method = goal + doc.child(1).nodeSize + doc.child(2).nodeSize;
    const end = method + doc.child(3).nodeSize;
    expect(chapterAt(doc, 0)).toEqual({ title: "1. Uvod", from: 0, to: goal });
    expect(chapterAt(doc, method - 1)).toEqual({ title: "1.1. Cilj", from: goal, to: method });
    expect(chapterNameAt(doc, method - 1)).toBe("Cilj");
    expect(chapterAt(doc, method)).toEqual({ title: "2. Metoda", from: method, to: end });
    expect(chapterNameAt(doc, method)).toBe("Metoda");
    expect(chapterAt(doc, end)).toEqual({ title: "3. Zaključak", from: end, to: doc.content.size });
    editor.destroy();
  });

  it("puts the chapter after the kind in the card head, muted and without a dot (STUD-4)", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(CommentsPanel, { workId: "w", role: "student", port: fakeCommentsPort(), selection: () => null, docSize: () => 100, onJump: () => {}, chapterOf: () => "Uvod" }));
    });
    const head = host.querySelector("li[data-cid='c1'] [data-card-chapter]");
    expect(head?.textContent).toBe("Uvod");
    expect(head?.textContent).not.toMatch(/[·•]/);
    expect(host.querySelectorAll("[data-card-chapter]").length).toBeGreaterThan(0);
  });
});
