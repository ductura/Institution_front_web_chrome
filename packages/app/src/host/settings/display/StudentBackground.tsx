"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { originalType, PageTypePicker, parseType, usePageType, type PageType } from "./PageType";
import { defaultPalette, PagePalette, parsePalette, usePalette, type Palette } from "./PagePalette";
import { usePageZoom } from "./PageZoom";
import { MotionPicker, useMotion } from "./MotionPicker";
import { parseMotion, type Motion } from "./motion-catalogue";
import { SavedLooks } from "./SavedLooks";
import { NoticeSettings, readGlass, useWindowGlass, WindowGlass, type Glass } from "./WindowGlass";
import { LiveSelect } from "./LiveSelect";
import { LayoutSettings, useDeskOwner } from "./DeskSettings";
import { IconSelection } from "./IconSelection";
import { AppearanceSections } from "./AppearanceSections";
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

type Variant = Glass & { motion: Motion; palette: Palette; name: string; background: Choice; type: PageType };
type Collection = { items: Variant[]; selected: number };
function fresh(light: boolean): Collection {
  return { items: [{ motion: {}, palette: defaultPalette, name: "A", background: light ? white : initial, type: originalType }], selected: 0 };
}
function read(key: string, light: boolean, snapshot?: string | null): Collection {
  const fallback = fresh(light);
  try {
    const raw = snapshot === undefined ? localStorage.getItem(key) : snapshot;
    if (!raw) return fallback;
    const saved = JSON.parse(raw);
    // Migrate both the original background and the A/B comparison without writing on load.
    if (saved?.id) return { items: [{ motion: {}, palette: defaultPalette, name: "A", background: parseBackground(raw), type: originalType }], selected: 0 };
    const source: unknown[] = Array.isArray(saved?.items) ? saved.items : [saved?.a, saved?.b];
    const items: Variant[] = [];
    for (const entry of source.slice(0, 10)) {
      const row = entry as Partial<Variant> | null;
      if (!row?.background) continue;
      const name = typeof row.name === "string" ? row.name.trim().slice(0, 28) : "";
      items.push({ ...readGlass(row), motion: parseMotion(row.motion), palette: parsePalette(row.palette), name: name || String.fromCharCode(65 + items.length),
        background: parseBackground(JSON.stringify(row.background)), type: parseType(row.type) });
    }
    const selected = saved.selected === "b" ? 1 : saved.selected;
    return items.length ? { items, selected: Number.isInteger(selected) && items[selected] ? selected : 0 } : fallback;
  } catch { return fallback; }
}

// The editor owns its layout. Only carry the active window material into it.
export function EditorGlass({ owner }: { owner: string }) {
  useDeskOwner("ductura.student.background.v1." + owner,null);
  const light = useSyncExternalStore(observeTheme, () => document.documentElement.dataset.theme === "light", () => false);
  const key = "ductura.student.background.v1." + owner + (light ? ".light" : "");
  const raw = useSyncExternalStore(subscribeGlass, () => {
    try { return localStorage.getItem(key); } catch { return null; }
  }, () => null);
  const pair = read(key, light, raw);
  useWindowGlass(pair.items[pair.selected]!, light);
  return null;
}
function subscribeGlass(refresh: () => void) {
  window.addEventListener("storage", refresh);
  return () => window.removeEventListener("storage", refresh);
}

export function StudentBackground({ owner, route = "" }: { owner: string; route?: string }) {
  const light = useSyncExternalStore(observeTheme, () => document.documentElement.dataset.theme === "light", () => false);
  const storage = "ductura.student.background.v1." + owner;
  return <PageAppearance key={storage} route={route} storage={storage} light={light} />;
}

