"use client";

import {useEffect, useMemo, useState, useSyncExternalStore} from "react";
import {identify} from "./ScreenLooks";
import "./editor-layout.css";

const groups = {
  student: {history:"Poništi i ponovi", text:"Oblikovanje teksta", blocks:"Popisi i citati"},
  mentor: {history:"Povijest rada", scale:"Veličina teksta", voice:"Čitanje naglas", comment:"Komentar"}
};
type Kind=keyof typeof groups;
const sizes={small:"16 px",normal:"Zadana",large:"20 px"};
type Size=keyof typeof sizes;
type Layout={order:string[];size:Size};
type Settings=Record<Kind,Layout>;
const defaults:Settings={
  student:{order:Object.keys(groups.student),size:"normal"},
  mentor:{order:Object.keys(groups.mentor),size:"normal"}
};
function validate(kind:Kind,value:unknown):Layout {
  if (!value || typeof value!=="object") return defaults[kind];
  const {order,size}=value as Partial<Layout>;
  const ids=defaults[kind].order;
  return {order:Array.isArray(order)&&order.length===ids.length&&ids.every(id=>order.includes(id))?order:ids,
    size:size==="small"||size==="large"?size:"normal"};
}
function read(key:string):Settings {
  try {
    const value=JSON.parse(localStorage.getItem(key)??"null");
    return {student:validate("student",value?.student),mentor:validate("mentor",value?.mentor)};
  } catch {return defaults;}
}
function custom(kind:Kind,value:Layout) {
  return value.size!=="normal" || value.order.some((id,index)=>defaults[kind].order[index]!==id);
}

// The workspace and the settings host are siblings. Publish only validated toolbar preferences.
let active=defaults;
const listeners=new Set<()=>void>();
function subscribe(notify:()=>void) {
  listeners.add(notify);
  return ()=>{listeners.delete(notify);};
}
function publish(settings:Settings) {
  active=settings;
  for (const kind of ["student","mentor"] as const) {
    const attribute="data-editor-icons-"+kind;
    const size=settings[kind].size;
    if (size==="normal") document.documentElement.removeAttribute(attribute);
    else document.documentElement.setAttribute(attribute,size);
  }
  listeners.forEach(notify=>notify());
}
export function useToolbarGroupOrder(kind:Kind) {
  const {order}=useSyncExternalStore(subscribe,()=>active[kind],()=>defaults[kind]);
  return function arrange<T extends {id:string}>(rows:readonly T[]):T[] {
    // Reorder only the available groups. Preserve fixed slots, hidden commands and keyboard order.
    if (order.every((id,i)=>defaults[kind].order[i]===id)) return [...rows];
    const movable=order.flatMap(id=>rows.filter(row=>row.id===id));
    let index=0;
    return rows.map(row=>order.includes(row.id)?movable[index++]!:row);
  };
}

export function useEditorLayout({storage,route,role}:{storage:string;route:string;role?:string|null}) {
  const key=storage+".editor-layout";
  const screen=useMemo(()=>identify(route,role).key,[route,role]);
  const kind:Kind=screen==="teacher:/nastavnik/rad/[id]"?"mentor":"student";
  const editor=kind==="mentor"||screen==="student:/student/skica/[skicaId]"||screen==="student:/student/radni-prostor/[assignmentId]";
  const [saved,setSaved]=useState<{key:string;value:Settings}>();
  const settings=useMemo(()=>saved?.key===key?saved.value:read(key),[key,saved]);
  useEffect(()=>{
    function refresh(event:StorageEvent) {
      if (event.key===key||event.key===null) setSaved({key,value:read(key)});
    }
    window.addEventListener("storage",refresh);
    return ()=>{window.removeEventListener("storage",refresh);publish(defaults);};
  },[key]);
  useEffect(()=>publish(editor?settings:defaults),[settings,key,editor]);
  if (!editor) return {control:null,hint:""};
  const current=settings[kind];
  const labels:Record<string,string>=groups[kind];
  function save(next:Layout) {
    const value={...settings,[kind]:next};
    setSaved({key,value});
    try {
      if(custom("student",value.student)||custom("mentor",value.mentor)) localStorage.setItem(key,JSON.stringify(value));
      else localStorage.removeItem(key);
    } catch { /* Continue with this session’s preference. */ }
  }
  function move(index:number,delta:number) {
    const order=[...current.order];
    const target=index+delta;
    if(target<0||target>=order.length)return;
    order.splice(target,0,...order.splice(index,1));
    save({...current,order});
  }
  const control=<div className="editorLayout">
    <p>{kind==="student"?"U radnom prostoru stil odlomka i izbornik Više ostaju na svojim mjestima.":"U prikazu rada uživo prikazuju se samo dostupni alati za čitanje."}</p>
    <strong>Redoslijed skupina</strong>
    <div aria-live="polite">
      {current.order.map((id,index)=><div className="editorGroup" key={id}>
        <span>{index+1}. {labels[id]}</span>
        <button type="button" aria-label={"Pomakni gore, "+labels[id]} aria-disabled={index===0} onClick={()=>move(index,-1)}>↑</button>
        <button type="button" aria-label={"Pomakni dolje, "+labels[id]} aria-disabled={index===current.order.length-1} onClick={()=>move(index,1)}>↓</button>
      </div>)}
    </div>
    <strong>Veličina ikona</strong>
    <div className="editorChoices" role="group" aria-label="Veličina ikona">
      {(Object.keys(sizes) as Size[]).map(size=><button type="button" key={size} aria-pressed={current.size===size} onClick={()=>save({...current,size})}>{sizes[size]}</button>)}
    </div>
    <button type="button" disabled={!custom(kind,current)} onClick={()=>save(defaults[kind])}>Vrati zadani raspored i veličinu</button>
  </div>;
  return {control,hint:custom(kind,current)?"Prilagođeno":"Zadano"};
}
