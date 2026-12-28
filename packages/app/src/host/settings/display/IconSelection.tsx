"use client";
import { cloneElement, isValidElement, useState, type ReactNode } from "react";
import { slots, type Slot, useDesk,useTrialIcons } from "./DeskSettings";
import { pickIconEvent,sprite } from "./icon-targets";
import { ArtTools,useIconArt } from "./IconArt";
import { suggestions } from "./icon-suggestions";
import { glyphs, treatments } from "./catalogue-icons";

function library(key:string){
  try{
    const rows:unknown=JSON.parse(localStorage.getItem(key)??"[]");
    return Array.isArray(rows)?rows.filter((n):n is number=>Number.isInteger(n)&&n>=0&&n<glyphs.length):[];
  }catch{return [];}
}
const common=[2,0,1,3,35,38,40,36,46,28,49,29];
function Mark({n}:{n:number}) {
  return <i aria-hidden="true" className="catalogueMark" style={{background:sprite(n)}} />;
}
export function ChosenMark({slot,children}:{slot:Slot;children:ReactNode}) {
  const {value}=useDesk();
  const trial=useTrialIcons();
  const n=trial[slot]??value.icons[slot];
  if(n!==undefined)return <i data-icon-slot={slot} aria-hidden="true" className="catalogueMark" style={{background:sprite(n)}} />;
  return isValidElement<Record<string,string>>(children) ? cloneElement(children,{"data-icon-slot":slot}) : <>{children}</>;
}
const presets:Record<string,number>={find:40,create:2,sort:49,clear:102,done:0};
export function IconSelection({target}:{target?:{key:string;label:string}}={}){
  const {owner,value,update,preview}=useDesk();
  const {save:clearArt}=useIconArt(owner);
  const [favorites,star]=useState(()=>library(owner+".favorites"));
  const [recent,remember]=useState(()=>library(owner+".recent"));
  const home=target?"Slično":"Početna";
  const [tab,view]=useState(home);
  const [related]=useState(()=>{
    const n=target?value.icons[target.key]:undefined;
    return target?suggestions(target.key,target.label,n===undefined?undefined:Math.floor(n/27)):common;
  });
  const [temporary,warn]=useState(false);
  function save(key:string,rows:number[]){
    try{localStorage.setItem(owner+"."+key,JSON.stringify(rows));}catch{warn(true);}
  }
  const [slot,pick]=useState<Slot>(target?.key ?? "find");
  const [row,browse]=useState(Math.floor((value.icons[slot] ?? (target?related[0]??0:presets[slot]??0)*27)/27));
  const [query,filter]=useState("");
  const [allMarks,applyAll]=useState(false);
  const source=query.trim()||tab==="Sve"?glyphs.map((_,i)=>i):tab===home?related:tab==="Omiljene"?favorites:recent;
  const found=source.map(i=>({i,name:glyphs[i]![0],group:glyphs[i]![1]})).filter(x=>
    (x.name+" "+x.group).toLocaleLowerCase("hr").includes(query.trim().toLocaleLowerCase("hr")));
  const choose=(n?:number)=>{
    const icons={...value.icons};
    if(n===undefined)delete icons[slot];else {
      icons[slot]=n;
      const rows=[row,...recent.filter(i=>i!==row)].slice(0,12);
      remember(rows);save("recent",rows);
    }
    update({icons});
  };
  return <div className="iconChooser">
    {!target && <>
    <button className="pickOnScreen" type="button" onClick={e=>{
      e.currentTarget.closest(".appearancePanel")?.querySelector<HTMLButtonElement>(".close")?.click();
      window.dispatchEvent(new Event(pickIconEvent));
    }}>Odaberi ikonu na zaslonu</button>
    <small>Alt + klik ili dulji dodir otvara katalog. Tipkovnicom pritisni Alt + Shift + I, zatim Tab i Enter.</small>
    <label>Brzi odabir<select value={slot} onChange={e=>{
      const s=e.target.value as Slot;pick(s);filter("");browse(Math.floor((value.icons[s]??(presets[s]??0)*27)/27));
    }}>{(Object.keys(slots) as (keyof typeof slots)[]).map(k=><option key={k} value={k}>{slots[k]}</option>)}</select></label></>}
    <ArtTools key={slot} slot={slot} owner={owner} vector={value.icons[slot]===undefined&&(Object.hasOwn(slots,slot)||slot.startsWith("svg-"))}/>
    <input type="search" aria-label="Pretraži katalog ikona" placeholder="Pretraži 173 ikone" value={query} onChange={e=>{filter(e.target.value);}}/>
    <div className="extraRow iconTabs" role="group" aria-label="Zbirke ikona">
      {[home,"Omiljene","Nedavne","Sve"].map(name=><button type="button" key={name}
        aria-pressed={!query && tab===name} onClick={()=>{view(name);filter("");}}>{name}</button>)}
    </div>
    <div className="iconRows" key={tab+query}>{found.length===0 ? <p>{query?"Nema rezultata.":tab==="Omiljene"?"Dodaj ikonu zvjezdicom uz naziv.":"Ovdje će se pojaviti ikone koje primijeniš."}</p> : found.map(({name,group,i})=>
      <button key={i} type="button" aria-pressed={i===row} title={group} onClick={()=>browse(i)}
        onPointerEnter={e=>{if(e.pointerType==="mouse")preview(slot,i*27);}} onPointerLeave={()=>preview()}>
        <i className="catalogueMark" aria-hidden="true" style={{background:"url(/aplikacija/ikone-mini.webp) "+(i%14)*100/13+"% "+Math.floor(i/14)*100/12+"% / 1400% 1300% no-repeat"}}/><span>{name}{(tab==="Sve"||query||target)&&<small>{group}</small>}</span>
      </button>)}</div>
    <div className="iconHeading"><strong>{glyphs[row]?.[0]}, stilovi A–Z</strong>
      <button type="button" aria-label="Omiljena ikona" aria-pressed={favorites.includes(row)} onClick={()=>{
        const rows=favorites.includes(row)?favorites.filter(i=>i!==row):[row,...favorites];
        star(rows);save("favorites",rows);
      }}>{favorites.includes(row)?"★":"☆"}</button></div>
    {temporary && <small role="status">Zbirka vrijedi samo na otvorenoj stranici.</small>}
    <div className="iconGrid">{treatments.map((name,i)=>{
      const n=row*27+i;
      const label=i ? String.fromCharCode(i+64) : "Izv.";
      return <button type="button" title={name} aria-label={label+" "+name} key={i} aria-pressed={value.icons[slot]===n}
        onPointerEnter={e=>{if(e.pointerType==="mouse")preview(slot,n);}} onPointerLeave={()=>preview()}
        onClick={()=>choose(n)}><Mark n={n}/>{label}</button>;
    })}</div>
    <button type="button" onClick={()=>choose()}>Vrati izvornu ikonu</button>
    {!target && <>
      <details className="artTools">
        <summary>Kompleti za brze radnje</summary>
        <small>Primijeni isti stil na pet ikona brzog odabira.</small>
        <label><input type="checkbox" checked={allMarks} onChange={e=>applyAll(e.currentTarget.checked)}/> Uključi i ostale promijenjene ikone</label>
        <div>{[1,2,7,21].map(i=><button type="button" key={i} onClick={()=>{
          const icons={...value.icons};
          if(allMarks)for(const [id,n] of Object.entries(icons))if(n!==undefined)icons[id]=Math.floor(n/27)*27+i;
          for(const [id,n] of Object.entries(presets))icons[id]=Math.floor((icons[id]??n*27)/27)*27+i;
          update({icons});
        }}>{treatments[i]}</button>)}</div>
      </details>
      <button type="button" onClick={()=>{update({icons:{}});clearArt();}}>Vrati sve ikone</button>
    </>}
  </div>;
}
