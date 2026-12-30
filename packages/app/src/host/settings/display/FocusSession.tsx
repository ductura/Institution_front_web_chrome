"use client";
import { completionColor } from "@ductura/ui";
import {useEffect,useState} from "react";
import "./focus-session.css";

const modes={
  reading:{label:"Čitanje",minutes:25,detail:"Alati za pisanje povlače se u pozadinu dok čitaš."},
  writing:{label:"Pisanje",minutes:45,detail:"Istaknuto aktivno polje i jasniji pokazivač teksta."},
  review:{label:"Pregled",minutes:20,detail:"Jasniji rokovi, komentari i odabrane stavke."},
};
type Mode=keyof typeof modes;
type Session={mode:Mode;quiet:boolean;minimal?:boolean;total:number;end:number;paused:number};
type Props={storage:string;route:string;role?:string|null};
const minute=60000;
const remaining=(value:Session)=>value.paused || Math.max(0,value.end-Date.now());
function read(key:string):Session|null{
  try {
    const row=JSON.parse(sessionStorage.getItem(key)??"null") as Session|null;
    if(row && typeof row.mode==="string" && Object.hasOwn(modes,row.mode) &&
      typeof row.quiet==="boolean" && Number.isSafeInteger(row.total) && row.total>=minute && row.total<=120*minute &&
      Number.isSafeInteger(row.end) && Number.isSafeInteger(row.paused) && row.paused>=0 &&
      (row.paused===0 || row.end===0) && remaining(row)>0 && remaining(row)<=row.total)return row;
  }catch{ /* A timer can run without browser storage. */ }
  return null;
}

