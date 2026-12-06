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

const WIDTHS = ["narrow", "medium", "wide"] as const satisfies readonly PanelSize[];
type Width = (typeof WIDTHS)[number];

export function PanelSettings({ side, value, onChange, width, onWidth }: {
  side: Side;
  value: LayoutPreferences[Side];
  onChange: (value: LayoutPreferences[Side]) => void;
  /** ED-39: the side's width on a computer (the same choice as the shell's "Raspored" menu). */
  width?: Width;
  onWidth?: (width: Width) => void;
}) {
  const [open, setOpen] = useState(false);
  const title = t.customize[side];
  const labels = t.variants[side];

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
          onWidth?.(DEFAULT_SETTINGS[side === "left" ? "rail" : "panel"]);
        }}>{t.reset}</Button>
        <Button onClick={() => setOpen(false)}>{t.done}</Button>
      </>}>
        <p className={styles.settingsNote}>{t.settingsNotes[side]}</p>
        <fieldset className={styles.layoutChoices}>
          <legend>{t.layout}</legend>
          {LAYOUTS.map((layout) => <Button key={layout} tone="quiet" aria-pressed={layout === value.layout}
            onClick={() => onChange({ ...value, layout })}>
            <strong>{labels[layout]}</strong><span>{t.descriptions[side][layout]}</span>
          </Button>)}
        </fieldset>
        <fieldset className={styles.mobileChoices}>
          <legend>{t.mobile}</legend>
          {(side === "left" ? ["same", "c", "a", "b"] as const : ["same", ...LAYOUTS] as const).map((mobile) => <Button key={mobile} tone="quiet"
            aria-pressed={mobile === value.mobile} onClick={() => onChange({ ...value, mobile })}>
            {mobile === "same" ? words.same : side === "right" ? t.mobileRight[mobile] : labels[mobile]}
          </Button>)}
        </fieldset>
        {side === "right" && <fieldset className={styles.mobileChoices}>
          <legend>{t.listScope}</legend>
          {LIST_SCOPES.map((scope) => <Button key={scope} tone="quiet" aria-pressed={scope === (value.scope ?? "chapter")}
            onClick={() => onChange(withScope(value, scope))}>
            {t.listScopes[scope]}
          </Button>)}
        </fieldset>}
        {side === "right" && <fieldset className={styles.mobileChoices}>
          <legend>{t.groupParts}</legend>
          {groupOrder(value).map((group, index, order) => {
            const locked = group === ALWAYS_SHOWN_GROUP;
            const shown = locked || !(value.hideGroups?.includes(group) ?? false);
            const label = group === "work" ? t.workFull : t.groups[group];
            return <div key={group} className={styles.partRow}>
              <Checkbox label={label} checked={shown} disabled={locked || (shown && visibleGroups(value).length === 1)}
                hint={locked ? t.groupAlwaysShown : undefined}
                onChange={(event) => onChange(withGroupShown(value, group, event.currentTarget.checked))} />
              <Button tone="quiet" aria-label={t.moveUp(label)} title={t.moveUp(label)} disabled={index === 0}
                onClick={() => onChange(withGroupMoved(value, group, -1))}><span aria-hidden="true">↑</span></Button>
              <Button tone="quiet" aria-label={t.moveDown(label)} title={t.moveDown(label)} disabled={index === order.length - 1}
                onClick={() => onChange(withGroupMoved(value, group, 1))}><span aria-hidden="true">↓</span></Button>
            </div>;
          })}
        </fieldset>}
        {side === "right" && <fieldset className={styles.mobileChoices}>
            <legend>{t.density}</legend>
            {([false, true] as const).map((dense) => <Button key={String(dense)} tone="quiet"
              aria-pressed={dense === (value.dense === true)}
              onClick={() => { const next = { ...value }; if (dense) next.dense = true; else delete next.dense; onChange(next); }}>
              {dense ? t.densities.dense : t.densities.airy}
            </Button>)}
          </fieldset>}
        {side === "left" && <fieldset className={styles.mobileChoices}>
          <legend>{t.row}</legend>
          {ROW_PARTS.map((part) => <Checkbox key={part} label={words.rowParts[part]} checked={rowShows(value)[part]}
            onChange={(event) => onChange(withRowPart(value, part, event.currentTarget.checked))} />)}
        </fieldset>}
        {side === "left" && <fieldset className={styles.mobileChoices}>
            <legend>{t.density}</legend>
            {([false, true] as const).map((dense) => <Button key={String(dense)} tone="quiet"
              aria-pressed={dense === (value.dense === true)}
              onClick={() => { const next = { ...value }; if (dense) next.dense = true; else delete next.dense; onChange(next); }}>
              {dense ? t.densities.dense : t.densities.airy}
            </Button>)}
          </fieldset>}
        {side === "left" && <fieldset className={styles.mobileChoices}>
          <legend>{t.subchapters}</legend>
          {SUB_MODES.map((subs) => <Button key={subs} tone="quiet" aria-pressed={subs === (value.subs ?? "open")}
            onClick={() => onChange(withSubs(value, subs))}>
            {t.subModes[subs]}
          </Button>)}
        </fieldset>}
        {side === "left" && <fieldset className={styles.mobileChoices}>
          <legend>{t.parts}</legend>
          {partOrder(value).map((part, index, order) => <div key={part} className={styles.partRow}>
            <Checkbox label={t.leftSections[part]} checked={!(value.hideParts?.includes(part) ?? false)}
              onChange={(event) => onChange(withPartShown(value, part, event.currentTarget.checked))} />
            <Button tone="quiet" aria-label={t.moveUp(t.leftSections[part])} title={t.moveUp(t.leftSections[part])} disabled={index === 0}
              onClick={() => onChange(withPartMoved(value, part, -1))}><span aria-hidden="true">↑</span></Button>
            <Button tone="quiet" aria-label={t.moveDown(t.leftSections[part])} title={t.moveDown(t.leftSections[part])} disabled={index === order.length - 1}
              onClick={() => onChange(withPartMoved(value, part, 1))}><span aria-hidden="true">↓</span></Button>
          </div>)}
        </fieldset>}
        {width && onWidth && <fieldset className={styles.mobileChoices}>
          <legend>{t.width}</legend>
          {WIDTHS.map((size) => <Button key={size} tone="quiet" aria-pressed={size === width} onClick={() => onWidth(size)}>
            {t.widths[size]}
          </Button>)}
        </fieldset>}
      </Dialog>
    </div>}
  </>;
}
