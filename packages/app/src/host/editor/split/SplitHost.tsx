"use client";

// ED-POB-71: "Drugi dio rada" from Prikaz. On a wide window it is a column beside the place of writing, at or below the
// width where the right panel is a drawer it is a drawer over the text instead, so two columns never squeeze the sheet.
import type { Editor } from "@tiptap/core";
import { Button, Drawer, Select, cssZoomOf } from "@ductura/ui";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";

import sheet from "@/components/editor/EditorPage.module.css";
import { takeEsc } from "@/components/editor/esc-layers";
import manuscript from "@/components/editor/layout-prefs/StudentManuscript.module.css";
import { atMost } from "@/components/editor/layout/EditorShell";
import { BREAKPOINTS } from "@/components/editor/layout/layout-settings";
import { onSplitChange, setSplitOpen, useSplitOpen } from "@/components/editor/split/split-open";
import { useSheetTheme } from "@/components/shell/useSheetTheme";

import { markDucturaCopy } from "../../../../../editor-core/src/editor/paste-claim";
import { numberedHeadings, type NumberedHeading } from "../../../../../editor-core/src/outline/index.ts";
import { createApi } from "../../../../../../src/client/api";
import { readAttachment } from "../../../../../../src/client/work-attachments";
import { splitHr as t } from "./messages.hr";
import { openSplitView, type SplitView } from "./split-view";
import styles from "./Split.module.css";

const narrowQuery = atMost(BREAKPOINTS.panel);
const wideOnServer = () => false;
const START = "start";

/** The part being read: the last heading at or above the top of the view, or none before the first one. */
function partAt(view: SplitView["view"], box: HTMLElement, headings: readonly NumberedHeading[]): number {
  const line = box.getBoundingClientRect().top + 48;
  let low = 0;
  let high = headings.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    const dom = view.nodeDOM(headings[middle]!.pos);
    if (dom instanceof HTMLElement && dom.getBoundingClientRect().top <= line) low = middle + 1; else high = middle;
  }
  return low - 1;
}

/**
 * The browser keeps one undo list for the page: Ctrl+Z pressed anywhere outside a field takes back the last words of the
 * main text. While the person is in this view, neither the keys nor the browser's own menu may do that. The column takes
 * the focus wherever it is clicked; the drawer is modal, so with no focus at all the person is still in it.
 */
function keepMainText(around: HTMLElement): () => void {
  const drawer = around.closest("dialog");
  const inView = () => {
    const active = document.activeElement;
    return drawer ? active === null || active === document.body || drawer.contains(active) : around.contains(active);
  };
  const keys = (event: KeyboardEvent) => {
    if (inView() && (event.ctrlKey || event.metaKey) && !event.altKey && /^[zy]$/i.test(event.key)) event.preventDefault();
  };
  const input = (event: Event) => {
    if (event instanceof InputEvent && event.inputType.startsWith("history") && inView()) { event.preventDefault(); event.stopPropagation(); }
  };
  window.addEventListener("keydown", keys, true);
  window.addEventListener("beforeinput", input, true);
  return () => {
    window.removeEventListener("keydown", keys, true);
    window.removeEventListener("beforeinput", input, true);
  };
}

/**
 * The sheet is drawn smaller beside the column, so the same scroll offset would show another place. The paragraph being
 * written, or the first one in sight, stays where the person sees it. Only the stage scrolls; the caret is not touched.
 * The stage scrolls smoothly by itself, so the correction goes without it: a next switch must not measure a place on the way.
 */
function keepPlace(editor: Editor): () => void {
  let frame = 0;
  let held: { readonly block: Element; readonly y: number } | null = null;
  const release = onSplitChange(() => {
    const stage = editor.isDestroyed ? null : editor.view.dom.closest<HTMLElement>("main");
    if (!stage) return;
    const seen = stage.getBoundingClientRect();
    const blocks = Array.from(editor.view.dom.children);
    const inSight = (block: Element | undefined) => {
      const box = block?.getBoundingClientRect();
      return box !== undefined && box.bottom > seen.top && box.top < seen.bottom;
    };
    const own = blocks.find((block) => block.contains(editor.view.domAtPos(editor.state.selection.from).node));
    const kept = inSight(own) ? own : blocks.find(inSight);
    // A switch right after another one comes before the correction: the place is still the one held for the first.
    if (!held?.block.isConnected) held = kept ? { block: kept, y: kept.getBoundingClientRect().top } : null;
    if (!held) return;
    const { block, y } = held;
    cancelAnimationFrame(frame);
    // The scale of the sheet follows the new width in the frame after the column is drawn.
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => {
      held = null;
      if (block.isConnected) stage.scrollBy({ top: (block.getBoundingClientRect().top - y) / cssZoomOf(stage), behavior: "instant" });
    }); });
  });
  return () => { release(); cancelAnimationFrame(frame); };
}

