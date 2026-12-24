"use client";

import { Dialog } from "@ductura/ui";
import { useId, type SyntheticEvent } from "react";

import { editorPanelLayoutsHr as t, messagesHr } from "@/lib/i18n/messages.hr";

import { DEFAULT_SETTINGS, type PanelSize } from "../layout/layout-settings";
import { OglIcon, OglNote, OglScope, oglStyles } from "../ogl-dialog/parts";
import {
  ALWAYS_SHOWN_GROUP, DEFAULT_PREFERENCES, groupOrder, RIGHT_GROUPS, type PanelGroup, LAYOUTS, LIST_SCOPES, partOrder, ROW_PARTS, rowShows, SUB_MODES, visibleGroups, withGroupMoved,
  withGroupShown, withPartMoved, withPartShown, withRowPart, withScope, withSubs,
  type LayoutPreferences, type Side,
} from "./preferences";
import { PRIKAZ_ITEM } from "./PrikazMenu";
import styles from "./PanelSettings.module.css";
import { layoutPrefsHr as words } from "./messages.hr";
import { usePanelSettingsRequest } from "./panel-settings-request";

const WIDTHS = ["narrow", "medium", "wide"] as const satisfies readonly PanelSize[];
type Width = (typeof WIDTHS)[number];

/** The sample's `select()`: a .field, its label span over a native select, the same words as before. */
function Choices<T extends string>({ legend, options, chosen, label, onPick, hint }: {
  legend: string; options: readonly T[]; chosen: string; label: (option: T) => string; onPick: (option: T) => void; hint?: string;
}) {
  const id = useId();
  return <label className={oglStyles.field}>
    <span id={`${id}-l`}>{legend}</span>
    <select aria-labelledby={`${id}-l`} aria-describedby={hint ? `${id}-h` : undefined} value={chosen}
      onChange={(event) => { const next = options.find((option) => option === event.currentTarget.value); if (next !== undefined) onPick(next); }}>
      {options.map((option) => <option key={option} value={option}>{label(option)}</option>)}
    </select>
    {hint && <small id={`${id}-h`} className={styles.fieldHint}>{hint}</small>}
  </label>;
}

/** The sample's `checkbox()`: label.check > input + span. */
function Tick({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return <label className={oglStyles.check}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.currentTarget.checked)} />
    <span>{label}</span>
  </label>;
}

/** One row of an ordered list (the sample's .settingLine): its checkbox, then the small arrows up and down (.ib.tiny). */
function OrderRow({ label, checked, disabled, hint, first, last, onShown, onMove }: {
  label: string; checked: boolean; disabled?: boolean; hint?: string; first: boolean; last: boolean;
  onShown: (shown: boolean) => void; onMove: (by: -1 | 1) => void;
}) {
  const id = useId();
  return <div className={styles.line}>
    <div>
      <label className={oglStyles.check}>
        <input type="checkbox" checked={checked} disabled={disabled} aria-describedby={hint ? id : undefined} onChange={(event) => onShown(event.currentTarget.checked)} />
        <span>{label}</span>
      </label>
      {hint && <small id={id} className={styles.hint}>{hint}</small>}
    </div>
    <button type="button" className={styles.ib} aria-label={t.moveUp(label)} title={t.moveUp(label)} disabled={first} onClick={() => onMove(-1)}><OglIcon name="ArrowUp" size={16} /></button>
    <button type="button" className={styles.ib} aria-label={t.moveDown(label)} title={t.moveDown(label)} disabled={last} onClick={() => onMove(1)}><OglIcon name="ArrowDown" size={16} /></button>
  </div>;
}

/** What stands in the panel itself: the button that asks for the dialog. The dialog is `PanelSettingsDialog`. */
export function PanelSettingsOpener({ side, onOpen }: { side: Side; onOpen: () => void }) {
  const title = t.customize[side];
  return side === "left"
    // The entry of the "Prikaz" menu (ED-PRIKAZ): an item of the menu, in the sample's menu-action look.
    ? <button type="button" role="menuitem" className={PRIKAZ_ITEM} aria-haspopup="dialog" aria-label={title} onClick={onOpen}>
      <OglIcon name="SlidersHorizontal" size={17} /><span>{title}</span>
    </button>
    : <button type="button" className={styles.ib} aria-haspopup="dialog" aria-label={title} title={title} onClick={onOpen}>
      <OglIcon name="SlidersHorizontal" size={20} />
    </button>;
}

/** Where the focus goes when what opened the dialog went away with the old layout: the side's own way back to its settings, nearest first. */
const WAY_BACK: Record<Side, readonly string[]> = {
  left: ["details[data-rail-view] > summary", "[data-side-toggle=\"left\"]"],
  right: ["[data-right-settings] button", ".mentor-tab__dots", "[data-panel-scroll] [role=\"tab\"][aria-selected=\"true\"]", "[data-side-toggle=\"right\"]"],
};

/**
 * The dialog of one side's settings. It stands beside the panels, not inside them (EditorPanelLayout): a panel, its tab or
 * the closed "Prikaz" menu can be hidden, and a modal window inside a hidden element does not show but still blocks the
 * page. It also stays open when the choice made in it draws the panel anew.
 */