function PageAppearance({ storage, light, route }: { route: string; storage: string; light: boolean }) {
  const slot = useContext(BackgroundSlot);
  useDeskOwner(storage,slot);
  const zoom = usePageZoom(storage, slot);
  const [dark, setDark] = useState(() => read(storage, false));
  const [pale, setPale] = useState(() => read(storage + ".light", true));
  const pair = light ? pale : dark;
  const current = pair.items[pair.selected]!;
  const [trial,stage]=useState<Partial<Variant>>({});
  const { background: choice, type } = {...current,...trial};
  useEffect(()=>stage({}),[light,pair.selected,slot]);
  const testBackground=(id?:string)=>stage(id ? {background:{...current.background,id}} : {});
  useWindowGlass({...current,...trial}, light);
  useMotion(current.motion, route);
  usePageType(type);
  usePalette(trial.palette ?? current.palette, light);
  const [temporary, warn] = useState(false);
  const [id, , gradient, depth, texture] = presets.find(([name]) => name === choice.id) ?? presets[0];
  const tune = choice.settings[id] ?? { depth, texture };

  function save(next: Collection) {
    (light ? setPale : setDark)(next);
    try {
      localStorage.setItem(storage + (light ? ".light" : ""), JSON.stringify(next));
      warn(false);
    } catch { warn(true); }
  }
  function patch(changes: Partial<Variant>) {
    stage({});
    save({ ...pair, items: pair.items.map((row, i) => i === pair.selected ? { ...row, ...changes } : row) });
  }
  const update = (background: Choice) => patch({ background });
  const saved = <SavedLooks key={String(light)} names={pair.items.map(row => row.name)} active={pair.selected}
    choose={selected => save({ ...pair, selected })} rename={name => patch({ name })}
    copy={name => {
      if (pair.items.length < 10) save({ items: [...pair.items, { ...current, name }], selected: pair.items.length });
    }}
    remove={() => {
      if (pair.items.length > 1) save({ items: pair.items.filter((_, i) => i !== pair.selected), selected: Math.max(0, pair.selected - 1) });
    }} />;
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
    const grain = tune.texture / 1100;
    const noise = !grain ? "" : [
      `radial-gradient(circle at 1px 1px, rgb(145 145 145 / ${grain}) .55px, transparent .95px) 0 0/3px 4px`,
      `radial-gradient(circle at 2px 2px, rgb(120 120 120 / ${grain}) .6px, transparent 1px) 0 0/5px 3px`,
    ].join(",") + ",";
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
    <LiveSelect title="Podloga" value={current.background.id} preview={testBackground}
      options={presets.map(([value,name],i)=>[value,light ? paleNames[i]! : name] as const)}
      choose={id=>update({...current.background,id})} />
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
  const typography = <PageTypePicker value={current.type} preview={face=>stage(face===undefined ? {} : {type:{...current.type,face}})} change={next => patch({ type: next })} />;
  return slot ? createPortal(<>{saved}
    <AppearanceSections storage={storage} sections={[
      ["Raspored", "Moji zadaci", "M3 4h18v16H3zM3 10h18M12 10v10", <LayoutSettings />],
      ["Ikone", "173 × 27", "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z", <IconSelection />],
      ["Pozadina", (light ? paleNames[presets.findIndex(row => row[0] === id)] : presets.find(row => row[0] === id)?.[1]) ?? "", "M4 4h16v16H4zM4 17l5-6 4 4 3-3 4 5M15 8h.1", background],
      ["Tipografija", type.face || "Zadano", "M4 19 10 5l6 14M6 14h8m3-4h5m-2.5 0v9", typography],
      ["Boje i akcenti", "", "M12 3a9 9 0 1 0 0 18c4 0-1-6 4-6h2c6 0 3-12-6-12ZM7 11h.2M10 7h.2M15 8h.2", <PagePalette key={String(light) + pair.selected} value={current.palette} preview={id=>stage(id ? {palette:{...current.palette,id}} : {})} light={light} change={palette => patch({ palette })} />],
      ["Stakleni prozori", current.solid ? "Isključeno" : (current.transparency ?? (light ? 12 : 18)) + "%", "M4 4h12v12H4zM9 19v1h11V9h-1M7 11l4-4", <WindowGlass key={String(light) + pair.selected} value={current} light={light} change={patch} />],
      ["Uvećanje prikaza", zoom.level + "%", "M16 16l5 5M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M7 10h6m-3-3v6", zoom.control],
      ["Obavijesti", current.notice ?? "Usklađene", "M6 9a6 6 0 0 1 12 0v5l2 3H4l2-3zM10 20h4", <NoticeSettings value={current} change={patch} preview={notice=>stage(notice ? {notice} : {})} />],
    ]} motion={<MotionPicker key={String(light) + pair.selected} value={current.motion} change={motion => patch({ motion })} />} />
  </>, slot) :
    <QuickAppearance background={background} type={typography} saved={saved} />;
}
