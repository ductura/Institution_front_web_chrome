"use client";

import { useEffect, useState } from "react";

import { askWordDownload } from "@/components/editor/print-export/print-event";
import { toolbarBehaviourHr as t } from "../toolbar/messages.hr.ts";
import { oglAlatiHr } from "../ogl-alati/messages.hr.ts";
import { Icon } from "../shell/sample-icons";
import { currentShell, setShell } from "../toolbar/view-menu.ts";

const localStore = () => window.localStorage;
const button: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", inlineSize: 30, blockSize: 30, padding: 0,
  color: "inherit", background: "none", border: 0, borderRadius: "var(--radius-control)", cursor: "pointer",
};

/**
 * STUD-3 (package `bottom()`): the two icons at the right of the status bar. The first switches the app's light and dark
 * ("Ljuska", the same switch as the toolbar's Prikaz, view-menu.ts); the second is the Word download of the toolbar's Izvezi.
 */
export function StatusTools({ exportOff, onExport }: { exportOff?: string; /** Opens the page's own export in place of the Word download. */ onExport?: () => void } = {}) {
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setTheme(currentShell(root, localStore));
    read();
    const watch = new MutationObserver(read);
    watch.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => watch.disconnect();
  }, []);
  const label = theme === "dark" ? t.statusThemeToLight : t.statusThemeToDark;
  const exportLabel = onExport ? oglAlatiHr.export.title : t.statusExportWord;
  return (
    <>
      <i aria-hidden="true" style={{ alignSelf: "center", inlineSize: 1, blockSize: 17, background: "var(--rule-2)", flex: "none", marginInline: 6 }} />
      <button type="button" style={button} title={label} aria-label={label} data-status-act="theme"
        onClick={() => setShell(document.documentElement, localStore, theme === "dark" ? "light" : "dark")}>
        <Icon name="SunMoon" size={15} />
      </button>
      <button type="button" style={exportOff ? { ...button, opacity: 0.5, cursor: "not-allowed" } : button} title={exportOff ? `${exportLabel}: ${exportOff}` : exportLabel}
        aria-label={exportLabel} data-status-act="export" disabled={Boolean(exportOff)} onClick={() => { if (onExport) onExport(); else askWordDownload(); }}>
        <Icon name="FileDown" size={15} />
      </button>
    </>
  );
}
