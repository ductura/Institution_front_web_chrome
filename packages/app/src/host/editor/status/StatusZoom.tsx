"use client";

import { useEffect, useSyncExternalStore } from "react";

import { Icon } from "../shell/sample-icons";
import { applyZoom } from "../toolbar/StudentToolbar.tsx";
import { toolbarBehaviourHr as t } from "../toolbar/messages.hr.ts";
import { canStep, DEFAULT_ZOOM, saveZoom, stepZoom, subscribeZoom, zoomNow, zoomPercent } from "../toolbar/text-size.ts";

const button: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", inlineSize: 30, blockSize: 30, padding: 0,
  color: "inherit", background: "none", border: 0, borderRadius: "var(--radius-control)", cursor: "pointer", font: "inherit", textDecoration: "none",
};
// Sample `.zoom` (editor.css 102): 28 px high, 4 px of padding, .8rem at weight 490; its width is the text (42.9 px for "100 %").
const value: React.CSSProperties = { ...button, inlineSize: "auto", blockSize: "auto", minBlockSize: 28, padding: 4, font: "490 .8rem / 1.28 var(--ff-ui)" };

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
    <span role="group" aria-label={t.textSizeGroup} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
      <button type="button" style={button} title={t.textSmaller} aria-label={t.textSmaller} disabled={!canStep(zoom, -1)} onClick={() => step(-1)}>
        <Icon name="Minus" size={14} />
      </button>
      <button type="button" style={value} title={t.textSizeReset} aria-label={`${t.textSizeReset} (${zoomPercent(zoom)} %)`} onClick={() => set(DEFAULT_ZOOM)}>{zoomPercent(zoom)} %</button>
      <button type="button" style={button} title={t.textLarger} aria-label={t.textLarger} disabled={!canStep(zoom, 1)} onClick={() => step(1)}>
        <Icon name="Plus" size={14} />
      </button>
    </span>
  );
}
