"use client";

import { useEffect, useState } from "react";

import { askWordDownload } from "@/components/editor/print-export/print-event";
import { toolbarBehaviourHr as t } from "../toolbar/messages.hr.ts";
import { currentShell, setShell } from "../toolbar/view-menu.ts";

const localStore = () => window.localStorage;
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const button: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", minInlineSize: 28, minBlockSize: 24, padding: 0,
  color: "inherit", background: "none", border: 0, borderRadius: "var(--radius-control)", cursor: "pointer",
};

/**
 * STUD-3 (package `bottom()`): the two icons at the right of the status bar. The first switches the app's light and dark
 * ("Ljuska", the same switch as the toolbar's Prikaz, view-menu.ts); the second is the Word download of the toolbar's Izvezi.
 */
export function StatusTools({ exportOff }: { exportOff?: string } = {}) {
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
  return (
    <>
      <i aria-hidden="true" style={{ alignSelf: "center", inlineSize: 1, blockSize: 14, background: "var(--rule)", flex: "none", marginInline: 4 }} />
      <button type="button" style={button} title={label} aria-label={label} data-status-act="theme"
        onClick={() => setShell(document.documentElement, localStore, theme === "dark" ? "light" : "dark")}>
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false" {...stroke}>
          <path d="M12 8a2.83 2.83 0 0 0 4 4 4 4 0 1 1-4-4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.9 4.9 1.4 1.4" /><path d="m17.7 17.7 1.4 1.4" />
          <path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.3 17.7-1.4 1.4" /><path d="m19.1 4.9-1.4 1.4" />
        </svg>
      </button>
      <button type="button" style={exportOff ? { ...button, opacity: 0.5, cursor: "not-allowed" } : button} title={exportOff ? `${t.statusExportWord}: ${exportOff}` : t.statusExportWord}
        aria-label={t.statusExportWord} data-status-act="export" disabled={Boolean(exportOff)} onClick={() => { askWordDownload(); }}>
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false" {...stroke}>
          <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" /><path d="M14 2v5a1 1 0 0 0 1 1h5" /><path d="M12 18v-6" /><path d="m9 15 3 3 3-3" />
        </svg>
      </button>
    </>
  );
}
