"use client";

// WEB-V20-POSTAVKE-DIJALOG: "Prikaz i čitanje", one dialog for the personal reading settings: font of the work's text,
// reading mode (the controls of WEB-V20-NACIN-CITANJA) and the read-aloud speed. "Zadano" puts all of them back.
// Kept in this browser (localStorage); line width and speed also follow the account (./use-editor-settings.ts). Nothing
// here reads or writes the document.
// ED-OGL-7: the sample's `settings()` (tools.js:22), same markup: a `.grid2` of selects, the size range, the density select, the
// checks, a note and the `.flex.wrap` soft buttons. Our own controls (reading mode, speed) follow the sample's in the same field form.
import { useContext, useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";

import { FocusModeState, toggleFocusMode } from "@/components/editor/layout-prefs/focus-mode";
import { BREAKPOINTS, PAGE_ZOOMS } from "@/components/editor/layout/layout-settings";
import { pageZoomNow, pageZoomOnServer, savePageZoom, subscribePageZoom } from "@/components/editor/layout/page-zoom";
import { toolbarBehaviourHr } from "../toolbar/messages.hr";
import { OglButton, OglCheck, OglField, OglFoot, OglModal, OglNote, oglStyles } from "@/components/editor/ogl-modal/OglModal";
import { panelSettingsOffered, requestPanelSettings, useLeftLayoutOffer } from "@/components/editor/layout-prefs/panel-settings-request";
import { requestToolbar } from "@/components/editor/commands/toolbar-request";
import { oglAlatiHr } from "../ogl-alati/messages.hr";
import { BREAK_MINUTES, DEFAULT_COMFORT, FOCUS_UNITS, getComfort, getTypewriter, setComfort, setTypewriter, subscribeTypewriter, type WritingComfort } from "../ogl-alati/typewriter";
import { setSheetTheme, useSheetTheme } from "@/components/shell/useSheetTheme";
import { LAYOUTS, isPanelLayout } from "@/components/editor/layout-prefs/preferences";
import { editorPanelLayoutsHr } from "@/lib/i18n/messages.hr";

import { createReadingStore, DEFAULT_READING_PREFS, isStep, type ReadingPrefKey, type ReadingPrefs, type ReadingStore } from "../../shared/reading-prefs";
import { emitStep, readingModeGroups } from "../reading-mode/reading-mode-model";
import type { ReadAloudRate } from "../read-aloud/controller";
import { readingSettingsHr as t } from "./messages.hr";
import {
  READ_ALOUD_RATE_STEPS, isRateStep, readAloudRate, resetReadAloudRateNow, setReadAloudRate, subscribeReadAloudRate,
} from "./rate-store";
import { setSimpleView, simpleView, subscribeSimpleView } from "./simple-view";
import { useEditorSettings } from "./use-editor-settings";
import { lazyDialog } from "../../lazy-part";

// Loaded apart from the editor: drawn only once it is opened.
const PanelsDialog = lazyDialog(() => import("../ogl-alati/PanelsDialog").then((m) => m.PanelsDialog), true);

let sharedStore: ReadingStore | null = null;
/** One store for the page: creating it also puts the saved choice on <html>, so it holds after a refresh. */
export const readingStore = (): ReadingStore => (sharedStore ??= createReadingStore());

const rateLabels: Record<(typeof READ_ALOUD_RATE_STEPS)[number], string> = { 0.75: t.rate.slow, 1: t.rate.standard, 1.25: t.rate.fast, 1.5: t.rate.faster };

export const FONT_OPTIONS = [
  { value: "standard", label: t.font.standard },
  { value: "dyslexia", label: t.font.dyslexia },
] as const;
export const DENSITY_OPTIONS = [
  { value: "full", label: t.density.full },
  { value: "compact", label: t.density.compact },
] as const;
export const RATE_OPTIONS = READ_ALOUD_RATE_STEPS.map((step) => ({ value: String(step), label: rateLabels[step] }));

/** A value chosen on screen: only a step of the closed set passes, anything else is refused (null). */
export const chosenRate = (value: string): ReadAloudRate | null => {
  const n = Number(value);
  return isRateStep(n) ? n : null;
};

/** The font, reading mode and speed are at their defaults. */
export const readingSettingsAreDefault = (prefs: ReadingPrefs, rate: ReadAloudRate, typewriter = false, simple = false, pageZoom = "normal", comfort: WritingComfort = DEFAULT_COMFORT): boolean =>
  (Object.keys(DEFAULT_READING_PREFS) as ReadingPrefKey[]).every((k) => prefs[k] === DEFAULT_READING_PREFS[k]) && rate === 1 && !typewriter && !simple && pageZoom === "normal"
  && comfort.position === "standard" && comfort.focus === "off" && comfort.pause === 0;

/** "Zadano": every reading preference and the speed back to their defaults, in the store and on <html>. */
export function resetReadingSettings(store: ReadingStore): void {
  store.reset();
  resetReadAloudRateNow();
  setTypewriter(false);
  setComfort(DEFAULT_COMFORT);
  setSimpleView(false);
  savePageZoom("normal");
}


/** The screen settings the toolbar already keeps (theme, sheet, text size, view toggles), offered in the package's layout. */
export type ReadingViewControls = {
  readonly shell: "dark" | "light";
  readonly onShell: (value: "dark" | "light") => void;
  readonly sheet: "dark" | "light";
  readonly onSheet: (value: "dark" | "light") => void;
  readonly zoomPercent: number;
  readonly canSmaller: boolean;
  readonly canLarger: boolean;
  readonly onZoom: (direction: -1 | 1) => void;
  /** Slider, 85 to 170 percent in steps of 5; when absent only the two buttons are shown. */
  readonly onZoomTo?: (percent: number) => void;
  /** Ticked toggles; absent ones are not offered on this page. */
  readonly toggles: readonly { readonly id: string; readonly label: string; readonly checked: boolean; readonly onToggle: () => void }[];
};

/** The sample's `select(id, name, options, value)`: a `.field` around a native select. */
function Pick({ name, value, options, onChange, describedBy }: { name: string; describedBy?: string | undefined; value: string; options: readonly { readonly value: string; readonly label: string }[]; onChange: (value: string) => void }) {
  return (
    <OglField name={name}>
      <select aria-describedby={describedBy} value={value} onChange={(e) => onChange(e.currentTarget.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </OglField>
  );
}

export function ReadingSettingsDialog({ open, onClose, store = readingStore(), view }: { open: boolean; onClose: () => void; store?: ReadingStore; view?: ReadingViewControls }) {
  // Runs while the toolbar is drawn, open or not: the account's line width and speed reach the sheet.
  useEditorSettings(store);
  const sheetTheme = useSheetTheme();
  const prefs = useSyncExternalStore(store.subscribe, store.get, store.get);
  const rate = useSyncExternalStore(subscribeReadAloudRate, readAloudRate, readAloudRate);
  const typewriter = useSyncExternalStore(subscribeTypewriter, getTypewriter, () => false);
  const comfort = useSyncExternalStore(subscribeTypewriter, getComfort, () => DEFAULT_COMFORT);
  const simple = useSyncExternalStore(subscribeSimpleView, simpleView, () => false);
  const pageZoom = useSyncExternalStore(subscribePageZoom, pageZoomNow, pageZoomOnServer);
  const focus = useContext(FocusModeState);
  const contents = useLeftLayoutOffer();
  const [resetDone, setResetDone] = useState(false);
  const [panelsOpen, setPanelsOpen] = useState(false);
  useEffect(() => { if (!open) setResetDone(false); }, [open]);
  useEffect(() => { if (!readingSettingsAreDefault(prefs, rate, typewriter, simple, pageZoom, comfort)) setResetDone(false); }, [prefs, rate, typewriter, simple, pageZoom, comfort]);
  const spacingHelpId = useId();
  const groups = readingModeGroups();
  /** Another window takes over: this one closes first, so two never stand on top of each other. */
  const leaveFor = (next: () => void) => { onClose(); setTimeout(next, 0); };
  const modeField = (group: (typeof groups)[number]): ReactNode => (
    <Pick key={group.field} name={group.field === "lineHeight" ? t.lineHeight : group.label} value={prefs[group.field]} options={group.options}
      describedBy={group.field === "letterSpacing" ? spacingHelpId : undefined}
      onChange={(value) => emitStep(group.field, value, (field, step) => store.set(field, step))} />
  );
  return (
    <>
      {open ? (
        <OglModal title={t.title} wide onClose={onClose}>
          <div className={oglStyles.grid2}>
            {view !== undefined ? (
              <Pick name={t.view.shell} value={view.shell} options={[{ value: "dark", label: t.view.dark }, { value: "light", label: t.view.light }]}
                onChange={(value) => view.onShell(value === "light" ? "light" : "dark")} />
            ) : null}
            <Pick name={t.view.sheet} value={view?.sheet ?? sheetTheme} options={[{ value: "light", label: t.view.sheetLight }, { value: "dark", label: t.view.sheetDark }]}
              onChange={(value) => { const theme = value === "dark" ? "dark" : "light"; if (view) view.onSheet(theme); else setSheetTheme(theme); }} />
            <Pick name={t.font.label} value={prefs.font} options={FONT_OPTIONS}
              onChange={(value) => { if (isStep("font", value)) store.set("font", value); }} />
            {groups.filter((g) => g.field === "lineHeight").map(modeField)}
            {contents !== null && <Pick name={t.contents} value={contents.layout}
              options={LAYOUTS.map((value) => ({ value, label: editorPanelLayoutsHr.variants.left[value] }))}
              onChange={(value) => { if (isPanelLayout(value)) contents.set(value); }} />}
          </div>
          {view !== undefined && view.onZoomTo !== undefined ? (
            <OglField name={<>{t.view.size}, <b>{view.zoomPercent} %</b></>}>
              <input type="range" min={85} max={170} step={5} value={view.zoomPercent} aria-label={t.view.sizeSlider}
                onChange={(e) => view.onZoomTo?.(Number(e.currentTarget.value))} />
            </OglField>
          ) : null}
          {view !== undefined && view.onZoomTo === undefined ? (
            <div className={`${oglStyles.flex} ${oglStyles.wrap}`}>
              <OglButton kind="soft" disabled={!view.canSmaller} onClick={() => view.onZoom(-1)}>{t.view.smaller}</OglButton>
              <OglButton kind="soft" disabled={!view.canLarger} onClick={() => view.onZoom(1)}>{t.view.larger}</OglButton>
            </div>
          ) : null}
          {/* ED-POB-68: a phone reflows the text to its width, so there is no page to fit. */}
          {view !== undefined && window.innerWidth > BREAKPOINTS.phone ? (
            <Pick name={t.pageZoom.label} value={pageZoom} options={PAGE_ZOOMS.map((value) => ({ value, label: t.pageZoom[value] }))}
              onChange={(value) => savePageZoom(PAGE_ZOOMS.find((z) => z === value) ?? "normal")} />
          ) : null}
          <Pick name={t.density.label} value={prefs.density} options={DENSITY_OPTIONS}
            onChange={(value) => { if (isStep("density", value)) store.set("density", value); }} />
          {view?.toggles.map((x) => <OglCheck key={x.id} label={x.label} checked={x.checked} onChange={x.onToggle} />)}
          {view !== undefined && <OglCheck label={toolbarBehaviourHr.barFocus} checked={focus} onChange={() => toggleFocusMode()} />}
          <OglCheck label={t.typewriter} checked={typewriter} onChange={() => setTypewriter(!typewriter)} />
          {typewriter && <Pick name={t.line.label} value={comfort.position} options={(["middle", "standard", "low"] as const).map((value) => ({ value, label: t.line[value] }))}
            onChange={(value) => setComfort({ position: value === "middle" || value === "low" ? value : "standard" })} />}
          <Pick name={t.focus.label} value={comfort.focus} options={FOCUS_UNITS.map((value) => ({ value, label: t.focus[value] }))}
            onChange={(value) => setComfort({ focus: FOCUS_UNITS.find((u) => u === value) ?? "off" })} />
          <Pick name={t.pause.label} value={String(comfort.pause)} options={BREAK_MINUTES.map((m) => ({ value: String(m), label: m === 0 ? t.pause.off : t.pause.every(m) }))}
            onChange={(value) => setComfort({ pause: BREAK_MINUTES.find((m) => String(m) === value) ?? 0 })} />
          <OglCheck label={t.simpleView} checked={simple} onChange={() => setSimpleView(!simple)} />
          <OglNote>{t.spacing}</OglNote>
          {/* Ours, not in the sample: the other reading choices, in the sample's two columns. */}
          <div className={oglStyles.grid2}>
            {groups.filter((g) => g.field !== "lineHeight").map(modeField)}
            <Pick name={t.rate.label} value={String(rate)} options={RATE_OPTIONS}
              onChange={(value) => { const step = chosenRate(value); if (step !== null) setReadAloudRate(step); }} />
          </div>
          <OglNote><span><span id={spacingHelpId}>{t.letterSpacingHelp}</span> {t.own}</span></OglNote>
          <div className={`${oglStyles.flex} ${oglStyles.wrap}`}>
            {view !== undefined ? <OglButton kind="soft" icon="LayoutGrid" onClick={() => leaveFor(() => { requestToolbar("customise"); })}>{t.customise}</OglButton> : null}
            <OglButton kind="soft" icon="PanelRight" onClick={() => setPanelsOpen(true)}>{oglAlatiHr.panels.menuEntry}</OglButton>
            {panelSettingsOffered("left") ? <OglButton kind="soft" icon="ListTree" onClick={() => leaveFor(() => { requestPanelSettings("left"); })}>{t.rowParts}</OglButton> : null}
          </div>
          <p role="status">{resetDone ? t.resetDone : ""}</p>
          <OglFoot>
            <OglButton kind="quiet" disabled={readingSettingsAreDefault(prefs, rate, typewriter, simple, pageZoom, comfort)} onClick={() => { resetReadingSettings(store); setResetDone(true); }}>{t.reset}</OglButton>
            <OglButton kind="primary" icon="Check" onClick={onClose}>{t.done}</OglButton>
          </OglFoot>
        </OglModal>
      ) : null}
      {panelsOpen && <PanelsDialog open onClose={() => setPanelsOpen(false)} />}
    </>
  );
}
