"use client";
import {ReadingAudit} from "./ReadingAudit";
import {usePreviewArea} from "./PreviewArea";
import {useEffect} from "react";
import "./appearance-settings-reading.css";

const options = [
  ["focus", "Istaknuti fokus", "Deblji okvir pri kretanju tipkom Tab."],
  ["links", "Podcrtane poveznice", "Prepoznaj poveznice i bez boje."],
  ["targets", "Veći gumbi", "Osiguraj najmanje 44 px za dodir glavnih kontrola."],
  ["contrast", "Jači kontrast teksta", "Jasnije pročitaj datume i sitne opise."],
] as const;
export type Reading = Partial<Record<typeof options[number][0], boolean>>;

export function parseReading(raw: unknown): Reading | undefined {
  const clean: Reading = {};
  if (raw && typeof raw === "object") {
    for (const [key] of options) if ((raw as Reading)[key] === true) clean[key] = true;
  }
  return Object.keys(clean).length ? clean : undefined;
}

export function useReading(value?: Reading) {
  useEffect(() => {
    const active = parseReading(value);
    if (!active) return;
    const root = document.documentElement;
    root.dataset.reading = Object.keys(active).join(" ");
    return () => { delete root.dataset.reading; };
  },[value]);
}

export function ReadingSettings({value,change,preview}:{
  value?:Reading; change:(value?:Reading)=>void; preview:(value?:Reading)=>void;
}) {
  const area=usePreviewArea();
  return <fieldset className="readingSettings">
    {area.overlay}
    <div className="readingExample" aria-hidden="true"><span>Primjer prikaza</span><strong>Otvori zadatak</strong><small>Rok predaje</small></div>
    <legend>Čitljivost</legend>
    {options.map(([key,title,description])=>{
      const next = parseReading({...value,[key]:!value?.[key]});
      return <button type="button" role="switch" aria-label={title} aria-checked={!!value?.[key]}
        data-reading-option={key} key={key}
        onPointerEnter={e=>{if(e.pointerType==="mouse"){area.show(key==="targets"?"focus":key);preview(next??{});}}}
        onPointerLeave={()=>{area.show();preview();}} onClick={()=>{area.show(key==="targets"?"focus":key,true);change(next);}}>
        <span>{title}<small>{description}</small></span><i aria-hidden="true"/>
      </button>;
    })}
    <ReadingAudit value={value} change={change}/>
    <small className="readingContrastNote">Pojačani kontrast iz profila ostaje uključen.</small>
    <button className="extraToggle" type="button" disabled={!value} onClick={()=>change()}>Vrati zadanu čitljivost</button>
  </fieldset>;
}
