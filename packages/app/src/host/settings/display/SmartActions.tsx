"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {zagrebWall} from "@/lib/i18n/zagreb";
import {identify} from "./ScreenLooks";
import {useDesk} from "./DeskSettings";
import "./smart-actions.css";

const editorItems=["Raspored","Uredi element","Fokus"];
const pageItems=["Raspored","Uredi element","Pozadina","Tipografija","Ikone","Boje i akcenti","Stakleni prozori","Animacije","Sadržaj kartica","Razmaci i oblik","Uvećanje prikaza","Pristupačnost","Obavijesti","Radni prostori","Izgled po zaslonu","Pametne teme","Povijest izgleda","Moj račun","Sinkronizacija"];
const extra=["Vlastiti stil","Widgeti i prozori","Pametne radnje","Zaključavanje izgleda"];
const effects=["Mirni prikaz","Čitljiviji tekst","Naglašene poveznice"];
const devices=["Svi uređaji","Mobitel","Tablet","Računalo"];
type Rule={from:string;to:string;device:number;screen:string;effect:number};
type Prefs={auto:boolean;context:boolean;menu:string[];steps:string[];rules:Rule[]};
type Props={route:string;storage:string;runtime?:boolean;editor?:boolean};
const blank:Rule={from:"20:00",to:"07:00",device:0,screen:"",effect:0};
const clock=(s:string)=>typeof s==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function activeRule(rule:Rule,time:number,device:number,screen:string){
  const {hour,minute}=zagrebWall(time);
  const hhmm=String(hour).padStart(2,"0")+":"+String(minute).padStart(2,"0");
  const {from,to}=rule;
  return (!rule.device||rule.device===device)&&(!rule.screen||rule.screen===screen)&&
    (from<to?from<=hhmm&&hhmm<to:from<=hhmm||hhmm<to);
}
function get(key:string,items:string[]):Prefs{
  const fresh={auto:false,context:false,menu:items.slice(0,3),steps:[],rules:[]};
  try{
    const p=JSON.parse(localStorage.getItem(key)??"null");
    if(!p)return fresh;
    const valid=(arr:unknown)=>Array.isArray(arr)?arr.filter(x=>items.includes(x)).slice(0,12):[];
    return {auto:p.auto===true,context:p.context===true,menu:[...new Set<string>(valid(p.menu))],steps:valid(p.steps),
      rules:Array.isArray(p.rules)?p.rules.filter((r:Rule)=>r&&clock(r.from)&&clock(r.to)&&typeof r.screen==="string"&&
        Number.isInteger(r.device)&&devices[r.device]&&Number.isInteger(r.effect)&&effects[r.effect]).slice(0,6):[]};
  }catch{return fresh;}
}
const changed="ductura:smart-actions";
const operate="ductura:smart-sequence";
function openSection(name:string){
  const panel=document.querySelector<HTMLElement>(".appearancePanel");
  if(!panel||document.querySelector("dialog[open]:not([data-pair])"))return false;
  const motion=panel.querySelector<HTMLDetailsElement>(".motionCatalogue");
  const inline=!!panel.querySelector(".settingsLayout[data-all]");
  const button=Array.from(panel.querySelectorAll<HTMLButtonElement>("button.sectionLink")).find(el=>el.dataset.section===name);
  if(!inline){
    if(motion)motion.open=false;
    const current=panel.querySelector<HTMLButtonElement>(".settingsPart[data-current] button.sectionLink");
    if(current&&current!==button)current.click();
  }
  if(name==="Animacije"&&motion){
    motion.open=true;
    motion.querySelector("summary")?.focus();
    motion.scrollIntoView?.({block:"start"});
    return true;
  }
  if(!button)return false;
  if(inline)button.parentElement?.scrollIntoView?.({block:"start"});
  else if(button.getAttribute("aria-expanded")!=="true")button.click();
  if(inline)button.parentElement?.focus();else button.focus();
  return true;
}

