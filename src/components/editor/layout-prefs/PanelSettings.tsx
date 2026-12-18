"use client";

import { Button, Checkbox, Dialog } from "@ductura/ui";
import { useState, type SyntheticEvent } from "react";

import { editorPanelLayoutsHr as t } from "@/lib/i18n/messages.hr";

import { DEFAULT_SETTINGS, type PanelSize } from "../layout/layout-settings";
import {
  ALWAYS_SHOWN_GROUP, DEFAULT_PREFERENCES, groupOrder, LAYOUTS, LIST_SCOPES, partOrder, ROW_PARTS, rowShows, SUB_MODES, visibleGroups, withGroupMoved,
  withGroupShown, withPartMoved, withPartShown, withRowPart, withScope, withSubs,
  type LayoutPreferences, type Side,
} from "./preferences";
import styles from "../SidePanels.module.css";
import { layoutPrefsHr as words } from "./messages.hr";
import { usePanelSettingsRequest } from "./panel-settings-request";

const WIDTHS = ["narrow", "medium", "wide"] as const satisfies readonly PanelSize[];
type Width = (typeof WIDTHS)[number];

/** ED-DIZ (panel): one choice of a few as one segmented track, the chosen one raised (as the chapter's state). */
function Choices<T extends string>({ legend, options, chosen, label, onPick }: {
  legend: string; options: readonly T[]; chosen: string; label: (option: T) => string; onPick: (option: T) => void;
}) {
  return <fieldset className={styles.choiceSet}>
    <legend>{legend}</legend>
    <div className={styles.seg}>
      {options.map((option) => <button key={option} type="button" data-bare="" aria-pressed={option === chosen} onClick={() => onPick(option)}>
        {label(option)}
      </button>)}
    </div>
  </fieldset>;
}

/** One row of an ordered list: its checkbox, then the small ↑ ↓. */
function OrderRow({ label, checked, disabled, hint, first, last, onShown, onMove }: {
  label: string; checked: boolean; disabled?: boolean; hint?: string; first: boolean; last: boolean;
  onShown: (shown: boolean) => void; onMove: (by: -1 | 1) => void;
}) {
  return <div className={styles.partRow}>
    <Checkbox label={label} checked={checked} disabled={disabled} hint={hint} onChange={(event) => onShown(event.currentTarget.checked)} />
    <button type="button" data-bare="" aria-label={t.moveUp(label)} title={t.moveUp(label)} disabled={first} onClick={() => onMove(-1)}><span aria-hidden="true">↑</span></button>
    <button type="button" data-bare="" aria-label={t.moveDown(label)} title={t.moveDown(label)} disabled={last} onClick={() => onMove(1)}><span aria-hidden="true">↓</span></button>
  </div>;
}

