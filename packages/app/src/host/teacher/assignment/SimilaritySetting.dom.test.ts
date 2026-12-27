// @vitest-environment jsdom
// PODUDARNOST: the teacher's settings of the check on one assignment, over a stand-in for the client. Invented data.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { HostContext } from "../../context";
import { similarityMessages } from "../../shared/similarity/messages.hr";
import SimilaritySetting from "./SimilaritySetting";

const client = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn() }));
vi.mock("../../../../../../src/client/work-similarity", () => ({ readAssignmentSimilarity: client.read, saveAssignmentSimilarity: client.save }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = similarityMessages.teacher;
const usual = ["cited-without-quotes", "own-earlier", "uncited"];
const ready = (settings: object | null, enabled = true) => ({ kind: "ready", value: { enabled, settings } });
let host: HTMLDivElement;
let root: Root;
beforeEach(() => { vi.resetAllMocks(); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const show = () => act(async () => { root.render(h(HostContext, { value: { base: "/aplikacija", page: "", role: "teacher", institution: null } as never }, h(SimilaritySetting, { assignmentId: "zadatak-1" }))); });
const button = (label: string) => [...host.querySelectorAll("button")].find((one) => one.textContent === label)!;
const click = (one: Element) => act(async () => { (one as HTMLElement).click(); });
const student = () => host.querySelector("[data-similarity-student]")!.textContent;

it("is not there without the check or for an assignment of a mentor", async () => {
  for (const answer of [ready(null, false), { kind: "notFound" }]) {
    client.read.mockResolvedValueOnce(answer);
    await show();
    expect(host.innerHTML).toBe("");
    act(() => root.unmount());
    root = createRoot(host);
  }
});

it("says what the student will read, saves it once and returns to the usual settings", async () => {
  client.read.mockResolvedValue(ready(null));
  await show();
  expect(student()).toBe(t.usual);
  expect(button(t.save).disabled).toBe(true);
  await click(button("Samo dulje"));
  expect(student()).toContain("Najmanje 15 riječi u nizu. Bez izvora ispod 1 %.");
  client.save.mockResolvedValueOnce(ready({ categories: usual, minWords: 15, minSource: 1, without: null, setAt: "2026-11-01T09:00:00.000Z" }));
  await click(button(t.save));
  const [id, sent] = client.save.mock.calls[0]!;
  expect([id, { ...sent, categories: [...sent.categories].sort() }]).toEqual(["zadatak-1", { own: true, categories: usual, minWords: 15, minSource: 1, without: null }]);
  expect(host.querySelector("[role=status]")!.textContent).toBe(t.saved);
  expect(button(t.save).disabled).toBe(true);
  await click(button("Zadano"));
  client.save.mockResolvedValueOnce(ready(null));
  await click(button(t.save));
  expect(client.save.mock.calls[1]![1]).toMatchObject({ own: false });
  expect(student()).toBe(t.usual);
});

it("does not save a choice under which nothing would count, and keeps the choice after a failure", async () => {
  client.read.mockResolvedValue(ready(null));
  await show();
  for (const key of usual) await click(host.querySelector(`[data-setting=${key}]`)!);
  expect(student()).toBe(t.incomplete);
  expect(button(t.save).disabled).toBe(true);
  await click(host.querySelector("[data-setting=uncited]")!);
  for (const [kind, text] of [["unavailable", t.failed], ["unconfirmed", t.unconfirmed]] as const) {
    client.save.mockResolvedValueOnce({ kind });
    await click(button(t.save));
    expect(host.querySelector("[role=alert]")!.textContent).toBe(text);
    expect((host.querySelector("[data-setting=uncited]") as HTMLInputElement).checked).toBe(true);
    expect((host.querySelector("[data-setting=own-earlier]") as HTMLInputElement).checked).toBe(false);
  }
});
