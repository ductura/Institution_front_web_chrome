"use client";

// WEB-2131 (par-e-traka): the behaviour around the @ductura/ui toolbar: the tool tip, the look of the buttons,
// "Više" and the customise dialog, the context button, the quick bar on a phone and the text size. The shell hands
// in the editor's state and commands; nothing here reads or writes the document.
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Button, ContextMenu, Dialog, EditorToolbar, type EditorToolbarGroup, type MenuEntry, type MenuPoint } from "@ductura/ui";

import { contextButton, type ContextAction, type CursorPlace } from "./context-button";
import { toolbarBehaviourHr as t } from "./messages.hr";
import { quickBarVisible, QUICK_TOOLS, QUICK_MAX_WIDTH, keyboardInset, type QuickTool } from "./quick-tools";
import { displayShortcut, showDelay, TIP_HIDE_MS, TIP_TOUCH_HIDE_MS, tipPlace, toolTip, type ToolTip } from "./tool-tip";
import { arrangeToolbar, arrangedIds, customisableIds, moveTool, resetPrefs, setLook, toggleTool, type ToolbarLook, type ToolbarPrefs } from "./toolbar-prefs";
import { nextToFold, ROW_TOOLS, rowToolKey, spansRows } from "./toolbar-fit";
import { toolbarGlyph } from "./ToolbarGlyph";
import { ReadingSettingsDialog, readingStore } from "../reading-settings/ReadingSettingsDialog";
import { readingSettingsHr } from "../reading-settings/messages.hr";
import { TOOLBAR_REQUEST_EVENT } from "../../../../../../src/components/editor/commands/toolbar-request";
import { canStep, stepZoom, zoomPercent } from "./text-size";
import styles from "./ToolbarBehaviour.module.css";

const MORE_ID = "more";
export const ToolbarMenuLayer = createContext<HTMLElement | null>(null);
export const CloseToolbarOverflow = createContext<(() => void) | null>(null);
const PHONE = "(max-width: 640px)";
const phoneMedia = () => typeof window.matchMedia === "function" ? window.matchMedia(PHONE) : null;
const onPhone = () => phoneMedia()?.matches ?? false;
const subscribePhone = (change: () => void) => {
  const media = phoneMedia();
  if (!media) return () => {};
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
};

