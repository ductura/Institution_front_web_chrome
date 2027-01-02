// @vitest-environment jsdom
// OC-31: a template fills the form, stays editable and is never sent on its own. Every text is invented.
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { rubricFormHr as form, rubricTakeHr as take, rubricTemplateHr as t } from "./messages.hr";
import type { Call } from "./port";
import { RubricField } from "./RubricField";
import { addCriterion, MAX_CRITERIA, rubricIsValid, setTitle, toCriteria, type Rubric } from "./rubric-model";
import { rubricTemplatesHr } from "./rubric-templates.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let now: Rubric = [];
const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label)!;
const click = (label: string) => act(async () => { button(label).click(); });
const choose = (value: string) => act(async () => {
  const select = document.querySelector("select")!;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
});
const titles = () => [...document.querySelectorAll<HTMLInputElement>("fieldset input")].filter((i) => i.getAttribute("aria-label") === null).map((i) => i.value);

function Form({ start, client }: { start: Rubric; client: Call }) {
  const [value, setValue] = useState(start);
  now = value;
  return h(RubricField, { value, onChange: setValue, client });
}
async function show(start: Rubric, client = vi.fn() as unknown as Call) {
  await act(async () => { root.render(h(Form, { start, client })); });
  return client;
}
beforeEach(() => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

describe("rubric templates", () => {
  it("has the four kinds of work, each within the limits and ready to save", () => {
    expect(rubricTemplatesHr.map((one) => one.id)).toEqual(["seminar", "esej", "istrazivacki", "zavrsni"]);
    for (const { rubric } of rubricTemplatesHr) {
      expect(rubric.length).toBeGreaterThan(0);
      expect(rubric.length).toBeLessThanOrEqual(MAX_CRITERIA);
      expect(rubricIsValid(rubric)).toBe(true);
      expect(toCriteria(rubric)).toHaveLength(rubric.length);
      for (const c of rubric) expect(new Set(c.levels.map((l) => l.descriptor)).size, c.id).toBe(3);
    }
  });
  it("shares no criterion id between templates or with a hand-made criterion, so marks never move to another meaning", () => {
    const ids = rubricTemplatesHr.flatMap(({ rubric }) => rubric.map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.some((id) => /^k\d+$/u.test(id))).toBe(false);
  });
  it.each(rubricTemplatesHr.map((one) => [one.name, one] as const))("%s fills the form, can be edited and sends nothing", async (_name, template) => {
    const client = await show([]);
    await click(t.action);
    expect(button(t.take).disabled).toBe(true);
    await choose(template.id);
    expect(now).toEqual([]);
    await click(t.take);
    expect(titles()).toEqual(template.rubric.map((c) => c.title));
    expect(document.body.textContent).toContain(t.taken(template.name));
    await click(form.remove(1));
    await click(form.add);
    expect(now.map((c) => c.title)).toEqual([...template.rubric.slice(1).map((c) => c.title), ""]);
    expect(new Set(now.map((c) => c.id)).size).toBe(now.length);
    expect(client).not.toHaveBeenCalled();
  });
  it("says that it replaces criteria, and cancelling keeps them", async () => {
    const own = setTitle(addCriterion([]), 0, "Moj kriterij");
    await show(own);
    await click(t.action);
    await choose("esej");
    expect(document.body.textContent).toContain(t.replaces);
    await click(t.cancel);
    expect(now).toEqual(own);
  });
  it("keeps the focus in the picker and closes on Escape without a change", async () => {
    await show([]);
    await click(t.action);
    const list = document.activeElement as HTMLElement;
    expect(list.tagName).toBe("SELECT");
    await act(async () => { list.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(document.activeElement).toBe(button(t.action));
    expect(now).toEqual([]);
    await click(t.action);
    await choose("esej");
    await click(t.take);
    expect(document.activeElement).toBe(button(t.action));
  });
  it("waits while another assignment's rubric is being read into the form", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const levels = [1, 2, 3].map((n) => ({ label: `R ${n}`, descriptor: "" }));
    const client = vi.fn(async (id: string) => {
      if (id === "teacher.courses.get") return { ok: true, status: 200, body: { courses: [{ id: "c1", name: "Ogledni kolegij", assignments: [{ id: "b2", title: "Drugi zadatak" }] }] } };
      if (id === "teacher.assignment-rubric-scale.get") return { ok: true, status: 200, body: { version: 1, scale: [] } };
      await gate;
      return { ok: true, status: 200, body: { version: 1, criteria: [{ id: "k", title: "Tema", levels }] } };
    }) as unknown as Call;
    await show([], client);
    await click(take.action);
    await choose("b2");
    await click(take.take);
    expect(button(t.action).disabled).toBe(true);
    await act(async () => { release(); await gate; });
    expect(titles()).toEqual(["Tema"]);
    expect(button(t.action).disabled).toBe(false);
  });
});
