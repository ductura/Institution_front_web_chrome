// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import type { BibSource } from "../student/bibliography-model";
import { existenceHr as t } from "../existence/messages.hr";
import SourceExistence from "./SourceExistence";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("checks the sources of the saved version and opens the criterion's marks", async () => {
  const marks = document.createElement("details");
  marks.innerHTML = '<fieldset><input type="radio" name="rubric-c1"></fieldset>';
  const host = document.createElement("div");
  document.body.append(marks, host);
  Element.prototype.scrollIntoView = vi.fn();
  const check = vi.fn(async (list: readonly BibSource[]) => ({ kind: "done" as const, states: new Map([[list[0]!.id, { kind: "notFound" as const }]]) }));
  const root = createRoot(host);
  await act(async () => root.render(createElement(SourceExistence, {
    sources: [{ id: "A", type: "book", title: "Ogledni naslov" }], criterion: { id: "c1", title: "Izvori" }, check,
  })));
  const click = (text: string) => act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === text)!.click());
  await click(t.run);
  expect(host.textContent).toContain(t.criterion("Izvori"));
  expect(marks.open).toBe(false);
  await click(t.openCriterion);
  expect(marks.open).toBe(true);
  expect(document.activeElement).toBe(marks.querySelector("input"));
  await act(() => root.unmount());
  marks.remove();
  host.remove();
});