export function SmartActions(props:Props){
  const id=props.storage+(props.editor?".editor":"")+".smartActions";
  return <Control key={id} {...props} id={id}/>;
}
function Control({route,id,runtime,editor}:Props&{id:string}){
  const items=[...(editor?editorItems:pageItems),...extra];
  const {device}=useDesk();
  const screen=identify(route,null);
  const [prefs,set]=useState(()=>get(id,items));
  const [rule,draft]=useState(blank);
  const [point,show]=useState<{x:number;y:number}>();
  const menu=useRef<HTMLDivElement>(null);
  const [message,tell]=useState("");
  const [now,tick]=useState(Date.now);
  const [slow,adapt]=useState(false);
  const [record,write]=useState<string[]|null>(null);
  const [play,step]=useState<number|null>(null);
  function save(changes:Partial<Prefs>){
    const value={...prefs,...changes};
    set(value);
    try{
      localStorage.setItem(id,JSON.stringify(value));
      window.dispatchEvent(new CustomEvent(changed,{detail:id}));
      tell("");
    }catch{tell("Postavke nije moguće spremiti u ovaj preglednik.");}
  }
  useEffect(()=>{
    function refresh(e:Event){
      if(e instanceof CustomEvent?e.detail===id:(e as StorageEvent).key===id)set(get(id,items));
    }
    window.addEventListener(changed,refresh);
    window.addEventListener("storage",refresh);
    return ()=>{window.removeEventListener(changed,refresh);window.removeEventListener("storage",refresh);};
  },[id]);
  useEffect(()=>{
    if(!prefs.rules.length)return;
    let timer:number;
    function refresh(){clearTimeout(timer);tick(Date.now());timer=window.setTimeout(refresh,60010-Date.now()%60000);}
    refresh();
    document.addEventListener("visibilitychange",refresh);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",refresh);};
  },[prefs.rules]);
  const matched=(r:Rule)=>activeRule(r,now,device==="mobile"?1:device==="tablet"?2:3,screen.key);
  const active=prefs.rules.filter(matched).map(r=>r.effect);
  if(prefs.auto&&slow)active.push(0);
  const tokens=active.join(" ");
  useEffect(()=>{
    if(!runtime||!tokens)return;
    const root=document.documentElement;
    root.dataset.smartRules=tokens;
    return ()=>{delete root.dataset.smartRules;};
  },[tokens,runtime]);
  useEffect(()=>{
    if(!runtime||!prefs.auto)return;
    const weak=navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=2;
    adapt(weak);
    if(weak)return;
    let frame=0,last=0;
    function sample(){
      if(frame||document.hidden||Date.now()-last<5000)return;
      last=Date.now();
      let previous=0,stalls=0,count=0;
      function measure(time:number){
        if(document.hidden){frame=0;return;}
        if(previous&&time-previous>38)stalls++;
        previous=time;
        if(++count<16)frame=requestAnimationFrame(measure);
        else{frame=0;adapt(stalls>=5);}
      }
      frame=requestAnimationFrame(measure);
    }
    document.addEventListener("pointerdown",sample);
    return ()=>{cancelAnimationFrame(frame);document.removeEventListener("pointerdown",sample);};
  },[prefs.auto,runtime]);
  useEffect(()=>{
    if(!runtime||!prefs.context||!prefs.menu.length)return;
    function context(e:MouseEvent){
      if(e.defaultPrevented||e.shiftKey||e.ctrlKey||e.metaKey||!window.getSelection()?.isCollapsed||
        !(e.target instanceof Element)||!e.target.closest('[data-page="true"],main')||
        e.target.closest('aside,nav,dialog,[role=dialog],a,button,input,textarea,select,[contenteditable],img,video,canvas,.editor-surface,[data-editor-chrome]'))return;
      e.preventDefault();
      show({x:Math.max(8,Math.min(e.clientX,window.innerWidth-240)),y:Math.max(8,Math.min(e.clientY,window.innerHeight-340))});
    }
    document.addEventListener("contextmenu",context);
    return ()=>document.removeEventListener("contextmenu",context);
  },[runtime,prefs.context,prefs.menu]);
  useEffect(()=>{
    if(!point)return;
    const old=document.activeElement;
    menu.current?.querySelector("button")?.focus();
    function outside(e:Event){if(!menu.current?.contains(e.target as Node))show(undefined);}
    function escape(e:KeyboardEvent){if(e.key==="Escape"){show(undefined);if(old instanceof HTMLElement)old.focus();}}
    document.addEventListener("keydown",escape);
    document.addEventListener("pointerdown",outside);
    document.addEventListener("focusin",outside);
    return ()=>{document.removeEventListener("keydown",escape);document.removeEventListener("pointerdown",outside);document.removeEventListener("focusin",outside);};
  },[point]);
  useEffect(()=>{
    if(!runtime)return;
    function start(e:Event){
      if(!(e instanceof CustomEvent)||e.detail.id!==id)return;
      if("play"===e.detail.action){write(null);step(0);}
      else{step(null);write([]);}
    }
    window.addEventListener(operate,start);
    return ()=>window.removeEventListener(operate,start);
  },[runtime,id]);
  useEffect(()=>{
    if(!record)return;
    function capture(e:Event){
      if(!(e.target instanceof Element)||!e.target.closest(".appearancePanel"))return;
      const link=e.target.closest<HTMLButtonElement>("button.sectionLink");
      const motion=e.target.closest(".motionCatalogue summary");
      const title=motion&&!motion.closest("details")?.open?"Animacije":
        link?.getAttribute("aria-expanded")==="false"?link.dataset.section:
          e.target.closest(".settingsPart[data-inline]")?.querySelector<HTMLButtonElement>("button.sectionLink")?.dataset.section;
      if(title&&items.includes(title))write(prev=>prev&&prev.length<12&&prev.at(-1)!==title?[...prev,title]:prev);
    }
    document.addEventListener("click",capture,true);
    return ()=>document.removeEventListener("click",capture,true);
  },[!!record]);
  useEffect(()=>{
    if(play===null)return;
    const name=prefs.steps[play];
    if(!name||!openSection(name)){step(null);return;}
    const timer=window.setTimeout(()=>step(play+1),1800);
    return ()=>clearTimeout(timer);
  },[play,prefs.steps]);
  useEffect(()=>{
    if(!runtime)return;
    write(null);step(null);show(undefined);
  },[route,runtime]);
  if(runtime)return typeof document==="undefined"?null:createPortal(<>
    {point&&<div className="smartContext" role="group" aria-label="Brze radnje" ref={menu} style={{left:point.x,insetBlockStart:point.y}}>
      {prefs.menu.map(name=><button type="button" key={name} onClick={()=>{
        show(undefined);window.dispatchEvent(new Event("ductura:appearance"));
        requestAnimationFrame(()=>requestAnimationFrame(()=>openSection(name)));
      }}>{name}</button>)}
    </div>}
    {(record||play!==null)&&<div className="smartRun" role="group" aria-label="Slijed postavki">
      <span aria-live="polite">{record?"Snimanje – "+record.length+" / 12":prefs.steps[play??0]}</span>
      {record&&<button type="button" disabled={!record.length} onClick={()=>{save({steps:record});write(null);}}>Spremi</button>}
      <button type="button" onClick={()=>{write(null);step(null);}}>{record?"Odustani":"Zaustavi"}</button>
    </div>}
  </>,document.body);
  return <div className="smartActions">
    <details open><summary>Pravila prikaza</summary>
      <p>Pravila se mogu kombinirati. Vrijeme je zagrebačko. Jednako vrijeme početka i kraja znači cijeli dan.</p>
      <div className="ruleTemplates" role="group" aria-label="Predlošci pravila">
        <button type="button" onClick={()=>draft(blank)}>Večer</button>
        <button type="button" onClick={()=>draft({...blank,from:"08:00",to:"16:00",effect:1})}>Čitanje</button>
        <button type="button" onClick={()=>draft({...blank,device:1,from:"00:00",to:"00:00",effect:2})}>Mobitel</button>
      </div>
      <div className="smartHours">
        <label>Od<input type="time" value={rule.from} onChange={e=>draft({...rule,from:e.target.value})}/></label>
        <label>Do<input type="time" value={rule.to} onChange={e=>draft({...rule,to:e.target.value})}/></label>
      </div>
      <label>Uređaj<select value={rule.device} onChange={e=>draft({...rule,device:+e.target.value})}>{devices.map((d,i)=><option value={i} key={d}>{d}</option>)}</select></label>
      <label>Aktivnost<select value={rule.screen} onChange={e=>draft({...rule,screen:e.target.value})}>
        <option value="">Sve stranice</option>{screen.key&&<option value={screen.key}>{screen.label||"Ova stranica"}</option>}</select></label>
      <label>Učinak<select value={rule.effect} onChange={e=>draft({...rule,effect:+e.target.value})}>{effects.map((d,i)=><option value={i} key={d}>{d}</option>)}</select></label>
      <output className="ruleResult">{effects[rule.effect]} – {rule.from===rule.to?"Cijeli dan":rule.from+" – "+rule.to} – {devices[rule.device]}</output>
      <button type="button" disabled={!clock(rule.from)||!clock(rule.to)||prefs.rules.length>=6||prefs.rules.some(r=>JSON.stringify(r)===JSON.stringify(rule))}
        onClick={()=>save({rules:[...prefs.rules,rule]})}>Dodaj pravilo – {prefs.rules.length} / 6</button>
      {prefs.rules.map((r,i)=><div className="smartRule" key={i}>
        <span><strong>{effects[r.effect]}</strong>{matched(r)?" – Aktivno":""}<br/>
        {r.from===r.to?"Cijeli dan":r.from+" – "+r.to} – {devices[r.device]} – {r.screen?identify(r.screen.slice(r.screen.indexOf(":")+1),null).label||"Odabrana stranica":"Sve stranice"}</span>
        <button type="button" onClick={()=>save({rules:prefs.rules.filter((_,k)=>k!==i)})}>Ukloni</button>
      </div>)}
    </details>
    <details><summary>Brzina prikaza</summary>
      <label><input type="checkbox" checked={prefs.auto} onChange={e=>save({auto:e.target.checked})}/>Automatska optimizacija</label>
      <p>Na sporijem uređaju ili kada prikaz zapinje, aplikacija privremeno skraćuje prijelaze i smanjuje zamućenje.</p>
    </details>
    <details><summary>Izbornik desnog klika</summary>
      <label><input type="checkbox" checked={prefs.context} onChange={e=>save({context:e.target.checked})}/>Uključi na praznom dijelu stranice</label>
      <p>Odaberi do 12 prečaca. Za izbornik preglednika drži Shift pri desnom kliku.</p>
      {items.map(name=><label key={name}><input type="checkbox" checked={prefs.menu.includes(name)} disabled={!prefs.menu.includes(name)&&prefs.menu.length>=12}
        onChange={e=>save({menu:e.target.checked?[...prefs.menu,name]:prefs.menu.filter(x=>x!==name)})}/>{name}</label>)}
    </details>
    <details><summary>Slijed postavki</summary>
      <p>Pokreni snimanje pa otvaraj kategorije. U prikazu Sve zajedno klikni unutar kategorije. Spremaju se samo nazivi posjećenih odjeljaka. Reprodukcija otvara odjeljke bez mijenjanja postavki.</p>
      <button type="button" onClick={e=>{
        window.dispatchEvent(new CustomEvent(operate,{detail:{id,action:"record"}}));
        e.currentTarget.closest(".settingsPart[data-current]")?.querySelector<HTMLButtonElement>(".sectionLink")?.click();
      }}>Snimi novi slijed</button>
      {!!prefs.steps.length&&<><p>{prefs.steps.join(" → ")}</p>
        <button type="button" onClick={()=>window.dispatchEvent(new CustomEvent(operate,{detail:{id,action:"play"}}))}>Pokreni slijed</button>
        <button type="button" onClick={()=>save({steps:[]})}>Ukloni slijed</button></>}
    </details>
    {message&&<p role="status">{message}</p>}
  </div>;
}
