/**
 * The citation of document schema v2 (DAN-620, contract
 * `docs/contracts/document-schema-v2.md` §3.1).
 *
 * An inline atom of one position: `sourceId` points at a record in the
 * document's list of sources, `locator` (a page, a chapter) is optional. Its
 * spec gives the same JSON as the replayer's (`edit-steps-v2-rules.ts`), so
 * the steps of the v2 editor replay; `edit-steps-v2-editor-schema.test.ts`
 * holds the two together.
 *
 * A citation takes no mark (§3.1), but the schema cannot say so: ProseMirror
 * lets a block decide which marks its inline children take, and a paragraph
 * takes bold and italic for its text. `CitationGuard` keeps the rule instead:
 *
 *   - after a transaction that can mark a citation (a mark step, or content
 *     that brings a marked citation along, such as a paste), it takes the
 *     marks off again in a transaction of its own, outside the history and
 *     with `CITATION_UNMARK_META`. The replayer does the same on its side;
 *   - a transaction of mark steps that would mark nothing but citations is
 *     refused, so it leaves no empty undo step behind;
 *   - a block change that would put a citation in a heading (setting a block
 *     with a citation to a heading, joining it into one) is refused. A heading
 *     holds text only, and ProseMirror would otherwise drop the citation
 *     without a word; the replayer refuses such a step too (§5.2);
 *   - the undo history passes: its steps undo what the guard already let
 *     through, and refusing one would leave undo stuck on it;
 *   - initial content is unmarked when the editor is created (`onCreate`),
 *     which is no transaction. Content should come from `canonicalToTiptapV2`,
 *     which never marks a citation.
 *
 * The capture of v2 steps (DAN-620 b) leaves out the guard's transaction.
 *
 * Pasted HTML: `span[data-citation]` with a valid `data-source-id` and, if
 * present, a valid `data-locator` is a citation. Anything else in such a span
 * is dropped, never repaired: the attribute values come from outside.
 */

import { mergeAttributes, Node } from "@tiptap/core";
import { Fragment, type Node as PmNode } from "@tiptap/pm/model";
import { isHistoryTransaction } from "@tiptap/pm/history";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import {
  AddMarkStep,
  AddNodeMarkStep,
  Mapping,
  RemoveMarkStep,
  RemoveNodeMarkStep,
  ReplaceAroundStep,
  ReplaceStep,
  type Step,
} from "@tiptap/pm/transform";

import { isAllowedText } from "../document/document/forbidden";
import { isSourceId, MAX_CITATION_LOCATOR_CODE_POINTS } from "../document/document/schema";
import { createCitationPage } from "./citation-page";
import { stepParts } from "./step-parts";

export const CITATION = "citation";

/**
 * The inline atoms of every schema version. The guard below treats them alike
 * (document-schema-v3 §3.1 and §5.5): none takes a mark, none goes into a
 * heading. A version whose schema lacks a name never meets it.
 */
const ATOM_NAMES: ReadonlySet<string> = new Set([CITATION, "footnote", "crossReference", "inlineFormula"]);
/** Blocks that hold text only: a heading, and the code block of v4 (§4.2). */
const TEXT_ONLY: ReadonlySet<string> = new Set(["heading", "codeBlock"]);
const isAtom = (node: PmNode) => ATOM_NAMES.has(node.type.name);
/** No mark is written on an atom, nor on a field or a line break (v5), which a heading may hold. */
const takesNoMark = (node: PmNode) => isAtom(node) || node.type.name === "field" || node.type.name === "hardBreak";

/** True for what a block of text only cannot hold: a heading takes a field, a code block nothing but text. */
const isRefused = (node: PmNode, target: string) => isAtom(node) || (target === "codeBlock" && node.type.name === "field");

/** False while the block holds an atom that a heading may not: the guard below refuses to make it a heading. */
export const canBeHeading = (block: PmNode): boolean => !block.children.some(isAtom);

