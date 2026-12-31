// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { forgetNotices } from "../assistant-rules/assistant-rules";
import { AssistantChat } from "./AssistantChat";
import { stuckQuestionsHr as t } from "./stuck-questions.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const read = vi.hoisted(() => vi.fn());
vi.mock("@/client/student-notice", () => ({ readStudentNotice: read }));

let host: HTMLDivElement;
let root: Root;
const available = (over: object = {}) => ({ kind: "available", view: {
  assignmentId: "one", aiPolicy: "partially_allowed", aiPurposes: ["proofreading"], ...over,
} });
const show = (assignmentId = "one", readOnly = false, scope = "student") => act(async () => {
  root.render(<AssistantChat assignmentId={assignmentId} scope={scope} readOnly={readOnly} />);
});
const entry = () => [...host.querySelectorAll("button")].find(b => b.textContent?.includes(t.title));
const click = (element: HTMLElement) => act(async () => element.click());

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  forgetNotices();
  read.mockReset();
  vi.unstubAllGlobals();
});

it.each([
  { kind: "signedOut" }, { kind: "unavailable" }, available({ assignmentId: "other" }),
  available({ aiPolicy: "unknown" }), available({ aiPolicy: "prohibited", aiSummaryOnly: true }),
  available({ aiPurposes: [] }), available({ aiPurposes: ["transcription"] }),
])("offers no exercise without an applicable permission (%#)", async result => {
  read.mockResolvedValue(result);
  await show();
  expect(entry()).toBeUndefined();
});

it("gives only the permitted questions locally and drops the open exercise on a change of scope or rights", async () => {
  read.mockResolvedValue(available());
  await show();
  await click(entry()!);
  expect(host.querySelectorAll("li")).toHaveLength(2);
  expect(host.querySelector("summary")?.textContent).toBe(t.topics.proofreading.label);
  expect(host.textContent).not.toContain(t.topics.translation.label);
  expect(host.querySelector("dialog :is(input,textarea,[contenteditable])")).toBeNull();
  await click(host.querySelector("dialog button")!);
  expect(host.querySelector("dialog")).toBeNull();
  await click(entry()!);
  await show("one", false, "second");
  expect(host.querySelector("dialog")).toBeNull();
  await click(entry()!);
  await show("one", true, "second");
  expect(entry()).toBeUndefined();
  expect(host.querySelector("dialog")).toBeNull();
  expect(read).toHaveBeenCalledExactlyOnceWith("one");
  expect(fetch).not.toHaveBeenCalled();
});

it("keeps summary-only separate and never carries choices into the next assignment", async () => {
  read.mockResolvedValueOnce(available({ aiPolicy: "encouraged", aiPurposes: ["translation", "formatting", "literature_search"] }))
    .mockResolvedValueOnce(available({ assignmentId: "two", aiSummaryOnly: true, aiPurposes: ["literature_search"] }));
  await show();
  await click(entry()!);
  expect([...host.querySelectorAll("summary")].map(s => s.textContent)).toEqual([
    t.topics.formatting.label, t.topics.literature_search.label, t.topics.translation.label,
  ]);
  expect(host.querySelectorAll("li")).toHaveLength(9);
  await show("two");
  expect(host.querySelector("dialog")).toBeNull();
  await click(entry()!);
  expect(host.querySelector("summary")?.textContent).toBe(t.topics.summary.label);
  expect(host.textContent).not.toContain(t.topics.literature_search.label);
  expect(fetch).not.toHaveBeenCalled();
});
