"use client";
import {useEffect, useState} from "react";
import {usePreviewArea} from "./PreviewArea";
import {PreviewRange} from "./PreviewRange";
import "./appearance-settings-shape.css";

const controls = [
  ["height", "Visina retka", 44, 80, 56, " px"],
  ["gap", "Razmak između redaka", 0, 20, 0, " px"],
  ["radius", "Zaobljenost", 0, 28, 12, " px"],
  ["rim", "Istaknutost rubova", 0, 100, 18, " %"],
  ["shade", "Jačina sjene", 0, 100, 24, " %"],
] as const;
type Key = typeof controls[number][0];
export type PageShape = Partial<Record<Key, number>>;
const densities = [
  ["Zbijeno", 44, 0], ["Ugodno", 56, 4], ["Prozračno", 68, 10],
] as const;

export function parseShape(raw: unknown) {
  const shape: PageShape = {};
  if (raw && typeof raw === "object") {
    for (const [key,,min,max] of controls) {
      const n = (raw as PageShape)[key];
      if (typeof n === "number" && Number.isInteger(n) && n >= min && n <= max) shape[key] = n;
    }
  }
  return Object.keys(shape).length ? shape : undefined;
}

export function usePageShape(shape?: PageShape) {
  useEffect(() => {
    if (!shape) return;
    const root = document.documentElement;
    root.dataset.pageShape = Object.keys(shape).join(" ");
    for (const [key,,,,,unit] of controls) {
      if (shape[key] !== undefined) root.style.setProperty("--shape-" + key, shape[key] + unit.trim());
    }
    return () => {
      delete root.dataset.pageShape;
      for (const [key] of controls) root.style.removeProperty("--shape-" + key);
    };
  }, [shape]);
}

export function ShapeSettings({value, preview, change}: {
  value?: PageShape; preview:(shape?:PageShape)=>void; change:(shape?:PageShape)=>void;
}) {
  const [draft, setDraft] = useState<PageShape>();
  const area=usePreviewArea();
  const live={...value,...draft};
  return <fieldset className="shapeSettings" onPointerLeave={()=>area.show()}>
    {area.overlay}
    <div className="shapeSample" aria-hidden="true" style={{gap:(live.gap??0)/2+2}}>
      {["Aa","Aa"].map((name,i)=><div key={i} style={{
        minHeight:(live.height??56)/2,borderRadius:live.radius??12,
        borderColor:"color-mix(in srgb,currentColor "+(live.rim??18)+"%,transparent)",
        boxShadow:"0 5px 13px rgb(0 0 0 / "+(live.shade??24)+"%)"
      }}>{name}<i/><i/></div>)}
    </div>
    <legend>Razmaci i oblik</legend>
    <div>Gustoća sučelja</div>
    <div role="group" aria-label="Gustoća sučelja" className="extraRow">
      {densities.map(([name,height,gap])=><button type="button" key={name}
        aria-pressed={value?.height===height && value.gap===gap}
        onPointerEnter={e=>{if(e.pointerType==="mouse"){area.show("height");preview({...value,height,gap});}}}
        onPointerLeave={()=>{area.show();preview();}} onClick={()=>{area.show("height",true);change({...value,height,gap});}}>{name}</button>)}
    </div>
    {controls.map(([key,label,min,max,base,unit])=><label key={key}>
      <span>{label}<span>{draft?.[key]===undefined && value?.[key]===undefined ? "Automatski" : (draft?.[key]??value?.[key]??base)+unit}</span></span>
      <PreviewRange min={min} max={max} value={value?.[key]??base} unit={unit}
        preview={n=>{area.show(key);setDraft({[key]:n});preview({...value,[key]:n});}}
        commit={n=>{area.show(key,true);setDraft(undefined);change({...value,[key]:n});}}/>
    </label>)}
    <button type="button" className="extraToggle" disabled={!value} onClick={()=>change()}>Vrati zadane razmake i oblik</button>
  </fieldset>;
}
