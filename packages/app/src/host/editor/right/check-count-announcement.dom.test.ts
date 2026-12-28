// @vitest-environment jsdom
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { CheckCountAnnouncement } from "./CheckCountAnnouncement";
import { uputeHr } from "./upute-model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const schema = new Schema({ nodes: { doc: { content: "text*" }, text: {} } });
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => {
  act(() => { for (const root of roots.splice(0)) root.unmount(); });
  document.body.replaceChildren();
});

function mount() {
  const holder = document.createElement("div");
  holder.hidden = true;
  document.body.append(holder);
  const root = createRoot(holder);
  roots.push(root);
  const editor = { isFocused: true, isDestroyed: false, state: EditorState.create({ schema }) };
  const show = (count: number | null, doc = editor.state.doc, key = "a",
    summary = count === null ? null : { places: 0, warnings: count }) =>
    act(() => { root.render(createElement(CheckCountAnnouncement, { key, summary, editor, doc })); });
  return { show, editor };
}

it("keeps a quiet region outside the hidden card and announces only changed counts", () => {
  const { show } = mount();
  show(null);
  const region = document.querySelector<HTMLElement>('[role="status"][data-check-count]')!;
  expect(region.closest("[hidden]")).toBeNull();
  show(3);
  expect(region.textContent).toBe("");
  show(2);
  expect(region.textContent).toBe(uputeHr.findings(2));
  const child = region.firstChild;
  show(2);
  expect(region.firstChild).toBe(child);
  show(0);
  expect(region.textContent).toBe(uputeHr.findings(0));
  show(null);
  expect(region.textContent).toBe("");
});

it("does not announce stale documents, a different work or changes while focus is elsewhere", () => {
  const { editor, show } = mount();
  show(1);
  const old = editor.state.doc;
  editor.state = editor.state.apply(editor.state.tr.insertText("Ogledni tekst", 0));
  const late = { places: 1, warnings: 1 };
  show(2, old, "a", late);
  const said = () => document.querySelector("[data-check-count]")!.textContent;
  expect(said()).toBe("");
  show(2, editor.state.doc, "a", late);
  expect(said()).toBe("");
  show(2);
  expect(said()).toBe(uputeHr.findings(2));
  editor.isFocused = false;
  show(3);
  expect(said()).toBe("");
  editor.isFocused = true;
  show(4, editor.state.doc, "other");
  expect(said()).toBe("");
  expect(document.querySelectorAll("[data-check-count]")).toHaveLength(1);
});