export function PanelSettings({ side, value, onChange, width, onWidth }: {
  side: Side;
  value: LayoutPreferences[Side];
  onChange: (value: LayoutPreferences[Side]) => void;
  /** ED-39: the side's width on a computer (the same choice as the shell's "Raspored" menu). */
  width?: Width;
  onWidth?: (width: Width, reset?: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  usePanelSettingsRequest(side, () => setOpen(true));
  const title = t.customize[side];
  const labels = t.variants[side];
  const density = <Choices legend={t.density} options={["airy", "dense"] as const} chosen={value.dense === true ? "dense" : "airy"}
    label={(d) => t.densities[d]} onPick={(d) => { const next = { ...value }; if (d === "dense") next.dense = true; else delete next.dense; onChange(next); }} />;
  const widths = width && onWidth ? <Choices legend={t.width} options={WIDTHS} chosen={width} label={(size) => t.widths[size]} onPick={onWidth} /> : null;

  return <>
    <Button tone="quiet" aria-haspopup="dialog" aria-label={title} onClick={() => setOpen(true)}>
      {side === "left" ? title : <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" />
      </svg>}
    </Button>
    {open && <div {...{ onCancel: (event: SyntheticEvent) => event.stopPropagation() }}
      onKeyDown={(event) => { if (event.defaultPrevented) event.stopPropagation(); }}>
      <Dialog open title={title} onClose={() => setOpen(false)} actions={<>
        <Button tone="quiet" onClick={() => {
          onChange(DEFAULT_PREFERENCES[side]);
          onWidth?.(DEFAULT_SETTINGS[side === "left" ? "rail" : "panel"], true);
        }}>{t.reset}</Button>
        <Button onClick={() => setOpen(false)}>{t.done}</Button>
      </>}>
        <div className={styles.settings} data-panel-settings="">
          <p className={styles.settingsNote}>{t.settingsNotes[side]}</p>
          <fieldset className={styles.layoutChoices}>
            <legend>{t.layout}</legend>
            <div className={styles.layoutCards}>
              {LAYOUTS.map((layout) => <button key={layout} type="button" data-bare="" aria-pressed={layout === value.layout}
                onClick={() => onChange({ ...value, layout })}>
                <strong>{labels[layout]}</strong><span>{t.descriptions[side][layout]}</span>
              </button>)}
            </div>
          </fieldset>
          {side === "left"
            ? <Choices legend={t.mobile} options={["same", "c", "a", "b"] as const} chosen={value.mobile}
              label={(m) => m === "same" ? words.same : labels[m]} onPick={(mobile) => onChange({ ...value, mobile })} />
            : <Choices legend={t.mobile} options={["same", ...LAYOUTS] as const} chosen={value.mobile}
              label={(m) => m === "same" ? words.same : t.mobileRight[m]} onPick={(mobile) => onChange({ ...value, mobile })} />}
          {side === "right" && <Choices legend={t.listScope} options={LIST_SCOPES} chosen={value.scope ?? "chapter"}
            label={(scope) => t.listScopes[scope]} onPick={(scope) => onChange(withScope(value, scope))} />}
          {side === "left" && <fieldset className={styles.choiceSet}>
            <legend>{t.row}</legend>
            <div className={styles.rowParts}>
              {ROW_PARTS.map((part) => <Checkbox key={part} label={words.rowParts[part]} checked={rowShows(value)[part]}
                onChange={(event) => onChange(withRowPart(value, part, event.currentTarget.checked))} />)}
            </div>
          </fieldset>}
          {side === "left" && <Choices legend={t.subchapters} options={SUB_MODES} chosen={value.subs ?? "closed"}
            label={(subs) => t.subModes[subs]} onPick={(subs) => onChange(withSubs(value, subs))} />}
          <div className={styles.settingsPair}>{density}{widths}</div>
          {side === "right" && <fieldset className={styles.choiceSet}>
            <legend>{t.groupParts}</legend>
            <div className={styles.partList}>
              {groupOrder(value).map((group, index, order) => {
                const locked = group === ALWAYS_SHOWN_GROUP;
                const shown = locked || !(value.hideGroups?.includes(group) ?? false);
                return <OrderRow key={group} label={group === "work" ? t.workFull : t.groups[group]} checked={shown}
                  disabled={locked || (shown && visibleGroups(value).length === 1)} hint={locked ? t.groupAlwaysShown : undefined}
                  first={index === 0} last={index === order.length - 1}
                  onShown={(next) => onChange(withGroupShown(value, group, next))} onMove={(by) => onChange(withGroupMoved(value, group, by))} />;
              })}
            </div>
          </fieldset>}
          {side === "left" && <fieldset className={styles.choiceSet}>
            <legend>{t.parts}</legend>
            <div className={styles.partList}>
              {partOrder(value).map((part, index, order) => <OrderRow key={part} label={t.leftSections[part]}
                checked={!(value.hideParts?.includes(part) ?? false)} first={index === 0} last={index === order.length - 1}
                onShown={(next) => onChange(withPartShown(value, part, next))} onMove={(by) => onChange(withPartMoved(value, part, by))} />)}
            </div>
          </fieldset>}
        </div>
      </Dialog>
    </div>}
  </>;
}
