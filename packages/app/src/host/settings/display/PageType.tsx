"use client";

import { useEffect } from "react";

const fonts = [
  ["Ductura", '"Ductura UI", sans-serif', '"Ductura Literata", serif'],
  ["Geist", '"Geist", sans-serif'],
  ["Manrope", '"Manrope", sans-serif'],
  ["DM Sans", '"DM Sans", sans-serif'],
  ["IBM Plex Sans", '"IBM Plex Sans", sans-serif'],
  ["Source Serif 4", '"Source Serif 4", serif'],
  ["Instrument Sans", '"Ductura UI", sans-serif'],
  ["Literata", '"Ductura Literata", serif'],
  ["Newsreader", '"Ductura UI", sans-serif', '"Ductura Display", serif'],
  ["Sustav", "system-ui, sans-serif"],
] as const;

export type PageType = { face: string; size: number; weight: number };
export const originalType: PageType = { face: "", size: 100, weight: 400 };

export function parseType(value: unknown): PageType {
  if (!value || typeof value !== "object") return originalType;
  const { face, size, weight } = value as Partial<PageType>;
  return {
    face: face && fonts.some(([name]) => face === name) ? face : "",
    size: typeof size === "number" && Number.isInteger(size) && size >= 90 && size <= 130 ? size : 100,
    weight: typeof weight === "number" && Number.isInteger(weight) && weight >= 350 && weight <= 600 ? weight : 400,
  };
}

export function usePageType({ face, size, weight }: PageType) {
  useEffect(() => {
    const root = document.documentElement;
    const font = fonts.find(([name]) => name === face);
    if (font) {
      root.dataset.pageFace = face;
      root.dataset.face = face;
      root.style.setProperty("--page-type-body", font[1]);
      root.style.setProperty("--page-type-head", font[2] ?? font[1]);
    }
    if (weight !== 400) {
      root.dataset.pageWeight = "true";
      root.style.setProperty("--page-type-weight", String(weight));
    }
    if (size !== 100) {
      root.dataset.pageSize = "true";
      root.style.setProperty("--page-type-size", String(size / 100));
    }
    return () => {
      delete root.dataset.pageFace;
      if (root.dataset.profileFace) root.dataset.face = root.dataset.profileFace;
      delete root.dataset.pageWeight;
      delete root.dataset.pageSize;
      for (const key of ["body", "head", "weight", "size"]) root.style.removeProperty("--page-type-" + key);
    };
  }, [face, size, weight]);
}

export function PageTypePicker({ value, change }: { value: PageType; change: (next: PageType) => void }) {
  return <fieldset className="pageType">
    <legend>Tipografija</legend>
    <div className="fontSamples" role="group" aria-label="Uzorci fontova">
      {fonts.slice(0, 6).map(([name, body, head]) =>
        <button type="button" key={name} aria-pressed={value.face === name} onClick={() => change({ ...value, face: name })}>
          <span style={{ fontFamily: head ?? body }} aria-hidden="true">Aa Žž</span>{name}
        </button>)}
    </div>
    <label>Font
      <select value={value.face} onChange={event => change({ ...value, face: event.target.value })}>
        <option value="">Prema profilu</option>
        {fonts.map(([name]) => <option key={name}>{name}</option>)}
      </select>
    </label>
    <label>Veličina teksta
      <input type="range" min="90" max="130" value={value.size} aria-valuetext={value.size + " %"}
        onChange={event => change({ ...value, size: event.target.valueAsNumber })} />
    </label>
    <label>Debljina teksta
      <input type="range" min="350" max="600" step="5" value={value.weight}
        onChange={event => change({ ...value, weight: event.target.valueAsNumber })} />
    </label>
    <button type="button" onClick={() => change(originalType)}>Vrati tipografiju</button>
  </fieldset>;
}
