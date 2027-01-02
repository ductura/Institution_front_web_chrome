"use client";

// WEB-2131 (par-e-traka): the behaviour around the @ductura/ui toolbar: the tool tip, the look of the buttons,
// "Više" and the customise dialog, the context button, the quick bar on a phone and the text size. The shell hands
// in the editor's state and commands; nothing here reads or writes the document.
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useToolbarGroupOrder } from "../../settings/display/EditorLayout";
import { createPortal } from "react-dom";
import { Button, ContextMenu, EditorToolbar, type EditorToolbarGroup, type MenuEntry, type MenuPoint } from "@ductura/ui";

import { useEscLayer } from "@/components/editor/esc-layers";
import { OglButton, OglCheck, OglField, OglFoot, OglIconButton, OglModal, OglNote, oglStyles } from "@/components/editor/ogl-modal/OglModal";
import type { ShortcutPlatform } from "../../shared/platform/shortcut-platform";
import { contextButton, type ContextAction, type CursorPlace } from "./context-button";
import { applyRingColour, ringColour, RING_COLOURS } from "../ring/ring-colour";
import { toolbarBehaviourHr as t } from "./messages.hr";
import { displayShortcut, displayToolbarShortcut, rowToolInfo, showDelay, TIP_HIDE_MS, TIP_TOUCH_HIDE_MS, tipPlace, toolGroup, toolTip, type ToolTip } from "./tool-tip";
import { arrangeToolbar, arrangedIds, customisableIds, moveTool, resetPrefs, setLook, toggleTool, type ToolbarLook, type ToolbarPrefs } from "./toolbar-prefs";
import { nextToFold, OPEN_FROM_MORE, phoneToolbarActions, ROW_TOOLS, rowToolKey, spansRows } from "./toolbar-fit";
import { hideLoneSeparators } from "./toolbar-separators";
import { toolbarGlyph } from "./ToolbarGlyph";
import { cssZoomOf } from "@ductura/ui";
import { ReadingSettingsDialog, readingStore } from "../reading-settings/ReadingSettingsDialog";
import { readingSettingsHr } from "../reading-settings/messages.hr";
import { TOOLBAR_REQUEST_EVENT } from "../../../../../../src/components/editor/commands/toolbar-request";
import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request";
import { AllToolsDialog } from "../../../../../../src/components/editor/commands/AllTools";
import { barGroup } from "../../../../../../src/components/editor/commands/bar-entries";
import { offerMoreEntries, type MoreEntry } from "./more-entries";
import { canStep, stepZoom, zoomPercent } from "./text-size";
import styles from "./ToolbarBehaviour.module.css";

const MORE_ID = "more";
export const ToolbarMenuLayer = createContext<HTMLElement | null>(null);
export const CloseToolbarOverflow = createContext<(() => void) | null>(null);