/** Meta of the guard's own transaction, which takes marks off citations. */
export const CITATION_UNMARK_META = "citationUnmark";

export const CITATION_HTML_ATTRIBUTE = "data-citation";
export const CITATION_SOURCE_HTML_ATTRIBUTE = "data-source-id";
export const CITATION_LOCATOR_HTML_ATTRIBUTE = "data-locator";

/** Attributes of a pasted citation span, or false when they are not valid. */
export function citationAttrs(element: HTMLElement): { sourceId: string; locator: string | null } | false {
  const sourceId = element.getAttribute(CITATION_SOURCE_HTML_ATTRIBUTE);
  if (!isSourceId(sourceId)) return false;
  const locator = element.getAttribute(CITATION_LOCATOR_HTML_ATTRIBUTE);
  if (locator !== null && !isAllowedText(locator, MAX_CITATION_LOCATOR_CODE_POINTS)) return false;
  return { sourceId, locator };
}

function holdsMarkedCitation(node: Fragment): boolean {
  let marked = false;
  node.descendants((child) => {
    marked ||= takesNoMark(child) && child.marks.length > 0;
    return !marked;
  });
  return marked;
}

/** A step after which a citation can carry a mark. */
function canMarkCitation(step: Step): boolean {
  if (step instanceof AddMarkStep || step instanceof AddNodeMarkStep) return true;
  if (step instanceof ReplaceStep || step instanceof ReplaceAroundStep) {
    return holdsMarkedCitation(step.slice.content);
  }
  return false;
}

const isMarkStep = (step: Step) =>
  step instanceof AddMarkStep ||
  step instanceof RemoveMarkStep ||
  step instanceof AddNodeMarkStep ||
  step instanceof RemoveNodeMarkStep;

/** Positions of the citations in `doc` that carry a mark. */
function markedCitations(doc: PmNode): number[] {
  const positions: number[] = [];
  doc.descendants((node, pos) => {
    if (takesNoMark(node) && node.marks.length > 0) positions.push(pos);
    return node.isBlock;
  });
  return positions;
}

/**
 * `doc` with every citation unmarked; `doc` itself when none is marked. Up to
 * v3 blocks are flat (a citation sits directly in a block), as in the
 * replayer's `unmarkCitations`; a box of v4 is gone through to its paragraphs.
 */
function unmarked(doc: PmNode): PmNode {
  if (markedCitations(doc).length === 0) return doc;
  const strip = (node: PmNode): PmNode => {
    if (takesNoMark(node)) return node.mark([]);
    if (node.isLeaf) return node;
    const children: PmNode[] = [];
    node.forEach((child) => children.push(strip(child)));
    return node.copy(Fragment.from(children));
  };
  return strip(doc);
}

/** True for a transaction of mark steps that marks or unmarks only citations. */
function marksOnlyCitations(tr: Transaction): boolean {
  if (!tr.docChanged || !tr.steps.flatMap(stepParts).every(isMarkStep)) return false;
  return unmarked(tr.doc).eq(unmarked(tr.before));
}

const isStructuralReplace = (step: Step) =>
  step instanceof ReplaceStep && (step.toJSON() as { structure?: boolean }).structure === true;

/**
 * The range of `doc` (the document before `step`) whose content `step` puts
 * into a heading or a code block (`target`), or null: the content of a block whose type becomes a
 * heading (`setBlockType`, `setNode`), or of the block joined into a heading
 * before it (`joinBackward`, `tr.join`).
 */
function contentIntoHeading(step: Step, doc: PmNode): { from: number; to: number; target: string } | null {
  if (step instanceof ReplaceAroundStep) {
    const target = step.slice.content.firstChild?.type.name;
    return target !== undefined && TEXT_ONLY.has(target) ? { from: step.gapFrom, to: step.gapTo, target } : null;
  }
  if (!isStructuralReplace(step)) return null;
  const { from, to, slice } = step as ReplaceStep;
  const target = doc.resolve(from).parent.type.name;
  if (slice.size !== 0 || to - from !== 2 || !TEXT_ONLY.has(target)) return null;
  const $joined = doc.resolve(to);
  return { from: to, to: $joined.end(), target };
}

