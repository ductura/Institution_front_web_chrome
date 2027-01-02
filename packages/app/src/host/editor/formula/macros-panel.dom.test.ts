// @vitest-environment jsdom
// ED-POB-44: which row the panel names, and why it refuses it.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";

import { MacrosPanel } from "./MacrosPanel.tsx";
import { formulaDialogHr as t } from "./messages.hr.ts";

const said = async (macros: ReadonlyArray<{ name: string; args: number; body: string }>) => {
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(createElement(MacrosPanel, { macros, t, onSave: () => true })));
  const save = [...host.querySelectorAll("button")].find((b) => b.textContent === t.macrosSave)!;
  await act(async () => save.click());
  const text = host.querySelector('[role="status"]')!.textContent;
  act(() => root.unmount());
  return text;
};
const good = { name: "\\a", args: 0, body: "x" };

it("names the row the student sees, and the rule it breaks", async () => {
  expect(await said([{ name: "", args: 0, body: "" }, { name: "b", args: 0, body: "x" }])).toBe(t.macroRefused(2, "name"));
  expect(await said([good, good])).toBe(t.macroRefused(2, "same"));
  expect(await said([{ ...good, body: "#1" }])).toBe(t.macroRefused(1, "body"));
  expect(await said([good])).toBe(t.macrosSaved);
});
