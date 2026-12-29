// @vitest-environment jsdom
// ED-POB-38: the shared sheet and the replay show with formatted text and a citation whole: its bold and
// italic words and, in its place, the source. Invented text only.
import { act, createElement as h, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { atomLabel } from "@/components/replay/replay-view";
import { atomLabel as liveLabel } from "@/components/teacher/LiveText";
import { mergeVersions } from "./merge-versions";
import { PaperSheet } from "./PaperSheet";
import { savedWork } from "./saved-work";
import { WorkPaper } from "./WorkPaper";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has Node's own `structuredClone`, whose objects are of another realm.
vi.stubGlobal("structuredClone", (value: unknown) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value))));

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
function draw(node: ReactNode): HTMLElement {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
}

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const source = (n: number, family: string) => ({ id: id(n), type: "book", authors: [{ kind: "person", family, given: "Ana" }], year: 2019, title: `Ogledna knjiga ${n}`, place: "Zagreb", publisher: "Naklada Proba" });
const words = (text: string, marks: unknown[] = []) => ({ type: "text", text, marks });
const cite = (n: number, locator?: string) => ({ type: "citation", sourceId: id(n), ...(locator ? { locator } : {}) });
const note = (bold: string) => ({
  type: "footnote", text: `Usporedi  i ${bold} te opis.`,
  content: [words("Usporedi "), cite(901, "4"), words(" i "), words(bold, ["bold"]), words(" te "), words("opis", ["italic", { type: "link", href: "https://primjer.invalid/opis" }]), words(".")],
});
const NOTE = note("važan dio");
const OLD = { type: "footnote", text: "Obična bilješka." };
const work = (...children: unknown[]) => ({
  schemaVersion: 4, sources: [source(901, "Prva"), source(902, "Druga")], nodes: [{ type: "paragraph", id: id(1), children: [words("Tekst"), ...children] }],
});
const WORK = work(NOTE, words(" dalje "), cite(902), OLD);
const saved = (value: unknown) => savedWork(JSON.stringify(value))!;

describe("a footnote with formatted text and a citation", () => {
  it("reads whole in the replay and beside the live text", () => {
    expect(atomLabel(NOTE as never, WORK.sources)).toBe("[fusnota: Usporedi [Prva 2019, 4] i važan dio te opis.]");
    expect(atomLabel(NOTE as never, [])).toBe("[fusnota: Usporedi [navod, 4] i važan dio te opis.]");
    expect(atomLabel(OLD as never, [])).toBe("[fusnota: Obična bilješka.]");
    expect(liveLabel(NOTE as never, WORK as never)).toContain("Usporedi [Prva 2019, 4] i važan dio te opis.]");
  });

  it("stands at the foot of the sheet with its formatting", () => {
    const { nodes, sources } = saved(WORK);
    const sheet = draw(h(PaperSheet, { label: "List", nodes, sources, notesAtFoot: true }));
    const notes = [...sheet.querySelectorAll("[data-sheet-footnotes] p")];
    expect(notes.map((p) => p.textContent)).toEqual(["1 Usporedi [Prva 2019, 4] i važan dio te opis.", "2 Obična bilješka."]);
    expect(notes[0]!.querySelector("strong")!.textContent).toBe("važan dio");
    expect(notes[0]!.querySelector("em")!.textContent).toBe("opis");
    expect(sheet.querySelector("a")).toBeNull();
  });

  it.each([4, 5])("renders script marks separately from the footnote number in v%i", (schemaVersion) => {
    const scripted = {
      type: "footnote", text: "H2O, x2",
      content: [words("H"), words("2", ["sub"]), words("O, x"), words("2", ["bold", "sup"])],
    };
    const { nodes, sources } = saved({ ...work(scripted), schemaVersion });
    const sheet = draw(h(PaperSheet, { label: "List", nodes, sources, notesAtFoot: true }));
    const note = sheet.querySelector("[data-sheet-footnotes] p")!;
    expect(note.textContent).toBe("1 H2O, x2");
    expect(note.querySelector("sub")?.textContent).toBe("2");
    expect(note.querySelector("strong sup")?.textContent).toBe("2");
  });

  it("is a change in the comparison when only its formatting changed", () => {
    const plain = { ...NOTE, content: NOTE.content.map((node) => ("marks" in node ? { ...node, marks: [] } : node)) };
    // Neighbouring runs of the same marks are one run in a document.
    const joined = { ...plain, content: [words("Usporedi "), cite(901, "4"), words(" i važan dio te opis.")] };
    const drawn = draw(h(WorkPaper, { label: "Usporedba", work: mergeVersions(saved(work(joined)).nodes, saved(work(NOTE)).nodes), sources: WORK.sources }));
    expect(drawn.querySelectorAll("del, ins")).toHaveLength(2);
  });
});
