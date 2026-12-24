"use client";

import { useEffect, useState, type ReactNode } from "react";

import {
  browserStorage, Card, CONTRASTS, DEFAULT_DISPLAY, MOTIONS, onDisplayChange, readDisplay, saveDisplay, SegmentedControl, SPACINGS, TEXT_SIZES,
  ThemeSwitch, type DisplayPrefs,
} from "@ductura/ui";

import { useLocale } from "../../../i18n";
import { AppearanceButton, ProfileAppearance } from "./Appearance";
import { useLockedTheme } from "./theme-lock";
import styles from "./display-settings.module.css";

/**
 * STU-POSTAVKE-PRIKAZA: the person's display in the profile (text size, theme,
 * motion, contrast, spacing). Kept in this browser only, like the theme; the
 * shell follows a change at once (theme/display.ts).
 */
export function DisplaySettings() {
  const d = useLocale().app.profile.display;
  const themeLocked = useLockedTheme() !== null;
  // Read after mount: the server renders the defaults, the browser then shows what it keeps.
  const [prefs, setPrefs] = useState<DisplayPrefs>(DEFAULT_DISPLAY);
  useEffect(() => {
    setPrefs(readDisplay(browserStorage));
    // Keep pressed choices in sync when the appearance panel or another tab changes them.
    return onDisplayChange(setPrefs);
  }, []);

  const change = <K extends keyof DisplayPrefs>(key: K, value: DisplayPrefs[K]) => {
    const next = { ...prefs, [key]: value };
    saveDisplay(next, browserStorage);
  };

  // The switch is named for assistive technology by its own label; the visible one is the same words.
  const row = (key: string, label: string, control: ReactNode, hint?: string) => (
    <div className={styles.row} key={key}>
      <p className={styles.label} aria-hidden="true">{label}</p>
      {control}
      {hint ? <p className={styles.hint}>{hint}</p> : null}
    </div>
  );
  const pick = <V extends string>(key: string, label: string, values: readonly V[], names: Record<V, string>, value: V, onPick: (value: V) => void) =>
    <SegmentedControl slide label={label} value={value}
      options={values.map((v) => ({ value: v, label: names[v] }))}
      onChange={(next) => {
        const found = values.find((v) => v === next);
        if (found !== undefined) onPick(found);
      }}
      className={styles[key]} />;

  return (
    <Card level={2} title={d.heading}>
      <p>{d.hint}</p>
      <ProfileAppearance />
      <AppearanceButton />
      <div className={styles.rows}>
        {row("textSize", d.textSize.label, pick("seg", d.textSize.label, TEXT_SIZES, d.textSize.options, prefs.textSize, (v) => change("textSize", v)))}
        {/* TEMA-1: the same "Okvir" switch as the shell and the public pages, so both follow one another. */}
        {row("theme", d.theme.label, themeLocked ? <p className={styles.hint}>{d.theme.locked}</p> : <ThemeSwitch className={styles.seg}
          text={{ theme: d.theme.label, themeDark: d.theme.options.dark, themeLight: d.theme.options.light }} />)}
        {row("motion", d.motion.label, pick("seg", d.motion.label, MOTIONS, d.motion.options, prefs.motion, (v) => change("motion", v)), d.motion.hint)}
        {row("contrast", d.contrast.label, pick("seg", d.contrast.label, CONTRASTS, d.contrast.options, prefs.contrast, (v) => change("contrast", v)), d.contrast.hint)}
        {row("spacing", d.spacing.label, pick("seg", d.spacing.label, SPACINGS, d.spacing.options, prefs.spacing, (v) => change("spacing", v)))}
      </div>
    </Card>
  );
}
