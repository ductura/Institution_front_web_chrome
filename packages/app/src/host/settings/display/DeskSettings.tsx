"use client";
import "./desk-layout.css";
import {preload} from "react-dom";
import { createContext, Fragment, useContext, useEffect, useState, useMemo, useSyncExternalStore, type ReactNode } from "react";

const names = { header:"Naslov i pretraga", timeline:"Vremenska crta", tasks:"Popis zadataka" };
type Part = keyof typeof names;
const slots = { find:"Pretraga", create:"Novi rad", sort:"Poredaj", clear:"Očisti pretragu", done:"Prikaži sve" };
type Slot = string;
type Layout = { order:Part[]; side:"left"|"right"|"below"; width?:"wide"|"slim"; height?:"tall"|"short"; grid?:boolean };
type Device = "desktop" | "tablet" | "mobile";
const deviceNames = {desktop:"Računalo",tablet:"Tablet",mobile:"Mobitel"} as const;
type Arrangement = Layout & {locked?:boolean};
type Settings = Arrangement & { icons:Partial<Record<Slot,number>>; devices?:{tablet:Arrangement;mobile:Arrangement} };
const desktop = ():Device=>"desktop";
function breakpoint():Device {
  return window.innerWidth < 641 ? "mobile" : window.innerWidth < 900 ? "tablet" : "desktop";
}
function listen(resize:()=>void) {
  window.addEventListener("resize",resize);
  return ()=>window.removeEventListener("resize",resize);
}
const original:Settings = { order:["header","timeline","tasks"], side:"right", icons:{} };
// A legacy record is the common starting point for all three devices.
function arrangement(data:Arrangement):Arrangement {
  const order = Array.isArray(data.order) && data.order.length === 3 && original.order.every(k=>data.order.includes(k)) ? data.order : original.order;
  return {order,side:data.side==="left" || data.side==="below" ? data.side : "right",
    ...(data.width==="wide" || data.width==="slim" ? {width:data.width} : {}),
    ...(data.height==="tall" || data.height==="short" ? {height:data.height} : {}),
    ...(data.grid===true ? {grid:true} : {}), ...(data.locked===true ? {locked:true} : {})};
}
function pack(base:Arrangement,tablet:Arrangement,mobile:Arrangement,icons:Settings["icons"]):Settings {
  const common=JSON.stringify(base);
  return JSON.stringify(tablet)===common && JSON.stringify(mobile)===common
    ? {...base,icons} : {...base,icons,devices:{tablet,mobile}};
}
export function deskSettings(raw:string|null):Settings {
  try {
    const data = JSON.parse(raw ?? "null");
    const icons:Settings["icons"] = {};
    for (const k of Object.keys(data.icons ?? {})) {
      if(!Object.hasOwn(slots,k) && !/^(?:svg-[a-z0-9]{1,7}-[a-z0-9]{1,7}|(?:tool|next|symbol)-[a-z0-9]{1,7})$/.test(k))continue;
      const n = data.icons?.[k];
      if (Number.isInteger(n) && n >= 0 && n < 173*27) icons[k]=n;
    }
    const base=arrangement(data);
    return pack(base,arrangement(data.devices?.tablet??base),arrangement(data.devices?.mobile??base),icons);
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
const idle = {value:original, reflow:(_patch:Partial<Layout>)=>{}, undo:()=>{}, canUndo:false, lock:()=>{}};
const Context = createContext({ ...idle, inspect:(_value?:Settings)=>{}, device:desktop(), snapshot:original, forDevice:(_target:Device)=>idle, returning:false, back:(_on:boolean)=>{}, owner:"", previews:iconPreview(), preview:(_slot?:Slot,_n?:number)=>{}, update:(_patch:Partial<Settings>)=>{}, editing:false, edit:(_on:boolean)=>{}, temporary:false });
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
  const device=useSyncExternalStore(listen,breakpoint,desktop);
  const [past,setPast] = useState<Partial<Record<Device,Arrangement[]>>>({});
  const [data,save] = useState({key:"",value:original});
  const snapshot = data.key===key ? data.value : original;
  const [sample,inspect]=useState<Settings>();
  useEffect(()=>inspect(undefined),[key]);
  const shown=sample&&(device==="desktop"?sample:sample.devices?.[device]??sample);
  const layouts = {desktop:arrangement(snapshot),tablet:snapshot.devices?.tablet??arrangement(snapshot),mobile:snapshot.devices?.mobile??arrangement(snapshot)};
  useEffect(()=>{edit(false);},[device]);
  useEffect(()=>{
    edit(false);back(false);
    warn(false);
    function load() {
      setPast({});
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
    for(const n of Object.values(snapshot.icons))if(n!==undefined)sheets.add(Math.floor(n/405));
    for(const sheet of sheets){
      preload("/aplikacija/ikone-"+sheet+".webp",{as:"image",fetchPriority:sheet===0||sheet===2?"auto":"high"});
    }
  },[key,data.key,snapshot.icons]);
  function update(patch:Partial<Settings>) {
    if(patch.order && patch.icons) {
      setPast({});
      persist({...original,...patch});
      return;
    }
    write(device,{...layouts[device],...patch},patch.icons);
  }
  function write(target:Device,next:Arrangement,icons=snapshot.icons) {
    const changed={...layouts,[target]:arrangement(next)};
    persist(pack(changed.desktop,changed.tablet,changed.mobile,icons));
  }
  function forDevice(target:Device) {
    const layout=layouts[target];
    const steps=past[target]??[];
    return {
      value:{...layout,icons:snapshot.icons},
      lock:()=>write(target,{...layout,locked:!layout.locked}),
      canUndo:steps.length>0,
      reflow(patch:Partial<Layout>) {
        const next=arrangement({...layout,...patch});
        if(layout.locked || JSON.stringify(next)===JSON.stringify(layout))return;
        setPast({...past,[target]:[...steps.slice(-19),layout]});
        write(target,next);
      },
      undo(){
        const last=steps.at(-1);
        if(!last || layout.locked)return;
        setPast({...past,[target]:steps.slice(0,-1)});
        write(target,last);
      }
    };
  }
  function persist(next:Settings) {
    previews.clear();
    save({key,value:next});
    try { if(key)localStorage.setItem(key,JSON.stringify(next)); warn(false); }
    catch { warn(true); }
  }
  return <Owner.Provider value={set}><Context.Provider value={{...forDevice(device),...(sample&&shown?{value:{...shown,icons:sample.icons}}:{}),inspect,device,snapshot,forDevice,returning,back,owner:key,previews,preview:previews.queue,update,editing,edit,temporary}}>{children}</Context.Provider></Owner.Provider>;
}
export function movePart(order:Part[],from:number,to:number) {
  const next=order.slice();
  if (from>=0 && to>=0 && from<next.length && to<next.length) next.splice(to,0,...next.splice(from,1));
  return next;
}
function Handle({index,target}:{index:number;target?:Device}) {
  const desk=useDesk();
  const {value,reflow}=desk.forDevice(target??desk.device);
  const title=names[value.order[index]!];
  const move=(from:number,to:number)=>reflow({order:movePart(value.order,from,to)});
  return <div className="deskHandle" draggable={!value.locked} onDragStart={e=>{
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
    <button type="button" disabled={value.locked || !index} aria-label={"Pomakni gore, "+title} onClick={()=>move(index,index-1)}>↑</button>
    <button type="button" disabled={value.locked || index===2} aria-label={"Pomakni dolje, "+title} onClick={()=>move(index,index+1)}>↓</button>
  </div>;
}
export function DeskParts({header,timeline,tasks}:{header:ReactNode;timeline:ReactNode;tasks:ReactNode}) {
  const {value,editing,edit,reflow,back}=useDesk();
  const [before,remember]=useState(value.order);
  useEffect(()=>{if(!editing)remember(value.order);},[editing,value.order]);
  const blocks={header,timeline,tasks};
  return <>
    {editing && <div className="deskEdit"><button type="button" className="backToLayout" onClick={()=>{
      edit(false);back(true);window.dispatchEvent(new Event("ductura:appearance"));
    }}>← Raspored</button>
    <LayoutActions/>
    <button type="button" disabled={value.locked || before.join()===value.order.join()} onClick={()=>reflow({order:before})}>Poništi pomake</button>
    <button type="button" onClick={()=>edit(false)}>Gotovo</button></div>}
    {value.order.map((key,i)=><Fragment key={key}>{editing && <Handle index={i}/>}{blocks[key]}</Fragment>)}
  </>;
}
function LayoutActions({target}:{target?:Device}){
  const desk=useDesk();
  const {value,lock,undo,canUndo}=desk.forDevice(target??desk.device);
  return <>
    <button type="button" className="undoLayout" disabled={!canUndo || value.locked} onClick={undo}>Poništi zadnju izmjenu</button>
    <button type="button" className="lockLayout" aria-pressed={!!value.locked} onClick={lock}>{value.locked?"Otključaj raspored":"Zaključaj raspored"}</button>
  </>;
}
export function LayoutSettings() {
  const {device,forDevice,edit,temporary,owner}=useDesk();
  const [target,pick]=useState(device);
  useEffect(()=>pick(device),[device,owner]);
  const {value,reflow}=forDevice(target);
  return <div className="layoutEditor">
    <div className="deskDevices" role="group" aria-label="Raspored za uređaj">
      {(["desktop","tablet","mobile"] as const).map(id=>
        <button type="button" key={id} aria-pressed={target===id} aria-current={device===id?"true":undefined}
          onClick={()=>pick(id)}>{deviceNames[id]}</button>)}
    </div>
    <p>{target===device?"Uređuješ trenutačni prikaz.":"Ovaj raspored primijenit će se na drugoj širini zaslona."} {target==="desktop"?"Od 900 px.":target==="tablet"?"Od 641 do 899 px.":"Do 640 px."}</p>
    <div className="layoutActions"><LayoutActions target={target}/></div>
    <fieldset className="layoutChoices" disabled={value.locked}>
    <div className="extraRow" role="group" aria-label="Predlošci rasporeda">
      {([["Rokovi","header","timeline","tasks"],["Zadaci","tasks","header","timeline"],["Plan","timeline","tasks","header"]] as const).map(([title,...order])=>
        <button type="button" key={title} aria-pressed={order.join()===value.order.join()} onClick={()=>reflow({order})}>{title}</button>)}
    </div>
    <p>{value.locked?"Za promjene prvo otključaj raspored.":"Povuci redak ili ga pomakni strelicama."}</p>
    {value.order.map((key,i)=><Handle key={key} index={i} target={target}/>)}
    {target==="desktop" && <><label>Detalji na računalu
      <select value={value.side} onChange={e=>reflow({side:e.target.value as Settings["side"]})}>
        <option value="right">Desno</option><option value="left">Lijevo</option><option value="below">Ispod popisa</option>
      </select>
    </label>
    <label>Širina popisa
      <select value={value.width ?? ""} onChange={e=>reflow({width:(e.target.value || undefined) as Layout["width"]})}>
        <option value="slim">Uži popis</option><option value="">Zadana</option><option value="wide">Širi popis</option>
      </select>
    </label></>}
    <label>Visina redaka
      <select value={value.height ?? ""} onChange={e=>reflow({height:(e.target.value || undefined) as Layout["height"]})}>
        <option value="short">Niži</option><option value="">Zadani</option><option value="tall">Viši</option>
      </select>
    </label>
    {target==="desktop" && <><label>Prikaz zadataka
      <select value={value.grid?"grid":"list"} onChange={e=>reflow({grid:e.target.value==="grid"})}>
        <option value="list">Popis</option><option value="grid">Mreža</option>
      </select>
    </label>
    {value.grid && <p>Mreža se prilagođava prostoru. Za više stupaca postavi detalje ispod popisa.</p>}</>}
    {target===device && <button type="button" className="editOnDesk" onClick={e=>{
      edit(true);
      e.currentTarget.closest(".appearancePanel")?.querySelector<HTMLButtonElement>(".close")?.click();
      window.scrollTo({top:0,behavior:"instant"});
    }}>Uredi na stranici</button>}
    <button type="button" onClick={()=>reflow({order:original.order,side:"right",width:undefined,height:undefined,grid:undefined})}>Vrati raspored</button>
    </fieldset>
    {temporary && <p role="status">Promjene vrijede samo na ovoj stranici.</p>}
  </div>;
}
export { slots, type Slot };