/** The tool tip: a mouse shows it after a pause, the keyboard on focus, a touch held down. One layer for the whole toolbar. */
function useToolTip(wrap: RefObject<HTMLDivElement | null>, lookup: (label: string) => { id: string; name: string; shortcut?: string } | null) {
  const [tip, setTip] = useState<{ tip: ToolTip; left: number; top: number } | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timers = useRef<{ show?: number; hide?: number }>({});
  const warm = useRef(false);
  const rect = useRef<{ left: number; width: number; bottom: number } | null>(null);

  const clear = () => { window.clearTimeout(timers.current.show); window.clearTimeout(timers.current.hide); };
  const hide = useCallback((after = 0) => {
    window.clearTimeout(timers.current.show);
    window.clearTimeout(timers.current.hide);
    timers.current.hide = window.setTimeout(() => { setTip(null); rect.current = null; warm.current = false; }, after);
  }, []);
  const show = useCallback((button: HTMLElement, input: "mouse" | "keyboard" | "touch") => {
    const label = button.getAttribute("aria-label") ?? "";
    const found = lookup(label);
    const info = found ? toolTip(found.id, found.name, displayShortcut(found.shortcut)) : null;
    if (info === null) return;
    clear();
    timers.current.show = window.setTimeout(() => {
      const box = button.getBoundingClientRect();
      rect.current = { left: box.left, width: box.width, bottom: box.bottom };
      setTip({ top: box.bottom + 8, tip: info, left: box.left });
      warm.current = true;
    }, showDelay(input, warm.current));
  }, [lookup]);

  // Placed once drawn, so its own width is known.
  useLayoutEffect(() => {
    const el = tipRef.current;
    const box = rect.current;
    if (!tip || !el || !box) return;
    const place = tipPlace(box, { width: el.offsetWidth }, { width: window.innerWidth });
    if (place.left !== tip.left || place.top !== tip.top) setTip({ ...tip, ...place });
  }, [tip]);

  useEffect(() => {
    const root = wrap.current;
    if (!root) return;
    const buttonOf = (e: Event) => (e.target as HTMLElement | null)?.closest<HTMLElement>("button") ?? null;
    let held = false;
    const over = (e: PointerEvent) => { const b = buttonOf(e); if (b && e.pointerType === "mouse") show(b, "mouse"); };
    const out = (e: PointerEvent) => { if (buttonOf(e) && e.pointerType === "mouse") hide(TIP_HIDE_MS); };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "touch") { const b = buttonOf(e); if (b) { held = true; show(b, "touch"); } } else hide();
    };
    const up = (e: PointerEvent) => { if (e.pointerType === "touch" && held) { held = false; hide(TIP_TOUCH_HIDE_MS); } };
    const focus = (e: FocusEvent) => { const b = buttonOf(e); if (b && b.matches(":focus-visible")) show(b, "keyboard"); };
    const blur = () => hide();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") hide(); };
    const scroll = () => hide();
    root.addEventListener("pointerover", over); root.addEventListener("pointerout", out);
    root.addEventListener("pointerdown", down); root.addEventListener("pointerup", up);
    root.addEventListener("focusin", focus); root.addEventListener("focusout", blur);
    document.addEventListener("keydown", key); window.addEventListener("scroll", scroll, true);
    return () => {
      root.removeEventListener("pointerover", over); root.removeEventListener("pointerout", out);
      root.removeEventListener("pointerdown", down); root.removeEventListener("pointerup", up);
      root.removeEventListener("focusin", focus); root.removeEventListener("focusout", blur);
      document.removeEventListener("keydown", key); window.removeEventListener("scroll", scroll, true);
      clear();
    };
  }, [wrap, show, hide]);

  return tip === null ? null : (
    <div ref={tipRef} role="tooltip" className={styles.tip} style={{ top: tip.top, left: tip.left }}>
      <span className={styles.tipName}>{tip.tip.name}</span>
      {tip.tip.shortcut ? <span className={styles.kbd}>{tip.tip.shortcut}</span> : null}
      {tip.tip.description ? <p className={styles.tipText}>{tip.tip.description}</p> : null}
    </div>
  );
}

const LOOKS: readonly { id: ToolbarLook; label: string }[] = [
  { id: "icons", label: t.lookIcons }, { id: "both", label: t.lookBoth }, { id: "words", label: t.lookWords },
];

