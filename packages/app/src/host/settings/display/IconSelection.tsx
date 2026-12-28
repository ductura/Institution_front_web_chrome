"use client";
import { cloneElement, isValidElement, useState, type ReactNode } from "react";
import { slots, type Slot, useDesk } from "./DeskSettings";
import { sprite } from "./icon-targets";
import { glyphs, treatments } from "./catalogue-icons";

function Mark({n}:{n:number}) {
  return <i aria-hidden="true" className="catalogueMark" style={{background:sprite(n)}} />;
}
export function ChosenMark({slot,children}:{slot:Slot;children:ReactNode}) {
  const {value,trial}=useDesk();
  const n=trial[slot]??value.icons[slot];
  if(n!==undefined)return <i data-icon-slot={slot} aria-hidden="true" className="catalogueMark" style={{background:sprite(n)}} />;
  return isValidElement<Record<string,string>>(children) ? cloneElement(children,{"data-icon-slot":slot}) : <>{children}</>;
}
const presets:Record<string,number>={find:40,create:2,sort:49,clear:102,done:0};
export function IconSelection({target}:{target?:{key:string;label:string}}={}){
  const {value,update,preview}=useDesk();
  const [slot,pick]=useState<Slot>(target?.key ?? "find");
  const [row,browse]=useState(Math.floor((value.icons[slot] ?? (presets[slot]??0)*27)/27));
  const [query,filter]=useState("");
  const found=glyphs.map(([name,group],i)=>({name,group,i})).filter(x=>
    (x.name+" "+x.group).toLocaleLowerCase("hr").includes(query.trim().toLocaleLowerCase("hr")));
  const choose=(n?:number)=>{
    const icons={...value.icons};
    if(n===undefined)delete icons[slot];else icons[slot]=n;
    update({icons});
  };
  return <div className="iconChooser">
    {!target && <>
    <button className="pickOnScreen" type="button" onClick={e=>{
      e.currentTarget.closest(".appearancePanel")?.querySelector<HTMLButtonElement>(".close")?.click();
      window.dispatchEvent(new Event("ductura:pick-icon"));
    }}>Odaberi ikonu na zaslonu</button>
    <small>Alt + klik ili dulji dodir otvara katalog. Tipkovnicom pritisni Alt + Shift + I, zatim Tab i Enter.</small>
    <label>Brzi odabir<select value={slot} onChange={e=>{
      const s=e.target.value as Slot;pick(s);filter("");browse(Math.floor((value.icons[s]??(presets[s]??0)*27)/27));
    }}>{(Object.keys(slots) as (keyof typeof slots)[]).map(k=><option key={k} value={k}>{slots[k]}</option>)}</select></label></>}
    <input type="search" aria-label="Pretraži katalog ikona" placeholder="Pretraži 173 ikone" value={query} onChange={e=>{filter(e.target.value);}}/>
    <div className="iconRows">{found.length===0 ? <p>Nema rezultata.</p> : found.map(({name,group,i})=>
      <button key={i} type="button" aria-pressed={i===row} title={group} onClick={()=>browse(i)}
        onPointerEnter={e=>{if(e.pointerType==="mouse")preview(slot,i*27);}} onPointerLeave={()=>preview()}>
        <Mark n={i*27}/><span>{name}<small>{group}</small></span>
      </button>)}</div>
    <strong>{glyphs[row]?.[0]}, stilovi A–Z</strong>
    <div className="iconGrid">{treatments.map((name,i)=>{
      const n=row*27+i;
      const label=i ? String.fromCharCode(i+64) : "Izv.";
      return <button type="button" title={name} aria-label={label+" "+name} key={i} aria-pressed={value.icons[slot]===n}
        onPointerEnter={e=>{if(e.pointerType==="mouse")preview(slot,n);}} onPointerLeave={()=>preview()}
        onClick={()=>choose(n)}><Mark n={n}/>{label}</button>;
    })}</div>
    <button type="button" onClick={()=>choose()}>Vrati izvornu ikonu</button>
    {!target && <button type="button" onClick={()=>update({icons:{}})}>Vrati sve ikone</button>}
  </div>;
}
