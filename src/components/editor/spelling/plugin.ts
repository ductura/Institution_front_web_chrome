/**
 * ProseMirror side of the spelling check (E§3.6 rich, WEB-1104): wavy
 * underline on words the dictionary does not know, only while writing, never in
 * code blocks, foreign-language text or links. The Tiptap extension carries the
 * controller; commands below act on a state or view.
 */
import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { AddMarkStep, RemoveMarkStep, ReplaceAroundStep, ReplaceStep } from "@tiptap/pm/transform";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

import { asAppChange } from "../origin/origin-tracker";
import type { SpellingController } from "./controller";
import { scanBlock, type Hit, type Skip } from "./words";

export const SPELL_CLASS = "ductura-sp";
/** Wavy underline from the inventory: 1 px, offset 3 px, --error. Inline, so no global stylesheet is needed. */
const UNDERLINE = "text-decoration: underline wavy var(--error); text-decoration-thickness: 1px; text-underline-offset: 3px; cursor: pointer;";
const REFRESH = "ductura-spelling-refresh";
/** Marks whose text the check leaves alone: a foreign language and links. */
const SKIPPED_MARKS = new Set(["lang", "link"]);

export type SpellHit = Hit & { pos: number };
type PluginState = { set: DecorationSet; hits: readonly SpellHit[]; writing: boolean };

export const spellingKey = new PluginKey<PluginState>("ductura-spelling");

/** Text of a text block with one U+FFFC per atom, so offsets equal positions. */
function blockText(node: PMNode): { text: string; skips: Skip[] } {
  let text = "";
  const skips: Skip[] = [];
  node.forEach((child) => {
    if (child.isText) {
      if (child.marks.some((m) => SKIPPED_MARKS.has(m.type.name))) skips.push([text.length, text.length + child.nodeSize]);
      text += child.text ?? "";
    } else text += "￼".repeat(child.nodeSize);
  });
  return { text, skips };
}

/** The hits of one text block at `pos`, or none for a code block's or a non-text block's content (`descendants` contract). */
function scanTextblock(node: PMNode, pos: number, c: SpellingController, speller: NonNullable<SpellingController["speller"]>, into: SpellHit[]): void {
  const { text, skips } = blockText(node);
  for (const h of scanBlock(text, skips, { speller, known: c.knownWords, names: c.names })) {
    into.push({ ...h, pos: pos + 1 + h.from });
  }
}

export function computeHits(doc: PMNode, c: SpellingController, writing: boolean): SpellHit[] {
  const speller = c.speller;
  if (!speller || !c.isOn || !writing) return [];
  const hits: SpellHit[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "codeBlock" || node.type.spec.code) return false;
    if (!node.isTextblock) return true;
    scanTextblock(node, pos, c, speller, hits);
    return false;
  });
  return hits;
}

/**
 * The hits after `tr`, found by scanning only the text blocks the transaction touched (ED-DJELOMICNO-CRTANJE: a scan of
 * the whole chapter on every key was a third of the time of a key on 30 000 words). The hits of every other block are the
 * previous ones, moved to their new positions: a block no step touched has the same text, marks and neighbours, and
 * `scanBlock` reads nothing but the text of its own block. A step this cannot place (anything but a replace or a mark
 * step) gives `null`: the caller takes the full scan, `computeHits`.
 */
export function updateHits(prev: readonly SpellHit[], tr: Transaction, c: SpellingController): { hits: SpellHit[]; ranges: (readonly [number, number])[]; fresh: SpellHit[] } | null {
  const speller = c.speller;
  if (!speller || !c.isOn) return null;
  const touched: [number, number][] = [];
  for (let i = 0; i < tr.steps.length; i++) {
    const step = tr.steps[i]!;
    const rest = tr.mapping.slice(i + 1);
    const add = (from: number, to: number) => touched.push([rest.map(from, -1), rest.map(to, 1)]);
    if (step instanceof ReplaceStep || step instanceof ReplaceAroundStep) {
      tr.mapping.maps[i]!.forEach((_os, _oe, ns, ne) => add(ns, ne));
    } else if (step instanceof AddMarkStep || step instanceof RemoveMarkStep) {
      const { from, to } = step as unknown as { from: number; to: number };
      add(from, to);
    } else return null;
  }
  const doc = tr.doc;
  const size = doc.content.size;
  const dirty = new Map<number, PMNode>();
  for (const [from, to] of touched) {
    doc.nodesBetween(Math.max(0, Math.min(size, from - 1)), Math.max(0, Math.min(size, to + 1)), (node, pos) => {
      if (node.type.name === "codeBlock" || node.type.spec.code) return false;
      if (!node.isTextblock) return true;
      dirty.set(pos, node);
      return false;
    });
  }
  const ranges = [...dirty].map(([pos, node]) => [pos, pos + node.nodeSize] as const);
  const hits: SpellHit[] = [];
  for (const h of prev) {
    const mapped = tr.mapping.mapResult(h.pos, 1);
    if (mapped.deleted) continue;
    if (ranges.some(([from, to]) => mapped.pos >= from && mapped.pos < to)) continue;
    hits.push({ ...h, pos: mapped.pos });
  }
  const fresh: SpellHit[] = [];
  for (const [pos, node] of dirty) scanTextblock(node, pos, c, speller, fresh);
  return { hits: [...hits, ...fresh].sort((x, y) => x.pos - y.pos), ranges, fresh };
}