/** The tool tip: a mouse shows it after a pause, the keyboard on focus, a touch held down. One layer for the whole toolbar. */
function useToolTip(wrap: RefObject<HTMLDivElement | null>, lookup: (label: string) => { id: string; name: string; hint: string | null } | null, undoText?: string) {
  const [tip, setTip] = useState<{ id: string; tip: ToolTip; group: string | null; left: number; top: number } | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timers = useRef<{ show?: number; hide?: number }>({});
  const warm = useRef(false);
  const rect = useRef<{ left: number; width: number; bottom: number } | null>(null);
  // ED-DIZ (alatna traka, Daniel 9. 12.): a row button keeps its native title (the e2e reads it), except while its tip is
  // on the way: then the title is held in data-tip-title, so the browser's own tip does not show beside ours.
  const held = useRef<HTMLElement | null>(null);
  const restoreTitle = () => {
    const b = held.current;
    held.current = null;
    if (b?.hasAttribute("data-tip-title")) { b.setAttribute("title", b.getAttribute("data-tip-title") ?? ""); b.removeAttribute("data-tip-title"); }
  };

  // The latest lookup without listening anew: a toolbar drawn again while the tip is on its way (right after a change
  // in the text, ED-POB-14) must not lose the tip.
  const latest = useRef(lookup);
  useLayoutEffect(() => { latest.current = lookup; });

  const clear = () => { window.clearTimeout(timers.current.show); window.clearTimeout(timers.current.hide); };
  const hide = useCallback((after = 0) => {
    window.clearTimeout(timers.current.show);
    window.clearTimeout(timers.current.hide);
    timers.current.hide = window.setTimeout(() => { setTip(null); rect.current = null; warm.current = false; restoreTitle(); }, after);
  }, []);
  const show = useCallback((button: HTMLElement, input: "mouse" | "keyboard" | "touch") => {
    const label = button.getAttribute("aria-label") ?? "";
    // The row's tools (outside the toolbar widget) are known by data-tool / data-counter.
    const found = latest.current(label) ?? (() => {
      const row = rowToolInfo(button);
      return row ? { id: row.id, name: row.name, hint: displayShortcut(row.shortcut) } : null;
    })();
    const info = found ? toolTip(found.id, found.name, found.hint) : null;
    if (info === null || found === null) return;
    clear();
    restoreTitle();
    if (button.hasAttribute("title") && (button.hasAttribute("data-tool") || button.hasAttribute("data-counter"))) {
      button.setAttribute("data-tip-title", button.getAttribute("title") ?? "");
      button.removeAttribute("title");
      held.current = button;
    }
    const group = toolGroup(found.id);
    timers.current.show = window.setTimeout(() => {
      // Screen px to the tip's own CSS px (ED-TECNA-LJESTVICA: the editor is zoomed above 1440 px).
      const z = cssZoomOf(button);
      const r = button.getBoundingClientRect();
      const box = { left: r.left / z, width: r.width / z, bottom: r.bottom / z };
      rect.current = box;
      setTip({ top: box.bottom + 8, id: found.id, tip: info, group, left: box.left });
      warm.current = true;
    }, showDelay(input, warm.current));
  }, []);

  // Placed once drawn, so its own width is known.
  useLayoutEffect(() => {
    const el = tipRef.current;
    const box = rect.current;
    if (!tip || !el || !box) return;
    const place = tipPlace(box, { width: el.offsetWidth }, { width: window.innerWidth / cssZoomOf(el) });
    if (place.left !== tip.left || place.top !== tip.top) setTip({ ...tip, ...place });
  }, [tip]);

  useEffect(() => {
    // ED-DIZ (alatna traka, Daniel 9. 12.): the student's row is the listener's root, so the tools beside the widget get the tip too.
    const root = wrap.current?.closest<HTMLElement>("[data-student-tools]") ?? wrap.current;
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
      restoreTitle();
    };
  }, [wrap, show, hide]);

  // Read as the tip is drawn: a tip open over "Poništi" follows the step it now takes back.
  const description = tip?.id === "undo" && undoText ? undoText : tip?.tip.description;
  return tip === null ? null : (
    <div ref={tipRef} role="tooltip" className={styles.tip} style={{ top: tip.top, left: tip.left }}>
      {tip.group ? <span className={styles.tipGroup}>{tip.group}</span> : null}
      <span className={styles.tipName}>{tip.tip.name}</span>
      {tip.tip.shortcut ? <span className={styles.kbd}>{tip.tip.shortcut}</span> : null}
      {description ? <p className={styles.tipText}>{description}</p> : null}
    </div>
  );
}

const LOOKS: readonly { id: ToolbarLook; label: string }[] = [
  { id: "icons", label: t.lookIcons }, { id: "both", label: t.lookBoth }, { id: "words", label: t.lookWords },
];

