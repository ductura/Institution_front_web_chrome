// @vitest-environment jsdom
// PIL-K-KOMENTARI-EDITOR: the student's Comments card over the real port (no editor mounted): the
// threads come from the route, a reply is shown once the server lists it, a submitted work is
// read only. Invented texts only.
import { Editor } from "@tiptap/core";
import { act, Fragment, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { REVIEW_REFRESH_MS } from "@/components/review-updates";
import { newNodeId, type CanonicalDocumentV4, type NodeId } from "@/domain/document";
import { createEditorExtensionsV4, replaceWithStoredDocumentV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { TEXT_READ_DELAY_MS } from "../../../../../../src/components/editor/use-editor-read.ts";

import { CommentCardHost } from "./CommentCard";
import { studentFeed } from "./student-feed";
import { CommentsHost } from "./CommentsHost";
import { commentsHr as t } from "./messages.hr";
import { openMore, pickMore } from "./more-window.test-utils";
import { ANCHOR, ORIGIN, fakeRoute } from "./fake-route.test";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

const fixture = vi.hoisted(() => ({ editor: null as Editor | null }));
vi.mock("@/components/editor/LocalDocument", () => ({
  useLocalEditor: () => fixture.editor, useLocalSignedOut: () => false,
  useLocalIsolatedEditIfAny: () => null,
}));

describe("CommentsHost (student)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  const mount = async (submitted: boolean, prompt?: string) => {
    const route = fakeRoute({ prompt });
    // The card calls the client with the page's own origin and transport.
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/student/radni-prostor/x` });
    vi.stubGlobal("fetch", route.fetchImpl);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(CommentsHost, { editor: null, documentId: "doc-demo-1", session: null, submitted })); });
    return { host, route };
  };
  const button = (host: HTMLElement, label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement | undefined;

  it("shows the threads and sends a reply through the port", async () => {
    const { host, route } = await mount(false);
    expect(host.textContent).toContain("Tvrdnja traži izvor.");
    expect(host.textContent).toContain("Dodat ću izvor.");
    expect(host.textContent).toContain("Jasan uvod.");
    await act(async () => { button(host, t.reply)!.click(); });
    const area = host.querySelector("textarea") as HTMLTextAreaElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "Izvor je dodan.");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { button(host, t.send)!.click(); });
    expect(route.calls.map((c) => c.action)).toEqual(["list", "reply", "list"]);
    expect(route.calls[1]!.body).toMatchObject({ body: "Izvor je dodan." });
    expect(host.textContent).toContain("Izvor je dodan.");
    expect(host.textContent).toContain(t.saved);
  });

  it.each(["send", "session", "document", "signOut", "submit"])("keeps the draft on panel remount, clears it on %s", async (action) => {
    const { host, route } = await mount(false);
    const feed = studentFeed();
    const props = { feed, editor: null, documentId: "doc-demo-1", session: null, submitted: false };
    const show = async () => { await act(async () => { root?.render(h(CommentsHost, props)); }); };
    const close = async () => { await act(async () => { root?.render(null); }); };
    const open = async () => { await act(async () => { button(host, t.reply)!.click(); }); };
    const field = () => host.querySelector<HTMLTextAreaElement>("[data-reply-editor] textarea")!;
    await show();
    await open();
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(), "Moje obrazloženje.");
      field().dispatchEvent(new Event("input", { bubbles: true }));
    });
    await close();
    expect(feed.snapshot()).toBeNull();
    await show();
    expect(host.querySelector("[data-reply-draft]")?.textContent).toBe(t.unsentReply);
    expect(field()).toBeNull();
    await open();
    expect(field().value).toBe("Moje obrazloženje.");
    expect(route.calls.filter(c => c.action === "reply")).toHaveLength(0);
    await act(async () => {
      if (action === "send") button(host, t.send)!.click();
      else root?.render(h(CommentsHost, { ...props,
        documentId: action === "document" ? "doc-demo-2" : props.documentId,
        session: action === "session" ? { tag: "other", at: 1 } : null,
        signedOut: action === "signOut", submitted: action === "submit" }));
    });
    await close();
    await show();
    expect(host.querySelector("[data-reply-draft]")).toBeNull();
    await open();
    expect(field().value).toBe("");
    expect(route.calls.filter(c => c.action === "reply")).toHaveLength(action === "send" ? 1 : 0);
  });

  const tick = async (ms = REVIEW_REFRESH_MS) => {
    await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  };

  it("shares one live list with the marks, including writes, and polls independently for a different session", async () => {
    vi.useFakeTimers();
    const route = fakeRoute();
    vi.stubGlobal("location", { origin: ORIGIN, href: ORIGIN + "/" });
    vi.stubGlobal("fetch", route.fetchImpl);
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const element = document.body.appendChild(document.createElement("div"));
    const editor = new Editor({
      element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
      content: { type: "doc", content: [{ type: "paragraph" }] },
    });
    fixture.editor = editor;
    const feed = studentFeed();
    const props = { documentId: "doc-demo-1", session: null, feed };
    const render = (session: { tag: string; at: number } | null) => act(async () => {
      root?.render(h(Fragment, null,
        h(CommentCardHost, { ...props, session }),
        h(CommentsHost, { ...props, editor, submitted: false })));
    });
    const lists = () => route.calls.filter((call) => call.action === "list").length;
    try {
      expect(replaceWithStoredDocumentV4(editor.view, { schemaVersion: 4, sources: [], nodes: [{
        type: "paragraph", id: newNodeId(() => ANCHOR.nodeId),
        children: [{ type: "text", text: ANCHOR.prefix + ANCHOR.quote + ANCHOR.suffix, marks: [] }],
      }] })).toEqual({ ok: true });
      await render(null);
      expect(lists()).toBe(1);
      expect(element.querySelector(".comment-mark")?.textContent).toBe(ANCHOR.quote);
      await tick(3 * REVIEW_REFRESH_MS);
      expect(lists()).toBe(4);
      await act(async () => { window.dispatchEvent(new Event("online")); });
      expect(lists()).toBe(5);
      await act(async () => { host.querySelector<HTMLButtonElement>('[data-act="resolve"]')!.click(); });
      expect(lists()).toBe(6);
      expect(element.querySelector(".comment-mark")).toBeNull();
      await render({ tag: "other", at: 1 });
      expect(lists()).toBe(7);
      await act(async () => { root?.unmount(); });
      root = undefined;
      await tick(20_000);
      expect(lists()).toBe(7);
    } finally {
      act(() => root?.unmount());
      root = undefined;
      fixture.editor = null;
      editor.destroy();
    }
  });

  it("receives a teacher comment without losing the student's active reply, then sends it to the original thread", async () => {
    vi.useFakeTimers();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const { host, route } = await mount(false);
    await act(async () => { button(host, t.reply)!.click(); });
    const area = host.querySelector("textarea")!;
    const original = area.closest("[data-cid]")!.getAttribute("data-cid");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "Odgovor na prvi komentar.");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    hidden.mockReturnValue(true);
    await route.fetchImpl(ORIGIN + "/comments/create", { method: "POST", body: JSON.stringify({ body: "Dodatno pitanje mentora." }) });
    await tick(2 * REVIEW_REFRESH_MS);
    expect(route.calls.map((c) => c.action)).toEqual(["list", "create"]);
    hidden.mockReturnValue(false);
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(host.textContent).toContain("Dodatno pitanje mentora.");
    expect(host.querySelector("textarea")).toBe(area);
    expect(area.value).toBe("Odgovor na prvi komentar.");
    await act(async () => { button(host, t.send)!.click(); });
    expect(route.calls.filter((c) => c.action === "reply")).toMatchObject([{ body: { threadId: original, body: area.value } }]);
    expect(host.textContent).toContain("Odgovor na prvi komentar.");
  });

  it("ignores an older pending list after the server confirms the reply", async () => {
    vi.useFakeTimers();
    const { host, route } = await mount(false);
    let release!: () => void;
    const gate = new Promise<void>((done) => { release = done; });
    const delayed: typeof fetch = async (url, init) => {
      const result = await route.fetchImpl(url, init);
      await gate;
      return result;
    };
    vi.stubGlobal("fetch", delayed);
    await tick();
    expect(route.calls.map((c) => c.action)).toEqual(["list", "list"]);
    vi.stubGlobal("fetch", route.fetchImpl);
    await act(async () => { button(host, t.reply)!.click(); });
    const area = host.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "Izvor je provjeren.");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { button(host, t.send)!.click(); });
    expect(host.textContent).toContain("Izvor je provjeren.");
    await act(async () => { release(); });
    expect(host.textContent).toContain("Izvor je provjeren.");
  });

  it.each([401, 403])("retains threads on a temporary failure, then removes them and stops polling after %s", async (status) => {
    vi.useFakeTimers();
    const { host } = await mount(false);
    const transport = vi.fn(async () => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", transport);
    await tick();
    expect(host.textContent).toContain(t.stale);
    expect(host.textContent).toContain("Tvrdnja traži izvor.");
    transport.mockResolvedValueOnce(new Response(null, { status }));
    await tick();
    expect(transport).toHaveBeenCalledTimes(1);
    await tick();
    expect(host.textContent).not.toContain("Tvrdnja traži izvor.");
    expect(host.textContent).toContain(status === 401 ? t.signedOut : t.unavailable);
    await tick(4 * REVIEW_REFRESH_MS);
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it("repositions an early comment by node ID across chapters and withholds an uncertain jump", async () => {
    const { host, route } = await mount(false);
    const thread = () => [...host.querySelectorAll("li[data-cid]")].find((item) => item.textContent?.includes("Tvrdnja traži izvor."));
    const id = thread()?.getAttribute("data-cid");
    expect(id).toBeTruthy();
    expect(thread()?.textContent).toContain(t.textGone);
    expect(button(host, t.show)).toBeUndefined();

    const editorElement = document.createElement("div");
    document.body.append(editorElement);
    const editor = new Editor({
      element: editorElement, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
      content: { type: "doc", content: [{ type: "paragraph" }] },
      editorProps: { handleScrollToSelection: () => true },
    });
    const newId = (suffix: string) => newNodeId(() => "11111111-0000-4000-8000-00000000000" + suffix);
    const nodeId = newNodeId(() => ANCHOR.nodeId);
    const textOf = (text: string) => [{ type: "text" as const, text, marks: [] }];
    const title = (id: NodeId, text: string) => ({ type: "heading" as const, id, level: 2 as const, children: textOf(text) });
    const paragraph = (id: NodeId, text: string) => ({ type: "paragraph" as const, id, children: textOf(text) });
    const intro = title(newId("1"), "Uvod");
    const methods = title(newId("2"), "Metoda");
    const passage = ANCHOR.prefix + ANCHOR.quote + ANCHOR.suffix;
    const anchored = paragraph(nodeId, passage);
    const duplicate = paragraph(newId("3"), passage);
    const show = async (nodes: CanonicalDocumentV4["nodes"], cursor: NodeId) => {
      await act(async () => {
        expect(replaceWithStoredDocumentV4(editor.view, { schemaVersion: 4, sources: [], nodes })).toEqual({ ok: true });
        editor.state.doc.forEach((node, offset) => {
          if (node.attrs.nodeId === cursor) editor.commands.setTextSelection(offset + 1);
        });
      });
      // Changes of the text this close together are read once the pause after them passes (use-editor-read).
      await act(async () => { await new Promise((done) => setTimeout(done, TEXT_READ_DELAY_MS + 20)); });
    };
    const press = async (label: string) => {
      const action = button(host, label);
      expect(action).toBeDefined();
      await act(async () => { action!.click(); });
    };

    try {
      await act(async () => { root?.render(h(CommentsHost, { editor, replayHref: "/student/radni-prostor/x/reprodukcija", documentId: "doc-demo-1", session: null, submitted: false })); });
      await show([intro, anchored, methods, duplicate], intro.id);
      await pickMore(t.scope, "chapter");
      expect(thread()?.getAttribute("data-cid")).toBe(id);
      expect(thread()?.textContent).not.toContain(t.textGone);

      expect(thread()?.querySelector("a[data-comment-replay]")?.getAttribute("href"))
        .toBe("/student/radni-prostor/x/reprodukcija?odlomak=" + nodeId + "&nit=" + id);
      await show([intro, duplicate, methods, anchored], intro.id);      expect(thread()).toBeUndefined();
      await act(async () => { editor.commands.setTextSelection(editor.state.doc.content.size - 2); });
      await openMore();
      expect(host.querySelector("dialog [data-more-where]")?.textContent).toBe("2. Metoda");
      expect(thread()?.getAttribute("data-cid")).toBe(id);
      await press(t.show);
      const { from, to, $from } = editor.state.selection;
      expect($from.parent.attrs.nodeId).toBe(nodeId);
      expect(editor.state.doc.textBetween(from, to)).toBe(ANCHOR.quote);

      await pickMore(t.scope, "work");
      await show([intro, duplicate, methods, paragraph(nodeId, passage + " " + passage)], methods.id);
      expect(thread()?.textContent).toContain(t.textGone);
      expect(button(host, t.show)).toBeUndefined();
      expect(thread()?.querySelector("a[data-comment-replay]")).toBeNull();
      await show([intro, duplicate, methods], methods.id);
      expect(thread()?.getAttribute("data-cid")).toBe(id);
      expect(thread()?.textContent).toContain(t.textGone);
      expect(button(host, t.show)).toBeUndefined();
      expect(route.calls.map(({ action }) => action)).toEqual(["list"]);
    } finally {
      act(() => root?.unmount());
      root = undefined;
      editor.destroy();
    }
  });

  it("adds a student example from a different paragraph and rechecks the quote before sending", async () => {
    const { host, route } = await mount(false, "Smjernice za doradu\nPrimijeni na drugom mjestu.");
    const editor = new Editor({
      element: document.body.appendChild(document.createElement("div")),
      enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
      content: { type: "doc", content: [{ type: "paragraph" }] },
    });
    const text = ANCHOR.prefix + ANCHOR.quote + ANCHOR.suffix;
    const nodes = [text, "Drugi primjer."].map((value, i) => ({
      type: "paragraph" as const, id: newNodeId(() => i ? "11111111-0000-4000-8000-000000000001" : ANCHOR.nodeId),
      children: [{ type: "text" as const, text: value, marks: [] }],
    }));
    const press = async (label: string) => { await act(async () => { button(host, label)!.click(); }); };
    const select = async (from: number, to: number) => {
      await act(async () => { editor.commands.setTextSelection({ from, to }); });
    };
    const choose = "Dodaj označeni primjer iz rada";
    try {
      expect(replaceWithStoredDocumentV4(editor.view, { schemaVersion: 4, sources: [], nodes })).toEqual({ ok: true });
      await act(async () => { root?.render(h(CommentsHost, { editor, documentId: "doc-demo-1", session: null, submitted: false })); });
      await press(t.reply);
      await select(1, 5);
      await press(choose);
      expect(host.textContent).toContain("Označi primjer u drugom odlomku rada.");
      const start = editor.state.doc.firstChild!.nodeSize + 1;
      await select(start, start + 5);
      await press(choose);
      expect(host.textContent).toContain("Primjer iz odlomka 2");
      await press(t.send);
      const area = host.querySelector("textarea")!;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "Prikazao sam razliku.");
        area.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => { editor.commands.insertContentAt({ from: start, to: start + 5 }, "Treći"); });
      await press(t.send);
      expect(host.textContent).toContain("Odlomak se promijenio.");
      expect(route.calls.some(c => c.action === "reply")).toBe(false);
      await select(start, start + 5);
      await press(choose);
      await press(t.send);
      expect(route.calls.filter(c => c.action === "reply")).toMatchObject([{
        body: { body: "Dokaz iz rada, odlomak 2, znak 1\n„Treći”\n\nObrazloženje\nPrikazao sam razliku." },
      }]);
    } finally {
      act(() => root?.unmount());
      root = undefined;
      editor.destroy();
    }
  });

  it("a submitted work is read only: no reply, no new comment, nothing sent", async () => {
    const { host, route } = await mount(true);
    expect(host.textContent).toContain("Tvrdnja traži izvor.");
    expect(host.textContent).toContain(t.submittedNote);
    for (const label of [t.reply, t.newTitle, t.resolve, t.reopen]) expect(button(host, label)).toBeUndefined();
    expect(host.querySelector("textarea")).toBeNull();
    expect(route.calls.map((c) => c.action)).toEqual(["list"]);
  });

  it("the student never sees the operations without a student route", async () => {
    const { host } = await mount(false);
    for (const label of [t.sendBack, t.confirm, t.alsoAdd, t.templatesTitle]) expect(button(host, label)).toBeUndefined();
  });
});
