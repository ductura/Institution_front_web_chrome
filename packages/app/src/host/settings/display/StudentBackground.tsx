"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { originalType, PageTypePicker, parseType, usePageType, type PageType } from "./PageType";
import { QuickAppearance } from "./QuickAppearance";

// The panel lives outside the signed-in subtree. Only a regular signed-in page fills this slot.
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
  ["coal", "Crni grafit", "radial-gradient(ellipse at 15% 0%,#101112,#050506 56%,#000000 98%)", 50, 17],
  ["onyx", "Crna svila", "linear-gradient(118deg,#010102 3%,#0f0d12 26%,#040305 43%,#0a090c 59%,#000000 83%)", 50, 11],
  ["obsidian", "Obsidijan", "radial-gradient(ellipse at 97% 12%,#0b1117,#000000 74%)", 50, 17],
  ["satin", "Crni saten", "linear-gradient(138deg,#100e0b,#010101 38%,#0a0908 59%,#000000 82%)", 50, 11],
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

const paleNames = ["Bijela", "Srebro", "Jutro", "Pijesak", "Kadulja", "Svila", "Biser", "Lila", "Led", "Saten", "Vlastita boja"];
const white: Choice = { ...initial, color: "#f4f1ed" };

function paleColor(hex: string) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const scale = 35 / Math.max(35, ...rgb.map(c => 255 - c));
  return "#" + rgb.map(c => Math.round(255 - (255 - c) * scale).toString(16)).join("");
}

// Lift the palette towards white while retaining the warm/cool direction of its highlights.
function paleStop(hex: string) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const peak = Math.max(...rgb);
  return "#" + rgb.map(c => Math.round(255 - Math.min(42, peak * 0.6 + peak - c)).toString(16)).join("");
}

function observeTheme(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

type Variant = { background: Choice; type: PageType };
type Pair = { a: Variant; b: Variant; selected: "a" | "b" };
function fresh(light: boolean): Pair {
  const background = light ? white : initial;
  return { a: { background, type: originalType }, b: { background: { ...background, id: "graphite" },
    type: { ...originalType, face: "Geist" } }, selected: "a" };
}
function read(key: string, light: boolean): Pair {
  const pair = fresh(light);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return pair;
    const saved = JSON.parse(raw);
    if (saved?.id) pair.a.background = parseBackground(raw); // Original dark student preference.
    for (const slot of ["a", "b"] as const) {
      if (!saved?.[slot]?.background) continue;
      pair[slot] = { background: parseBackground(JSON.stringify(saved[slot].background)), type: parseType(saved[slot].type) };
    }
    if (saved?.selected === "b") pair.selected = "b";
  } catch { /* Blocked or corrupt storage. */ }
  return pair;
}

export function StudentBackground({ owner }: { owner: string }) {
  const light = useSyncExternalStore(observeTheme, () => document.documentElement.dataset.theme === "light", () => false);
  const storage = "ductura.student.background.v1." + owner;
  return <PageAppearance key={storage} storage={storage} light={light} />;
}

