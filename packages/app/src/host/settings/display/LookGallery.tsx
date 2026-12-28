"use client";
import {useState} from "react";
import {decodeSharedLook} from "./ShareLook";
import {selected} from "./PagePalette";

const designs=[
  ["Midnight","night","blue","Geist","Smooth",22,20],
  ["Obsidian","obsidian","pearl","Manrope","Minimal",10,28],
  ["Nordic","pine","sage","DM Sans","Elegant",20,18],
  ["Paper","amber","sand","Source Serif 4","Minimal",8,8],
  ["Titanium","graphite","silver","IBM Plex Sans","Smooth",30,34],
  ["Aurora","silk","mint","Outfit","Fluid",36,26],
  ["Monochrome","black","silver","Inter","Minimal",0,0],
  ["Crystal","onyx","sky","Sora","Elegant",56,8],
] as const;
type Design=typeof designs[number];
type Props={storage:string;light:boolean;full:boolean;exportLook:()=>string;preview:(raw?:string)=>void;importLook:(raw:string)=>string;back:()=>void};
function build(raw:string,[name,id,accent,face,style,transparency,blur]:Design){
  const copy=JSON.parse(raw);
  // Retain the person's layout, zoom and reading preferences. Only the visual recipe changes.
  copy.look={...copy.look,name,background:{id,color:"#141310",settings:{}},palette:{id:accent,tint:35},
    type:{...copy.look.type,face,heading:face},motion:{style},transparency,blur,solid:false};
  return JSON.stringify(copy);
}
function read(key:string){
  try {
    const ids=JSON.parse(localStorage.getItem(key)??"[]");
    if(Array.isArray(ids))return designs.map(d=>d[0]).filter(id=>ids.includes(id));
  }catch{ /* Private browsing. */ }
  return [];
}
export function LookGallery({storage,light,full,exportLook,importLook,preview,back}:Props){
  const key=storage+".gallery";
  const [favorites,set]=useState(()=>read(key));
  const [only,filter]=useState(false);
  const [receive,enter]=useState(false);
  const [code,edit]=useState("");
  const [received,show]=useState<string>();
  const [active,pick]=useState<Design>();
  const [status,tell]=useState("");
  const tryLook=(row?:Design)=>{
    pick(row);tell("");
    preview(row?build(exportLook(),row):undefined);
  };
  if(receive)return <>
    <div className="libraryMeta"><button type="button" onClick={()=>{enter(false);show(undefined);tryLook();}}>Natrag u galeriju</button></div>
    <label className="galleryCode">Kod drugog korisnika
      <textarea rows={4} value={code} spellCheck={false} autoComplete="off" autoCapitalize="off" placeholder="DUCTURA1.…"
        onChange={event=>{edit(event.target.value);show(undefined);tryLook();}}/>
    </label>
    <small>Pregled prikazuje stil bez promjene uvećanja i rasporeda. Kopija uključuje i te postavke.</small>
    <div className="libraryActions">
      <button type="button" disabled={!code.trim()} onClick={()=>{
        if(received){show(undefined);tryLook();return;}
        const raw=decodeSharedLook(code);
        if(!raw)return tell("Kod nije valjan. Zalijepi cijeli kod koji počinje s DUCTURA1.");
        if(JSON.parse(raw).theme!==(light?"light":"dark"))return tell("Za ovaj izgled prvo odaberi "+(light?"tamnu":"svijetlu")+" temu.");
        tell("");show(raw);preview(raw);
      }}>{received?"Vrati prikaz":"Pregledaj izgled"}</button>
      {received&&<button type="button" className="saveLook" disabled={full} onClick={()=>{
        const result=importLook(received);
        preview();show(undefined);edit("");tell(result);
      }}>Dodaj kopiju</button>}
    </div>
    {full&&<small>Za novu kopiju oslobodi mjesto u Mojim izgledima.</small>}
    {status&&<small role="status">{status}</small>}
  </>;
  return <>
    <div className="libraryMeta"><button type="button" onClick={back}>Moji izgledi</button>
      <button type="button" aria-pressed={only} onClick={()=>{tryLook();filter(!only);}}>{only?"Prikaži sve":"Favoriti ("+favorites.length+")"}</button></div>
    <button className="galleryReceived" type="button" onClick={()=>{tryLook();enter(true);}}>Pregledaj primljeni kod</button>
    <small>Odaberi izgled za pregled na stranici. Kopiju možeš uređivati u Postavkama izgleda.</small>
    <div className="galleryTiles">
      {only&&!favorites.length&&<p>Označi omiljene izglede srcem.</p>}
      {designs.filter(row=>!only||favorites.includes(row[0])).map(row=>{
        const [name,,id,face]=row;
        const tone=selected({id,tint:35})[light?3:2];
        const liked=favorites.includes(name);
        return <div key={name}>
          <button type="button" className="galleryDesign" aria-pressed={active===row} onClick={()=>tryLook(active===row?undefined:row)}>
            <svg viewBox="0 0 124 48" width="100%" aria-hidden="true" fill={tone}>
              <rect width="124" height="48" rx="8" opacity=".12"/>
              <rect x="10" y="10" width="48" height="5" rx="2.5"/>
              <rect x="10" y="23" width="104" height="5" rx="2.5" opacity=".45"/>
              <rect x="10" y="33" width="74" height="5" rx="2.5" opacity=".28"/>
            </svg>
            <strong>{name}</strong><small>{face}</small>
          </button>
          <button type="button" className="galleryHeart" aria-label={"Favorit "+name} aria-pressed={liked} onClick={()=>{
            const next=liked?favorites.filter(n=>n!==name):[...favorites,name];
            if(only&&active===row)tryLook();
            set(next);
            try{localStorage.setItem(key,JSON.stringify(next));}catch{tell("Favoriti vrijede do zatvaranja galerije.");}
          }}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill={liked?"currentColor":"none"} stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M12 21 3.8 12.6C-2 5.6 6 0 12 6.6 18 0 26 5.6 20.2 12.6Z"/></svg>
          </button>
        </div>;
      })}
    </div>
    {active&&<div className="libraryActions">
      <button type="button" onClick={()=>tryLook()}>Vrati prikaz</button>
      <button type="button" className="saveLook" disabled={full} onClick={()=>{
        const result=importLook(build(exportLook(),active));
        tryLook();tell(result);
      }}>Kopiraj {active[0]}</button>
    </div>}
    {full&&<small>Za novu kopiju oslobodi mjesto u Mojim izgledima.</small>}
    {status&&<small role="status">{status}</small>}
  </>;
}
