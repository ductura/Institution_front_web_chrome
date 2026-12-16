"use client";

// "Aa" (REP-5): the three prototype palettes, the frame, the sheet and the size of the text.
// Each choice is a button that says whether it is chosen (aria-pressed).
import type { SheetTheme } from "@/lib/ui/sheet-theme";

import { PALETTES, ZOOMS, type Frame, type Palette, type Zoom } from "./display";
import { displayMessages as d } from "./display.messages.hr";
import { DisplayDialog } from "./DisplayDialog";
import styles from "./Display.module.css";

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return <button type="button" className={styles.choice} aria-pressed={on} onClick={onClick}>{children}</button>;
}

export function LookDialog({ tint, onTint, palette, onPalette, frame, onFrame, sheet, onSheet, zoom, onZoom, onClose }: {
  tint: boolean; onTint: (on: boolean) => void;
  palette: Palette; onPalette: (palette: Palette) => void;
  frame: Frame; onFrame: (frame: Frame) => void; sheet: SheetTheme; onSheet: (sheet: SheetTheme) => void;
  zoom: Zoom; onZoom: (zoom: Zoom) => void; onClose: () => void;
}) {
  return (
    <DisplayDialog id="rp-look" title={d.lookTitle} onClose={onClose}>
      <div role="group" aria-labelledby="rp-look-palette">
        <h3 id="rp-look-palette" className={styles.groupTitle}>{d.lookPalette}</h3>
        <div className={styles.paletteMenu}>
          {PALETTES.map((p) => <Choice key={p} on={palette === p} onClick={() => onPalette(p)}>{d.palette[p]}</Choice>)}
        </div>
      </div>
      <div role="group" aria-labelledby="rp-look-frame">
        <h3 id="rp-look-frame" className={styles.groupTitle}>{d.lookFrame}</h3>
        <div className={styles.menu}>
          <Choice on={frame === "dark"} onClick={() => onFrame("dark")}>{d.lookFrameDark}</Choice>
          <Choice on={frame === "light"} onClick={() => onFrame("light")}>{d.lookFrameLight}</Choice>
        </div>
      </div>
      <div role="group" aria-labelledby="rp-look-sheet">
        <h3 id="rp-look-sheet" className={styles.groupTitle}>{d.lookSheet}</h3>
        <div className={styles.menu}>
          <Choice on={sheet === "light"} onClick={() => onSheet("light")}>{d.lookSheetLight}</Choice>
          <Choice on={sheet === "dark"} onClick={() => onSheet("dark")}>{d.lookSheetDark}</Choice>
        </div>
      </div>
      <div role="group" aria-labelledby="rp-look-size">
        <h3 id="rp-look-size" className={styles.groupTitle}>{d.lookSize}</h3>
        <div className={styles.menu}>
          {ZOOMS.map((z) => <Choice key={z} on={zoom === z} onClick={() => onZoom(z)}>{d.lookPercent(z)}</Choice>)}
        </div>
      </div>
      <p className={styles.note}>{d.lookNote}</p>
      <Choice on={tint} onClick={() => onTint(!tint)}>{d.tint}</Choice>
    </DisplayDialog>
  );
}
