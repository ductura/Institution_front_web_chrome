// ED-82 / PERF-4: the ProseMirror plugin behind HintsHost. A typed key only maps the hints and their decorations
// through the transaction (cheap); the full findHints pass runs once the typing pauses, through the REFRESH meta.
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import type { Mapping } from "@tiptap/pm/transform";

import type { loadTerms } from "../right/pregled-model";
import { findHints, type Hint, type HintKind } from "./hints-model";
import styles from "./Hints.module.css";

export type HintsState = { readonly hints: Hint[]; set: DecorationSet; stale: boolean };
export const KEY = new PluginKey<HintsState>("ductusHints");
export const REFRESH = "ductusHintsRefresh";
/** Quiet time after the last text change before the hints are found again. */
export const RECOMPUTE_MS = 300;

export type Read = { enabled: ReadonlySet<HintKind>; glossary: ReturnType<typeof loadTerms>; transOk: ReadonlySet<string> };

/**
 * ED-CIJELI (r.519, prototype text2.js KINDS level 3): the sentences marked "Tvrdnja traži izvor" and "Duga rečenica",
 * for the list "Na ovom mjestu" of MarksHost. Empty while the work cannot be written or before the hints plugin is on.
 */
export function adviceRanges(state: EditorState): { kind: "claim" | "long"; from: number; to: number }[] {
  const hints = KEY.getState(state)?.hints ?? [];
  return hints.flatMap((h) => (h.kind === "claim" || h.kind === "long" ? [{ kind: h.kind, from: h.from, to: h.to }] : []));
}

function compute(state: EditorState, read: () => Read): HintsState {
  const hints = findHints(state.doc, read());
  const set = DecorationSet.create(state.doc, hints.map((h) => Decoration.inline(h.from, h.to, { class: styles.hint ?? "hint", "data-hint": h.kind })));
  return { hints, set, stale: false };
}

/**
 * The state after an edit. The hint list moves along with the edit, but only when somebody reads it (a click on a hint,
 * the list "Na ovom mjestu"); the decorations move at once. A key then costs the decorations only (PERF-4).
 */
function moved(prev: HintsState, mapping: Mapping, doc: PmNode): HintsState {
  let mapped: Hint[] | undefined;
  return { get hints() { return mapped ??= mapHints(prev.hints, mapping); }, set: prev.set.map(mapping, doc), stale: true };
}

/** The hints of the previous text move along with an edit; a hint whose text was removed is dropped until the next pass. */
function mapHints(hints: Hint[], mapping: { map: (pos: number, assoc?: number) => number }): Hint[] {
  return hints.flatMap((h) => {
    const from = mapping.map(h.from, 1);
    const to = mapping.map(h.to, -1);
    return to > from ? [{ ...h, from, to } as Hint] : [];
  });
}

export function hintsPlugin(read: () => Read, editable: () => boolean) {
  return new Plugin<HintsState>({
    key: KEY,
    state: {
      init: (_, state) => compute(state, read),
      apply: (tr, value, _old, state) => {
        if (tr.getMeta(REFRESH)) return compute(state, read);
        if (!tr.docChanged) return value;
        return moved(value, tr.mapping, tr.doc);
      },
    },
    view: () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      return {
        update(view, prev) {
          // Each text change restarts the wait; the refresh transaction clears `stale`, so it does not loop.
          if (view.state.doc === prev.doc || !KEY.getState(view.state)?.stale) return;
          clearTimeout(timer);
          timer = setTimeout(() => {
            timer = undefined;
            if (view.isDestroyed || !KEY.getState(view.state)?.stale) return;
            view.dispatch(view.state.tr.setMeta(REFRESH, true).setMeta("addToHistory", false));
          }, RECOMPUTE_MS);
        },
        destroy() { clearTimeout(timer); timer = undefined; },
      };
    },
    props: {
      decorations(state) { return editable() ? KEY.getState(state)?.set ?? null : null; },
    },
  });
}
