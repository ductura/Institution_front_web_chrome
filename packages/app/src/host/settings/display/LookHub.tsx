"use client";
import {useSyncExternalStore} from "react";
import {RailArt} from "@ductura/ui";
import styles from "./LookHub.module.css";

/** What the signed-in page knows of its look, for the overview in "Sve postavke". The page owns it; the window only shows it. */
export type LookFacts={
  name:string;look:string;theme:string;light:boolean;accent:string;zoom:number;
  values:Record<string,string>;
  pins:readonly string[];pin:(title:string)=>void;
  compare?:(()=>void)|undefined;undo?:(()=>void)|undefined;redo?:(()=>void)|undefined;
};
let facts:LookFacts|null=null;
const listeners=new Set<()=>void>();
export function publishLook(next:LookFacts|null){facts=next;listeners.forEach(tell=>tell());}
function subscribe(tell:()=>void){listeners.add(tell);return ()=>{listeners.delete(tell);};}

type Art=Parameters<typeof RailArt>[0]["name"];
/** [what the person reads, its art, the name of the same part in the look panel]. */
const groups:readonly (readonly [string,readonly (readonly [string,Art,string?])[]])[]=[
  ["Vizualni stil",[["Tema","theme"],["Stil sučelja","layers"],["Pozadina","highlight"],["Boje i akcenti","theme"],["Tipografija","journal"],["Ikone","summary"],["Stakleni prozori","layers"],["Animacije","fast"]]],
  ["Raspored i prikaz",[["Raspored","layers"],["Widgeti i prozori","workspace"],["Razmaci i oblik","works"],["Veličina sučelja","search","Uvećanje prikaza"],["Pristupačnost","a11y"],["Sadržaj kartica","works"]]],
  ["Moji izgledi",[["Spremljeni izgledi","archive"],["Radni prostori","workspace"],["Izgled prema uređaju","expand","Sinkronizacija"],["Izgled po zaslonu","layers"],["Pametne teme","theme"],["Pametne radnje","fast"],["Povijest izgleda","hourglass"],["Uvoz i izvoz","download"],["Vrati zadani izgled","settings"],["Zaključavanje izgleda","key"]]],
];
const unpinned=new Set(["Tema","Stil sučelja","Spremljeni izgledi","Uvoz i izvoz","Vrati zadani izgled"]);

export function LookHub({launch}:{launch:(button:HTMLButtonElement,section:string)=>void}){
  const now=useSyncExternalStore(subscribe,()=>facts,()=>null);
  return <div className={styles.hub}>
    {now&&<div className={styles.head}>
      <div className={styles.mini} data-light={now.light||undefined} aria-hidden="true">
        <span><b style={{background:now.accent}}/><i/><i/><i/></span>
        <div><strong>Moji zadaci</strong>{[0,1,2].map(n=><em key={n}><b style={{background:now.accent}}/><i/></em>)}</div>
      </div>
      <p><small>Aktivni izgled</small><strong>{now.name}, {now.look}</strong><span>{now.theme}, {now.values["Boje i akcenti"]}, {now.zoom} %</span></p>
    </div>}
    {now&&<div className={styles.tools} role="group" aria-label="Izmjene izgleda">
      <button type="button" disabled={!now.compare} onClick={()=>now.compare?.()}>Usporedi</button>
      <button type="button" disabled={!now.undo} onClick={()=>now.undo?.()}>Poništi</button>
      <button type="button" disabled={!now.redo} onClick={()=>now.redo?.()}>Ponovi</button>
    </div>}
    <button type="button" className={styles.all} onClick={event=>launch(event.currentTarget,"")}>
      <RailArt name="theme" className={styles.art}/><span>Sve postavke izgleda</span><b aria-hidden="true">›</b>
    </button>
    {groups.map(([heading,rows])=><section key={heading}>
      <h3>{heading}</h3>
      <div className={styles.rows}>{rows.map(([title,art,part=title])=>{
        const value=now?.values[title];
        const pinned=now?.pins.includes(part)??false;
        return <div key={title}>
          <button type="button" onClick={event=>launch(event.currentTarget,part)}>
            <RailArt name={art} className={styles.art}/><span>{title}</span>
            {value&&<small>{title==="Boje i akcenti"&&<i style={{background:now?.accent}} aria-hidden="true"/>}{value}</small>}
          </button>
          {now&&!unpinned.has(title)&&<button type="button" className={styles.star} aria-pressed={pinned} aria-label={"Favorit: "+title} onClick={()=>now.pin(part)}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill={pinned?"currentColor":"none"} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l2.8 5.8 6.4.95-4.6 4.5 1.1 6.35L12 17.6l-5.7 3 1.1-6.35-4.6-4.5 6.4-.95z"/></svg>
          </button>}
        </div>;
      })}</div>
    </section>)}
  </div>;
}
