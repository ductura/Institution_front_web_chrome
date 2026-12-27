"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";

// The panel lives outside the signed-in subtree. Only a mounted student page fills this slot.
export const BackgroundSlot = createContext<HTMLElement | null>(null);
type Tune = { depth: number; texture: number };
type Choice = { id: string; color: string; settings: Record<string, Tune> };
const presets = [
  ["black", "Crna", "linear-gradient(125deg,#393a40,transparent 86%)", 0, 0],
  ["graphite", "Grafit", "linear-gradient(125deg,#222326,#111214 49%,#090a0b)", 50, 36],
  ["night", "Ponoć", "radial-gradient(ellipse at 90% 0%,#1e2b40,#05070a 82%)", 50, 0],
  ["amber", "Jantar", "radial-gradient(ellipse at 12% 0%,#302419,#0e0c0a 78%)", 50, 0],
  ["pine", "Bor", "radial-gradient(ellipse at 70% 8%,#132e2a,#060d0c 76%)", 50, 0],
  ["silk", "Svila", "linear-gradient(116deg,#0a090e 6%,#211d28 29%,#100e15 47%,#191821 64%,#09090d 91%)", 50, 0],
  ["coal", "Crni grafit", "radial-gradient(ellipse at 15% 0%,#101112,#050506 56%,#000 98%)", 50, 17],
  ["onyx", "Crna svila", "linear-gradient(118deg,#010102 3%,#0f0d12 26%,#040305 43%,#0a090c 59%,#000 83%)", 50, 11],
  ["obsidian", "Obsidijan", "radial-gradient(ellipse at 97% 12%,#0b1117,#000 74%)", 50, 17],
  ["satin", "Crni saten", "linear-gradient(138deg,#100e0b,#010101 38%,#0a0908 59%,#000 82%)", 50, 11],
  ["custom", "Vlastita boja", "linear-gradient(125deg,#303030,transparent 86%)", 0, 0],
] as const;
const initial: Choice = { id: "black", color: "#141310", settings: {} };
const percent = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 100;

export function parseBackground(raw: string | null): Choice {
  try {
    const value = JSON.parse(raw ?? "null");
    if (!presets.some(([id]) => id === value?.id)) return initial;
    const settings: Record<string, Tune> = {};
    for (const [id] of presets) {
      const tune = value.settings?.[id];
      if (percent(tune?.depth) && percent(tune?.texture)) settings[id] = { depth: tune.depth, texture: tune.texture };
    }
    const color = typeof value.color === "string" && /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : initial.color;
    return { id: value.id, color, settings };
  } catch {
    return initial;
  }
}

// Keep custom colours dark enough for the page's secondary ink, preserving their hue.
export function darkColor(hex: string): string {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const scale = 40 / Math.max(40, ...rgb);
  return "#" + rgb.map(c => Math.round(c * scale).toString(16).padStart(2, "0")).join("");
}

function read(key: string) {
  try { return parseBackground(localStorage.getItem(key)); } catch { return initial; }
}

export function StudentBackground({ owner }: { owner: string }) {
  const slot = useContext(BackgroundSlot);
  const key = "ductura.student.background.v1." + owner;
  const [choice, set] = useState(() => read(key));
  const [temporary, warn] = useState(false);
  const [id, , gradient, depth, texture] = presets.find(([name]) => name === choice.id) ?? presets[0];
  const tune = choice.settings[id] ?? { depth, texture };

  function update(next: Choice) {
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      warn(false);
    } catch { warn(true); }
  }
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === key || e.key === null) set(read(key));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);
  useEffect(() => {
    const reset = () => update(initial);
    slot?.addEventListener("reset", reset);
    return () => slot?.removeEventListener("reset", reset);
  }, [slot, key]);

  useEffect(() => {
    const root = document.documentElement;
    const base = id === "custom" ? darkColor(choice.color) : "#000000";
    const strength = id === "black" || id === "custom" ? tune.depth / 100 : Math.min(tune.depth / 50, 1);
    const veil = base + Math.round(255 * (1 - strength)).toString(16).padStart(2, "0");
    const noise = tune.texture === 0 ? "" : `url("data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><filter id="n"><feTurbulence baseFrequency=".85" type="fractalNoise" numOctaves="3"/></filter><rect width="100%" height="100%" opacity="${tune.texture / 1100}" filter="url(#n)"/></svg>`
    )}"),`;
    root.style.setProperty("--student-background", `${noise}linear-gradient(${veil},${veil}),${gradient},${base}`);
    root.style.setProperty("--student-light", String(id === "black" || id === "custom" ? 1 : 1 + Math.max(0, tune.depth - 50) / 100));
    return () => {
      root.style.removeProperty("--student-background");
      root.style.removeProperty("--student-light");
    };
  }, [choice.color, id, gradient, tune.depth, tune.texture]);

  if (!slot) return null;
  const slider = (field: keyof Tune, label: string) => (
    <label>{label}
      <input type="range" min="0" max="100" value={tune[field]} aria-valuetext={tune[field] + " %"}
        onChange={e => update({ ...choice, settings: { ...choice.settings, [id]: { ...tune, [field]: e.target.valueAsNumber } } })} />
    </label>
  );
  return createPortal(<fieldset className="studentBackground">
    <legend>Pozadina</legend>
    <label>Podloga
      <select value={id} onChange={e => update({ ...choice, id: e.target.value })}>
        {presets.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>
    {id === "custom" && <>
      <label>Boja<input type="color" value={choice.color} onChange={e => update({ ...choice, color: e.target.value })} /></label>
      <small>Svijetle boje zatamnjuju se radi čitljivosti.</small>
    </>}
    {slider("depth", "Prijelaz")}
    {slider("texture", "Tekstura")}
    <div>
      <button type="button" onClick={() => update({ ...choice, id: "black", settings: { ...choice.settings, black: { depth: 0, texture: 0 } } })}>Čista crna</button>
      <button type="button" onClick={() => update({ ...choice, color: id === "custom" ? initial.color : choice.color, settings: { ...choice.settings, [id]: { depth, texture } } })}>Vrati podlogu</button>
    </div>
    {temporary && <span role="status">Promjena vrijedi samo dok je stranica otvorena.</span>}
  </fieldset>, slot);
}