/**
 * True when a step of `tr` puts into a heading content that held a citation
 * before the transaction. ProseMirror clears what a heading cannot take
 * (`clearIncompatible`) in steps of its own before that step, so the range is
 * mapped back to `tr.before`, widened over what those steps deleted at its
 * ends, and looked at there.
 */
function headingTakesCitation(tr: Transaction): boolean {
  if (!tr.steps.some((step) => step instanceof ReplaceAroundStep || isStructuralReplace(step))) return false;
  return tr.steps.some((step, i) => {
    const range = contentIntoHeading(step, tr.docs[i]!);
    if (!range) return false;
    const back = new Mapping();
    for (let j = i - 1; j >= 0; j--) back.appendMap(tr.mapping.maps[j]!.invert());
    const size = tr.before.content.size;
    const from = Math.max(0, Math.min(size, back.map(range.from, -1)));
    const to = Math.max(from, Math.min(size, back.map(range.to, 1)));
    let found = false;
    tr.before.nodesBetween(from, to, (node) => {
      found ||= isRefused(node, range.target);
      return !found;
    });
    return found;
  });
}

/** The guard's transaction that unmarks every citation of `state`, or null when none is marked. */
export function unmarkCitations(state: EditorState): Transaction | null {
  const positions = markedCitations(state.doc);
  if (positions.length === 0) return null;
  const tr = state.tr;
  // A mark step keeps every position, so the positions found stay valid.
  for (const pos of positions) tr.removeMark(pos, pos + 1);
  return tr.setMeta(CITATION_UNMARK_META, true).setMeta("addToHistory", false);
}

const guardKey = new PluginKey<null>("citationGuard");

export function createCitationGuard(): Plugin {
  return new Plugin({
    key: guardKey,
    filterTransaction: (tr) =>
      tr.getMeta(CITATION_UNMARK_META) === true ||
      isHistoryTransaction(tr) ||
      !(marksOnlyCitations(tr) || headingTakesCitation(tr)),
    appendTransaction: (transactions, _old, state) => {
      const touched = transactions.some(
        (tr) => tr.getMeta(CITATION_UNMARK_META) !== true && tr.steps.flatMap(stepParts).some(canMarkCitation),
      );
      return touched ? unmarkCitations(state) : null;
    },
  });
}

export const Citation = Node.create({
  name: CITATION,
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      sourceId: {
        isRequired: true,
        parseHTML: (element: HTMLElement) => element.getAttribute(CITATION_SOURCE_HTML_ATTRIBUTE),
        renderHTML: (attributes: Record<string, unknown>) => ({
          [CITATION_SOURCE_HTML_ATTRIBUTE]: attributes.sourceId,
        }),
      },
      locator: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute(CITATION_LOCATOR_HTML_ATTRIBUTE),
        renderHTML: (attributes: Record<string, unknown>) =>
          typeof attributes.locator === "string" ? { [CITATION_LOCATOR_HTML_ATTRIBUTE]: attributes.locator } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: `span[${CITATION_HTML_ATTRIBUTE}]`, getAttrs: (element) => (citationAttrs(element) ? null : false) }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes({ [CITATION_HTML_ATTRIBUTE]: "" }, HTMLAttributes)];
  },

  addProseMirrorPlugins() {
    // ED-105: ":31" typed right after a citation becomes its page.
    return [createCitationGuard(), createCitationPage(CITATION)];
  },

  onCreate() {
    const tr = unmarkCitations(this.editor.state);
    if (tr && !this.editor.isDestroyed) this.editor.view.dispatch(tr.setMeta("preventUpdate", true));
  },
});
