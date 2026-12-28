"use client";
import {useContext,useEffect,useMemo,useRef,useState} from "react";
import {zagrebEpochMs,zagrebWall} from "@/lib/i18n/zagreb";
import {Appearance,SetAppearance} from "./LookState";
import {useLockedTheme} from "./theme-lock";
import "./smart-theme.css";

type Schedule={enabled:boolean;light:string;dark:string;until?:number;manual?:string};
const initial:Schedule={enabled:false,light:"07:00",dark:"19:00"};
const time=(s:unknown):s is string=>typeof s==="string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
function read(key:string):Schedule{
  try {
    const row=JSON.parse(localStorage.getItem(key)??"null") as Schedule|null;
    if(row && time(row.light) && time(row.dark) && row.light!==row.dark){
      const schedule:Schedule={enabled:row.enabled===true,light:row.light,dark:row.dark};
      if(schedule.enabled && typeof row.until==="number" && row.until>Date.now() && row.until<=Date.now()+25*3600000 &&
          row.manual && ["dark","light","system"].includes(row.manual)){
        schedule.until=row.until;
        schedule.manual=row.manual;
      }
      return schedule;
    }
  }catch{ /* Local storage can be disabled. */ }
  return initial;
}
function slot(schedule:Schedule,now:Date){
  const epoch=now.getTime();
  const {year,month,day}=zagrebWall(epoch);
  const boundary=(offset:number,time:string)=>{
    const date=new Date(Date.UTC(year,month-1,day+offset)).toISOString().slice(0,10);
    // In March a skipped minute starts at 03:00. In October use the first occurrence.
    return zagrebEpochMs(date+"T"+time)??zagrebEpochMs(date+"T03:00")!;
  };
  const upcoming=(time:string)=>{
    const today=boundary(0,time);
    return today>epoch?today:boundary(1,time);
  };
  const light=upcoming(schedule.light),dark=upcoming(schedule.dark);
  const isLight=dark<light || (dark===light && schedule.dark<schedule.light);
  return {theme:isLight?"light":"dark",next:isLight?schedule.dark:schedule.light,until:Math.min(light,dark)};
}

export function useSmartTheme(storage:string){
  const key=storage+".schedule";
  const loaded=useMemo(()=>read(key),[key]);
  const [state,setState]=useState({key,value:loaded});
  const config=state.key===key?state.value:loaded;
  const [temporary,warn]=useState(false);
  const [next,setNext]=useState("");
  const profile=useContext(Appearance);
  const apply=useContext(SetAppearance);
  const locked=useLockedTheme()!==null;
  const current=useRef({profile,apply});
  current.current={profile,apply};
  const expected=useRef<string|null>(null);
  const valid=time(config.light)&&time(config.dark)&&config.dark!==config.light;
  const running=valid && config.enabled && !locked;
  function save(value:Schedule){
    expected.current=null;
    setState({key,value});
    if(!time(value.light)||!time(value.dark)||value.dark===value.light)return;
    try{
      if(value===initial)localStorage.removeItem(key);
      else localStorage.setItem(key,JSON.stringify(value));
      window.dispatchEvent(new CustomEvent("ductura:visual-change",{detail:key}));
      warn(false);
    }catch{warn(true);}
  }
  useEffect(()=>{
    const sync=(event:StorageEvent)=>{
      if(event.key!==key && event.key!==null)return;
      expected.current=null;
      setState({key,value:read(key)});
    };
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key]);
  useEffect(()=>{
    expected.current=null;
    if(!running)return;
    let timer:number;
    function tick(){
      window.clearTimeout(timer);
      const now=new Date();
      const segment=slot(config,now);
      const pause=config.until && config.manual && config.until>now.getTime();
      const wanted=pause ? config.manual! : segment.theme;
      const {profile,apply}=current.current;
      expected.current=wanted;
      if(profile.theme!==wanted)apply?.({...profile,theme:wanted});
      setNext(segment.next);
      // Recheck the institution clock after sleep or a daylight saving transition.
      const boundary=pause ? config.until! : segment.until;
      timer=window.setTimeout(tick,Math.min(60000,Math.max(1,boundary-now.getTime())));
    }
    // Wait for AppearanceProvider to restore all appearance fields before changing the theme.
    timer=window.setTimeout(tick,0);
    window.addEventListener("focus",tick);
    document.addEventListener("visibilitychange",tick);
    return ()=>{
      window.clearTimeout(timer);
      window.removeEventListener("focus",tick);
      document.removeEventListener("visibilitychange",tick);
    };
  },[key,config,running]);
  useEffect(()=>{
    if(!running || !expected.current || profile.theme===expected.current)return;
    save({...config,manual:profile.theme,until:slot(config,new Date()).until});
  },[profile.theme]);
  const paused=config.until!==undefined && config.until>Date.now();
  function revise(patch:Partial<Schedule>){
    save({...config,...patch,until:undefined,manual:undefined});
  }
  const clock=(field:"light"|"dark",name:string)=><label>{name}
    <input type="time" required value={config[field]} aria-invalid={!valid}
      onChange={event=>revise({[field]:event.currentTarget.value})}/>
  </label>;
  const control=<section className="smartTheme" aria-label="Raspored teme">
    <button className="windowGlass" type="button" role="switch" aria-checked={config.enabled} disabled={locked}
      onClick={()=>config.enabled&&!valid?save(initial):revise({enabled:!config.enabled})}>
      Tema prema dobu dana<span aria-hidden="true"/>
    </button>
    {locked?<small>Ustanova je zaključala temu.</small>:config.enabled&&<>
      <small>Vrijeme u Zagrebu</small>
      <div>{clock("light","Svijetla od")}{clock("dark","Tamna od")}</div>
      {!valid?<small role="alert">Unesi dva različita vremena.</small>:
        paused?<button type="button" className="extraToggle" onClick={()=>revise({})}>Nastavi raspored, ručno do {next}</button>:
        <small>Ručni odabir vrijedi do sljedeće promjene{next?" u "+next:""}.</small>}
    </>}
    {temporary&&<small role="status">Promjena vrijedi samo dok je stranica otvorena.</small>}
  </section>;
  return {control,enabled:config.enabled,reset:()=>save(initial)};
}