function PageAppearance({ storage, light }: { storage: string; light: boolean }) {
  const slot = useContext(BackgroundSlot);
  const [dark, setDark] = useState(() => read(storage, false));
  const [pale, setPale] = useState(() => read(storage + ".light", true));
  const pair = light ? pale : dark;
  const { background: choice, type } = pair[pair.selected];
  usePageType(type);
  const [temporary, warn] = useState(false);
  const [id, , gradient, depth, texture] = presets.find(([name]) => name === choice.id) ?? presets[0];
  const tune = choice.settings[id] ?? { depth, texture };

  function save(next: Pair) {
    (light ? setPale : setDark)(next);
    try {
      localStorage.setItem(storage + (light ? ".light" : ""), JSON.stringify(next));
      warn(false);
    } catch { warn(true); }
  }
  function update(background: Choice) {
    save({ ...pair, [pair.selected]: { background, type } });
  }
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === storage || e.key === null) setDark(read(storage, false));
      if (e.key === storage + ".light" || e.key === null) setPale(read(storage + ".light", true));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storage]);
  useEffect(() => {
    const reset = () => {
      setDark(fresh(false));
      setPale(fresh(true));
      try {
        localStorage.removeItem(storage);
        localStorage.removeItem(storage + ".light");
        warn(false);
      } catch { warn(true); }
    };
    slot?.addEventListener("reset", reset);
    return () => slot?.removeEventListener("reset", reset);
  }, [slot, storage]);

  useEffect(() => {
    const root = document.documentElement;
    const base = id === "custom" ? (light ? paleColor : darkColor)(choice.color) : light ? "#ffffff" : "#000000";
    const wash = light ? gradient.replace(/#[0-9a-f]{6}/g, paleStop) : gradient;
    root.dataset.pageAppearance = "true";
    const strength = id === "black" || id === "custom" ? tune.depth / 100 : Math.min(tune.depth / 50, 1);
    const veil = base + Math.round(255 * (1 - strength)).toString(16).padStart(2, "0");
    const noise = tune.texture === 0 ? "" : `url("data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><filter id="n"><feTurbulence baseFrequency=".85" type="fractalNoise" numOctaves="3"/></filter><rect width="100%" height="100%" opacity="${tune.texture / 1100}" filter="url(#n)"/></svg>`
    )}"),`;
    root.style.setProperty("--student-background", `${noise}linear-gradient(${veil},${veil}),${wash},${base}`);
    root.style.setProperty("--student-light", String(id === "black" || id === "custom" ? 1 : 1 + Math.max(0, tune.depth - 50) * (light ? -0.0015 : 0.01)));
    return () => {
      delete root.dataset.pageAppearance;
      root.style.removeProperty("--student-background");
      root.style.removeProperty("--student-light");
    };
  }, [choice.color, light, id, gradient, tune.depth, tune.texture]);


  const slider = (field: keyof Tune, label: string) => (
    <label>{label}
      <input type="range" min="0" max="100" value={tune[field]} aria-valuetext={tune[field] + " %"}
        onChange={e => update({ ...choice, settings: { ...choice.settings, [id]: { ...tune, [field]: e.target.valueAsNumber } } })} />
    </label>
  );
  const background = <>
    <small className="contrastNote">Pojačani kontrast ima prednost pred pozadinom.</small>
    <fieldset className="studentBackground">
    <legend>Pozadina</legend>
    <label>Podloga
      <select value={id} onChange={e => update({ ...choice, id: e.target.value })}>
        {presets.map(([value, name], i) => <option key={value} value={value}>{light ? paleNames[i] : name}</option>)}
      </select>
    </label>
    {id === "custom" && <>
      <label>Boja<input type="color" value={choice.color} onChange={e => update({ ...choice, color: e.target.value })} /></label>
      <small>Boja se prilagođava temi radi čitljivosti.</small>
    </>}
    {slider("depth", "Prijelaz")}
    {slider("texture", "Tekstura")}
    <div>
      <button type="button" onClick={() => update({ ...choice, id: "black", settings: { ...choice.settings, black: { depth: 0, texture: 0 } } })}>{light ? "Čista bijela" : "Čista crna"}</button>
      <button type="button" onClick={() => update({ ...choice, color: id === "custom" ? (light ? white : initial).color : choice.color, settings: { ...choice.settings, [id]: { depth, texture } } })}>Vrati podlogu</button>
    </div>
    {temporary && <span role="status">Promjena vrijedi samo dok je stranica otvorena.</span>}
  </fieldset></>;
  const typography = <PageTypePicker value={type} change={next => save({ ...pair, [pair.selected]: { background: choice, type: next } })} />;
  return slot ? createPortal(<>{background}{typography}</>, slot) :
    <QuickAppearance background={background} type={typography} selected={pair.selected === "a" ? 0 : 1}
      choose={index => save({ ...pair, selected: index ? "b" : "a" })} />;
}
