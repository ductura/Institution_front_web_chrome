"use client";
import {useEffect,useRef,useState} from "react";
import "./look-history.css";

type Entry={time:number; raw:string};
function load(key:string):Entry[]{
  try{
    const rows:unknown=JSON.parse(localStorage.getItem(key)??"[]");
    if(Array.isArray(rows))return rows.slice(0,12).filter(r=>r && Number.isSafeInteger(r.time) &&
      r.time>0 && r.time<8640000000000000 && typeof r.raw==="string" && r.raw.length<=524288);
  }catch{ /* Keep the current look usable without browser storage. */ }
  return [];
}

export function useLookHistory(key:string,raw:string,ready:boolean){
  const [state,set]=useState(()=>({key,entries:load(key),temporary:false}));
  const last=useRef<{key:string;raw:string}|null>(null);
  useEffect(()=>{
    const sync=(e:StorageEvent)=>{
      if(e.key===key||e.key===null){
        last.current=null;
        set({key,entries:load(key),temporary:false});
      }
    };
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key]);
  useEffect(()=>{
    if(state.key!==key){
      last.current=null;
      set({key,entries:load(key),temporary:false});
      return;
    }
    const before=last.current;
    last.current=ready?{key,raw}:null;
    if(!ready||before?.key!==key||before.raw===raw)return;
    const entries=[{raw:before.raw,time:Date.now()},...state.entries.filter(r=>r.raw!==before.raw)].slice(0,12);
    try{
      localStorage.setItem(key,JSON.stringify(entries));
      set({key,entries,temporary:false});
    }catch{set({key,entries,temporary:true});}
  },[key,ready,raw,state]);
  return state.key===key?state:{key,entries:[],temporary:false};
}

const date=new Intl.DateTimeFormat("hr-HR",{timeZone:"Europe/Zagreb",day:"numeric",month:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"});
export function LookHistory({history,names,details,compare,restore}:{
  history:ReturnType<typeof useLookHistory>;names:string[];
  details:(raw:string)=>string; compare:(raw?:string)=>void;restore:(raw:string)=>void;
}){
  const [index,pick]=useState(0);
  const [before,show]=useState(false);
  const row=history.entries[index]??history.entries[0];
  const latest=useRef(compare);
  latest.current=compare;
  useEffect(()=>()=>latest.current(),[row]);
  useEffect(()=>{show(false);},[row]);
  if(!row)return <p>Ovdje će se pojaviti prethodne verzije čim promijeniš izgled.</p>;
  const preview=(on:boolean)=>{show(on);compare(on?row.raw:undefined);};
  return <section className="lookHistory" onBlur={e=>{
    if(before&&!e.currentTarget.contains(e.relatedTarget as Node|null))preview(false);
  }} onKeyDown={e=>{if(e.key==="Escape"&&before){e.preventDefault();preview(false);}}}>
    <small>Posljednjih 12 izmjena u ovoj temi na uređaju.</small>
    <div className="historyRows" role="group" aria-label="Prethodne verzije">
      {history.entries.map(({time,raw},i)=><button key={i} type="button" aria-pressed={history.entries[i]===row}
        onClick={()=>{preview(false);pick(i);}}>
        <strong>{names[i]}</strong><span>{date.format(time)}</span>
      </button>)}
    </div>
    <p>{details(row.raw)}</p>
    <div className="extraRow" role="group" aria-label="Usporedba izgleda">
      <button type="button" aria-pressed={before} onClick={()=>preview(true)}>Prije</button>
      <button type="button" aria-pressed={!before} onClick={()=>preview(false)}>Sada</button>
    </div>
    <small role="status">{before?"Pregled prethodne verzije. Promjene nisu spremljene.":"Prikazan je trenutačni izgled."}</small>
    <button type="button" className="restoreVersion" onClick={()=>{preview(false);pick(0);restore(row.raw);}}>Vrati ovu verziju</button>
    {history.temporary&&<small>Povijest je dostupna samo dok je stranica otvorena.</small>}
  </section>;
}
