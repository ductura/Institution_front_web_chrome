// @vitest-environment jsdom
// ED-POB-57: a comment on a whole block (here an image) is written with the block's place and leads
// back to it. The calls to the server are stand-ins; the texts and ids are invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CommentThread } from "@/client/comments";

import { teacherCommentsMessages as t } from "./messages.hr";
import { placedBlocks } from "./placed-blocks";
import TeacherCommentsPanel from "./TeacherCommentsPanel";

const create = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<"ok">>());
vi.mock("@/client/comments", async (original) => ({
  ...(await original<typeof import("@/client/comments")>()),
  createPlacedComment: create,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const work = { nodes: [
  { id: "p1", type: "paragraph", children: [{ type: "text", text: "Ogledni odlomak" }] },
  { id: "i1", type: "image", title: "Ogledna shema" },
  { id: "i2", type: "image" },
  { id: "f1", type: "formula", tex: "a+b" },
] } as never;

let root: Root | null = null;
let host: HTMLElement | null = null;
beforeEach(() => create.mockReset());
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

const render = async (threads: CommentThread[] = [], onShow = vi.fn()) => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
  await act(async () => root!.render(createElement(TeacherCommentsPanel, {
    documentId: "d1", outcome: { kind: "ok", threads },
    placed: threads.map((thread) => ({ thread, range: null, pending: false })),
    nodeOrder: [], places: placedBlocks(work), draft: null, revision: 3,
    current: () => true, onReload: () => undefined, onDraftDone: () => undefined, onShow,
  })));
  return onShow;
};

describe("a comment on a block (ED-POB-57)", () => {
  it("offers blocks the server can compare, numbered within their kind", () => {
    expect(placedBlocks(work)).toEqual([
      { nodeId: "i1", quote: "Ogledna shema", label: t.blockLabel(t.blockKind.image, 1, "Ogledna shema") },
      { nodeId: "f1", quote: "a+b", label: t.blockLabel(t.blockKind.formula, 1, undefined) },
    ]);
  });

  it("publishes the comment with the place of the chosen image", async () => {
    create.mockResolvedValue("ok");
    await render();
    await act(async () => { host!.querySelector<HTMLButtonElement>("[data-new-comment]")!.click(); });
    const form = document.querySelector("form")!;
    const where = form.querySelector("select option[value='block:i1']")!.parentElement as HTMLSelectElement;
    await act(async () => { where.value = "block:i1"; where.dispatchEvent(new Event("change", { bubbles: true })); });
    const text = form.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(text, "Povećajte sliku.");
      text.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { form.querySelector<HTMLButtonElement>("button[type=submit]")!.click(); });
    expect(create).toHaveBeenCalledOnce();
    expect(create.mock.calls[0]!.slice(0, 4)).toEqual(
      ["d1", "Povećajte sliku.", { type: "node", nodeId: "i1", quote: "Ogledna shema" }, 3]);
  });

  it("does not offer to publish when the chosen block changes while the form is open", async () => {
    await render();
    await act(async () => { host!.querySelector<HTMLButtonElement>("[data-new-comment]")!.click(); });
    const form = document.querySelector("form")!;
    const where = form.querySelector("select option[value='block:i1']")!.parentElement as HTMLSelectElement;
    await act(async () => { where.value = "block:i1"; where.dispatchEvent(new Event("change", { bubbles: true })); });
    const text = form.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(text, "Povećajte sliku.");
      text.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const submit = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
    expect(submit.disabled).toBe(false);
    await act(async () => root!.render(createElement(TeacherCommentsPanel, {
      documentId: "d1", outcome: { kind: "ok", threads: [] }, placed: [], nodeOrder: [], places: [],
      draft: null, revision: 3, current: () => true, onReload: () => undefined,
      onDraftDone: () => undefined, onShow: () => undefined,
    })));
    expect(submit.disabled).toBe(true);
    expect(document.querySelector("form [role=status]")?.textContent).toBe(t.missingSelection);
  });

  it("shows the block's quote on the thread and leads back to it", async () => {
    const onShow = await render([{ id: "t1", number: 1, state: "open", revision: 3, anchor: null,
      place: { type: "node", nodeId: "i1", quote: "Ogledna shema" },
      comments: [{ id: "c1", role: "teacher", isOwn: true, body: "Povećajte sliku.", createdWindow: "2026-11-20T10:05:00.000Z", deletedWindow: null }],
    } as unknown as CommentThread]);
    const back = [...host!.querySelectorAll("article button")].find((b) => b.textContent?.includes("Ogledna shema")) as HTMLButtonElement;
    await act(async () => { back.click(); });
    expect(onShow).toHaveBeenCalledWith({ nodeId: "i1", start: 0, end: 0 });
  });
});