export function PanelSettingsDialog({ side, open, onOpenChange, value, onChange, width, onWidth, allowed = RIGHT_GROUPS, teacher = false }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  allowed?: readonly PanelGroup[];
  teacher?: boolean;
  side: Side;
  value: LayoutPreferences[Side];
  onChange: (value: LayoutPreferences[Side]) => void;
  /** ED-39: the side's width on a computer (the same choice as the shell's "Raspored" menu). */
  width?: Width;
  onWidth?: (width: Width, reset?: boolean) => void;
}) {
  usePanelSettingsRequest(side, () => onOpenChange(true));
  // The left opener sits in "Prikaz", a menu that closes with the dialog: the focus goes back to "Prikaz" itself then.
  const close = () => {
    onOpenChange(false);
    requestAnimationFrame(() => {
      const menu = document.activeElement?.closest<HTMLDetailsElement>("details[data-rail-view]");
      if (menu) { menu.open = false; menu.querySelector("summary")?.focus(); }
      if (document.activeElement !== null && document.activeElement !== document.body) return;
      for (const target of WAY_BACK[side].flatMap((selector) => [...document.querySelectorAll<HTMLElement>(selector)])) {
        target.focus();
        if (document.activeElement === target) return;
      }
    });
  };
  const title = t.customize[side];
  const labels = t.variants[side];
  const density = <Choices legend={t.density} options={["airy", "dense"] as const} chosen={value.dense === true ? "dense" : "airy"}
    label={(d) => t.densities[d]} onPick={(d) => { const next = { ...value }; if (d === "dense") next.dense = true; else delete next.dense; onChange(next); }} />;
  const widths = width && onWidth ? <Choices legend={t.width} options={WIDTHS} chosen={width} label={(size) => t.widths[size]} onPick={onWidth} /> : null;
  const mobile = side === "left"
    ? <Choices legend={t.mobile} options={["same", "c", "a", "b"] as const} chosen={value.mobile}
      label={(m) => m === "same" ? words.same : labels[m]} onPick={(next) => onChange({ ...value, mobile: next })} />
    : <Choices legend={t.mobile} options={["same", ...LAYOUTS] as const} chosen={value.mobile}
      label={(m) => m === "same" ? words.same : t.mobileRight[m]} onPick={(next) => onChange({ ...value, mobile: next })} />;

  if (!open) return null;
  return <div {...{ onCancel: (event: SyntheticEvent) => event.stopPropagation() }}
      onKeyDown={(event) => { if (event.defaultPrevented) event.stopPropagation(); }}>
      <Dialog open sheet wide title={title} onClose={close}>
        <OglScope />
        <div className={styles.settings} data-panel-settings="">
          <div className={oglStyles.grid2}>
            <Choices legend={t.layout} options={LAYOUTS} chosen={value.layout} label={(layout) => labels[layout]}
              hint={allowed.length < RIGHT_GROUPS.length && value.layout === "a" ? undefined : t.descriptions[side][value.layout]} onPick={(layout) => onChange({ ...value, layout })} />
            {mobile}
            {side === "right" && <Choices legend={t.listScope} options={LIST_SCOPES} chosen={value.scope ?? "all"}
              label={(scope) => t.listScopes[scope]} onPick={(scope) => onChange(withScope(value, scope))} />}
            {side === "left" && <Choices legend={t.subchapters} options={SUB_MODES} chosen={value.subs ?? "closed"}
              label={(subs) => t.subModes[subs]} onPick={(subs) => onChange(withSubs(value, subs))} />}
            {density}{widths}
          </div>
          {side === "left" && <fieldset className={styles.set}>
            <legend className={oglStyles.group}>{t.row}</legend>
            <div className={styles.grid}>
              {ROW_PARTS.map((part) => <div key={part} className={styles.line}><Tick label={words.rowParts[part]} checked={rowShows(value)[part]}
                onChange={(next) => onChange(withRowPart(value, part, next))} /></div>)}
            </div>
          </fieldset>}
          {side === "right" && <fieldset className={styles.set}>
            <legend className={oglStyles.group}>{t.groupParts}</legend>
            <div>
              {groupOrder(value).filter(group => allowed.includes(group)).map((group, index, order) => {
                const locked = group === ALWAYS_SHOWN_GROUP;
                const shown = locked || !(value.hideGroups?.includes(group) ?? false);
                const label = group === "work" && !teacher ? t.workFull : teacher && group === "comments" ? messagesHr.workspace.tabComments : t.groups[group];
                return <OrderRow key={group} label={label} checked={shown}
                  disabled={locked || (shown && visibleGroups(value).length === 1)} hint={locked && !teacher ? t.groupAlwaysShown : undefined}
                  first={index === 0} last={index === order.length - 1}
                  onShown={(next) => onChange(withGroupShown(value, group, next))} onMove={(by) => onChange(withGroupMoved(value, group, by, allowed))} />;
              })}
            </div>
          </fieldset>}
          {side === "left" && <fieldset className={styles.set}>
            <legend className={oglStyles.group}>{t.parts}</legend>
            <div>
              {partOrder(value).map((part, index, order) => <OrderRow key={part} label={t.leftSections[part]}
                checked={!(value.hideParts?.includes(part) ?? false)} first={index === 0} last={index === order.length - 1}
                onShown={(next) => onChange(withPartShown(value, part, next))} onMove={(by) => onChange(withPartMoved(value, part, by))} />)}
            </div>
          </fieldset>}
          <OglNote>{t.settingsNotes[side]}</OglNote>
        </div>
        <div className={oglStyles.foot}>
          <button type="button" className={oglStyles.soft} onClick={() => {
            onChange(DEFAULT_PREFERENCES[side]);
            onWidth?.(DEFAULT_SETTINGS[side === "left" ? "rail" : "panel"], true);
          }}>{t.reset}</button>
          <button type="button" className={oglStyles.primary} onClick={close}><OglIcon name="Check" size={16} />{t.done}</button>
        </div>
      </Dialog>
    </div>;
}

