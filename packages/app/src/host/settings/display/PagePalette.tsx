"use client";
import { useEffect } from "react";

const palettes = [
  ["original", "Ductura", "#e3c285", "#76551e"],
  ["silver", "Srebro", "#d4d7dc", "#454c59"],
  ["blue", "Safir", "#99c6ff", "#164780"],
  ["green", "Žad", "#82dbc0", "#00533f"],
  ["purple", "Ametist", "#c5afff", "#57318c"],
  ["rose", "Ruža", "#ffaec8", "#802147"],
  ["copper", "Bakar", "#ffb590", "#783110"],
  ["sky", "Led", "#88d9ee", "#004e61"],
] as const;
export type Palette = { id: string; tint: number };
export const defaultPalette: Palette = { id: "original", tint: 0 };

export function parsePalette(raw: unknown): Palette {
  if (!raw || typeof raw !== "object") return defaultPalette;
  const { id, tint } = raw as Partial<Palette>;
  if (!id || !palettes.some(row => row[0] === id)) return defaultPalette;
  return { id, tint: typeof tint === "number" && Number.isInteger(tint) && tint >= 0 && tint <= 100 ? tint : 0 };
}

function selected(value: Palette) {
  return palettes.find(row => row[0] === value.id) ?? palettes[0];
}

export function usePalette(value: Palette, light: boolean) {
  const color = selected(value)[light ? 3 : 2];
  const { id, tint } = value;
  useEffect(() => {
    if (id === "original" && !tint) return;
    const root = document.documentElement;
    root.dataset.pagePalette = id;
    root.style.setProperty("--page-accent", color);
    root.style.setProperty("--page-tint", (tint * 0.12).toFixed(2) + "%");
    if (tint) root.dataset.pageTint = "true";
    return () => {
      delete root.dataset.pagePalette;
      delete root.dataset.pageTint;
      root.style.removeProperty("--page-accent");
      root.style.removeProperty("--page-tint");
    };
  }, [id, tint, color]);
}

export function PagePalette({ value, light, change }: {
  value: Palette; light: boolean; change: (next: Palette) => void;
}) {
  const index = light ? 3 : 2;
  const active = selected(value);
  return <fieldset className="pagePalette">
    <legend>Boje i akcenti</legend>
    <div className="tones" role="group" aria-label="Paleta boja">
      {palettes.map(row => <button key={row[0]} type="button" aria-pressed={row === active}
        onClick={() => change({ ...value, id: row[0] })}>
        <span aria-hidden="true" style={{ backgroundColor: row[index], color: light ? "#fff" : "#161719" }}>
          {row === active ? "✓" : ""}
        </span>{row[1]}
      </button>)}
    </div>
    <div className="toneSample" aria-label="Primjer izgleda" style={{ borderColor: active[index] }}>
      <div><small>Aktivna paleta</small><strong style={{ color: active[index] }}>{active[1]}</strong></div>
      <span style={{ backgroundColor: active[index], color: light ? "#fff" : "#161719" }}>Aa</span>
    </div>
    <label>Nijansa površina<input type="range" min="0" max="100" value={value.tint}
      aria-valuetext={value.tint + " %"} onChange={e => change({ ...value, tint: e.target.valueAsNumber })} /></label>
    <small className="contrastNote">Pojačani kontrast ima prednost pred paletom.</small>
    <button className="restorePalette" type="button" onClick={() => change(defaultPalette)}>Vrati izvorne boje</button>
  </fieldset>;
}
