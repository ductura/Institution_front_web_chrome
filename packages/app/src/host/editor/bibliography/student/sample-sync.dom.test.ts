// @vitest-environment jsdom
// ED-OGL-7 (sample tools.js `bibliography`): the "Uskladi literaturu" window. Invented authors and titles only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { BibSource } from "./bibliography-model";
import { bibliographyStudentHr as t } from "./messages.hr";
import { SampleSync } from "./StudentBibliographyHost";
import { defaultEffectiveStyle } from "./styled-entries";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers(); });

const raw = (id: string, family: string, title: string) =>
  ({ id, type: "book", authors: [{ kind: "person", family, given: "Ana" }], year: 2020, title, place: "Zagreb", publisher: "Ogledna naklada" });
const json = {
  type: "doc", attrs: { sources: [raw("s1", "Anić", "Prvi"), raw("s2", "Babić", "Drugi")] },
  content: [{ type: "paragraph", content: [{ type: "citation", attrs: { sourceId: "s1" } }] }],
};
const sources: BibSource[] = [
  { id: "s1", label: "Anić (2020)", type: "book", title: "Prvi", raw: {} },
  { id: "s2", label: "Babić (2020)", type: "book", title: "Drugi", raw: {} },
];

function mount(onClose = vi.fn()) {
  const host = document.createElement("div");
  const sheet = document.createElement("section");
  sheet.setAttribute("data-sheet-bibliography", "");
  sheet.tabIndex = -1;
  sheet.scrollIntoView = vi.fn();
  document.body.append(host, sheet);
  root = createRoot(host);
  act(() => root!.render(h(SampleSync, { json: json as never, sources, style: defaultEffectiveStyle(), cited: new Set(["s1"]), onClose })));
  return { host, sheet, onClose };
}

it("shows the note and one box per source with its kind and full entry, uncited ones marked", () => {
  const { host } = mount();
  expect(host.textContent).toContain(t.syncNote);
  const boxes = [...host.querySelectorAll("b")].map((b) => b.textContent);
  expect(boxes).toEqual(["Knjiga", "Knjiga"]);
  expect(host.textContent).toContain("Anić, Ana (2020) Prvi. Zagreb: Ogledna naklada.");
  expect(host.textContent).toContain("Babić, Ana (2020) Drugi. Zagreb: Ogledna naklada.");
  expect(host.textContent!.split(t.syncUncited).length - 1).toBe(1);
});

it("Odustani only closes; the main button closes and shows the list on the sheet", () => {
  vi.useFakeTimers();
  const { host, sheet, onClose } = mount();
  const button = (label: string) => [...host.querySelectorAll("footer button")].find((b) => b.textContent === label) as HTMLButtonElement;
  act(() => button(t.importCancel).click());
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(sheet.scrollIntoView).not.toHaveBeenCalled();
  act(() => button(t.syncShow).click());
  act(() => { vi.runAllTimers(); });
  expect(onClose).toHaveBeenCalledTimes(2);
  expect(sheet.scrollIntoView).toHaveBeenCalledWith({ block: "start" });
  expect(document.activeElement).toBe(sheet);
});