/** "Prilagodi alate" (the sample's app.js `custom`): a check per tool, on the toolbar or only in "Svi alati". Ours adds the order
    and the look of the buttons. A choice applies at once, so "Gotovo" only closes. */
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
  if (!open) return null;
  return (
    <OglModal title={t.customise} onClose={onClose}>
      <OglNote>{introText} {t.customiseHelp}</OglNote>
      <OglField name={t.lookTitle}>
        <select value={prefs.look} aria-describedby="customise-look-help" onChange={(e) => { const next = LOOKS.find((l) => l.id === e.currentTarget.value); if (next) onChange(setLook(prefs, next.id)); }}>
          {LOOKS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
        </select>
      </OglField>
      <p id="customise-look-help" className={oglStyles.note}>{t.lookHelp}</p>
      {intro === "write" && (
        <OglField name={<>{t.ringColour} <span aria-hidden="true" style={{
          display: "inline-block", width: "1em", height: "1em", borderRadius: "50%", border: "1px solid currentColor",
          background: ringColour(prefs.ringColour).dot,
        }} /></>}>
          <select value={prefs.ringColour ?? "black"} onChange={event => onChange({ ...prefs, ringColour: ringColour(event.currentTarget.value).id })}>
            {RING_COLOURS.map(({ id }) => <option key={id} value={id}>{t.ringColours[id]}</option>)}
          </select>
        </OglField>
      )}
      <h3>{t.onToolbar}</h3>
      <ul className={`${oglStyles.grid2} ${oglStyles.panelConfig} ${styles.rows}`}>
        {order.map((id, i) => {
          const action = byId.get(id);
          if (!action) return null;
          return (
            <li key={id} className={oglStyles.settingLine}>
              <OglCheck label={action.label} checked={!prefs.off.includes(id)} onChange={() => onChange(toggleTool(prefs, id))} />
              <OglIconButton tiny icon="ArrowLeft" label={`${t.moveLeft}: ${action.label}`} disabled={i === 0} onClick={() => onChange(moveTool(base, prefs, id, -1))} />
              <OglIconButton tiny icon="ArrowRight" label={`${t.moveRight}: ${action.label}`} disabled={i === order.length - 1} onClick={() => onChange(moveTool(base, prefs, id, 1))} />
            </li>
          );
        })}
      </ul>
      <OglFoot>
        <OglButton kind="quiet" onClick={() => onChange(resetPrefs())}>{t.reset}</OglButton>
        <OglButton kind="primary" icon="Check" onClick={onClose}>{t.done}</OglButton>
      </OglFoot>
    </OglModal>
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
  useEscLayer(anchor !== null, () => setAnchor(null));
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
  /** ED-POB-14: what the next undo takes back, for the tip of "Poništi" and its accessible description. */
  undoText?: string;
  shortcutPlatform?: ShortcutPlatform;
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
  /**
   * The student's remaining tools, in the row after the formatting tools. On a phone too they fold one by one into
   * Više by weight, as the prototype's fit() at every width (ED-CIJELI), with the phone's 44 px targets.
   */
  overflowTools?: ReactNode;
  /** STUD-1: rows that ⋯ shows first on a phone only (the status bar is hidden there): read-only ones have no id. */
  phoneMore?: { id: string; label: string; readOnly?: boolean }[];
  onPhoneMore?: (id: string) => void;
  /** STUD-3: in the one top bar the marker, the counters and Pronađi always sit in Više. */
  foldAlways?: boolean;
};

/** The keys of the row's own tools, in the row's order. */
const rowKeysOf = (wrap: HTMLElement | null): string[] =>
  [...(wrap?.closest<HTMLElement>("[data-student-tools]")?.querySelectorAll<HTMLElement>(ROW_TOOLS) ?? [])].map(rowToolKey);

/** The row's tools folded into Više, in the row's order. */
function foldedRowTools(wrap: HTMLElement | null, keys: readonly string[]): HTMLElement[] {
  const row = wrap?.closest<HTMLElement>("[data-student-tools]");
  if (!row || keys.length === 0) return [];
  return [...row.querySelectorAll<HTMLElement>(ROW_TOOLS)].filter((tool) => keys.includes(rowToolKey(tool)));
}

/** The row tools of the one top bar (docs/design/uredjivac-paneli, Daniel 25. 12.); Fokus closes it; everything else lives in Više. */
export const ALWAYS_SHOWN_ROW: readonly string[] = ["row:align", "row:cite", "row:footnote", "row:table", "row:comment", "row:char", "row:insert", "row:focus"];
export const ALWAYS_MORE_ROW = (key: string) => key.startsWith("row:") && !ALWAYS_SHOWN_ROW.includes(key);
// ED-TRAKA-OGLEDNI: Precrtano, Indeks, Eksponent and Ukloni oblikovanje are not in the sample's row (model.js prefs.toolbar); they live in Više.
export const ALWAYS_MORE_ACTIONS: readonly string[] = ["marker", "underlineStyle", "textColor", "strike", "sub", "sup", "clean", "look"];
/** ED-POB-100: while a look waits for its place, its tool stands on the bar, so the student sees it and can press it again. */
const alwaysMore = (pressed: readonly string[]) => ALWAYS_MORE_ACTIONS.filter((id) => id !== "look" || !pressed.includes(id));

/**
 * ED-30: the tools folded into Više so the bar keeps one row. Measured before paint: a width change or a new
 * arrangement starts again from none folded, then one tool at a time goes until the bar fits.
 */
function useFold(wrap: RefObject<HTMLDivElement | null>, on: boolean, groups: readonly EditorToolbarGroup[], prefs: ToolbarPrefs, foldRow: boolean, context = "", keep: readonly string[] = [], always = false): string[] {
  const [folded, setFolded] = useState<string[]>([]);
  const [, setWidth] = useState(0);
  const [refits, setRefits] = useState(0);
  // ED-DIZ (alatna traka): the counters fill in after the fold, so the row can grow a line at the same width. A new
  // height only looks again (not in the key): starting over would change the height again and never settle.
  const [, setHeight] = useState(0);
  const onBar = customisableIds(groups).filter((id) => !prefs.off.includes(id));
  const key = `${onBar.join(",")}|${prefs.look}|${prefs.order.join(",")}|${refits}|${foldRow}|${context}|${keep.join(",")}`;
  const last = useRef("");
  useLayoutEffect(() => {
    if (!on) return;
    const row = wrap.current?.closest<HTMLElement>("[data-student-tools]");
    // ED-CIJELI: the row's own tools fold as well (the prototype's fit() takes every `.tb[data-tid]` of #tools).
    // A folded one stays in the page, out of sight, so Više can still open it.
    const rowTools = row ? [...row.querySelectorAll<HTMLElement>(ROW_TOOLS)] : [];
    for (const tool of rowTools) tool.toggleAttribute("data-folded", foldRow && (folded.includes(rowToolKey(tool)) || (always && !tool.hasAttribute("data-reading-tool") && ALWAYS_MORE_ROW(rowToolKey(tool)))));
    if (row && wrap.current) hideLoneSeparators(row, wrap.current);
    // Use the width already laid out on the first pass. The initial resize
    // notification then checks the result without unfolding every tool.
    const fitKey = key + "|" + Math.round((row ?? wrap.current)?.getBoundingClientRect().width ?? 0);
    if (last.current !== fitKey) {
      last.current = fitKey;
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
      // The middle of each box, not its top: the row centres boxes of different heights (a 32 px menu beside a 24 px counter), and
      // their tops differ by a few pixels in one row; a second row is a whole box lower.
      .map((c) => { const box = c.getBoundingClientRect(); return box.top + box.height / 2; });
    // The separate student row follows the dock up to 760 px. Keep the compact inline bar's own breakpoint.
    const phone = foldRow && window.matchMedia?.(row?.closest("[data-above-sheet]") ? "(max-width: 760px)" : "(max-width: 640px)").matches;
    if (phone) {
      const phoneKeeps = phoneToolbarActions(window.innerWidth);
      const phoneIds = [...onBar, ...rowTools.filter((tool) => tool.hasAttribute("data-folded") || tool.offsetHeight > 0).map(rowToolKey)];
      // Move all phone-only overflow tools together. Only the remaining visible controls need a new measurement.
      const extras = phoneIds.filter((id) => !phoneKeeps.includes(id) && !folded.includes(id)
        && !(always && (ALWAYS_MORE_ROW(id) || alwaysMore(keep).includes(id))));
      if (extras.length) { setFolded([...folded, ...extras]); return; }
    }
    if (!spansRows(tops)) return;
    // A tool the page hides by itself (the help button on a wide screen) is not on the bar to fold.
    const rowIds = foldRow ? rowTools.filter((tool) => tool.hasAttribute("data-folded") || tool.offsetHeight > 0).map(rowToolKey).filter((id) => !(always && ALWAYS_MORE_ROW(id))) : [];
    // ED-TRAKA-GORE (Daniel 12. 12.): the one bar is always one row; what does not fit folds into Više, the editing group last.
    // A tool that is on where the cursor is (B, I, a list, the quote) stays on the bar while there is anything else to fold.
    const candidates = [...onBar.filter((id) => !(always && alwaysMore(keep).includes(id))), ...rowIds];
    // Keep Fokus next to Više when the narrowest screens need an additional fold.
    const loose = candidates.filter((id) => !keep.includes(id) && !(phone && id === "row:focus"));
    const next = nextToFold(loose.some((id) => !folded.includes(id)) ? loose : candidates, folded, row?.closest("[data-in-bar]") != null);
    if (next !== null) setFolded([...folded, next]);
  });
  useEffect(() => {
    // The row, not only the formatting tools: the bar's own width does not change while the row's tools wrap.
    // ED-DIZ: the row is looked up at each change, not once at mount (the wrap is `display: contents` on a wide screen
    // and never resizes), and the editor's fonts arriving late re-measure as well; otherwise "Više" wrapped alone.
    if (!on) return;
    const measure = () => {
      const el = wrap.current?.closest<HTMLElement>("[data-student-tools]") ?? wrap.current;
      const box = el?.getBoundingClientRect();
      const w = box ? Math.round(box.width) : 0;
      const h = box ? Math.round(box.height) : 0;
      setWidth((prev) => (prev === w ? prev : w));
      setHeight((prev) => (prev === h ? prev : h));
    };
    const refit = () => setRefits((n) => n + 1);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    const row = wrap.current?.closest<HTMLElement>("[data-student-tools]");
    if (observer && row) observer.observe(row);
    window.addEventListener("resize", measure);
    document.fonts?.addEventListener?.("loadingdone", refit);
    // Fonts already available at mount were included in the first measurement.
    // loadingdone covers both pending and subsequent loads.
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      document.fonts?.removeEventListener?.("loadingdone", refit);
    };
  }, [wrap, on]);
  return folded;
}

/** The toolbar with its tool tips, look, Više, customising and context button. */
export function ToolbarWithBehaviour({ groups, prefs, onPrefs, collapsed = [], fit = false, label, place = { kind: "text" }, editable, intro = "write", onContextAction, hideContext, overflowTools, phoneMore, onPhoneMore, foldAlways = false, shortcutPlatform, undoText }: ToolbarBehaviourProps) {
  const wrap = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (intro === "write") return applyRingColour(document.documentElement, prefs.ringColour);
  }, [intro, prefs.ringColour]);
  const [customising, setCustomising] = useState(false);
  const [readingOpen, setReadingOpen] = useState(false);
  const [ownTools, setOwnTools] = useState(false);
  // The context button ("Popis ▾" in a list) takes room in the row while it is shown: when it comes or goes the bar
  // folds again from none, so a tool it pushed into Više comes back once it is gone.
  const contextModel = contextButton(place, editable);
  const contextKey = contextModel?.items.some((i) => !(hideContext ?? []).includes(i.id as ContextAction)) ? contextModel.label : "";
  const pressed = groups.flatMap((g) => g.actions).filter((a) => a.pressed === true).map((a) => a.id);
  const folded = useFold(wrap, fit, groups, prefs, true, contextKey, pressed, foldAlways);
  const arranged = arrangeToolbar(groups, prefs, [...(fit ? folded.filter((id) => !id.startsWith("row:")) : collapsed), ...(foldAlways ? alwaysMore(pressed) : [])]);
  const forcedRow = foldAlways && fit
    ? rowKeysOf(wrap.current).filter(ALWAYS_MORE_ROW)
    : [];
  const rowFolded = fit ? [...new Set([...folded.filter((id) => id.startsWith("row:")), ...forcedRow])] : [];
  const moreGroup: EditorToolbarGroup = { id: "more", label: t.more, actions: [{
    // ED-CIJELI: the prototype's `#tbMore` is three dots with its small ▾ (toolbar2.js 79).
    // ED-SVI-ALATI (Daniel 20. 12.): as in the sample, it opens "Svi alati"; the row's own entries stand there in the sample's groups.
    id: MORE_ID, label: t.more, icon: "chevronDown", visual: toolbarGlyph("more"), popup: "dialog",
    onSelect: () => {
      wrap.current?.querySelector<HTMLButtonElement>(`button[aria-label="${t.more}"]`)?.focus();
      // Work with no editor on the page (not started, submitted, signed out) has no palette host: the bar shows its own entries.
      if (!requestDialog("palette")) setOwnTools(true);
    },
  }] };
  const orderTools = useToolbarGroupOrder("student");
  const drawn = [...orderTools(arranged.groups), moreGroup];

  const lookup = useCallback((label: string) => {
    const all = [...groups.flatMap((g) => g.actions), ...moreGroup.actions];
    const found = all.find((a) => a.label === label);
    return found ? { id: found.id, name: found.label, hint: displayToolbarShortcut(found.id, found.shortcut, shortcutPlatform) } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, shortcutPlatform]);
  const tip = useToolTip(wrap, lookup, undoText);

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

  // ED-CIJELI: the palette's "Prilagodi alate" (toolbar2.js CMD tbCfg) opens this bar's customise dialog.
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

  // The same sentence for a screen reader; the button's name stays "Poništi".
  const undoTextId = useId();
  const undoLabel = groups.flatMap((g) => g.actions).find((a) => a.id === "undo")?.label;
  useEffect(() => {
    const button = [...(wrap.current?.querySelectorAll("button[aria-label]") ?? [])].find((b) => b.getAttribute("aria-label") === undoLabel);
    if (undoText) button?.setAttribute("aria-describedby", undoTextId);
    else button?.removeAttribute("aria-describedby");
  });

  // The navigation tabs and status bar are hidden throughout the dock's range.
  const onPhone = typeof window !== "undefined" && window.matchMedia?.("(max-width: 760px)").matches;
  // ED-SVI-ALATI (Daniel 20. 12.): what Više listed, each entry with its own action, read when "Svi alati" opens.
  // The row is read at that moment: a counter that came after the last fold is among them.
  const foldedNow = () => foldedRowTools(wrap.current, [...rowFolded, ...(foldAlways && fit ? rowKeysOf(wrap.current).filter(ALWAYS_MORE_ROW) : [])]);
  const readMore = (): MoreEntry[] => [
    ...(onPhone ? (phoneMore ?? []).map((m) => ({ id: `phone:${m.id}`, label: m.label, disabled: m.readOnly, run: () => onPhoneMore?.(m.id) })) : []),
    ...arranged.more.map((a) => ({ id: a.id, label: a.label, hint: displayToolbarShortcut(a.id, a.shortcut, shortcutPlatform) ?? undefined, disabled: a.disabled, run: () => a.onSelect() })),
    // The row's folded tools, in the row's order, under their own names (a menu keeps its "›", as the prototype's Više).
    ...foldedNow().map((tool) => ({
      // A wrapper (the help menu) is named by its title and is a menu through the button inside it.
      id: rowToolKey(tool), label: (tool.getAttribute("aria-label") ?? (tool instanceof HTMLButtonElement ? null : tool.getAttribute("title")) ?? tool.textContent ?? "").replace(/ ?▾$/, ""),
      hint: (tool.getAttribute("aria-haspopup") ?? tool.querySelector("[aria-haspopup]")?.getAttribute("aria-haspopup")) === "menu" ? "›" : undefined,
      disabled: (tool as HTMLButtonElement).disabled,
      // A wrapper (the help menu) opens its own menu at "⋯"; clicking the box itself would do nothing.
      run: () => { if (tool instanceof HTMLButtonElement) tool.click(); else tool.dispatchEvent(new Event(OPEN_FROM_MORE)); },
    })),
    { id: "reading-settings", label: readingSettingsHr.menu, run: () => setReadingOpen(true) },
    { id: "customise", label: t.customise, run: () => setCustomising(true) },
  ];
  const readLatest = useRef(readMore);
  readLatest.current = readMore;
  useEffect(() => offerMoreEntries(() => readLatest.current()), []);
  const ownEntries = ownTools ? readMore() : [];
  const context = <ContextButton place={place} editable={editable} hide={hideContext} onAction={onContextAction ?? (() => undefined)} />;

  useEffect(() => {
    const toolbar = wrap.current?.closest("[data-student-tools]");
    if (!toolbar) return;
    const openCustomise = () => setCustomising(true);
    toolbar.addEventListener("ductura:customise-toolbar", openCustomise);
    return () => toolbar.removeEventListener("ductura:customise-toolbar", openCustomise);
  }, []);

  return (
    <>
    <div ref={wrap} className={styles.wrap} data-look={prefs.look} data-fold-always={foldAlways ? "" : undefined} data-show-more={arranged.more.length + rowFolded.length > 0}>
      <EditorToolbar groups={drawn} label={label} />
      {context}
      {tip}
      {undoText ? <span id={undoTextId} hidden>{undoText}</span> : null}
      <ReadingSettingsDialog open={readingOpen} store={readingStore()} onClose={() => setReadingOpen(false)} />
      <CustomiseToolbarDialog open={customising} groups={groups} prefs={prefs} intro={intro} onChange={onPrefs} onClose={() => setCustomising(false)} />
    </div>
    <AllToolsDialog open={ownTools} onClose={() => setOwnTools(false)}
      commands={ownEntries.map(({ id, label: name, hint, disabled }) => ({ id: `bar:${id}`, label: name, hint, disabled, group: barGroup(id) }))}
      onRun={(id) => { const entry = ownEntries.find((e) => `bar:${e.id}` === id); if (entry) setTimeout(entry.run, 0); }} />
    {overflowTools}
    </>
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
