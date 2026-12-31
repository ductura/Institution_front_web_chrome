// @vitest-environment jsdom
import { getSchema } from "@tiptap/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/interop";
import { tableNumbersHr as t } from "./messages.hr";
import TableNumbers from "./TableNumbers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const schema = getSchema(createEditorExtensionsV5());
const docOf = (...paragraphs: string[]) => schema.nodeFromJSON({ type: "doc", attrs: { sources: [] }, content: [
  ...paragraphs.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
  { type: "table", attrs: {
    rows: [["Odgovor", "Udio (%)"], ["Da", "62,5"], ["Ne", "37,5"]], header: true, title: "Ogledna tablica", stripes: false, landscape: false,
    [NODE_ID_ATTRIBUTE]: "00000000-0000-4000-8000-00000000000a",
  } },
] });
type Doc = ReturnType<typeof docOf>;
const host = document.createElement("div");
let root: Root;
const onShow = vi.fn();
const show = (doc: Doc, now: Doc = doc) => act(() => root.render(<TableNumbers doc={doc} from={0} end={Infinity} now={() => now} onShow={onShow} />));
const row = () => host.querySelector<HTMLButtonElement>("li button");

beforeEach(() => { onShow.mockClear(); root = createRoot(host); });
afterEach(() => act(() => root.unmount()));

it("leads to the number itself, also after the text above it has changed", () => {
  const doc = docOf("Uvod.", "Tablica 1 pokazuje 91 %.");
  show(doc);
  expect(host.querySelector("h3")!.textContent).toBe(t.title(1));
  const later = docOf("Dulji uvod.", "Tablica 1 pokazuje 91 %.");
  show(doc, later);
  act(() => row()!.click());
  const { from, to } = onShow.mock.calls[0]![0] as { from: number; to: number };
  expect(later.textBetween(from, to)).toBe("91 %");
  expect(host.querySelector('[role="status"]')).toBeNull();
});

it("does not go anywhere when the number is gone, and says why", () => {
  const doc = docOf("Tablica 1 pokazuje 91 %.");
  const fixed = docOf("Tablica 1 pokazuje 62,5 %.");
  show(doc, fixed);
  act(() => row()!.click());
  expect(onShow).not.toHaveBeenCalled();
  expect(host.querySelector('[role="status"]')!.textContent).toBe(t.changed);
  show(fixed);
  expect(host.querySelector('[role="status"]')).toBeNull();
  expect(row()).toBeNull();
  expect(host.textContent).toContain(t.clear);
});

it("shows nothing for a work whose text never mentions a table", () => {
  show(docOf("Udio je 91 %."));
  expect(host.innerHTML).toBe("");
});
