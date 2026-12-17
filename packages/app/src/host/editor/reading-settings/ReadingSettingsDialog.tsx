"use client";

// WEB-V20-POSTAVKE-DIJALOG: "Prikaz i čitanje", one dialog for the personal reading settings: font of the work's text,
// reading mode (the controls of WEB-V20-NACIN-CITANJA) and the read-aloud speed. "Zadano" puts all of them back.
// Everything stays in this browser (localStorage); nothing here reads or writes the document or calls the server.
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button, Checkbox, Dialog, SegmentedControl, Select } from "@ductura/ui";
import { PanelsDialog } from "../ogl-alati/PanelsDialog";
import { oglAlatiHr } from "../ogl-alati/messages.hr";
import { getTypewriter, setTypewriter, subscribeTypewriter } from "../ogl-alati/typewriter";
import { setSheetTheme, useSheetTheme } from "@/components/shell/useSheetTheme";

import { createReadingStore, DEFAULT_READING_PREFS, isStep, type ReadingPrefKey, type ReadingPrefs, type ReadingStore } from "../../shared/reading-prefs";
import { ReadingModeControls } from "../reading-mode/ReadingModeControls";
import type { ReadAloudRate } from "../read-aloud/controller";
import dialogStyles from "../dialogs-b/DialogsB.module.css";
import { Glyph, INFO } from "../dialogs-b/Glyph";
import { readingSettingsHr as t } from "./messages.hr";
import {
  READ_ALOUD_RATE_STEPS, isRateStep, readAloudRate, resetReadAloudRateNow, setReadAloudRate, subscribeReadAloudRate,
} from "./rate-store";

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
export const readingSettingsAreDefault = (prefs: ReadingPrefs, rate: ReadAloudRate, typewriter = false): boolean =>
  (Object.keys(DEFAULT_READING_PREFS) as ReadingPrefKey[]).every((k) => prefs[k] === DEFAULT_READING_PREFS[k]) && rate === 1 && !typewriter;

/** "Zadano": every reading preference and the speed back to their defaults, in the store and on <html>. */
export function resetReadingSettings(store: ReadingStore): void {
  store.reset();
  resetReadAloudRateNow();
  setTypewriter(false);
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
export function ReadingSettingsDialog({ open, onClose, store = readingStore(), view }: { open: boolean; onClose: () => void; store?: ReadingStore; view?: ReadingViewControls }) {
  const sheetTheme = useSheetTheme();
  const prefs = useSyncExternalStore(store.subscribe, store.get, store.get);
  const rate = useSyncExternalStore(subscribeReadAloudRate, readAloudRate, readAloudRate);
  const typewriter = useSyncExternalStore(subscribeTypewriter, getTypewriter, () => false);
  const [resetDone, setResetDone] = useState(false);
  const [panelsOpen, setPanelsOpen] = useState(false);
  useEffect(() => { if (!open) setResetDone(false); }, [open]);
  useEffect(() => { if (!readingSettingsAreDefault(prefs, rate, typewriter)) setResetDone(false); }, [prefs, rate, typewriter]);
  return (
    <>
    <Dialog open={open} sheet title={t.title} onClose={onClose} wide
      actions={<>
        <Button tone="quiet" onClick={() => setPanelsOpen(true)}>{oglAlatiHr.panels.menuEntry}</Button>
        <Button tone="quiet" disabled={readingSettingsAreDefault(prefs, rate, typewriter)} onClick={() => { resetReadingSettings(store); setResetDone(true); }}>{t.reset}</Button>
        <Button onClick={onClose}>{t.done}</Button>
      </>}>
      {view !== undefined ? (
        <>
          <div className={dialogStyles.pair}>
            <Select label={t.view.shell} value={view.shell} options={[{ value: "dark", label: t.view.dark }, { value: "light", label: t.view.light }]}
              onChange={(e) => view.onShell(e.currentTarget.value === "light" ? "light" : "dark")} />
            <Select label={t.view.sheet} value={view.sheet} options={[{ value: "light", label: t.view.sheetLight }, { value: "dark", label: t.view.sheetDark }]}
              onChange={(e) => view.onSheet(e.currentTarget.value === "dark" ? "dark" : "light")} />
            <Select label={t.font.label} value={prefs.font} options={FONT_OPTIONS}
              onChange={(e) => { if (isStep("font", e.currentTarget.value)) store.set("font", e.currentTarget.value); }} />
            <Select label={t.density.label} value={prefs.density} options={DENSITY_OPTIONS}
              onChange={(e) => { if (isStep("density", e.currentTarget.value)) store.set("density", e.currentTarget.value); }} />
            <div>
              <h3 className={dialogStyles.fieldTitle}>{t.view.size(view.zoomPercent)}</h3>
              <div className={dialogStyles.pairInline}>
                <Button tone="secondary" disabled={!view.canSmaller} onClick={() => view.onZoom(-1)}>{t.view.smaller}</Button>
                <Button tone="secondary" disabled={!view.canLarger} onClick={() => view.onZoom(1)}>{t.view.larger}</Button>
              </div>
              {view.onZoomTo !== undefined ? (
                <input type="range" min={85} max={170} step={5} value={view.zoomPercent} aria-label={t.view.sizeSlider}
                  onChange={(e) => view.onZoomTo?.(Number(e.currentTarget.value))} />
              ) : null}
            </div>
          </div>
          <p>{t.font.help}</p>
          <div className={dialogStyles.checks}>
            {view.toggles.map((x) => <Checkbox key={x.id} label={x.label} checked={x.checked} onChange={x.onToggle} />)}
            <Checkbox label={t.typewriter} checked={typewriter} onChange={() => setTypewriter(!typewriter)} />
          </div>
        </>
      ) : (
        <>
          <Select label={t.view.sheet} value={sheetTheme} options={[{ value: "light", label: t.view.sheetLight }, { value: "dark", label: t.view.sheetDark }]}
            onChange={(e) => setSheetTheme(e.currentTarget.value === "dark" ? "dark" : "light")} />
          <h3 className={dialogStyles.fieldTitle}>{t.font.label}</h3>
          <SegmentedControl label={t.font.label} options={FONT_OPTIONS} value={prefs.font}
            onChange={(value) => { if (isStep("font", value)) store.set("font", value); }} />
          <p>{t.font.help}</p>
          <Select label={t.density.label} value={prefs.density} options={DENSITY_OPTIONS}
            onChange={(e) => { if (isStep("density", e.currentTarget.value)) store.set("density", e.currentTarget.value); }} />
          <Checkbox label={t.typewriter} checked={typewriter} onChange={() => setTypewriter(!typewriter)} />
        </>
      )}
      <p role="status">{resetDone ? t.resetDone : ""}</p>
      <h3 className={dialogStyles.fieldTitle}>{t.modeTitle}</h3>
      <ReadingModeControls showReset={false} prefs={prefs} onChange={(field, value) => store.set(field, value)} onReset={() => {
        for (const field of ["width", "lineHeight", "letterSpacing", "paragraphGap"] as const) store.set(field, DEFAULT_READING_PREFS[field]);
      }} />
      <h3 className={dialogStyles.fieldTitle}>{t.rate.label}</h3>
      <SegmentedControl label={t.rate.label} options={RATE_OPTIONS} value={String(rate)}
        onChange={(value) => { const step = chosenRate(value); if (step !== null) setReadAloudRate(step); }} />
      <p>{t.rate.note}</p>
      <p className={dialogStyles.note}><Glyph d={INFO} />{t.intro}</p>
    </Dialog>
      {panelsOpen && <PanelsDialog open onClose={() => setPanelsOpen(false)} />}
    </>
  );
}
