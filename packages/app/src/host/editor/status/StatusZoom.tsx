"use client";

import { useEffect, useSyncExternalStore } from "react";

import { applyZoom } from "../toolbar/StudentToolbar.tsx";
import { toolbarBehaviourHr as t } from "../toolbar/messages.hr.ts";
import { canStep, DEFAULT_ZOOM, saveZoom, stepZoom, subscribeZoom, zoomNow, zoomPercent } from "../toolbar/text-size.ts";

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const button: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", minInlineSize: 28, minBlockSize: 24, padding: "0 4px",
  color: "inherit", background: "none", border: 0, borderRadius: "var(--radius-control)", cursor: "pointer", font: "inherit", textDecoration: "none",
};

/**
 * STUD-3 (package `bottom()`): "− 100 % +" at the right of the status bar. The same text size as "Manji / Veći tekst" in the
 * toolbar's Prikaz: one state (text-size.ts `subscribeZoom`, kept in this browser); the percent button returns it to 100 %.
 */
export function StatusZoom() {
  const zoom = useSyncExternalStore(subscribeZoom, zoomNow, () => DEFAULT_ZOOM);
  // The toolbar applies the size to the page whenever it changes; this keeps it right where the toolbar is not drawn.
  useEffect(() => { applyZoom(zoom); }, [zoom]);
  const set = (next: number) => saveZoom(next);
  const step = (direction: -1 | 1) => { const next = stepZoom(zoom, direction); if (next !== zoom) set(next); };
  return (
    <span role="group" aria-label={t.textSizeGroup} style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
      <button type="button" style={button} title={t.textSmaller} aria-label={t.textSmaller} disabled={!canStep(zoom, -1)} onClick={() => step(-1)}>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" {...stroke}><path d="M5 12h14" /></svg>
      </button>
      <button type="button" style={{ ...button, minInlineSize: 40, fontSize: 12 }} title={t.textSizeReset} aria-label={`${t.textSizeReset} (${zoomPercent(zoom)} %)`} onClick={() => set(DEFAULT_ZOOM)}>{zoomPercent(zoom)} %</button>
      <button type="button" style={button} title={t.textLarger} aria-label={t.textLarger} disabled={!canStep(zoom, 1)} onClick={() => step(1)}>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" {...stroke}><path d="M5 12h14" /><path d="M12 5v14" /></svg>
      </button>
    </span>
  );
}
