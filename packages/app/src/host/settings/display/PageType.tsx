"use client";

import {PreviewRange} from "./PreviewRange";
import { LiveSelect } from "./LiveSelect";
import { useEffect, useState } from "react";
import "./appearance-settings-type.css";

const fonts = [
  ["Ductura", '"Ductura UI", sans-serif', '"Ductura Literata", serif'],
  ["Geist", '"Geist", sans-serif'],
  ["Manrope", '"Manrope", sans-serif'],
  ["DM Sans", '"DM Sans", sans-serif'],
  ["IBM Plex Sans", '"IBM Plex Sans", sans-serif'],
  ["Source Serif 4", '"Source Serif 4", serif'],
  ["Inter", '"Inter Variable", sans-serif'],
  ["Outfit", '"Outfit Variable", sans-serif'],
  ["Sora", '"Sora Variable", sans-serif'],
  ["Montserrat", '"Montserrat Variable", sans-serif'],
  ["Space Grotesk", '"Space Grotesk Variable", sans-serif'],
  ["Work Sans", '"Work Sans Variable", sans-serif'],
  ["Bitter", '"Bitter Variable", serif'],
  ["Lora", '"Lora Variable", serif'],
  ["Fraunces", '"Fraunces Variable", serif'],
  ["Literata", '"Ductura Literata", serif'],
  ["Newsreader", '"Ductura UI", sans-serif', '"Ductura Display", serif'],
  ["OpenDyslexic", '"Ductura Dyslexia", sans-serif'],
  ["JetBrains Mono", '"Ductura Mono", monospace'],
  ["Instrument Sans", '"Ductura UI", sans-serif'],
  ["Nunito", '"Nunito Variable", sans-serif'],
  ["Raleway", '"Raleway Variable", sans-serif'],
  ["Rubik", '"Rubik Variable", sans-serif'],
  ["Sustav", "system-ui, sans-serif"],
] as const;

let warmed=false;
export function warmFonts(){
  if(warmed || !document.fonts?.load)return;
  warmed=true;
  for(const [,body] of fonts.slice(1,6))void document.fonts.load("400 14px "+body,"Aa Žž").catch(()=>{warmed=false;});
}

export type PageType = { heading?: string; spacing?:number; leading?:number; face: string; size: number; weight: number };
export const originalType: PageType = { face: "", size: 100, weight: 400 };

export function parseType(value: unknown): PageType {
  if (!value || typeof value !== "object") return originalType;
  const { face, size, weight, spacing, leading, heading } = value as Partial<PageType>;
  return {
    ...(heading && fonts.some(([name]) => name === heading) ? {heading} : {}),
    ...(leading===150||leading===175 ? {leading} : {}),
    ...(spacing===3||spacing===6 ? {spacing} : {}),
    face: face && fonts.some(([name]) => face === name) ? face : "",
    size: typeof size === "number" && Number.isInteger(size) && size >= 90 && size <= 130 ? size : 100,
    weight: typeof weight === "number" && Number.isInteger(weight) && weight >= 350 && weight <= 600 ? weight : 400,
  };
}

export function usePageType({ face, size, weight, spacing, leading, heading }: PageType) {
  useEffect(() => {
    const root = document.documentElement;
    if(leading)root.dataset.typeLeading=String(leading);
    if(spacing)root.dataset.typeSpacing=String(spacing);
    const font = fonts.find(([name]) => name === face);
    if (font) {
      root.dataset.pageFace = face;
      root.dataset.face = face;
      root.style.setProperty("--page-type-body", font[1]);
      root.style.setProperty("--page-type-head", font[2] ?? font[1]);
    }
    const title = fonts.find(([name]) => name === heading);
    if (title) {
      root.dataset.pageHeading = heading;
      root.style.setProperty("--page-type-head", title[2] ?? title[1]);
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
      delete root.dataset.typeLeading;
      delete root.dataset.pageFace;
      delete root.dataset.pageHeading;
      if (root.dataset.profileFace) root.dataset.face = root.dataset.profileFace;
      delete root.dataset.pageWeight;
      delete root.dataset.pageSize;
      for (const key of ["body", "head", "weight", "size"]) root.style.removeProperty("--page-type-" + key);
    };
  }, [face, size, weight, spacing, leading, heading]);
}

export function PageTypePicker({ compact=false, value, change, previewType, preview=()=>{} }: { compact?:boolean; previewType:(type:PageType)=>void;preview?:(id?:string)=>void; value: PageType; change: (next: PageType) => void }) {
  const [group, setGroup] = useState(() => Math.max(0, Math.floor(fonts.findIndex(([name]) => name === value.face) / 6)));
  const options = fonts.map(([name]) => [name, name] as const);
  const more=<>
    <small>Razmak slova</small>
    <div className="extraRow" role="group" aria-label="Razmak slova">{["Zadano","Šire","Najšire"].map((name,i)=>
      <button key={name} type="button" aria-pressed={(value.spacing??0)===i*3} onClick={()=>change({...value,spacing:i*3})}>{name}</button>)}</div>
    <small>Razmak redaka</small>
    <div className="extraRow" role="group" aria-label="Razmak redaka">
      {[0,150,175].map(leading=><button type="button" key={leading} aria-pressed={(value.leading??0)===leading}
        onPointerEnter={e=>{if(e.pointerType==="mouse")previewType({...value,leading});}}
        onPointerLeave={()=>preview()} onClick={()=>change({...value,leading})}>
        {leading===0?"Zadano":leading===150?"1,5":"1,75"}</button>)}
    </div>
    <button type="button" onClick={() => change(originalType)}>Vrati tipografiju</button>
  </>;
  return <fieldset className="pageType">
    <legend>Tipografija</legend>
    <div className="fontGroups" role="group" aria-label="Skupina fontova">
      {["Izbor", "Moderni", "Čitanje", "Ostali"].map((label, index) =>
        <button type="button" key={label} aria-pressed={group === index} onClick={() => setGroup(index)}>{label}</button>)}
    </div>
    <div className="fontSamples" role="group" aria-label="Uzorci fontova">
      {fonts.slice(group * 6, group * 6 + 6).map(([name, body, head]) =>
        <button type="button" key={name} onPointerEnter={e=>{if(e.pointerType==="mouse")preview(name);}} onPointerLeave={()=>preview()} aria-pressed={value.face === name} onClick={() => change({ ...value, face: name })}>
          <span style={{ fontFamily: head ?? body }} aria-hidden="true">Aa Žž</span>{name}
        </button>)}
    </div>
    <LiveSelect title="Font" value={value.face} preview={preview} choose={face=>{
      setGroup(Math.max(0, Math.floor(fonts.findIndex(([name]) => name === face) / 6)));
      change({...value,face});
    }} options={[["","Prema profilu"], ...options]} />
    <LiveSelect title="Naslovi" value={value.heading ?? ""} options={[["","Uz glavni font"], ...options]}
      preview={heading => heading === undefined ? preview() : previewType({...value,heading})}
      choose={heading => change({...value,heading})} />
    <label>Veličina teksta
      <PreviewRange min={90} max={130} value={value.size} unit=" %" preview={size=>previewType({...value,size})} commit={size=>change({...value,size})}/>
    </label>
    <label>Debljina teksta
      <PreviewRange min={350} max={600} step={5} value={value.weight} preview={weight=>previewType({...value,weight})} commit={weight=>change({...value,weight})}/>
    </label>
    {compact?<details className="quickMore">
      <summary>Dodatne opcije</summary>{more}
    </details>:more}
  </fieldset>;
}
