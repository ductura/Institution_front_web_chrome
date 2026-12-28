"use client";
import {useEffect, useState, useSyncExternalStore} from "react";
import "./card-fields.css";

const groups = {
  student: {
    title: "Moji zadaci", fields: {
      course:"Naziv kolegija", weekday:"Dan u tjednu", progress:"Napredak plana", today:"Današnji korak plana",
    },
  },
  teacher: {
    title: "Kolegiji i zbirni pregled", fields: {
      year:"Akademska godina", enrollment:"Broj upisanih studenata", next:"Naslov sljedećeg zadatka",
      record:"Zapis o predaji", revision:"Broj revizije",
    },
  },
  admin: {
    title: "Pregled ustanove i kolegiji", fields: {
      intro:"Uvod u pregled", notes:"Objašnjenja uz brojke", students:"Broj upisanih na kolegij", holder:"Nositelj kolegija",
    },
  },
  operator: {
    title: "Nadzor sustava", fields: {
      institutions:"Ustanove s aktivnim sesijama", latest:"Vrijeme posljednjeg događaja", memory:"Potrošnja memorije",
    },
  },
} as const;
type Space=keyof typeof groups;
type Field={ [R in Space]:keyof typeof groups[R]["fields"] }[Space];
type Preferences=Partial<Record<Space,Field[]>>;
type Props={storage:string;route:string;role?:string|null};
function spaceFor({role,route}:Props):Space {
  if(role && Object.hasOwn(groups,role))return role as Space;
  if(role==="institution_admin")return "admin";
  const path=route.split(/[?#]/)[0]??"";
  if(/\/operater(\/|$)/.test(path))return "operator";
  if(/\/ustanova(\/|$)/.test(path))return "admin";
  return /\/nastavnik(\/|$)/.test(path)?"teacher":"student";
}

function read(key:string):Preferences {
  const clean:Preferences={};
  try {
    const raw=JSON.parse(localStorage.getItem(key)??"null");
    for(const space of Object.keys(groups) as Space[]) {
      const row=raw?.[space];
      if(!Array.isArray(row))continue;
      const hidden=(Object.keys(groups[space].fields) as Field[]).filter(field=>row.includes(field));
      if(hidden.length)clean[space]=hidden;
    }
  } catch { /* Default to showing all details. */ }
  return clean;
}

// The panel and the cards are siblings. Publish only optional field names, never card data.
const empty:readonly Field[]=[];
let visiblePage=empty;
const listeners=new Set<()=>void>();
function subscribe(listener:()=>void) {
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
function publish(hidden:readonly Field[]) {
  if(visiblePage===hidden)return;
  visiblePage=hidden;
  for(const notify of listeners)notify();
}
export function useHiddenCardFields(){
  return useSyncExternalStore(subscribe,()=>visiblePage,()=>empty);
}

function PreviewCleanup({clear}:{clear:(value:undefined)=>void}){
  useEffect(()=>()=>clear(undefined),[clear]);
  return null;
}

export function useCardFields(props:Props){
  const space=spaceFor(props);
  const key=props.storage+".cardFields";
  const [saved,set]=useState(()=>({key,data:read(key)}));
  const [trial,preview]=useState<Field[]>();
  const [temporary,warn]=useState(false);
  const group=groups[space];
  const fields=Object.entries(group.fields) as [Field,string][];
  const hidden=saved.key===key ? saved.data[space]??empty : empty;
  useEffect(()=>{
    const refresh=()=>{set({key,data:read(key)});preview(undefined);warn(false);};
    const sync=(event:StorageEvent)=>{if(event.key===key || event.key===null)refresh();};
    refresh();
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key]);
  useEffect(()=>{preview(undefined);},[space,props.route]);
  useEffect(()=>{publish(trial??hidden);},[trial,hidden]);
  useEffect(()=>()=>publish(empty),[]);
  function save(next:Field[]){
    const data={...saved.data};
    if(next.length)data[space]=next;
    else delete data[space];
    preview(undefined);
    set({key,data});
    try{
      if(Object.keys(data).length)localStorage.setItem(key,JSON.stringify(data));
      else localStorage.removeItem(key);
      warn(false);
    }catch{warn(true);}
  }
  const hint=(fields.length-hidden.length)+" / "+fields.length;
  const control=<fieldset className="cardFields">
    <legend>Sadržaj kartica</legend>
    <PreviewCleanup clear={preview}/>
    <strong>{group.title}</strong>
    <small>Odaberi dodatne podatke. Naslovi, upozorenja i radnje ostaju vidljivi.</small>
    {fields.map(([id,label])=>{
      const checked=!hidden.includes(id);
      const next=checked?[...hidden,id]:hidden.filter(item=>item!==id);
      return <button key={id} type="button" role="switch" aria-checked={checked} data-card-option={id}
        onPointerEnter={e=>{if(e.pointerType==="mouse")preview(next);}}
        onPointerLeave={()=>preview(undefined)} onClick={()=>save(next)}>
        {label}<i aria-hidden="true"/>
      </button>;
    })}
    <div>
      <button type="button" disabled={hidden.length===fields.length} onClick={()=>save(fields.map(([id])=>id))}>Samo osnovno</button>
      <button type="button" disabled={!hidden.length} onClick={()=>save([])}>Prikaži sve</button>
    </div>
    {temporary && <small role="status">Promjena vrijedi samo na otvorenoj stranici.</small>}
  </fieldset>;
  return {control,hint};
}
