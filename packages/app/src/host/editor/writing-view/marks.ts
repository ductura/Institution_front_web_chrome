import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Mapping, ReplaceStep, StepMap } from "@tiptap/pm/transform";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

// Never decorate joiners or non-joiners: they shape scripts and emoji.
const special = new Map([
  ["\t", "tab"], ["\u00ad", "soft-hyphen"], ["\u200b", "zero-width"], ["\u2011", "fixed-hyphen"],
  ["\u00a0", "fixed"], ["\u2007", "fixed"], ["\u202f", "fixed"],
]);

// The text blocks whose end is a paragraph end in the saved document and in Word.
const ends = new Set(["paragraph", "heading", "bulletItem", "orderedItem", "quote"]);

export const marksKey = new PluginKey<DecorationSet>("ductura-writing-marks");

function scanText(text: string, from: number, marks: Decoration[]) {
  for (const match of text.matchAll(/[\t\u00ad\u200b\u2011\p{Zs}]/gu)) {
    const at = from + match.index;
    const kind = special.get(match[0]) ?? "space";
    marks.push(Decoration.inline(at, at + 1, { "data-writing-space": kind }));
  }
}

// A <br> draws no pseudo-element, so the mark of a line break is a widget before it. It holds no text.
function lineBreakMark() {
  const mark = document.createElement("span");
  mark.setAttribute("data-writing-break", "line");
  mark.setAttribute("aria-hidden", "true");
  return mark;
}

// Display only. Never put characters or extra cursor stops in the document.
function scan(doc: PmNode, from = 0, to = doc.content.size) {
  const marks: Decoration[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === "pageBreak") marks.push(Decoration.node(pos, pos + node.nodeSize, { "data-writing-break": "page" }));
    if (node.type.spec.code || node.isAtom) return false;
    if (!node.isTextblock) return;
    if (ends.has(node.type.name)) {
      marks.push(Decoration.node(pos, pos + node.nodeSize, { "data-writing-end": "" }));
    }
    node.forEach((child, offset) => {
      if (child.type.name === "hardBreak") marks.push(Decoration.widget(pos + 1 + offset, lineBreakMark, { side: -1, key: "writing-line-break" }));
      if (!child.isText || !child.text) return;
      scanText(child.text, pos + 1 + offset, marks);
    });
    return false;
  });
  return marks;
}

// Removing and rebuilding every space in one long paragraph is quadratic.
// Ordinary text edits only need marks for the new text. Rebuild structural edits below.
function editText(tr: Transaction, previous: DecorationSet): DecorationSet | null {
  const step = tr.steps.length === 1 ? tr.steps[0] : null;
  if (!(step instanceof ReplaceStep) || step.slice.openStart || step.slice.openEnd) return null;
  const { from, to, slice } = step;
  if (slice.size && (slice.content.childCount !== 1 || !slice.content.firstChild?.isText)) return null;
  const start = tr.before.resolve(from);
  if (!start.parent.isTextblock || !start.sameParent(tr.before.resolve(to))) return null;
  // The widget of a removed line break would stay where it was: rebuild the block instead.
  let lineBreak = false;
  tr.before.nodesBetween(from, to, (node) => { lineBreak ||= node.type.name === "hardBreak"; });
  // Typing at the widget's own place would leave it behind the new text.
  if (lineBreak || tr.before.resolve(to).nodeAfter?.type.name === "hardBreak") return null;

  // A single replacement map keeps a decoration with the same endpoints as
  // the replaced text. Delete first, then insert, so the old mark collapses.
  const mapping = from !== to && slice.size
    ? new Mapping([new StepMap([from, to - from, 0]), new StepMap([from, 0, slice.size])])
    : tr.mapping;
  const mapped = previous.map(mapping, tr.doc);
  const text = slice.content.firstChild?.text;
  if (!text) return mapped;
  for (let depth = start.depth; depth > 0; depth--) {
    const node = start.node(depth);
    if (node.type.spec.code || node.isAtom) return mapped;
  }
  const added: Decoration[] = [];
  scanText(text, from, added);
  return added.length ? mapped.add(tr.doc, added) : mapped;
}

export function writingMarks() {
  return new Plugin<DecorationSet>({
    key: marksKey,
    state: {
      init: (_, state) => DecorationSet.create(state.doc, scan(state.doc)),
      apply(tr, previous) {
        if (!tr.docChanged) return previous;
        const updated = editText(tr, previous);
        if (updated) return updated;
        const diff = tr.before.content.findDiffStart(tr.doc.content);
        if (diff === null) return previous;
        // A replacement may remap identical leading/trailing paragraphs too.
        // Carry the affected span forward through each step before combining
        // it with the content diff (also covers steps with no position map).
        let first = Infinity;
        let last = 0;
        for (const map of tr.mapping.maps) {
          if (first !== Infinity) {
            first = map.map(first, -1);
            last = map.map(last, 1);
          }
          map.forEach((_oldStart, _oldEnd, from, to) => {
            first = Math.min(first, from);
            last = Math.max(last, to);
          });
        }
        first = Math.min(first, diff);
        last = Math.max(last, first, tr.before.content.findDiffEnd(tr.doc.content)?.b ?? diff);
        // Rebuild just the touched top-level blocks. Splits, joins and paragraph
        // changes invalidate both ends even if the inserted text is empty.
        const start = tr.doc.resolve(first);
        const end = tr.doc.resolve(last);
        const from = start.depth ? start.before(1) : first;
        const to = end.depth ? end.after(1) : end.pos;
        if (from === 0 && to === tr.doc.content.size) return DecorationSet.create(tr.doc, scan(tr.doc));
        const mapped = previous.map(tr.mapping, tr.doc);
        const stale = mapped.find(from, to).filter((d) => d.from < to && d.to > from);
        return mapped.remove(stale).add(tr.doc, scan(tr.doc, from, to));
      },
    },
    props: { decorations: (state) => marksKey.getState(state) ?? null },
  });
}
