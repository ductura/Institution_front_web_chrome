"use client";

import { useEffect, useState, type ReactNode } from "react";

import { SegmentedControl } from "../components/segmented/SegmentedControl";
import { sideShellHr } from "../components/side-shell/messages.hr";
import styles from "./ThemeSwitch.module.css";
import { saveTheme, themeOf, type ShellTheme } from "./theme";

export type ThemeSwitchText = {
  /** The group's name ("Okvir"). */
  readonly theme: string;
  readonly themeDark: string;
  readonly themeLight: string;
};

export type ThemeSwitchProps = {
  readonly text?: ThemeSwitchText;
  /** Shows the group's name before the two choices. */
  readonly showLabel?: boolean;
  readonly className?: string;
  /** A hint on the whole row, e.g. "Promijeni svijetlu ili tamnu temu". */
  readonly title?: string;
  /** Only the moon and the sun, for a page header with little room; each keeps its word as its name and tooltip. */
  readonly compact?: boolean;
};

const MOON = <path d="M20.2 14A8.5 8.5 0 0 1 10 3.8 8.5 8.5 0 1 0 20.2 14z" />;
const SUN = <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.6 4.6 6 6m12 12 1.4 1.4m0-14.8L18 6M6 18l-1.4 1.4" /></>;

function icon(paths: ReactNode) {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths}</svg>
  );
}

function pageTheme(): ShellTheme {
  return themeOf(document.documentElement.getAttribute("data-theme"));
}

/**
 * TEMA-1 (Daniel 12 Dec 2026, "svugdje u aplikaciji"): the frame's dark or light
 * look as the replay prototype's "Okvir" choice, Grafit with a moon and Svijetli
 * with a sun, on every page. The truth stays on `<html>` (`data-theme`) and in
 * `ductura.theme`; the switch only shows it and follows any other control that
 * changes it (the shell's menu and Postavke, Prikaz, open at the same time).
 * The pressed choice is the glass pill, not the prototype's gold: gold is kept
 * for the one main action of a screen (DIZAJN-PRAVILA).
 */
export function ThemeSwitch({ text = sideShellHr.rail, showLabel = false, className, title, compact = false }: ThemeSwitchProps) {
  // The server draws dark (the default, D-188); the browser then shows what the page carries.
  const [theme, setTheme] = useState<ShellTheme>("dark");
  useEffect(() => {
    setTheme(pageTheme());
    if (typeof MutationObserver === "undefined") return;
    const watch = new MutationObserver(() => setTheme(pageTheme()));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => watch.disconnect();
  }, []);

  const choose = (value: string) => {
    const next = themeOf(value);
    let storage: Storage | undefined;
    try {
      storage = window.localStorage;
    } catch {
      // Storage blocked: the look still changes on this page.
    }
    document.documentElement.setAttribute("data-theme", next);
    saveTheme(storage, next);
    setTheme(next);
  };

  return (
    <div className={[styles.frame, className].filter(Boolean).join(" ")} title={title} data-theme-switch="" data-compact={compact ? "" : undefined}>
      {showLabel ? <span className={styles.label} aria-hidden="true">{text.theme}</span> : null}
      <SegmentedControl slide label={text.theme} value={theme} onChange={choose} options={compact ? [
        { value: "dark", label: icon(MOON), ariaLabel: text.themeDark, title: text.themeDark },
        { value: "light", label: icon(SUN), ariaLabel: text.themeLight, title: text.themeLight },
      ] : [
        { value: "dark", label: <>{icon(MOON)}{text.themeDark}</> },
        { value: "light", label: <>{icon(SUN)}{text.themeLight}</> },
      ]} />
    </div>
  );
}