function SplitText({ editor, documentId, select }: { editor: Editor; documentId: string; select: RefObject<HTMLSelectElement | null> }) {
  const theme = useSheetTheme();
  const box = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const split = useRef<SplitView | null>(null);
  const [headings, setHeadings] = useState<readonly NumberedHeading[]>(() => numberedHeadings(editor.state.doc));
  const latest = useRef(headings);
  const [part, setPart] = useState(-1);

  useEffect(() => {
    const element = host.current;
    const scroll = box.current;
    if (!element || !scroll) return;
    let client: ReturnType<typeof createApi> | null = null;
    let frame = 0;
    const read = () => { frame = 0; if (split.current) setPart(partAt(split.current.view, scroll, latest.current)); };
    const later = () => { frame ||= requestAnimationFrame(read); };
    split.current = openSplitView(element, editor, (id) => readAttachment(client ??= createApi(), id), (doc) => {
      const next = numberedHeadings(doc);
      const same = next.length === latest.current.length && next.every((one, i) => one.title === latest.current[i]!.title && one.number === latest.current[i]!.number);
      latest.current = next;
      if (!same) setHeadings(next);
      later();
    });
    // A copied passage is this work's own text, as from the main sheet.
    const copied = (event: ClipboardEvent) => markDucturaCopy(event, documentId);
    const release = keepMainText(scroll.closest<HTMLElement>("[data-split-view]")!);
    scroll.addEventListener("copy", copied);
    scroll.addEventListener("scroll", later, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      release();
      scroll.removeEventListener("copy", copied);
      scroll.removeEventListener("scroll", later);
      split.current?.destroy();
      split.current = null;
    };
  }, [editor, documentId]);

  const goTo = (value: string) => {
    const scroll = box.current;
    if (!scroll || !split.current) return;
    if (value === START) { scroll.scrollTop = 0; return; }
    const dom = split.current.view.nodeDOM(latest.current[Number(value)]?.pos ?? -1);
    if (!(dom instanceof HTMLElement)) return;
    scroll.scrollTop += (dom.getBoundingClientRect().top - scroll.getBoundingClientRect().top) / cssZoomOf(scroll) - 20;
    // The last parts can be too short to reach the top; the choice still names the one asked for.
    setPart(Number(value));
  };
  const options = useMemo(() => [{ value: START, label: t.start },
    ...headings.map(({ number, title }, i) => ({ value: String(i), label: [number, title || t.untitled].filter(Boolean).join(" ") }))], [headings]);

  return <>
    <div className={styles.pick} data-split-pick="" ref={(element) => { select.current = element?.querySelector("select") ?? null; }}>
      {headings.length > 0
        ? <Select label={t.pick} options={options} value={part < 0 ? START : String(part)} onChange={(event) => goTo(event.target.value)} />
        : <p className={styles.note}>{t.empty}</p>}
      <p className={styles.note}>{t.readOnly}</p>
    </div>
    <div ref={box} className={styles.scroll} data-work-scroll="">
      <article className={`sheet ${sheet.sheet} ${manuscript.paper} ${styles.paper}`} data-sheet-theme={theme}>
        <div className="editor-surface"><div ref={host} /></div>
      </article>
    </div>
  </>;
}

export function SplitHost({ editor, documentId }: { editor: Editor | null; documentId: string }) {
  const open = useSplitOpen();
  const narrow = useSyncExternalStore(narrowQuery.subscribe, narrowQuery.snapshot, wideOnServer);
  const select = useRef<HTMLSelectElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const column = open && !narrow && editor !== null;
  const close = () => setSplitOpen(false);

  useEffect(() => editor ? keepPlace(editor) : undefined, [editor]);
  // The next work starts with one view.
  useEffect(() => close, [documentId]);
  // The menu gives the focus back to its button first; from there it goes to the choice of the part, and back on closing.
  useEffect(() => {
    if (!column) return;
    const timer = setTimeout(() => {
      opener.current ??= document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      select.current?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [column]);
  // A window made narrow turns the column into a drawer; the way back stays the same until the view is closed.
  useEffect(() => {
    if (!open) return;
    return () => {
      const back = opener.current;
      opener.current = null;
      const active = document.activeElement;
      if (back?.isConnected && (active === null || active === document.body || active.closest("[data-split-view]"))) setTimeout(() => back.focus(), 0);
    };
  }, [open]);

  if (!open || !editor) return null;
  const text = <SplitText editor={editor} documentId={documentId} select={select} />;
  if (narrow) return <Drawer side="right" open title={t.title} closeLabel={t.close} onClose={close}>
    {/* The editor's drawers keep only the ✕ of their head in sight, so the name is drawn beside it. */}
    <div className={styles.drawer} data-split-view=""><p className={styles.drawerTitle} aria-hidden="true">{t.title}</p>{text}</div>
  </Drawer>;
  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
    takeEsc(event.nativeEvent);
    close();
  };
  return <section className={styles.column} data-split-view="" tabIndex={-1} aria-label={t.title} onKeyDown={onKeyDown}>
    <div className={styles.head}>
      <h2 className={styles.title}>{t.title}</h2>
      <Button tone="quiet" aria-label={t.close} title={`${t.close} (Esc)`} onClick={close}>✕</Button>
    </div>
    {text}
  </section>;
}
