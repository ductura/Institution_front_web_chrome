"use client";
import {preload} from "react-dom";
import { createContext, Fragment, useContext, useEffect, useState, useMemo, useSyncExternalStore, type ReactNode } from "react";

const names = { header:"Naslov i pretraga", timeline:"Vremenska crta", tasks:"Popis zadataka" };
type Part = keyof typeof names;
const slots = { find:"Pretraga", create:"Novi rad", sort:"Poredaj", clear:"Očisti pretragu", done:"Prikaži sve" };
type Slot = string;
type Settings = { order:Part[]; side:"left"|"right"|"below"; icons:Partial<Record<Slot,number>> };
const original:Settings = { order:["header","timeline","tasks"], side:"right", icons:{} };
export function deskSettings(raw:string|null):Settings {
  try {
    const data = JSON.parse(raw ?? "null");
    const order = Array.isArray(data.order) && data.order.length === 3 && original.order.every(k=>data.order.includes(k)) ? data.order : original.order;
    const icons:Settings["icons"] = {};
    for (const k of Object.keys(data.icons ?? {})) {
      if(!Object.hasOwn(slots,k) && !/^(?:svg-[a-z0-9]{1,7}-[a-z0-9]{1,7}|(?:tool|next|symbol)-[a-z0-9]{1,7})$/.test(k))continue;
      const n = data.icons?.[k];
      if (Number.isInteger(n) && n >= 0 && n < 173*27) icons[k]=n;
    }
    return { order, icons, side:data.side==="left" || data.side==="below" ? data.side : "right" };
  } catch { return original; }
}
const Owner = createContext<(key:string)=>void>(()=>{});
function iconPreview(){
  const empty:Settings["icons"]={};
  let current=empty;
  let frame=0;
  const listeners=new Set<()=>void>();
  const clear=()=>{
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    if(current===empty)return;
    current=empty;
    listeners.forEach(fn=>fn());
  };
  return {
    read:()=>current,
    subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};},
    clear,
    queue(slot?:Slot,n?:number){
      if(frame)cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        frame=0;
        if(!slot||n===undefined){clear();return;}
        if(current[slot]===n)return;
        current={[slot]:n};
        listeners.forEach(fn=>fn());
      });
    }
  };
}
const Context = createContext({ returning:false, back:(_on:boolean)=>{}, owner:"", value:original, previews:iconPreview(), preview:(_slot?:Slot,_n?:number)=>{}, update:(_patch:Partial<Settings>)=>{}, editing:false, edit:(_on:boolean)=>{}, temporary:false });
export const useDesk = () => useContext(Context);
export function useTrialIcons(){
  const {previews}=useDesk();
  return useSyncExternalStore(previews.subscribe,previews.read,previews.read);
}
export function useDeskOwner(key:string,slot:HTMLElement|null) {
  const set = useContext(Owner);
  const {update} = useDesk();
  useEffect(()=>{set(key+".desk");return ()=>set("");},[set,key]);
  useEffect(()=>{
    const reset=()=>update(original);
    slot?.addEventListener("reset",reset);
    return ()=>slot?.removeEventListener("reset",reset);
  },[slot,update]);
}
export function DeskProvider({children}:{children:ReactNode}) {
  const [key,set] = useState("");
  const previews=useMemo(iconPreview,[key]);
  useEffect(()=>()=>previews.clear(),[previews]);
  const [returning,back]=useState(false);
  const [editing,edit] = useState(false);
  const [temporary,warn] = useState(false);
  const [data,save] = useState({key:"",value:original});
  const value = data.key===key ? data.value : original;
  useEffect(()=>{
    edit(false);back(false);
    warn(false);
    function load() {
      try { save({key,value:key ? deskSettings(localStorage.getItem(key)) : original}); }
      catch { warn(true); }
    }
    load();
    const sync=(e:StorageEvent)=>{if(e.key===key || !e.key)load();};
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key]);
  useEffect(()=>{
    if(!key || data.key!==key)return;
    const sheets=new Set([0,2]);
    for(const n of Object.values(value.icons))if(n!==undefined)sheets.add(Math.floor(n/405));
    for(const sheet of sheets){
      preload("/aplikacija/ikone-"+sheet+".webp",{as:"image",fetchPriority:sheet===0||sheet===2?"auto":"high"});
    }
  },[key,data.key,value.icons]);
  function update(patch:Partial<Settings>) {
    previews.clear();
    const next={...value,...patch};
    save({key,value:next});
    try { if(key)localStorage.setItem(key,JSON.stringify(next)); warn(false); }
    catch { warn(true); }
  }
  return <Owner.Provider value={set}><Context.Provider value={{returning,back,owner:key,value,previews,preview:previews.queue,update,editing,edit,temporary}}>{children}</Context.Provider></Owner.Provider>;
}
export function movePart(order:Part[],from:number,to:number) {
  const next=order.slice();
  if (from>=0 && to>=0 && from<next.length && to<next.length) next.splice(to,0,...next.splice(from,1));
  return next;
}
function Handle({index}:{index:number}) {
  const {value,update}=useDesk();
  const title=names[value.order[index]!];
  const move=(from:number,to:number)=>update({order:movePart(value.order,from,to)});
  return <div className="deskHandle" draggable onDragStart={e=>{
    e.dataTransfer.setData("application/x-ductura-section",String(index));e.dataTransfer.effectAllowed="move";
  }} onDragOver={e=>{if(e.dataTransfer.types.includes("application/x-ductura-section"))e.preventDefault();}}
    onDrop={e=>{
      const from=e.dataTransfer.getData("application/x-ductura-section");
      if(from){e.preventDefault();move(Number(from),index);}
    }}>
    <svg width="16" height="22" viewBox="0 0 16 22" fill="currentColor" aria-hidden="true">
      {[5,11].flatMap(x=>[5,11,17].map(y=><circle key={x+"-"+y} cx={x} cy={y} r="1.5"/>))}
    </svg>
    <span>{title}</span>
    <button type="button" disabled={!index} aria-label={"Pomakni gore, "+title} onClick={()=>move(index,index-1)}>↑</button>
    <button type="button" disabled={index===2} aria-label={"Pomakni dolje, "+title} onClick={()=>move(index,index+1)}>↓</button>
  </div>;
}
export function DeskParts({header,timeline,tasks}:{header:ReactNode;timeline:ReactNode;tasks:ReactNode}) {
  const {value,editing,edit,update,back}=useDesk();
  const [before,remember]=useState(value.order);
  useEffect(()=>{if(!editing)remember(value.order);},[editing,value.order]);
  const blocks={header,timeline,tasks};
  return <>
    {editing && <div className="deskEdit"><button type="button" className="backToLayout" onClick={()=>{
      edit(false);back(true);window.dispatchEvent(new Event("ductura:appearance"));
    }}>← Raspored</button>
    <button type="button" disabled={before.join()===value.order.join()} onClick={()=>update({order:before})}>Poništi pomake</button>
    <button type="button" onClick={()=>edit(false)}>Gotovo</button></div>}
    {value.order.map((key,i)=><Fragment key={key}>{editing && <Handle index={i}/>}{blocks[key]}</Fragment>)}
  </>;
}
export function LayoutSettings() {
  const {value,update,edit,temporary}=useDesk();
  return <div className="layoutEditor">
    <div className="extraRow" role="group" aria-label="Predlošci rasporeda">
      {([["Rokovi","header","timeline","tasks"],["Zadaci","tasks","header","timeline"],["Plan","timeline","tasks","header"]] as const).map(([title,...order])=>
        <button type="button" key={title} aria-pressed={order.join()===value.order.join()} onClick={()=>update({order})}>{title}</button>)}
    </div>
    <p>Povuci redak ili ga pomakni strelicama.</p>
    {value.order.map((key,i)=><Handle key={key} index={i}/>)}
    <label>Detalji na računalu
      <select value={value.side} onChange={e=>update({side:e.target.value as Settings["side"]})}>
        <option value="right">Desno</option><option value="left">Lijevo</option><option value="below">Ispod popisa</option>
      </select>
    </label>
    <button type="button" className="editOnDesk" onClick={e=>{
      edit(true);
      e.currentTarget.closest(".appearancePanel")?.querySelector<HTMLButtonElement>(".close")?.click();
      window.scrollTo({top:0,behavior:"instant"});
    }}>Uredi na stranici</button>
    <button type="button" onClick={()=>update({order:original.order,side:"right"})}>Vrati raspored</button>
    {temporary && <p role="status">Promjene vrijede samo na ovoj stranici.</p>}
  </div>;
}
export { slots, type Slot };
