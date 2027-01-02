// ED-POB-21: the findings the panel lists are underlined where they stand in the text.
// Only findings with an exact place are drawn; a finding without one stays in the list only.
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Editor } from "@tiptap/react";
import { useEffect, useState, type RefObject } from "react";
import { blockPosition } from "@/editor";

import type { Finding } from "./checks";
import styles from "./FindingList.module.css";
import { findingRange } from "./model";

export const underlineKey = new PluginKey<DecorationSet>("ductusReviewUnderline");

export function underlinesFor(doc: PmNode, findings: readonly Finding[]): DecorationSet {
  const marks: Decoration[] = [];
  for (const finding of findings) {
    if (finding.offset === undefined) continue;
    const pos = finding.blockId ? blockPosition(doc, finding.blockId) : finding.pos;
    if (pos === null || pos >= doc.content.size) continue;
    const block = doc.nodeAt(pos);
    // The live block is checked again, so an answer that is out of date never underlines other words.
    const range = block && findingRange(block, pos, finding);
    if (range) marks.push(Decoration.inline(range.from, range.to, { class: styles.underline ?? "", "data-finding": finding.kind, "data-finding-id": finding.id }, { text: doc.textBetween(range.from, range.to) }));
  }
  return DecorationSet.create(doc, marks);
}

// The card a click on an underline asked for, kept until a list shows it: the click may also open the list.
let wanted: string | null = null;
const listeners = new Set<() => void>();

// The card opens only after this wait, so that a double click selects the word and typing right
// after a click stays in the text. The window gives the focus back to the text when it closes.
const OPEN_DELAY = 300;
let timer: ReturnType<typeof setTimeout> | undefined;
const cancelOpen = () => clearTimeout(timer);

const underlinePlugin = (open?: () => void) => new Plugin<DecorationSet>({
  key: underlineKey,
  view: () => ({
    update: (view, previous) => { if (!view.state.doc.eq(previous.doc)) cancelOpen(); },
    destroy: cancelOpen,
  }),
  state: {
    init: () => DecorationSet.empty,
    apply: (tr, set) => {
      const findings = tr.getMeta(underlineKey) as readonly Finding[] | undefined;
      if (findings) return underlinesFor(tr.doc, findings);
      if (!tr.docChanged) return set;
      // An underline goes as soon as its own words are changed.
      const next = set.map(tr.mapping, tr.doc);
      return next.remove(next.find().filter((mark) => tr.doc.textBetween(mark.from, mark.to) !== mark.spec.text));
    },
  },
  props: {
    decorations: (state) => underlineKey.getState(state),
    handleDOMEvents: {
      mousedown: () => { cancelOpen(); return false; },
      keydown: () => { cancelOpen(); return false; },
    },
    handleClick: (_view, _pos, event) => {
      const id = event.target instanceof Element ? event.target.closest("[data-finding-id]")?.getAttribute("data-finding-id") : null;
      if (!id) return false;
      cancelOpen();
      timer = setTimeout(() => {
        wanted = id;
        open?.();
        listeners.forEach((listener) => listener());
      }, OPEN_DELAY);
      return false; // The cursor still goes where the writer clicked.
    },
  },
});

/** Draws the underlines of the listed findings. They stay in the text after the list closes, because the
 * list is a window over the text. `answer` changes when the checks have answered again, `shown` when a mark
 * or the scope does. */
export function useUnderlines(editor: Editor, shown: readonly Finding[], answer: unknown, open?: () => void): void {
  const ids = shown.map((finding) => finding.id).join("\n");
  useEffect(() => {
    if (answer === null || answer === undefined || editor.isDestroyed) return;
    if (!underlineKey.getState(editor.state)) editor.registerPlugin(underlinePlugin(open));
    editor.view.dispatch(editor.state.tr.setMeta(underlineKey, shown).setMeta("addToHistory", false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `shown` is a new array on every render; `ids` says when it differs.
  }, [editor, ids, answer]);
}

/** Brings the card of a clicked underline into view and gives it the focus, once `list` holds it. */
export function useClickedFinding(list: RefObject<HTMLElement | null>, shown: readonly Finding[]): void {
  const [clicks, setClicks] = useState(0);
  const ids = shown.map((finding) => finding.id).join("\n");
  useEffect(() => {
    const listener = () => setClicks((n) => n + 1);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);
  useEffect(() => {
    if (wanted === null) return;
    const card = [...(list.current?.querySelectorAll<HTMLElement>("li[data-finding-id]") ?? [])].find((item) => item.dataset.findingId === wanted);
    if (!card) return;
    wanted = null;
    card.scrollIntoView?.({ block: "nearest" });
    card.focus();
  }, [list, ids, clicks]);
}
