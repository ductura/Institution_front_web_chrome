// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi, beforeAll } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { requestOglView } from "../../../../../../src/components/editor/commands/ogl-view-request";
import { readRubric, type RubricRead } from "../../student/rubric/read";
import { OglViewsHost } from "../ogl-naredbe-b/OglViewsHost";
import { AssistantGuidance } from "./AssistantGuidance";
import { committeeHr as t } from "./committee.messages.hr";
import { preloadLazyParts } from "../../lazy-part";

beforeAll(preloadLazyParts);

const local = vi.hoisted(() => ({ editor: null as Editor | null, signedOut: false }));
vi.mock("@/components/editor/LocalDocument", () => ({
  useLocalEditorIfAny: () => local.editor,
  useLocalSignedOutIfAny: () => local.signedOut,
}));
vi.mock("../../student/rubric/read", () => ({ readRubric: vi.fn() }));
vi.mock("../assistant-rules/assistant-rules", async (actual) => ({
  ...(await actual<typeof import("../assistant-rules/assistant-rules")>()),
  useAssignmentNotice: () => null,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
let root: Root;
const read = vi.mocked(readRubric);
const ready = (title: string, version = 1): RubricRead => ({ kind: "ok", version, criteria: [{ id: "topic", title, levels: [] }] });
beforeEach(() => {
  local.signedOut = false;
  local.editor = new Editor({ extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: { type: "doc", content: [{ type: "paragraph" }] } });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(() => {
  act(() => root.unmount());
  local.editor?.destroy();
  document.body.replaceChildren();
  read.mockReset();
});

const show = (workId: string) => act(async () => { root.render(h(OglViewsHost, { workId })); });
const choose = (name: string) => act(async () => {
  const button = [...document.querySelectorAll("dialog button")].find(el => el.textContent === name);
  (button as HTMLButtonElement).click();
});

it("loads only for the reviewer, retries a failed read and translates built-in titles", async () => {
  read.mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValueOnce(ready("message.key", 0));
  act(() => root.render(h(AssistantGuidance, { editor: local.editor, assignmentId: "a" })));
  act(() => document.querySelector<HTMLElement>("[data-entry=defense]")!.click());
  await choose(t.members.topic.name);
  expect(read).not.toHaveBeenCalled();
  await choose(t.members.reviewer.name);
  expect(document.body.textContent).toContain(t.criteriaUnavailable);
  await choose(t.retry);
  expect(read.mock.calls.map(call => call[1])).toEqual(["a", "a"]);
  expect(document.body.textContent).toContain("Tema, cilj i istraživačko pitanje");
  expect(document.body.textContent).not.toContain("message.key");
});

it("drops a late reply from the previous assignment and removes loaded criteria on sign-out", async () => {
  let reply!: (result: RubricRead) => void;
  read.mockReturnValueOnce(new Promise(resolve => { reply = resolve; })).mockResolvedValueOnce(ready("Drugi zadatak"));
  await show("one");
  act(() => { requestOglView("defense"); });
  await choose(t.members.reviewer.name);
  expect(document.body.textContent).toContain(t.criteriaLoading);
  await show("two");
  await act(async () => { reply(ready("Prvi zadatak")); });
  expect(read.mock.calls.map(call => call[1])).toEqual(["one", "two"]);
  expect(document.body.textContent).not.toContain("Prvi zadatak");
  expect(document.body.textContent).toContain("Drugi zadatak");
  local.signedOut = true;
  await show("two");
  expect(document.querySelector("dialog")).toBeNull();
  expect(document.body.textContent).not.toContain("Drugi zadatak");
});

it.each([
  ["empty", t.criteriaEmpty], ["notFound", t.criteriaUnavailable], ["signedOut", t.signedOut],
] as const)("distinguishes the %s response from published criteria", async (kind, message) => {
  read.mockResolvedValue({ kind });
  await show("one");
  act(() => { requestOglView("defense"); });
  await choose(t.members.reviewer.name);
  expect(document.body.textContent).toContain(message);
  expect(document.querySelector("[data-testid=committee-criteria]")).toBeNull();
});

it("opens the chapter behind a question without requesting criteria", async () => {
  local.editor!.commands.setContent({ type: "doc", content: [
    { type: "paragraph" },
    { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Metodologija" }] },
  ] });
  await show("one");
  act(() => { requestOglView("defense"); });
  await choose(t.members.method.name);
  act(() => document.querySelector<HTMLButtonElement>("dialog [data-entry^='go:']")!.click());
  expect(local.editor!.state.selection.$from.parent.textContent).toBe("Metodologija");
  expect(document.querySelector("dialog")).toBeNull();
  expect(read).not.toHaveBeenCalled();
});
