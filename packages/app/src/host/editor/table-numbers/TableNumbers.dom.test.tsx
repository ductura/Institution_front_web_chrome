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

it.each([
  ["a number without a unit", "Prosječna ocjena skupine A u tablici 1 je 4,8."],
  ["money", "Tablica 1 pokazuje prihod od 900 eura."],
  ["a count up to ten", "Tablica 1 pokazuje 9 ispitanika."],
  ["an approximate number", "Tablica 1 pokazuje da je oko 12 % za."],
  ["a count told elsewhere", "Tablica 1 sažima odgovore 120 ispitanika."],
  ["a cited sentence", "Tablica 1 razlikuje se od 91 % (Ogledni, 2020)."],
  ["no number", "Podaci su u tablici 1."],
])("confirms nothing when no number was compared: %s", (_name, sentence) => {
  show(docOf("U anketi je bilo 120 ispitanika.", sentence));
  expect(host.querySelector("h3")!.textContent).toBe(t.untitled);
  expect(host.textContent).toContain(t.unchecked);
  expect(host.textContent).toContain(t.scope);
  expect(host.textContent).not.toContain(t.clear);
  expect(host.textContent).not.toContain("(0)");
});

it("confirms nothing against a table of words", () => {
  const doc = docOf("Tablica 1 pokazuje udio od 91 %.");
  const words = schema.nodeFromJSON({ ...doc.toJSON(), content: doc.toJSON().content.map((node: { type: string; attrs: object }) =>
    (node.type === "table" ? { ...node, attrs: { ...node.attrs, rows: [["Pojam", "Opis"], ["Anketa", "Upitnik"]] } } : node)) });
  show(words);
  expect(host.textContent).toContain(t.unchecked);
  expect(host.textContent).not.toContain(t.clear);
});

it("says what was not compared beside a confirmed and beside a missing number", () => {
  show(docOf("Tablica 1 pokazuje 62,5 % i ocjenu 4,8."));
  expect(host.textContent).toContain(t.clear);
  expect(host.textContent).toContain(t.scope);
  show(docOf("Tablica 1 pokazuje 91 % i ocjenu 4,8."));
  expect(host.textContent).toContain(t.scope);
});

it("shows nothing for a work whose text never mentions a table", () => {
  show(docOf("Udio je 91 %."));
  expect(host.innerHTML).toBe("");
});
