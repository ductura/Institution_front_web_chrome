// WEB-V21-STEM-FORMULA-UREDNIK: what the editor shows and allows for formulas. Pure TypeScript over the
// ProseMirror schema: availability of "Formula…" (schema v4 and a field with the `formula` tool), and the
// ProseMirror plugin that draws `formula` and `inlineFormula` with the KaTeX core. A double click on a
// drawn formula asks the host to open the dialog; the plugin never changes the document.
import type { Node as PmNode, Schema } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView, type NodeView } from "@tiptap/pm/view";

import { NODE_ID_ATTRIBUTE, NODE_ID_HTML_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema.ts";
import { crossReferenceTargets } from "../../../../../editor-core/src/editor/cross-references.ts";

import type { ToolKey } from "../rules/profiles.ts";
import { katexNow, katexState, onKatex } from "./katex.ts";
import type { FormulaKind } from "./limits.ts";
import { macrosOf } from "./macros.ts";
import { formulaHostHr as t } from "./messages.hr.ts";
import { paintFormula } from "./paint.ts";
import { isSubNumbered } from "./align.ts";
import { formulasPastBudget, renderTex } from "./render.ts";

export type FormulaAvailability = { enabled: true } | { enabled: false; reason: string };

export const FORMULA_NODE: Record<FormulaKind, string> = { block: "formula", inline: "inlineFormula" };

/** Schema v4: both formula nodes are atoms, the block one at block level and the other inline. */
export function supportsFormulas(schema: Schema, schemaVersion: number | undefined): boolean {
  const block = schema.nodes[FORMULA_NODE.block];
  const inline = schema.nodes[FORMULA_NODE.inline];
  return (schemaVersion === 4 || schemaVersion === 5) && !!block?.isAtom && !block.isInline && !!inline?.isAtom && !!inline.isInline;
}

/** On for every v4 or v5 work, only while it can be edited: formulas need no tool of the assignment. */
export function formulaAvailability(
  schema: Schema, schemaVersion: number | undefined, editable: boolean,
): FormulaAvailability {
  if (!supportsFormulas(schema, schemaVersion)) return { enabled: false, reason: t.disabledSchema };
  if (!editable) return { enabled: false, reason: t.disabledReadOnly };
  return { enabled: true };
}

/** ED-128: "Kemijska formula", an inline formula in \ce{...}; on for a v4 work whose field offers the `chem` tool. */
export function chemAvailability(
  schema: Schema, schemaVersion: number | undefined, tools: readonly ToolKey[], editable: boolean,
): FormulaAvailability {
  if (!supportsFormulas(schema, schemaVersion)) return { enabled: false, reason: t.disabledSchema };
  if (!tools.includes("chem")) return { enabled: false, reason: t.disabledChem };
  if (!editable) return { enabled: false, reason: t.disabledReadOnly };
  return { enabled: true };
}

/** The example the chemistry dialog opens with, as in the prototype (acChem). */
export const CHEM_EXAMPLE = "\\ce{H2SO4}";

export type FormulaTarget = { readonly pos: number; readonly kind: FormulaKind; readonly tex: string };

/** The formula node at `pos`, or null when none stands there. */
export function formulaAt(doc: PmNode, pos: number): FormulaTarget | null {
  const node = pos >= 0 && pos <= doc.content.size ? doc.nodeAt(pos) : null;
  if (!node) return null;
  const kind = (Object.keys(FORMULA_NODE) as FormulaKind[]).find((k) => FORMULA_NODE[k] === node.type.name);
  return kind ? { pos, kind, tex: String(node.attrs.tex ?? "") } : null;
}

export const formulaViewKey = new PluginKey("ductura-formula-view");

/** Opens the formula at `pos` as a double click does, or null when it cannot be edited here. */
export function openFormulaOf(view: EditorView, pos: number): (() => void) | null {
  const target = formulaAt(view.state.doc, pos);
  const open = (formulaViewKey.get(view.state)?.spec as FormulaViewSpec | undefined)?.openFormula;
  return target && open?.(target, false) ? () => { open(target, true); } : null;
}

/** Whether the formula can be edited; with `run` the host also opens it. */
type FormulaViewSpec = { readonly openFormula?: (target: FormulaTarget, run: boolean) => boolean };

/** The number the decorations give a block formula. */
const numberOf = (decorations: readonly Decoration[]): string | undefined =>
  decorations.map((d) => (d as unknown as { type: { attrs?: Record<string, string> } }).type.attrs?.["data-number"]).find((n) => n !== undefined);

const marked = (decorations: readonly Decoration[]): boolean =>
  decorations.some((d) => (d as unknown as { type: { attrs?: Record<string, string> } }).type.attrs?.["data-past-budget"] !== undefined);

function drawFormula(
  node: PmNode, kind: FormulaKind, decorations: readonly Decoration[], view: EditorView, getPos: () => number | undefined,
): NodeView {
  const dom = document.createElement(kind === "block" ? "div" : "span");
  dom.setAttribute(kind === "block" ? "data-formula" : "data-inline-formula", "");
  dom.setAttribute("data-tex", String(node.attrs.tex));
  dom.setAttribute("title", t.editHint);
  // The id the schema would write: a comment on the block is led back to by it.
  const identify = (id: unknown) => { if (typeof id === "string" && id !== "") dom.setAttribute(NODE_ID_HTML_ATTRIBUTE, id); };
  identify(node.attrs[NODE_ID_ATTRIBUTE]);
  let drawnNumber = numberOf(decorations);
  let past = marked(decorations) || pastBudget(view.state.doc).has(getPos() ?? -1);
  const paint = (tex: string, number: string | undefined) => {
    drawnNumber = number;
    const shown: ReturnType<typeof renderTex> = past ? { html: "", ok: false } : renderTex(tex, kind === "block", number, macrosOf(view.state.doc.attrs));
    // The rows carry the number themselves, so it is not drawn a second time beside the formula.
    dom.toggleAttribute("data-subnumbered", kind === "block" && isSubNumbered(tex));
    if (shown.html) paintFormula(dom, shown.html); // KaTeX output only; trust is off in renderTex
    else dom.textContent = tex; // refused, empty or not loaded: show the source, never a blank
    const problem = past ? t.pastBudget : shown.tooLarge ? t.tooLarge : !katexNow() && katexState() === "failed" ? t.loadFailed : null;
    if (problem) {
      const note = dom.appendChild(document.createElement("small"));
      note.setAttribute("role", "status");
      note.textContent = ` (${problem})`;
    }
    dom.setAttribute("data-tex", tex);
  };
  paint(String(node.attrs.tex), drawnNumber);
  const stop = katexNow() ? null : onKatex(() => {
    past = pastBudget(view.state.doc).has(getPos() ?? -1);
    paint(String(node.attrs.tex), drawnNumber);
  });
  return {
    dom,
    update: (next, around) => {
      if (next.type !== node.type) return false;
      node = next;
      identify(next.attrs[NODE_ID_ATTRIBUTE]);
      past = marked(around);
      paint(String(next.attrs.tex), numberOf(around));
      return true;
    },
    ignoreMutation: () => true,
    destroy: () => stop?.(),
  };
}

// Positions of the formulas past the bound of the whole work, counted once per document.
const counted = new WeakMap<PmNode, Set<number>>();
function pastBudget(doc: PmNode): Set<number> {
  let past = counted.get(doc);
  if (past) return past;
  const found: { pos: number; tex: string; display: boolean }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === FORMULA_NODE.block || node.type.name === FORMULA_NODE.inline) {
      found.push({ pos, tex: String(node.attrs.tex), display: node.type.name === FORMULA_NODE.block });
    }
  });
  const over = formulasPastBudget(found, macrosOf(doc.attrs));
  past = new Set(found.filter((_, i) => over[i]).map(({ pos }) => pos));
  if (katexNow()) counted.set(doc, past);
  return past;
}

