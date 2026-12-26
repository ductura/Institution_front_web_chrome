"use client";

import { useState } from "react";
import { markerInk } from "@/editor";
import { Button } from "@ductura/ui";

import { addonsMessages as t } from "./messages.hr";
import { CUSTOM_MARKER_START, MARKER_PALETTE, safeMarker, type MarkerColor } from "./marker-palette";

// Shared by the toolbar and the selection bubble for this page only.
let lastPicked: string | null = null;

type Props = {
  current?: string | null;
  onPick: (value: string) => void;
  onRemove: () => void;
  palette?: readonly MarkerColor[];
};

/**
 * The colour grid of the Marker menu: 51 colours, "Druga boja…" (any colour, ED-107, prototype pages.js `pgPick`),
 * "Ukloni marker" and the note that the marker is the student's own. The caller applies the mark.
 */
export function MarkerPalette({ current = null, onPick, onRemove, palette = MARKER_PALETTE }: Props) {
  const [last, setLast] = useState(() => lastPicked);
  const pick = (raw: string) => {
    const value = safeMarker(raw);
    if (!value) return;
    lastPicked = value;
    setLast(value);
    onPick(value);
  };
  const custom = current && !palette.some((color) => color.value === current) ? safeMarker(current) : null;
  return (
    <div role="group" aria-label={t.markerTitle}>
      {last && <Button tone="quiet" onClick={() => pick(last)}>
        <span aria-hidden="true" style={{ background: last, color: markerInk(last), padding: "2px 5px", borderRadius: 3 }}>Aa</span>
        {t.markerLast}
      </Button>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(28px, 1fr))", gap: 4 }}>
        {palette.map((color) => (
          <button key={color.id} type="button" title={color.name} aria-label={t.markerColor(color.name)}
            aria-pressed={current === color.value} onClick={() => pick(color.value)}
            style={{ background: color.value, color: markerInk(color.value), width: 28, height: 28, padding: 0,
              border: "1px solid var(--rule)", borderRadius: 4 }}>
            {current === color.value && <span aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
      <label>
        {t.markerOther} <small>{t.markerOtherHint}</small>
        <input type="color" value={custom ?? CUSTOM_MARKER_START}
          onChange={(event) => pick(event.currentTarget.value)} />
      </label>
      <Button tone="quiet" onClick={onRemove}>{t.markerRemove}</Button>
      <p>{t.markerNote}</p>
    </div>
  );
}