function Countdown({value,compact}:{value:Session;compact?:boolean}){
  const [,refresh]=useState(0);
  useEffect(()=>{
    if(value.paused)return;
    const id=window.setInterval(()=>refresh(n=>n+1),1000);
    return ()=>window.clearInterval(id);
  },[value.paused]);
  const left=remaining(value);
  const seconds=Math.ceil(left/1000);
  const clock=<span role="timer" aria-label="Preostalo vrijeme">{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</span>;
  if(compact)return clock;
  return <div className="focusClock">
    <strong>{modes[value.mode].label}{value.paused?" (pauza)":""}</strong>
    {clock}
    <progress style={{ accentColor: completionColor(value.total-left, value.total) }} aria-label="Proteklo vrijeme" value={Math.max(0,value.total-left)} max={value.total}/>
  </div>;
}

// A focus session is local to this tab. The saved appearance is never changed or restored
// from a stale snapshot; ending focus reveals the latest preferences, even after navigation.
export function useFocusSession({storage,route,role}:Props){
  const key=storage+".focus";
  const preferred:Mode=role==="teacher" || role==="operator" || role==="admin" || role==="institution_admin" ? "review" :
    /\/(pisanje|uredi|editor|radni-prostor|skica)(\/|$)/.test(route) ? "writing" : "reading";
  const [record,setRecord]=useState(()=>({key,value:read(key)}));
  const active=record.key===key?record.value:null;
  const [mode,pick]=useState<Mode>(active?.mode??preferred);
  const [minutes,duration]=useState(active?active.total/minute:modes[preferred].minutes);
  const [quiet,mute]=useState(active?.quiet??false);
  const [minimal,simplify]=useState(active?.minimal===true);
  const [finished,done]=useState(false);
  const [temporary,warn]=useState(false);
  const running=active!==null && !active.paused;
  useEffect(()=>{
    if(record.key===key)return;
    const value=read(key);
    setRecord({key,value});
    pick(value?.mode??preferred);
    duration(value?value.total/minute:modes[preferred].minutes);
    mute(value?.quiet??false);
    simplify(value?.minimal===true);
    done(false);
  },[key,record.key,preferred]);
  useEffect(()=>{
    if(record.key!==key)return;
    try{
      if(active)sessionStorage.setItem(key,JSON.stringify(active));
      else sessionStorage.removeItem(key);
      warn(false);
    }catch{warn(true);}
  },[active,key,record.key]);
  useEffect(()=>{
    if(!running)return;
    const root=document.documentElement;
    root.dataset.focusSession=active.mode;
    if(active.minimal===true)root.dataset.focusMinimal="true";
    if(active.quiet)root.dataset.focusQuiet="true";
    const expire=()=>{
      if(Date.now()>=active.end){
        setRecord({key,value:null});
        done(true);
      }
    };
    const timer=window.setTimeout(expire,remaining(active));
    document.addEventListener("visibilitychange",expire);
    window.addEventListener("focus",expire);
    return ()=>{
      delete root.dataset.focusSession;
      delete root.dataset.focusQuiet;
      delete root.dataset.focusMinimal;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange",expire);
      window.removeEventListener("focus",expire);
    };
  },[active,key,running]);
  const save=(value:Session|null)=>{setRecord({key,value});done(false);};
  const pause=()=>{if(active)save(running?
    {...active,end:0,paused:Math.max(1,remaining(active))}:
    {...active,end:Date.now()+active.paused,paused:0});};
  const indicator=active?<div className="focusIndicator" role="group" aria-label="Rad u fokusu" data-paused={!running||undefined}>
    <strong>{running?"Fokus":"Pauza"}</strong>
    <Countdown value={active} compact/>
    <button type="button" aria-label={running?"Pauziraj fokus":"Nastavi fokus"} onClick={pause}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d={running?"M3 2h3v12H3zM10 2h3v12h-3z":"M4 2l10 6-10 6z"}/></svg>
    </button>
    <button type="button" onClick={()=>save(null)}>Završi</button>
  </div>:null;
  const control=<section className="focusSession" aria-label="Rad u fokusu">
    {!active&&<small>Odaberi koliko dugo želiš raditi uz manje ometanja. Sat ostaje na zaslonu i kad zatvoriš postavke.</small>}
    {active?<Countdown value={active}/>:<>
      <div className="focusChoices" role="group" aria-label="Način rada">
        {(Object.keys(modes) as Mode[]).map(name=>
          <button key={name} type="button" aria-pressed={mode===name}
            onClick={()=>{pick(name);duration(modes[name].minutes);done(false);}}>{modes[name].label}</button>)}
      </div>
      <label>Trajanje <span aria-hidden="true">{minutes} min</span>
        <input type="range" min="5" max="120" step="5" value={minutes} aria-valuetext={minutes+" min"}
          onChange={event=>duration(event.currentTarget.valueAsNumber)}/>
      </label>
    </>}
    <small>{modes[mode].detail} Animacije su smanjene dok traje fokus.</small>
    <button className="windowGlass" type="button" role="switch" aria-checked={quiet}
      onClick={()=>{mute(!quiet);if(active)save({...active,quiet:!quiet});}}>
      Utišaj manje važne obavijesti<span aria-hidden="true"/>
    </button>
    {quiet&&<small>Poruke, rokovi i upozorenja ostaju vidljivi. Novosti kolegija i upitnika čekaju u obavijestima.</small>}
    <button className="windowGlass" type="button" role="switch" aria-checked={minimal}
      onClick={()=>{simplify(!minimal);if(active)save({...active,minimal:!minimal});}}>
      Sakrij dodatne podatke<span aria-hidden="true"/>
    </button>
    {minimal&&<small>Privremeno sakrij pojedinosti kartica i postotke uz poglavlja. Pauza ih odmah vraća.</small>}
    {active?<div className="focusActions">
      <button type="button" onClick={pause}>{running?"Pauziraj":"Nastavi"}</button>
      <button type="button" disabled={active.total>=120*minute} onClick={()=>{
        duration(minutes+5);
        save({...active,total:active.total+5*minute,...(running?{end:active.end+5*minute}:{paused:active.paused+5*minute})});
      }}>+5 min</button>
      <button type="button" onClick={()=>save(null)}>Završi</button>
    </div>:<button className="focusBegin" type="button" onClick={()=>
      save({mode,quiet,minimal,total:minutes*minute,end:Date.now()+minutes*minute,paused:0})}>Pokreni fokus</button>}
    {finished&&<small role="status">Vrijeme je isteklo. Fokus je završen.</small>}
    {temporary&&active&&<small role="status">Fokus vrijedi do ponovnog učitavanja stranice.</small>}
  </section>;
  return {control,indicator,hint:active?(running?modes[active.mode].label:"Pauza"):"Isključeno"};
}
