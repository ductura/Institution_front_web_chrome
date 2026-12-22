// @vitest-environment jsdom
// ED-OGL-22: the "Mjesto" select of a new comment sends it to the selected text or to the whole work.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { askComment, takeAskedComment } from "./ask-comment";
import { CommentsPanel } from "./CommentsPanel";
import { fakeCommentsPort } from "./fake-port";
import { commentsHr as t } from "./messages.hr";
import type { CommentsPort } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; takeAskedComment(); });

async function open(general: boolean) {
  const fake = fakeCommentsPort([]);
  const create = vi.fn(fake.create);
  const createGeneral = vi.fn<NonNullable<CommentsPort["createGeneral"]>>(async () => ({ kind: "rejected" }));
  const port: CommentsPort = { ...fake, create, ...(general ? { createGeneral } : {}) };
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(h(CommentsPanel, { workId: "rad-demo", role: "student", port, docSize: () => 200, onJump: () => {},
      selection: () => ({ from: 1, to: 5, quote: "Uvod", at: Date.now(), sameParagraph: true }) }));
  });
  await act(async () => { askComment("Pitanje uz naslov."); });
  return { create, createGeneral };
}
const dialog = () => host!.querySelector("dialog[open]")!;
const publish = () => act(async () => { [...dialog().querySelectorAll("button")].find((b) => b.textContent === t.publish)!.click(); });
const pick = (value: string) => act(async () => {
  const select = dialog().querySelector("select")!;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
});

it("starts on the selected text and publishes there", async () => {
  const { create, createGeneral } = await open(true);
  expect([...dialog().querySelectorAll("option")].map((o) => o.textContent)).toEqual([t.whereSelection, t.whereWork]);
  expect(dialog().querySelector("blockquote")?.textContent).toContain("Uvod");
  await publish();
  expect(create.mock.calls[0]?.[1]).toMatchObject({ text: "Pitanje uz naslov.", place: { from: 1, to: 5 } });
  expect(createGeneral).not.toHaveBeenCalled();
});

it("sends the same text to the whole work, and gives the selection back when it is chosen again", async () => {
  const { create, createGeneral } = await open(true);
  await pick("general");
  expect(dialog().querySelector("blockquote")).toBeNull();
  await pick("selection");
  expect(dialog().querySelector("blockquote")?.textContent).toContain("Uvod");
  await pick("general");
  await publish();
  expect(createGeneral).toHaveBeenCalledWith("rad-demo", "Pitanje uz naslov.");
  expect(create).not.toHaveBeenCalled();
});

it("has no select when a comment on the whole work is not possible", async () => {
  await open(false);
  expect(dialog().querySelector("select")).toBeNull();
  expect(dialog().textContent).toContain(t.newQuote);
});
