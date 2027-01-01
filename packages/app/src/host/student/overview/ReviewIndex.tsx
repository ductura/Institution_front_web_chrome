"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { appHref } from "@/components/index";
import { createApi } from "@/client/api";
import type { Base } from "../../../bases";
import type { TaskRow } from "../home/model";
import { daysTo } from "../home/groups";
import { mayWrite } from "../peer-review/model";
import { readTasks, readReceived } from "../peer-review/read";
import look from "../look/look.module.css";
import { useRead } from "./Overview";
import css from "./Reviews.module.css";

const tabs = ["Za recenziranje", "Primljene", "Završene"];
const empty = ["Trenutačno nemate radova za recenziranje.", "Još niste primili nijednu recenziju.", "Još nemate završenih recenzija."];
type Props = {base:Base; rows:readonly TaskRow[]};
type Item = {id:string; tab:number; status:string; date:string; label:string; work?:string};
const norm = (value:string) => value.toLocaleLowerCase("hr").normalize("NFD").replace(/\p{M}/gu,"").replaceAll("đ","d");

// Project responses immediately. No review text, reviewer identity or received review IDs in the overview.
async function readIndex(ids:readonly string[], modes:readonly boolean[], call=createApi(), active=()=>true) {
  const jobs = ids.flatMap(id=>modes.map(received=>({id,received})));
  const items:Item[][] = [];
  let partial=false, next=0, expired=false;
  async function worker() {
    while (active() && !expired && next<jobs.length) {
      const index=next++;
      const {id,received}=jobs[index]!;
      const result=received ? await readReceived(call,id) : await readTasks(call,id);
      if (result.kind==="signedOut") { expired=true; throw 401; }
      if (result.kind!=="ok") { partial=true; continue; }
      const view=result.view;
      items[index]="tasks" in view ? view.tasks.map((task,i)=>{
        const pending=mayWrite(view,task);
        const status=pending ? task.moderation==="returned" ? "Za doradu" : "Za recenziranje"
          : task.response ? "Autor je odgovorio" : task.moderation==="approved" ? "Odobreno"
          : task.moderation==="awaiting" ? "Čeka pregled" : task.state==="submitted" ? "Predano" : "Zaključeno";
        return {id,status,date:task.dueAt,label:"Anonimni rad "+(i+1),tab:pending?0:2,...(pending?{work:task.taskId}:{})};
      }) : view.reviews.map((review,i)=>({
        id,tab:1,status:review.response?"Odgovoreno":review.moderated?"Bez odgovora":"Primljeno",
        date:review.submittedAt,label:"Recenzija "+(i+1),
      }));
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  return {items:items.flat(),partial};
}

export async function reviewCounts(ids:readonly string[], received:boolean, call=createApi()) {
  const {items,partial}=await readIndex(ids,[received],call);
  const counts=new Map<string,number>();
  for (const {id} of items) counts.set(id,(counts.get(id)??0)+1);
  return {counts,partial};
}

const defaults={course:"",status:"",date:"",order:"Prioritet",view:"Popis",group:"Automatski",side:true};
const stamp=(date:string)=>Number.isFinite(Date.parse(date))?new Date(date).toLocaleDateString("hr-HR",{timeZone:"Europe/Zagreb"}):"Bez datuma";
type Tool = "Filtri"|"Poredaj"|"Prikaz";
function Reviews({base,rows,close}:Props & {close:()=>void}) {
  const [tab,choose]=useState(0);
  const [query,search]=useState("");
  const [menu,popup]=useState<Tool|null>(null);
  const [settings,update]=useState(defaults);
  const [selected,select]=useState("");
  const [fold,toggle]=useState<string[]>([]);
  const [revision,retry]=useState(0);
  const [small,resize]=useState(()=>window.matchMedia?.("(max-width:899px)").matches??false);
  const back=useRef<HTMLButtonElement>(null);
  const tools=useRef<HTMLDivElement>(null);
  const generation=useRef(0);
  const byId=new Map(rows.map(row=>[row.id,row]));
  const ids=[...byId.keys()];
  const {value,notice}=useRead(()=>{
    const token=++generation.current;
    return readIndex(ids,[false,true],createApi(),()=>token===generation.current);
  },JSON.stringify([revision,ids]));
  useEffect(()=>{
    const media=window.matchMedia?.("(max-width:899px)");
    const change=()=>resize(media.matches);
    const outside=(e:PointerEvent)=>{if(!tools.current?.contains(e.target as Node)) popup(null);};
    document.addEventListener("pointerdown",outside);
    media?.addEventListener?.("change",change);
    return ()=>{
      generation.current++;
      document.removeEventListener("pointerdown",outside);
      media?.removeEventListener?.("change",change);
    };
  },[]);
  const now=Date.now();
  const all=(value?.items??[]).filter(item=>item.tab===tab).map(item=>{
    const row=byId.get(item.id)!;
    const days=daysTo(item.date,now);
    const late=!tab&&Date.parse(item.date)<now;
    const group=tab?item.status:item.status==="Za doradu"?"Potrebna dorada":late?"Rok je prošao":
      days===null?"Bez roka":days===0?"Danas":days<=7?"Sljedećih sedam dana":"Kasnije";
    const dateGroup=days===null?"Bez datuma":late?"Rok je prošao":days>=0&&days<=7?"Idućih 7 dana":"Ostalo";
    return {...item,row,group,dateGroup,late,key:JSON.stringify([row.id,item.label])};
  });
  const result=all.filter(x=>(!settings.course||settings.course===x.row.course)&&(!settings.status||settings.status===x.status)
    &&(!settings.date||settings.date===x.dateGroup)&&norm([x.row.title,x.row.course,x.label,x.status].join(" ")).includes(norm(query.trim())))
    .sort((a,b)=>{
      if(settings.order==="Naziv") return a.row.title.localeCompare(b.row.title,"hr");
      if(settings.order==="Kolegij") return a.row.course.localeCompare(b.row.course,"hr");
      if(settings.order==="Prioritet"&&a.status!==b.status) {
        const diff=Number(b.status==="Za doradu")-Number(a.status==="Za doradu");
        if(diff) return diff;
      }
      return (tab?-1:1)*(Date.parse(a.date)-Date.parse(b.date));
    });
  const groups=new Map<string,typeof result>();
  for(const item of result) {
    const key=settings.group==="Bez grupa"?"":settings.group==="Kolegij"?item.row.course:item.group;
    const list=groups.get(key)??[];
    list.push(item); groups.set(key,list);
  }
  const visible=[...groups].filter(([key])=>!fold.includes(key)).flatMap(([,items])=>items);
  const single=small||!settings.side||settings.view==="Mreža";
  const chosen=visible.find(x=>x.key===selected)??(single?undefined:visible[0]);
  const detail=single&&!!chosen;
  const position=chosen?visible.indexOf(chosen):-1;
  const goBack=()=>{if(detail)select("");else close();};
  useEffect(()=>{back.current?.focus();},[detail]);
  function options(field:Exclude<keyof typeof defaults,"side">,title:string,choices:string[],reset?:string) {
    return <fieldset><legend>{title}</legend>{[...new Set(reset?["",...choices]:choices)].map(option=>
      <button key={option} type="button" aria-pressed={settings[field]===option}
        onClick={()=>{update({...settings,[field]:option});toggle([]);select("");}}>{option||reset}</button>)}</fieldset>;
  }
  const route=chosen&&"/student/zadatak/"+encodeURIComponent(chosen.id)+"/recenzija-radova";
  return <section className={css.screen} aria-label="Moje recenzije" onKeyDown={e=>{
    if(e.key!=="Escape")return;
    e.stopPropagation();e.preventDefault();
    if(menu){popup(null);tools.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();}
    else if(query)search("");else goBack();
  }}>
    <div className={css.heading}>
      <button type="button" ref={back} aria-label={detail?"Moje recenzije":"Moji zadaci"} onClick={goBack}>←</button>
      {!detail&&<><h1>Moje recenzije</h1><input type="search" aria-label="Pretraži recenzije" placeholder="Pretraži" value={query} onChange={e=>{search(e.target.value);toggle([]);}}/></>}
    </div>
    {!detail&&<>
      <div role="group" aria-label="Vrsta recenzije" className={css.tabs}>{tabs.map((name,i)=>
        <button type="button" key={name} aria-pressed={i===tab} onClick={()=>{
          choose(i);select("");toggle([]);popup(null);update({...defaults,view:settings.view,group:settings.group,side:settings.side});
        }}>{name} <b>{value?String(value.items.filter(x=>x.tab===i).length)+(value.partial?"+":""):"–"}</b></button>)}</div>
      <div className={css.tools} ref={tools}>
        {(["Filtri","Poredaj","Prikaz"] as const).map(tool=><button type="button" key={tool} aria-expanded={menu===tool}
          onClick={()=>popup(menu===tool?null:tool)}>{tool}</button>)}
        {menu&&<section aria-label={menu} className={css.menu}>
          <div className={css.line}><h3>{menu}</h3><span>{result.length} od {all.length}</span><button type="button" aria-label="Zatvori" onClick={()=>popup(null)}>×</button></div>
          {menu==="Filtri"?<>
            {options("course","Kolegij",all.map(x=>x.row.course),"Svi kolegiji")}
            {options("status","Stanje",all.map(x=>x.status),"Sva stanja")}
            {options("date","Datum",all.map(x=>x.dateGroup),"Svi datumi")}
          </>:menu==="Poredaj"?options("order","Redoslijed",["Prioritet",tab?"Najnovije":"Najbliži rok","Naziv","Kolegij"]):<>
            {options("view","Raspored",["Popis","Kompaktno","Mreža"])}
            {options("group","Grupiranje",["Automatski","Kolegij","Bez grupa"])}
            {!small&&settings.view!=="Mreža"&&<button type="button" aria-pressed={settings.side} onClick={()=>update({...settings,side:!settings.side})}>Bočni pregled</button>}
          </>}
          <div className={css.line}><button type="button" onClick={()=>update({...settings,...(menu==="Filtri"?{course:"",status:"",date:""}:menu==="Poredaj"?{order:defaults.order}:{group:defaults.group,view:defaults.view,side:true})})}>Vrati zadano</button>
            <button type="button" onClick={()=>popup(null)}>Gotovo</button></div>
        </section>}
      </div>
      {notice}
      {value?.partial&&<p role="status">Prikazan je samo dio recenzija. Brojke označuju učitane stavke. <button type="button" onClick={()=>retry(n=>n+1)}>Pokušaj ponovno</button></p>}
      {value&&!result.length&&<p className={css.empty} role="status">{all.length||query?<>Nema rezultata za taj odabir. <button type="button" onClick={()=>{update(defaults);search("");toggle([]);}}>Očisti filtre</button></>:value.partial?"Nema dostupnih rezultata.":empty[tab]}</p>}
    </>}
    <div className={css.layout} data-split={!single&&!!chosen} data-view={settings.view}>
      {!detail&&<div>{[...groups].map(([name,items])=><div key={name} className={css.group}>
        {name&&<button className={css.fold} type="button" aria-expanded={!fold.includes(name)} onClick={()=>toggle(fold.includes(name)?fold.filter(k=>k!==name):[...fold,name])}>{name} <b>{items.length}</b> {fold.includes(name)?"›":"⌄"}</button>}
        {!fold.includes(name)&&items.map(x=><button key={x.key} type="button" className={css.row} aria-current={x===chosen} onClick={()=>select(x.key)}>
          <span><strong>{x.row.title}</strong><small>{x.row.course} / {x.label}</small></span>
          <span><small>{x.late?"Rok prošao, ":""}{stamp(x.date)}</small>{(!tab||settings.group!=="Automatski")&&<small>{x.status}</small>}</span>›</button>)}
      </div>)}</div>}
      {chosen&&route&&<article className={css.details}>
        <div className={css.line}><span>{chosen.status}</span><div>
          <button type="button" aria-label="Prethodna recenzija" disabled={position<1} onClick={()=>select(visible[position-1]!.key)}>‹</button>
          {position+1} / {visible.length}
          <button type="button" aria-label="Sljedeća recenzija" disabled={position+1>=visible.length} onClick={()=>select(visible[position+1]!.key)}>›</button>
        </div></div>
        <h2>{chosen.row.title}</h2><p>{chosen.row.course} / {chosen.label}</p>
        <p>{tab===1?"Primljeno":"Rok"}, {stamp(chosen.date)}</p>
        {chosen.late&&<p>Recenzija je još otvorena. Mogućnost predaje provjerava se pri slanju.</p>}
        <a href={appHref(base,route+(chosen.work?"/rad/"+encodeURIComponent(chosen.work):tab===1?"/primljene":""))}>
          {chosen.work?chosen.status==="Za doradu"?"Doradi recenziju":"Napiši recenziju":tab===1?"Primljene recenzije":"Dodijeljene recenzije"} →</a>
        <small>Recenzija je anonimna i ne ulazi u ocjenu.</small>
      </article>}
    </div>
  </section>;
}

export function ReviewIndex({base,rows}:Props){
  const [host,setHost]=useState<HTMLElement|null>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  return <section><button type="button" className={look.btn + " " + css.launchReviews} ref={trigger} title="Moje recenzije" aria-label="Moje recenzije" aria-expanded={!!host}
    onClick={e=>setHost(e.currentTarget.closest<HTMLElement>("[data-task-desk]")??e.currentTarget.parentElement)}>
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M7 3h10a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5h-5l-5 3v-3a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5Z" fill="currentColor"/>
        <path d="M7 9h10M7 13h7" stroke="var(--bg)" strokeWidth="1.6" strokeLinecap="round"/>
      </svg>
      <span>Recenzije</span>
    </button>
    {host&&createPortal(<Reviews base={base} rows={rows} close={()=>{setHost(null);requestAnimationFrame(()=>trigger.current?.focus());}}/>,host)}</section>;
}
