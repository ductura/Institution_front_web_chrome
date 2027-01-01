// @vitest-environment jsdom
// ED-NOV-16: the teacher's choice of allowed source types, over a stand-in for the client. Invented data.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { HostContext } from "../../context";
import SourceRuleSetting from "./SourceRuleSetting";
import { teacherSourceRuleHr as t } from "./source-rule.hr";

const client = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn() }));
vi.mock("../../../../../../src/client/assignment-source-rule", () => ({ readAssignmentSourceRule: client.read, saveAssignmentSourceRule: client.save }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ready = (allowedTypes: string[], note: string | null = null) => ({ kind: "ready", value: { allowedTypes, note, setAt: null } });
let host: HTMLDivElement;
let root: Root;
beforeEach(() => { vi.resetAllMocks(); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const show = () => act(async () => { root.render(h(HostContext, { value: { base: "/aplikacija", page: "", role: "teacher", institution: null } as never }, h(SourceRuleSetting, { assignmentId: "zadatak-1" }))); });
const save = () => [...host.querySelectorAll("button")].find((one) => one.textContent === t.save)!;
const box = (label: string) => [...host.querySelectorAll("label")].find((one) => one.textContent === label)!.querySelector("input")!;
const click = (one: Element) => act(async () => { (one as HTMLElement).click(); });

it("offers only the types a student can write and saves the choice, keeping a type it does not offer", async () => {
  client.read.mockResolvedValue(ready(["patent"]));
  await show();
  expect([...host.querySelectorAll("label")].map((one) => one.textContent)).toEqual(["knjiga", "članak", "poglavlje", "mrežni izvor", t.note]);
  expect(save().disabled).toBe(true);
  await click(box("knjiga"));
  client.save.mockResolvedValueOnce(ready(["book", "patent"]));
  await click(save());
  expect(client.save).toHaveBeenCalledWith("zadatak-1", { allowedTypes: ["patent", "book"], note: null });
  expect(host.querySelector("[role=status]")!.textContent).toBe(t.saved);
  expect(save().disabled).toBe(true);
});

it("does not claim a save that failed or gave no answer", async () => {
  client.read.mockResolvedValue(ready([]));
  await show();
  await click(box("članak"));
  for (const kind of ["unavailable", "unconfirmed"] as const) {
    client.save.mockResolvedValueOnce({ kind });
    await click(save());
    expect(host.querySelector("[role=alert]")!.textContent).toBe(kind === "unavailable" ? t.failed : t.unconfirmed);
    expect(box("članak").checked).toBe(true);
  }
});

it("is not there for an assignment without the rule, and offers a retry after a failed read", async () => {
  client.read.mockResolvedValueOnce({ kind: "notFound" });
  await show();
  expect(host.innerHTML).toBe("");
  act(() => root.unmount());
  root = createRoot(host);
  client.read.mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValueOnce(ready([]));
  await show();
  expect(host.querySelector("[role=alert]")!.textContent).toBe(t.unavailable);
  await click([...host.querySelectorAll("button")].find((one) => one.textContent === t.retry)!);
  expect(box("knjiga").checked).toBe(false);
});
