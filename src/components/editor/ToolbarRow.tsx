"use client";

import { ContextMenu, type MenuEntry, type MenuPoint } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import styles from "./help/EditorHelp.module.css";

/**
 * The tools that move into "Više" below 1051 px, the first one folded first (the prototype's fit() in toolbar2.js drops the
 * least needed tool first and keeps one 44 px row). The formatting icon bar folds itself (toolbar-fit); "Pomoć" stays,
 * because its list opens inside the row.
 */
export const FOLD_ORDER = ["print", "focus", "find", "export", "view", "char", "counters", "dictate", "marks", "hole", "comment", "cite", "read", "ctx", "edit", "insert"] as const;
/** "Pregled ispisa" is the host's phone button (data-print-open), the others carry data-tool. */
const selectorOf = (key: string) => key === "print" ? ":scope > [data-print-open]"
  : key === "counters" ? ":scope > [data-counters]"
  : key === "ctx" ? ":scope > :first-child [data-ctx]"
  : key === "dictate" ? ':scope > [role="group"]:not([data-counters])'
  : `:scope > [data-tool="${key}"]`;
/** A group (counters, dictation) is run by its first button. */
const clickable = (el: HTMLElement) => el.getAttribute("role") === "group" || el.hasAttribute("data-ctx") ? el.querySelector<HTMLElement>("button") ?? el : el;
const NARROW = "not all and (min-width: 1051px)";

type Folded = { key: string; label: string };

const labelOf = (el: HTMLElement) => (clickable(el).textContent ?? el.getAttribute("title") ?? "").replace(/▾/g, "").trim() || (el.getAttribute("title") ?? "");

/** The editor's tools row: one line, and what does not fit goes into one "Više" menu instead of wrapping or scrolling. */
export function ToolbarRow({ children, more }: { children: ReactNode; more: string }) {
  const row = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [folded, setFolded] = useState<Folded[]>([]);
  const [anchor, setAnchor] = useState<MenuPoint | null>(null);

  const set = useCallback((out: Folded[]) => {
    setFolded((was) => was.length === out.length && was.every((w, i) => w.key === out[i]?.key && w.label === out[i]?.label) ? was : out);
  }, []);
  const fit = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const tools = FOLD_ORDER.map((key) => ({ key, node: el.querySelector<HTMLElement>(selectorOf(key)) }))
      .filter((t): t is { key: (typeof FOLD_ORDER)[number]; node: HTMLElement } => t.node !== null);
    tools.forEach((t) => t.node.removeAttribute("data-folded"));
    // A tool the look hides anyway (the print button above 640 px) takes no room and is not listed.
    for (let i = tools.length - 1; i >= 0; i--) if (getComputedStyle(tools[i]!.node).display === "none") tools.splice(i, 1);
    if (!window.matchMedia(NARROW).matches) { el.removeAttribute("data-overflow"); set([]); return; }
    el.setAttribute("data-overflow", "");
    // Measured with the icon bar at its natural width; it shrinks and folds itself afterwards.
    el.setAttribute("data-measuring", "");
    // "Više" counts as taken while measuring, so showing it later cannot change the answer.
    if (button.current) button.current.hidden = false;
    const over = () => el.scrollWidth > el.clientWidth + 1;
    const out: Folded[] = [];
    for (const t of tools) {
      if (!over()) break;
      t.node.setAttribute("data-folded", "yes");
      out.push({ key: t.key, label: labelOf(t.node) });
    }
    el.removeAttribute("data-measuring");
    set(out);
  }, [set]);

  // After the children render again; a frame later, so a change here cannot chain into another render at once.
  useEffect(() => {
    const frame = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(frame);
  });
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => fit());
    watch?.observe(el);
    // The context button ("Naslov") comes and goes with the caret: measure again a frame later.
    let frame = 0;
    const changes = new MutationObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); });
    changes.observe(el, { childList: true, subtree: true });
    const media = window.matchMedia(NARROW);
    media.addEventListener("change", fit);
    window.addEventListener("resize", fit);
    void document.fonts?.ready.then(fit);
    return () => { cancelAnimationFrame(frame); changes.disconnect(); watch?.disconnect(); media.removeEventListener("change", fit); window.removeEventListener("resize", fit); };
  }, [fit]);

  /** Runs a folded tool: it is shown for one click, at the "Više" button, so a menu of its own opens there. */
  const run = (key: string) => {
    const el = row.current?.querySelector<HTMLElement>(selectorOf(key));
    const at = button.current?.getBoundingClientRect();
    if (!el || !at) return;
    el.setAttribute("data-folded", "open");
    el.style.left = `${at.left}px`;
    el.style.top = `${at.top}px`;
    el.style.height = `${at.height}px`;
    clickable(el).click();
    el.removeAttribute("data-folded");
    el.removeAttribute("style");
    fit();
  };

  const entries: MenuEntry[] = [...folded].reverse().map((f) => ({ kind: "item", id: f.key, label: f.label }));
  return (
    <div ref={row} className={styles.toolbar}>
      {children}
      <button ref={button} type="button" className={styles.more} data-more="" hidden={folded.length === 0} aria-haspopup="menu" aria-label={more}
        onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAnchor({ x: b.left, y: b.bottom }); }}>
        <span className={styles.moreWord}>{more}</span><span className={styles.moreDots} aria-hidden="true">⋯</span>
      </button>
      <ContextMenu anchor={anchor} entries={entries} label={more} onClose={() => setAnchor(null)}
        onSelect={(id) => { setAnchor(null); setTimeout(() => run(id), 0); }} />
    </div>
  );
}