// TEH-3: the number beside a block formula is the one a cross reference to it shows, so both change together.
const drawnNumbers = new WeakMap<PmNode, DecorationSet>();
function formulaNumbers(doc: PmNode): DecorationSet {
  let set = drawnNumbers.get(doc);
  if (!set) {
    set = DecorationSet.create(doc, crossReferenceTargets(doc).filter((target) => target.group === "equations")
      .map(({ pos, text }) => Decoration.node(pos, pos + doc.nodeAt(pos)!.nodeSize, { "data-number": text })));
    drawnNumbers.set(doc, set);
  }
  return set;
}

// ED-POB-44: a change of the work's macros changes no formula node, so each one carries the list it was drawn with.
const defined = new WeakMap<PmNode, DecorationSet>();
function withMacros(doc: PmNode, set: DecorationSet): DecorationSet {
  const macros = macrosOf(doc.attrs);
  if (macros.length === 0) return set;
  let marked = defined.get(doc);
  if (!marked) {
    const mark = { "data-macros": JSON.stringify(macros) };
    const found: Decoration[] = [];
    doc.descendants((node, pos) => {
      if (node.type.name === FORMULA_NODE.block || node.type.name === FORMULA_NODE.inline) found.push(Decoration.node(pos, pos + node.nodeSize, mark));
    });
    marked = set.add(doc, found);
    // Before KaTeX arrives `set` is not yet complete, so it is not kept.
    if (katexNow()) defined.set(doc, marked);
  }
  return marked;
}

/** Draws the formula atoms with KaTeX; `onOpen` runs on a double click of one (never in a read-only editor). */
export function formulaViewPlugin(
  onOpen: (target: FormulaTarget) => void, canEdit: () => boolean, onQuick?: (target: FormulaTarget) => void,
): Plugin {
  return new Plugin({
    key: formulaViewKey,
    openFormula: (target: FormulaTarget, run: boolean) => {
      if (!canEdit()) return false;
      if (run) onOpen(target);
      return true;
    },
    props: {
      decorations: (state) => {
        const past = [...pastBudget(state.doc)];
        const numbers = formulaNumbers(state.doc);
        return withMacros(state.doc, past.length === 0 ? numbers : numbers.add(state.doc, past.map((pos) =>
          Decoration.node(pos, pos + state.doc.nodeAt(pos)!.nodeSize, { "data-past-budget": "" }))));
      },
      nodeViews: {
        [FORMULA_NODE.block]: (node, view, getPos, decorations) => drawFormula(node, "block", decorations, view, getPos),
        [FORMULA_NODE.inline]: (node, view, getPos, decorations) => drawFormula(node, "inline", decorations, view, getPos),
      },
      // ED-POB-95: a plain click opens the small field. The click still selects the formula, as before.
      handleClickOn: (view, _pos, node, nodePos, event) => {
        if (!onQuick || !canEdit() || !view.editable || event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey) return false;
        const target = formulaAt(view.state.doc, nodePos);
        if (target && target.tex === String(node.attrs.tex)) onQuick(target);
        return false;
      },
      handleDoubleClickOn: (view, _pos, node, nodePos) => {
        if (!canEdit() || !view.editable) return false;
        const target = formulaAt(view.state.doc, nodePos);
        if (!target || target.tex !== String(node.attrs.tex)) return false;
        onOpen(target);
        return true;
      },
    },
  });
}