/** "Prilagodi alatnu traku": the look, and for each tool its place and whether it is on the toolbar or in Više. */
export function CustomiseToolbarDialog({ open, groups, prefs, intro, onChange, onClose }: {
  open: boolean;
  groups: readonly EditorToolbarGroup[];
  prefs: ToolbarPrefs;
  /** Which layout the person is arranging. */
  intro: "write" | "review" | "locked";
  onChange: (next: ToolbarPrefs) => void;
  onClose: () => void;
}) {
  const base = customisableIds(groups);
  const order = arrangedIds(base, prefs);
  const byId = new Map(groups.flatMap((g) => g.actions).map((a) => [a.id, a] as const));
  const introText = intro === "locked" ? t.customiseIntroLocked : intro === "review" ? t.customiseIntroReview : t.customiseIntroWrite;
  return (
    <Dialog open={open} title={t.customise} onClose={onClose}
      actions={<><Button tone="quiet" onClick={() => onChange(resetPrefs())}>{t.reset}</Button><Button onClick={onClose}>{t.done}</Button></>}>
      <p>{introText}</p>
      <p className={styles.help}>{t.customiseHelp}</p>
      <h3>{t.lookTitle}</h3>
      <div className={styles.chips} role="group" aria-label={t.lookTitle}>
        {LOOKS.map((l) => (
          <Button key={l.id} tone={prefs.look === l.id ? "primary" : "quiet"} aria-pressed={prefs.look === l.id} onClick={() => onChange(setLook(prefs, l.id))}>{l.label}</Button>
        ))}
      </div>
      <p className={styles.help}>{t.lookHelp}</p>
      <h3>{t.left}</h3>
      <ul className={styles.rows}>
        {order.map((id, i) => {
          const action = byId.get(id);
          if (!action) return null;
          const off = prefs.off.includes(id);
          return (
            <li key={id} className={styles.row}>
              <span className={styles.rowName}>{action.label}</span>
              <Button tone="quiet" aria-label={`${t.moveLeft}: ${action.label}`} disabled={i === 0} onClick={() => onChange(moveTool(base, prefs, id, -1))}>←</Button>
              <Button tone="quiet" aria-label={`${t.moveRight}: ${action.label}`} disabled={i === order.length - 1} onClick={() => onChange(moveTool(base, prefs, id, 1))}>→</Button>
              <Button tone={off ? "quiet" : "primary"} aria-pressed={!off} onClick={() => onChange(toggleTool(prefs, id))}>{off ? t.inMore : t.onToolbar}</Button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

/** The context button and its menu; hidden where the cursor has nothing of its own to offer. */
function ContextButton({ place, editable, hide = [], onAction }: {
  place: CursorPlace; editable: boolean;
  /** ED-31: actions the shell's editor cannot run yet; the button goes when none is left. */
  hide?: readonly ContextAction[];
  onAction: (id: ContextAction) => void;
}) {
  const [anchor, setAnchor] = useState<MenuPoint | null>(null);
  const layer = useContext(ToolbarMenuLayer);
  const model = contextButton(place, editable);
  const items = model?.items.filter((i) => !hide.includes(i.id as ContextAction)) ?? [];
  if (model === null || items.length === 0) return null;
  const entries: MenuEntry[] = items.map((i) => ({ kind: "item", id: i.id, label: i.checked ? `✓ ${i.label}` : i.label, hint: i.hint }));
  const menu = <ContextMenu anchor={anchor} entries={entries} label={model.label} followAnchor={Boolean(layer)} onClose={() => setAnchor(null)}
    onSelect={(id) => { setAnchor(null); onAction(id as ContextAction); }} />;
  return (
    <span className={styles.ctx}>
      <Button tone="quiet" aria-haspopup="menu" title={model.description}
        onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAnchor({ x: b.left, y: b.bottom }); }}>{model.label} ▾</Button>
      {layer ? createPortal(menu, layer) : menu}
    </span>
  );
}

export type ToolbarBehaviourProps = {
  groups: readonly EditorToolbarGroup[];
  prefs: ToolbarPrefs;
  onPrefs: (next: ToolbarPrefs) => void;
  /** Tools that do not fit the width go to Više; the shell measures and reports them (the prototype's fit()). */
  collapsed?: readonly string[];
  /** ED-30: the toolbar measures itself and folds what does not fit one row; `collapsed` is then not used. */
  fit?: boolean;
  /** The bar's accessible name (PIL-K-TRAKA keeps the one of the toolbar it replaced). */
  label?: string;
  place?: CursorPlace;
  editable: boolean;
  intro?: "write" | "review" | "locked";
  onContextAction?: (id: ContextAction) => void;
  /** ED-31: context actions the shell cannot run yet. */
  hideContext?: readonly ContextAction[];
  /** The student's remaining tools move together into Više on a phone. */
  overflowTools?: ReactNode;
};

/** The row's tools folded into Više, in the row's order. */
function foldedRowTools(wrap: HTMLElement | null, keys: readonly string[]): HTMLElement[] {
  const row = wrap?.closest<HTMLElement>("[data-student-tools]");
  if (!row || keys.length === 0) return [];
  return [...row.querySelectorAll<HTMLElement>(ROW_TOOLS)].filter((tool) => keys.includes(rowToolKey(tool)));
}

/**
 * ED-30: the tools folded into Više so the bar keeps one row. Measured before paint: a width change or a new
 * arrangement starts again from none folded, then one tool at a time goes until the bar fits.
 */
/**
 * The prototype's fit() (toolbar2.js:89): a separator with no tool shown since the one before goes, and so does the
 * last one before the spacer when nothing follows it. The writing tools of the wrap count as one tool.
 */
function hideLoneSeparators(row: HTMLElement, wrap: HTMLElement): void {
  const shown = (el: HTMLElement) => !el.hasAttribute("data-folded") && el.getClientRects().length > 0;
  let seen = false;
  let lastSep: HTMLElement | null = null;
  for (const el of row.querySelectorAll<HTMLElement>(":scope > *, :scope > [data-counters] > *")) {
    if (el.hasAttribute("data-tool-sep")) {
      el.toggleAttribute("data-orphan", !seen);
      if (seen) lastSep = el;
      seen = false;
    } else if (el.hasAttribute("data-toolbar-spacer")) {
      if (!seen) lastSep?.setAttribute("data-orphan", "");
      return;
    } else if (el === wrap) {
      seen = [...(el.querySelector('[role="toolbar"]')?.children ?? [])].some((g) => g instanceof HTMLElement && shown(g));
    } else if (!el.hasAttribute("data-counters") && shown(el)) {
      seen = true;
    }
  }
}

function useFold(wrap: RefObject<HTMLDivElement | null>, on: boolean, groups: readonly EditorToolbarGroup[], prefs: ToolbarPrefs, foldRow: boolean): string[] {
  const [folded, setFolded] = useState<string[]>([]);
  const [width, setWidth] = useState(0);
  const onBar = customisableIds(groups).filter((id) => !prefs.off.includes(id));
  const key = `${onBar.join(",")}|${prefs.look}|${prefs.order.join(",")}|${width}|${foldRow}`;
  const last = useRef(key);
  useLayoutEffect(() => {
    if (!on) return;
    const row = wrap.current?.closest<HTMLElement>("[data-student-tools]");
    // ED-CIJELI: the row's own tools fold as well (the prototype's fit() takes every `.tb[data-tid]` of #tools).
    // A folded one stays in the page, out of sight, so Više can still open it.
    const rowTools = row ? [...row.querySelectorAll<HTMLElement>(ROW_TOOLS)] : [];
    for (const tool of rowTools) tool.toggleAttribute("data-folded", foldRow && folded.includes(rowToolKey(tool)));
    if (row && wrap.current) hideLoneSeparators(row, wrap.current);
    if (last.current !== key) {
      last.current = key;
      if (folded.length > 0) { setFolded([]); return; }
    }
    const bar = wrap.current?.querySelector<HTMLElement>('[role="toolbar"]');
    if (!bar) return;
    // The prototype's fit() looks at the whole row: the menus and buttons after the formatting tools also wrap to a
    // second row, and on a wide screen the formatting groups sit in the row itself (the wrap is `display: contents`).
    // The separators are shorter than the tools and centred, so their top sits lower in the same row: not a tool.
    // An open menu or popover drawn in the row floats over the page: not a tool on a second row either.
    const tops = [...bar.children, ...(row?.children ?? [])]
      .filter((c): c is HTMLElement => c instanceof HTMLElement && c !== wrap.current && c.offsetHeight > 0 && !c.hasAttribute("data-tool-sep")
        && !["fixed", "absolute"].includes(getComputedStyle(c).position))
      .map((c) => c.getBoundingClientRect().top);
    if (!spansRows(tops)) return;
    // A tool the page hides by itself (the help button on a wide screen) is not on the bar to fold.
    const rowIds = foldRow ? rowTools.filter((tool) => tool.hasAttribute("data-folded") || tool.offsetHeight > 0).map(rowToolKey) : [];
    const next = nextToFold([...onBar, ...rowIds], folded);
    if (next !== null) setFolded([...folded, next]);
  });
  useEffect(() => {
    // The row, not only the formatting tools: the bar's own width does not change while the row's tools wrap.
    const el = wrap.current?.closest<HTMLElement>("[data-student-tools]") ?? wrap.current;
    if (!on || !el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const w = Math.round(entry?.contentRect.width ?? 0);
      setWidth((prev) => (prev === w ? prev : w));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [wrap, on]);
  return folded;
}

/** The toolbar with its tool tips, look, Više, customising and context button. */
export function ToolbarWithBehaviour({ groups, prefs, onPrefs, collapsed = [], fit = false, label, place = { kind: "text" }, editable, intro = "write", onContextAction, hideContext, overflowTools }: ToolbarBehaviourProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const overflow = useRef<HTMLDivElement>(null);
  const overflowId = useId();
  const phone = useSyncExternalStore(subscribePhone, onPhone, () => false);
  const compact = phone && overflowTools !== undefined;
  const [customising, setCustomising] = useState(false);
  const [readingOpen, setReadingOpen] = useState(false);
  const [moreAt, setMoreAt] = useState<MenuPoint | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileTop, setMobileTop] = useState<number | null>(null);
  const [menuLayer, setMenuLayer] = useState<HTMLDivElement | null>(null);
  const folded = useFold(wrap, fit, groups, prefs, !compact);
  const arranged = arrangeToolbar(groups, prefs, fit ? folded.filter((id) => !id.startsWith("row:")) : collapsed);
  const rowFolded = fit && !compact ? folded.filter((id) => id.startsWith("row:")) : [];
  const moreGroup: EditorToolbarGroup = { id: "more", label: t.more, actions: [{
    // ED-CIJELI: the prototype's `#tbMore` is three dots with its small ▾ (toolbar2.js 79).
    id: MORE_ID, label: t.more, icon: "chevronDown", visual: toolbarGlyph("more"),
    popup: compact ? "dialog" : undefined,
    expanded: compact ? mobileOpen : undefined,
    controls: compact ? overflowId : undefined,
    onSelect: () => {
      const button = wrap.current?.querySelector<HTMLButtonElement>(`button[aria-label="${t.more}"]`);
      moreButton.current = button ?? null;
      button?.focus();
      const b = button?.getBoundingClientRect();
      if (compact && overflow.current) {
        setMobileTop(b?.bottom ?? 0);
        overflow.current.togglePopover();
        return;
      }
      setMoreAt(b ? { x: b.left, y: b.bottom } : { x: 0, y: 0 });
    },
  }] };
  const drawn = [...arranged.groups, moreGroup];

  const lookup = useCallback((label: string) => {
    const all = [...groups.flatMap((g) => g.actions), ...moreGroup.actions];
    const found = all.find((a) => a.label === label);
    return found ? { id: found.id, name: found.label, shortcut: found.shortcut } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups]);
  const tip = useToolTip(wrap, lookup);

  // ED-CIJELI: Alt+F10 moves focus to this bar's roving stop (prototype toolbar2 `X.hooks.key`). Captured first, so the
  // page's shortcut handler (which can only reach the command button) finds the key already taken. Esc returns to the text.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.key !== "F10" || e.defaultPrevented) return;
      if (document.querySelector("dialog:modal") !== null) return;
      const stop = wrap.current?.querySelector<HTMLElement>('[role="toolbar"] [tabindex="0"]:not(:disabled)');
      if (!stop) return;
      e.preventDefault();
      stop.focus();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  // ED-CIJELI: the palette's "Prilagodi alatnu traku" (toolbar2.js CMD tbCfg) opens this bar's customise dialog.
  useEffect(() => {
    const asked = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== "customise") return;
      e.preventDefault();
      setCustomising(true);
    };
    document.addEventListener(TOOLBAR_REQUEST_EVENT, asked);
    return () => document.removeEventListener(TOOLBAR_REQUEST_EVENT, asked);
  }, []);

  // ED-CIJELI: Esc inside the bar goes back to the text (prototype INVENTAR 1414 "Alt+F10, strelice, Esc natrag u tekst").
  // A select that is open keeps its own Esc; a menu opened from the bar closes first and its Esc never reaches here.
  useEffect(() => {
    const bar = wrap.current;
    if (!bar) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || !(e.target instanceof HTMLElement) || !e.target.closest('[role="toolbar"]')) return;
      const text = document.querySelector<HTMLElement>(".ProseMirror");
      if (!text) return;
      e.preventDefault();
      text.focus();
    };
    bar.addEventListener("keydown", onEsc);
    return () => bar.removeEventListener("keydown", onEsc);
  }, []);

  // The browser's own title would show beside the tool tip: the name stays in aria-label.
  useEffect(() => { wrap.current?.querySelectorAll("button[title]").forEach((b) => b.removeAttribute("title")); });

  const moreItems: {id: string; label: string; hint?: string; disabled?: boolean}[] = [
    ...arranged.more.map((a) => ({ id: a.id, label: a.label, hint: displayShortcut(a.shortcut) ?? undefined, disabled: a.disabled })),
    // The row's folded tools, in the row's order, under their own names (a menu keeps its "›", as the prototype's Više).
    ...foldedRowTools(wrap.current, rowFolded).map((tool) => ({
      id: rowToolKey(tool), label: (tool.getAttribute("aria-label") ?? tool.textContent ?? "").replace(/ ▾$/, ""),
      hint: tool.getAttribute("aria-haspopup") === "menu" ? "›" : undefined, disabled: (tool as HTMLButtonElement).disabled,
    })),
    { id: "reading-settings", label: readingSettingsHr.menu },
    { id: "customise", label: t.customise },
  ];
  const closeMore = () => {
    setMoreAt(null);
    if (overflow.current?.matches(":popover-open")) overflow.current.hidePopover();
    setMobileTop(null);
  };
  const selectMore = (id: string) => {
    closeMore();
    if (compact) moreButton.current?.focus();
    if (id === "customise") return setCustomising(true);
    if (id === "reading-settings") return setReadingOpen(true);
    const rowTool = foldedRowTools(wrap.current, rowFolded).find((tool) => rowToolKey(tool) === id);
    if (rowTool) return rowTool.click();
    arranged.more.find((a) => a.id === id)?.onSelect();
  };
  const context = <ContextButton place={place} editable={editable} hide={hideContext} onAction={onContextAction ?? (() => undefined)} />;

  useEffect(() => {
    const toolbar = wrap.current?.closest("[data-student-tools]");
    if (!toolbar) return;
    const openCustomise = () => setCustomising(true);
    toolbar.addEventListener("ductura:customise-toolbar", openCustomise);
    return () => toolbar.removeEventListener("ductura:customise-toolbar", openCustomise);
  }, []);

  useEffect(() => {
    if (compact) return;
    setMobileOpen(false);
    setMobileTop(null);
  }, [compact]);

  useEffect(() => {
    if (!compact || mobileTop === null) return;
    const frame = requestAnimationFrame(() => overflow.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus());
    return () => cancelAnimationFrame(frame);
  }, [compact, mobileTop]);

  return (
    <>
    <div ref={wrap} className={styles.wrap} data-look={prefs.look} data-compact={compact || undefined} data-show-more={arranged.more.length + rowFolded.length > 0}>
      <EditorToolbar groups={drawn} label={label} />
      {compact ? (
          <div ref={overflow} id={overflowId} className={styles.overflow} role="dialog" aria-label={t.more} popover="auto"
            style={{ insetBlockStart: mobileTop ?? 0 }}
            onToggle={(event) => {
              const open = event.currentTarget.matches(":popover-open");
              setMobileOpen(open);
              if (!open) setMobileTop(null);
            }}
            onClick={(event) => {
              if (!event.currentTarget.matches(":popover-open") || !(event.target instanceof Element)) return;
              if (event.target.closest('[data-find-open], [data-print-open], [role="menuitem"]:not([aria-disabled="true"]), [data-tool="focus"]')) {
                closeMore();
                if (!event.target.closest('[data-find-open]')) moreButton.current?.focus();
              }
            }}
            onKeyDown={(event) => {
              if (event.key !== "Escape" || event.defaultPrevented) return;
              event.preventDefault();
              closeMore();
              moreButton.current?.focus();
            }}>
            <div className={styles.overflowContent}>
              {moreItems.map((item) => <Button key={item.id} tone="quiet" disabled={item.disabled} onClick={() => selectMore(item.id)}>{item.label}</Button>)}
              <CloseToolbarOverflow.Provider value={closeMore}>
                <ToolbarMenuLayer.Provider value={menuLayer}>
                  {context}
                  {overflowTools}
                </ToolbarMenuLayer.Provider>
              </CloseToolbarOverflow.Provider>
            </div>
            <div ref={setMenuLayer} />
          </div>
      ) : (
        <>
          {context}
          <ContextMenu anchor={moreAt} entries={moreItems.map((item): MenuEntry => ({ kind: "item", ...item }))}
            label={t.more} onClose={closeMore} onSelect={selectMore} />
        </>
      )}
      {tip}
      <ReadingSettingsDialog open={readingOpen} store={readingStore()} onClose={() => setReadingOpen(false)} />
      <CustomiseToolbarDialog open={customising} groups={groups} prefs={prefs} intro={intro} onChange={onPrefs} onClose={() => setCustomising(false)} />
    </div>
    {!compact && overflowTools}
    </>
  );
}

/** "Brzi alati": above the keyboard on a phone, while the editor has the focus. */
export function MobileQuickBar({ editable, focused, dialogOpen = false, canUndo, hide = [], onTool }: {
  editable: boolean; focused: boolean; dialogOpen?: boolean; canUndo: boolean;
  /** ED-31: tools the shell's editor has no action for yet. */
  hide?: readonly QuickTool["id"][];
  /** `at` is the bottom left of the pressed button, for the menu of "Više". */
  onTool: (id: QuickTool["id"], at: MenuPoint) => void;
}) {
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 1024 : window.innerWidth));
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const measure = () => {
      setWidth(window.innerWidth);
      const v = window.visualViewport;
      setInset(keyboardInset(window.innerHeight, v ? { height: v.height, offsetTop: v.offsetTop } : null));
    };
    measure();
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => { window.removeEventListener("resize", measure); window.visualViewport?.removeEventListener("resize", measure); };
  }, []);
  if (!quickBarVisible({ width, editable, focused, dialogOpen })) return null;
  return (
    <div role="toolbar" aria-label={t.quickTools} className={`${styles.quick} ${styles.fixedBottom}`} style={{ ["--keyboard-inset" as string]: `${inset}px` }}
      // A press in the bar must not take the focus (and the selection) out of the text.
      onPointerDown={(e) => e.preventDefault()}>
      {QUICK_TOOLS.filter((q) => !hide.includes(q.id)).map((q) => (
        <button key={q.id} type="button" aria-label={q.label} disabled={q.id === "undo" && !canUndo}
          onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); onTool(q.id, { x: b.left, y: b.top }); }}>{q.label}</button>
      ))}
    </div>
  );
}

/** Manji / Veći tekst: the size is one of five steps; the shell shows the toast once the size is set. */
export function TextSizeControls({ zoom, onZoom }: { zoom: number; onZoom: (next: number) => void }) {
  return (
    <span role="group" aria-label={t.textSizeGroup} className={styles.sizeGroup}>
      <Button tone="quiet" disabled={!canStep(zoom, -1)} onClick={() => onZoom(stepZoom(zoom, -1))}>{t.textSmaller}</Button>
      <Button tone="quiet" disabled={!canStep(zoom, 1)} onClick={() => onZoom(stepZoom(zoom, 1))}>{t.textLarger} ({zoomPercent(zoom)} %)</Button>
    </span>
  );
}

export { QUICK_MAX_WIDTH };
