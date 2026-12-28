"use client";

import { useEffect, useState } from "react";

import {
  browserStorage, CONTRASTS, DEFAULT_DISPLAY, MOTIONS, onDisplayChange, readDisplay, saveDisplay, SegmentedControl, SPACINGS, TEXT_SIZES,
  ThemeSwitch, type DisplayPrefs,
} from "@ductura/ui";

import { useLocale } from "../../../i18n";
import { AppearanceButton, ProfileAppearance } from "./Appearance";
import { useLockedTheme } from "./theme-lock";
import { Pane, Row } from "../pane/Pane";
import pane from "../pane/settings.module.css";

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

  const pick = <V extends string>(label: string, values: readonly V[], names: Record<V, string>, value: V, onPick: (value: V) => void) =>
    <SegmentedControl slide label={label} value={value}
      options={values.map((v) => ({ value: v, label: names[v] }))}
      onChange={(next) => {
        const found = values.find((v) => v === next);
        if (found !== undefined) onPick(found);
      }} />;

  return (
    <Pane title={d.heading} hint={d.hint}>
      <div className={pane.rows}>
        <ProfileAppearance />
        <Row name={d.textSize.label}>{pick(d.textSize.label, TEXT_SIZES, d.textSize.options, prefs.textSize, (v) => change("textSize", v))}</Row>
        {/* TEMA-1: the same "Okvir" switch as the shell and the public pages, so both follow one another. */}
        <Row name={d.theme.label} note={themeLocked ? d.theme.locked : undefined}>{themeLocked ? null : <ThemeSwitch
          text={{ theme: d.theme.label, themeDark: d.theme.options.dark, themeLight: d.theme.options.light }} />}</Row>
        <Row name={d.motion.label} note={d.motion.hint}>{pick(d.motion.label, MOTIONS, d.motion.options, prefs.motion, (v) => change("motion", v))}</Row>
        <Row name={d.contrast.label} note={d.contrast.hint}>{pick(d.contrast.label, CONTRASTS, d.contrast.options, prefs.contrast, (v) => change("contrast", v))}</Row>
        <Row name={d.spacing.label}>{pick(d.spacing.label, SPACINGS, d.spacing.options, prefs.spacing, (v) => change("spacing", v))}</Row>
      </div>
      <div className={pane.save}><AppearanceButton /></div>
    </Pane>
  );
}
