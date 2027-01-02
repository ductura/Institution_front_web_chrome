// The submitted text as our engine drew it, paragraph by paragraph, for the copied screen that lays the paper out itself.
// Tables, pictures, formulas and the list of literature are taken whole, so nothing of the work is lost.

import { carryParagraphStyle } from "../../../../editor-core/src/editor/paragraph-styles";
import literature from "../editor/bibliography/student/SheetLiterature.module.css";
import { writeLabel } from "./cite-label";

/** The list of literature our engine derives; it is a chapter of its own, as in the prototype. */
export const LITERATURE = "popis-literature";

export type EngineSheet = {
  /** Every passage in reading order; a part without text of its own gets an id made here. */
  readonly order: readonly string[];
  readonly fill: (paragraph: HTMLElement, id: string) => void;
  /** A table cannot stand inside a paragraph, and the styles of the copied screen look for it in a block. */
  readonly tag: (id: string) => "p" | "div";
};

const NODE = "[data-node-id]";

export function engineSheet(source: HTMLElement): EngineSheet | null {
  const editor = source.querySelector<HTMLElement>("[data-submitted-editor]");
  const page = editor?.querySelector<HTMLElement>(".ProseMirror");
  if (!editor || !page) return null;
  const order: string[] = [];
  const parts = new Map<string, { readonly element: Element; readonly whole: boolean } | null>();
  const add = (id: string, part: { element: Element; whole: boolean } | null) => {
    if (parts.has(id)) return;
    parts.set(id, part);
    order.push(id);
  };
  [...page.children].forEach((element, i) => {
    const own = element.getAttribute("data-node-id");
    const inner = [...element.querySelectorAll(NODE)].filter((n) => !n.querySelector(NODE)).map((n) => n.getAttribute("data-node-id")!);
    if (inner.length === 0) return add(own ?? `dio-${i}`, { element, whole: element.tagName !== "P" });
    // A table or a list: its first passage carries the whole of it, the others only keep their place for comments and comparisons.
    inner.forEach((id, n) => add(id, n === 0 ? { element, whole: true } : null));
  });
  let after = editor.nextElementSibling;
  for (let i = 0; after; after = after.nextElementSibling, i += 1) {
    const list = after.matches("[data-sheet-bibliography]");
    // Without a cited source the box only says that the list builds itself while writing.
    if (list ? [...after.querySelectorAll("p")].some((p) => p.className !== literature.note) : after.childElementCount > 0) {
      add(list ? LITERATURE : `uz-rad-${i}`, { element: after, whole: true });
    }
  }
  return {
    order,
    tag: (id) => {
      const element = parts.get(id)?.element;
      return element && (element.matches("table") || element.querySelector("table")) ? "div" : "p";
    },
    fill: (paragraph, id) => {
      const part = parts.get(id);
      if (part === null) { paragraph.hidden = true; return; }
      if (!part) return;
      const copy = part.element.cloneNode(true) as HTMLElement;
      // The copy is only read; the ids stay with the source, so nothing is found twice.
      for (const n of [copy, ...copy.querySelectorAll("[id],[contenteditable],[tabindex]")]) for (const name of ["id", "contenteditable", "tabindex"]) n.removeAttribute(name);
      for (const n of [copy, ...copy.querySelectorAll<HTMLElement>("[data-cite-label]")]) writeLabel(n);
      if (id === LITERATURE) copy.querySelector("h2")?.remove();
      if (part.whole) return void paragraph.append(copy);
      carryParagraphStyle(copy, paragraph);
      paragraph.append(...copy.childNodes);
    },
  };
}
