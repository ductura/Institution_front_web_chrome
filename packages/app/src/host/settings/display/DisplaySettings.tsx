"use client";

import { useEffect, useState, type ReactNode } from "react";

import {
  browserStorage, Card, CONTRASTS, DEFAULT_DISPLAY, MOTIONS, readDisplay, saveDisplay, saveTheme, SegmentedControl, SPACINGS, TEXT_SIZES,
  themeOf, type DisplayPrefs, type ShellTheme,
} from "@ductura/ui";

import { useLocale } from "../../../i18n";
import styles from "./display-settings.module.css";

const THEMES: readonly ShellTheme[] = ["dark", "light"];

/**
 * STU-POSTAVKE-PRIKAZA: the person's display in the profile (text size, theme,
 * motion, contrast, spacing). Kept in this browser only, like the theme; the
 * shell follows a change at once (theme/display.ts).
 */
export function DisplaySettings() {
  const d = useLocale().app.profile.display;
  // Read after mount: the server renders the defaults, the browser then shows what it keeps.
  const [prefs, setPrefs] = useState<DisplayPrefs>(DEFAULT_DISPLAY);
  const [theme, setTheme] = useState<ShellTheme>("dark");
  useEffect(() => {
    setPrefs(readDisplay(browserStorage));
    setTheme(themeOf(document.documentElement.getAttribute("data-theme")));
  }, []);

  const change = <K extends keyof DisplayPrefs>(key: K, value: DisplayPrefs[K]) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    saveDisplay(next, browserStorage);
  };
  const changeTheme = (value: ShellTheme) => {
    setTheme(value);
    document.documentElement.setAttribute("data-theme", value);
    saveTheme(browserStorage(), value);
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
      <div className={styles.rows}>
        {row("textSize", d.textSize.label, pick("seg", d.textSize.label, TEXT_SIZES, d.textSize.options, prefs.textSize, (v) => change("textSize", v)))}
        {row("theme", d.theme.label, pick("seg", d.theme.label, THEMES, d.theme.options, theme, changeTheme))}
        {row("motion", d.motion.label, pick("seg", d.motion.label, MOTIONS, d.motion.options, prefs.motion, (v) => change("motion", v)), d.motion.hint)}
        {row("contrast", d.contrast.label, pick("seg", d.contrast.label, CONTRASTS, d.contrast.options, prefs.contrast, (v) => change("contrast", v)), d.contrast.hint)}
        {row("spacing", d.spacing.label, pick("seg", d.spacing.label, SPACINGS, d.spacing.options, prefs.spacing, (v) => change("spacing", v)))}
      </div>
    </Card>
  );
}
