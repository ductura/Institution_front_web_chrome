"use client";

import {PreviewRange} from "./PreviewRange";
import { LiveSelect } from "./LiveSelect";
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

let warmed=false;
export function warmFonts(){
  if(warmed || !document.fonts?.load)return;
  warmed=true;
  for(const [,body] of fonts.slice(1,6))void document.fonts.load("400 14px "+body,"Aa Žž").catch(()=>{warmed=false;});
}

export type PageType = { spacing?:number; face: string; size: number; weight: number };
export const originalType: PageType = { face: "", size: 100, weight: 400 };

export function parseType(value: unknown): PageType {
  if (!value || typeof value !== "object") return originalType;
  const { face, size, weight, spacing } = value as Partial<PageType>;
  return {
    ...(spacing===3||spacing===6 ? {spacing} : {}),
    face: face && fonts.some(([name]) => face === name) ? face : "",
    size: typeof size === "number" && Number.isInteger(size) && size >= 90 && size <= 130 ? size : 100,
    weight: typeof weight === "number" && Number.isInteger(weight) && weight >= 350 && weight <= 600 ? weight : 400,
  };
}

export function usePageType({ face, size, weight, spacing }: PageType) {
  useEffect(() => {
    const root = document.documentElement;
    if(spacing)root.dataset.typeSpacing=String(spacing);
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
      delete root.dataset.typeSpacing;
      delete root.dataset.pageFace;
      if (root.dataset.profileFace) root.dataset.face = root.dataset.profileFace;
      delete root.dataset.pageWeight;
      delete root.dataset.pageSize;
      for (const key of ["body", "head", "weight", "size"]) root.style.removeProperty("--page-type-" + key);
    };
  }, [face, size, weight, spacing]);
}

export function PageTypePicker({ value, change, previewType, preview=()=>{} }: { previewType:(type:PageType)=>void;preview?:(id?:string)=>void; value: PageType; change: (next: PageType) => void }) {
  return <fieldset className="pageType">
    <legend>Tipografija</legend>
    <div className="fontSamples" role="group" aria-label="Uzorci fontova">
      {fonts.slice(0, 6).map(([name, body, head]) =>
        <button type="button" key={name} onPointerEnter={e=>{if(e.pointerType==="mouse")preview(name);}} onPointerLeave={()=>preview()} aria-pressed={value.face === name} onClick={() => change({ ...value, face: name })}>
          <span style={{ fontFamily: head ?? body }} aria-hidden="true">Aa Žž</span>{name}
        </button>)}
    </div>
    <LiveSelect title="Font" value={value.face} preview={preview} choose={face=>change({...value,face})}
      options={[["","Prema profilu"],...fonts.map(([name])=>[name,name] as const)]} />
    <label>Veličina teksta
      <PreviewRange min={90} max={130} value={value.size} unit=" %" preview={size=>previewType({...value,size})} commit={size=>change({...value,size})}/>
    </label>
    <label>Debljina teksta
      <PreviewRange min={350} max={600} step={5} value={value.weight} preview={weight=>previewType({...value,weight})} commit={weight=>change({...value,weight})}/>
    </label>
    <small>Razmak slova</small>
    <div className="extraRow" role="group" aria-label="Razmak slova">{["Zadano","Šire","Najšire"].map((name,i)=>
      <button key={name} type="button" aria-pressed={(value.spacing??0)===i*3} onClick={()=>change({...value,spacing:i*3})}>{name}</button>)}</div>
    <button type="button" onClick={() => change(originalType)}>Vrati tipografiju</button>
  </fieldset>;
}