const decorationOf = (h: SpellHit) => Decoration.inline(h.pos, h.pos + h.word.length, { class: SPELL_CLASS, "data-spell": "1", style: UNDERLINE });

const build = (doc: PMNode, hits: readonly SpellHit[], writing: boolean): PluginState => ({
  hits, writing,
  set: DecorationSet.create(doc, hits.map(decorationOf)),
});

/** The state after an edit: the old decorations moved, those of the rescanned blocks replaced by the new ones. */
function rebuild(prev: PluginState, tr: Transaction, update: NonNullable<ReturnType<typeof updateHits>>): PluginState {
  let set = prev.set.map(tr.mapping, tr.doc);
  for (const [from, to] of update.ranges) set = set.remove(set.find(from, to));
  return { hits: update.hits, writing: prev.writing, set: set.add(tr.doc, update.fresh.map(decorationOf)) };
}

export type SpellingOptions = { controller: SpellingController | null };

/**
 * The plugin itself, for an editor that already runs (ED-PRAVOPIS: the work page registers it on the
 * live editor). `writing` says whether the editor takes typing now; a read-only view marks nothing.
 */
export function spellingPlugin(controller: SpellingController, writing: () => boolean): Plugin<PluginState> {
  return new Plugin<PluginState>({
    key: spellingKey,
    state: {
      init: (_c, state) => build(state.doc, computeHits(state.doc, controller, writing()), writing()),
      apply: (tr, prev, _old, next) => {
        const now = writing();
        if (!tr.docChanged && !tr.getMeta(REFRESH) && now === prev.writing) return prev;
        // A plain edit while writing touches a few blocks: rescan those only. A refresh (dictionary or switch changed) or
        // a change of `writing` rescans everything.
        if (tr.docChanged && !tr.getMeta(REFRESH) && now === prev.writing && now) {
          const update = updateHits(prev.hits, tr, controller);
          if (update) return rebuild(prev, tr, update);
        }
        return build(next.doc, computeHits(next.doc, controller, now), now);
      },
    },
    props: { decorations: (state) => spellingKey.getState(state)?.set ?? null },
    view: (view: EditorView) => {
      const off = controller.subscribe(() => {
        if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(REFRESH, true).setMeta("addToHistory", false));
      });
      void controller.ensureLoaded();
      return { destroy: off };
    },
  });
}

export const Spelling = Extension.create<SpellingOptions>({
  name: "spelling",
  addOptions() { return { controller: null }; },
  addProseMirrorPlugins() {
    const controller = this.options.controller;
    if (!controller) return [];
    return [spellingPlugin(controller, () => this.editor.isEditable)];
  },
});

export const hitsOf = (state: EditorState): readonly SpellHit[] => spellingKey.getState(state)?.hits ?? [];

/** The marked word under (or touching) a position, nearest first. */
export function hitAt(state: EditorState, pos: number): SpellHit | null {
  const near = hitsOf(state).filter((h) => h.pos <= pos && pos <= h.pos + h.word.length);
  return near.sort((a, b) => Math.abs(a.pos - pos) - Math.abs(b.pos - pos))[0] ?? null;
}

/** The next marked word after the caret, wrapping to the first. */
export function nextHit(state: EditorState): { hit: SpellHit; index: number; total: number } | null {
  const hits = hitsOf(state);
  if (!hits.length) return null;
  const at = state.selection.from;
  const hit = hits.find((h) => h.pos > at) ?? hits[0]!;
  return { hit, index: hits.indexOf(hit), total: hits.length };
}

export function selectHit(state: EditorState, hit: SpellHit): Transaction {
  return state.tr.setSelection(TextSelection.create(state.doc, hit.pos, hit.pos + hit.word.length)).scrollIntoView();
}

/** Puts a suggestion in place of the word, keeping the text's marks. */
export function replaceHit(state: EditorState, hit: SpellHit, replacement: string): Transaction {
  // The dictionary's word, chosen by a click: no kind of origin (ORIG-VRSTA-WEB).
  return asAppChange(state.tr.insertText(replacement, hit.pos, hit.pos + hit.word.length));
}
