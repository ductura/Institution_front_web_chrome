// @vitest-environment jsdom
// IDE-F3-WEB-RUBRIKA-SAMOPROVJERA: the self-check mounted in jsdom with a test double for the client and the
// chapter under the cursor. Invented texts only.
import { Editor, Node } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { selfCheckHr as t } from "./messages.hr";

const api = vi.hoisted(() => vi.fn());
const chapter = vi.hoisted(() => ({ current: { title: "1. Uvod", from: 0, to: 10 } as { title: string; from: number; to: number } | null }));
vi.mock("@/client/api", async (importOriginal) => ({ ...await importOriginal<typeof import("@/client/api")>(), createApi: () => api }));
vi.mock("../../editor/comments/chapter-scope", () => ({ useChapterScope: () => chapter.current }));
const { RubricSelfCheck } = await import("./SelfCheck");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const A = "11111111-1111-4111-8111-111111111111";
const LEVELS = [{ label: "Slabo", descriptor: "" }];
const BODY = { version: 3, criteria: [{ id: "a", title: "Teza", levels: LEVELS }, { id: "b", title: "Izvori", levels: LEVELS }] };

let host: HTMLElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); api.mockReset(); localStorage.clear(); chapter.current = { title: "1. Uvod", from: 0, to: 10 }; });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const mount = async () => { await act(async () => { root.render(h(RubricSelfCheck, { editor: null, scope: "s", assignmentId: A })); }); };
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === label)!;

describe("RubricSelfCheck", () => {
  it("marks a criterion for the part under the cursor, keeps it in this browser only and sums it up", async () => {
    api.mockResolvedValue({ ok: true, status: 200, body: BODY });
    await mount();
    expect(host.textContent).toContain(t.part("Uvod"));
    const met = button(t.markOf(t.marks.ispunjeno, "Teza"));
    await act(async () => { met.click(); });
    expect(met.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector("[data-status=ispunjeno]")?.textContent).toContain("Teza");
    expect(host.querySelector("[data-status=neoznaceno]")?.textContent).toContain("Izvori");
    expect(JSON.parse(localStorage.getItem(`ductura.rubric-self.v1:s:${A}:3`)!)).toEqual({ Uvod: { a: "ispunjeno" } });
    expect(api).toHaveBeenCalledTimes(1);
    expect(api.mock.calls[0]![0]).toBe("student.assignment-rubric.get");
  });

  it("OC-36: takes a doubt as the third mark, one mark at a time, and sends it nowhere", async () => {
    api.mockResolvedValue({ ok: true, status: 200, body: BODY });
    await mount();
    const doubt = button(t.markOf(t.marks.nesigurno, "Teza"));
    await act(async () => { button(t.markOf(t.marks.radim, "Teza")).click(); });
    await act(async () => { doubt.click(); });
    expect(doubt.getAttribute("aria-pressed")).toBe("true");
    expect(button(t.markOf(t.marks.radim, "Teza")).getAttribute("aria-pressed")).toBe("false");
    expect(host.querySelector("[data-status=nesigurno]")?.textContent).toContain(t.status.nesigurno);
    expect(JSON.parse(localStorage.getItem(`ductura.rubric-self.v1:s:${A}:3`)!)).toEqual({ Uvod: { a: "nesigurno" } });
    expect(api).toHaveBeenCalledTimes(1);
    await act(async () => { doubt.click(); });
    expect(localStorage.getItem(`ductura.rubric-self.v1:s:${A}:3`)).toBeNull();
  });

  it("shows another part's marks apart, and names the text before the first chapter", async () => {
    localStorage.setItem(`ductura.rubric-self.v1:s:${A}:3`, JSON.stringify({ Uvod: { a: "radim" } }));
    chapter.current = null;
    api.mockResolvedValue({ ok: true, status: 200, body: BODY });
    await mount();
    expect(host.textContent).toContain(t.part(t.wholeWork));
    expect(button(t.markOf(t.marks.radim, "Teza")).getAttribute("aria-pressed")).toBe("false");
    expect(host.querySelector("[data-status=radim]")?.textContent).toContain("Uvod");
  });

  it("names the built-in criteria of version 0 in words, never by the server's message key", async () => {
    api.mockResolvedValue({ ok: true, status: 200, body: { version: 0, criteria: [{ id: "topic", title: "workingCriteria.topic", levels: LEVELS }] } });
    await mount();
    expect(host.querySelectorAll("li")).toHaveLength(2);
    expect(host.textContent).not.toContain("workingCriteria");
    expect(host.querySelector("[role=group]")?.getAttribute("aria-label")).toMatch(/\S/);
  });

  it("shows nothing without a rubric, or when the read does not answer", async () => {
    for (const answer of [{ ok: true, status: 200, body: { version: 1, criteria: [] } }, { ok: false, status: 503, code: "unavailable" }, { ok: false, status: 404, code: "not_found" }]) {
      api.mockResolvedValueOnce(answer);
      await mount();
      expect(host.querySelector("[data-rubric-self-check]")).toBeNull();
      act(() => root.unmount());
      root = createRoot(host);
    }
  });

  it("OC-34: links a criterion to the paragraph under the cursor, jumps to it and says when it is gone", async () => {
    api.mockResolvedValue({ ok: true, status: 200, body: BODY });
    const nodes = [
      Node.create({ name: "doc", topNode: true, content: "paragraph+" }),
      Node.create({ name: "paragraph", content: "text*", addAttributes: () => ({ nodeId: { default: null } }),
        parseHTML: () => [{ tag: "p" }], renderHTML: () => ["p", 0] }),
      Node.create({ name: "text" }),
    ];
    const editor = new Editor({ extensions: nodes, content: { type: "doc", content: [
      { type: "paragraph", attrs: { nodeId: "p1" }, content: [{ type: "text", text: "Prvi ogledni odlomak." }] },
      { type: "paragraph", attrs: { nodeId: "p2" }, content: [{ type: "text", text: "Drugi ogledni odlomak o vrtovima." }] },
      { type: "paragraph", attrs: { nodeId: "p3" } },
    ] } });
    await act(async () => { root.render(h(RubricSelfCheck, { editor, scope: "s", assignmentId: A })); });
    const second = editor.state.doc.child(0).nodeSize + 1;
    // An empty paragraph is no passage.
    act(() => { editor.commands.setTextSelection(editor.state.doc.content.size - 1); });
    await act(async () => { button(t.linkOf("Teza")).click(); });
    expect(host.textContent).toContain(t.noPassage);
    act(() => { editor.commands.setTextSelection(second); });
    await act(async () => { button(t.linkOf("Teza")).click(); });
    expect(host.textContent).not.toContain(t.noPassage);
    expect(JSON.parse(localStorage.getItem(`ductura.rubric-link.v1:s:${A}:3`)!)).toEqual({ a: "p2" });
    act(() => { editor.commands.setTextSelection(1); });
    await act(async () => { button(t.jumpOf("Drugi ogledni odlomak o vrtovima.", "Teza")).click(); });
    expect(editor.state.selection.from).toBe(second);
    await act(async () => {
      editor.commands.deleteRange({ from: second - 1, to: second - 1 + editor.state.doc.child(1).nodeSize });
      await new Promise((r) => setTimeout(r, 400));
    });
    expect(host.textContent).toContain(t.gone);
    await act(async () => { button(t.unlinkOf("Teza")).click(); });
    expect(localStorage.getItem(`ductura.rubric-link.v1:s:${A}:3`)).toBeNull();
    expect(api).toHaveBeenCalledTimes(1);
    editor.destroy();
  });
});
