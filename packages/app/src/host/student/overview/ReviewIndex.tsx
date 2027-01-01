"use client";
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { RailArt } from "@ductura/ui";
import { appHref } from "@/components/index";
import { createApi } from "@/client/api";
import type { Base } from "../../../bases";
import type { TaskRow } from "../home/model";
import { daysTo } from "../home/groups";
import { dueLabel, mayWrite } from "../peer-review/model";
import { readTasks, readReceived } from "../peer-review/read";
import look from "../look/look.module.css";
import { ReviewIcon } from "./ReviewIcon";
import { useRead } from "./Overview";
import css from "./Reviews.module.css";

const ReviewPage = lazy(() => import("../peer-review/ReviewPage"));
const tabs = ["Za recenziranje", "Primljene", "Završene"];
const empty = ["Trenutačno nemate radova za recenziranje.", "Još niste primili nijednu recenziju.", "Još nemate završenih recenzija."];
type Props = {base:Base; rows:readonly TaskRow[]};
type Item = {id:string; tab:number; status:string; date:string; label:string; work?:string; moderated?:boolean; reason?:string; criteria?:readonly string[]};
const norm = (value:string) => value.toLocaleLowerCase("hr").normalize("NFD").replace(/\p{M}/gu,"").replaceAll("đ","d");

// Project responses immediately. No review text, reviewer identity or received review IDs in the overview:
// only what the teacher asked this student to change and the names of the criteria already answered.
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
        return {id,status,date:task.dueAt,label:"Anonimni rad "+(i+1),tab:pending?0:2,...(pending?{work:task.taskId}:{}),
          ...(task.moderated?{moderated:true,criteria:(task.byRubric??[]).map(rubric=>rubric.label)}:{}),
          ...(task.moderated&&task.moderation==="returned"&&task.reason?{reason:task.reason}:{})};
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

const factory={course:"",status:"",date:"",order:"Prioritet",view:"Popis",group:"Automatski",side:true};
const VIEW_KEY="ductura-recenzije-prikaz";
/** The view the person made their own on this device; anything unreadable is the usual one. */
function readDefaults():typeof factory {
  try {
    const saved=JSON.parse(localStorage.getItem(VIEW_KEY)??"null") as Partial<typeof factory>|null;
    return {...factory,view:["Popis","Kompaktno","Mreža"].includes(saved?.view??"")?saved!.view!:factory.view,
      group:["Automatski","Kolegij","Bez grupa"].includes(saved?.group??"")?saved!.group!:factory.group,side:saved?.side!==false};
  } catch { return factory; }
}
const FILTERS=[["course","Kolegij"],["status","Status"],["date","Rok"]] as const;
const ORDER_ICON={Prioritet:"Prioritet","Najbliži rok":"time",Najnovije:"time",Naziv:"Naziv",Kolegij:"Kolegij",Popis:"Popis",Kompaktno:"Kompaktno",Mreža:"Mreža"} as const;
const stamp=(date:string)=>Number.isFinite(Date.parse(date))?dueLabel(date):"Bez datuma";
const dayFormat=new Intl.DateTimeFormat("hr-HR",{day:"numeric",month:"short",timeZone:"Europe/Zagreb"});
const shortStamp=(date:string)=>Number.isFinite(Date.parse(date))?dayFormat.format(new Date(date)):"Bez datuma";
type Tool = "Filtri"|"Poredaj"|"Prikaz";
function Reviews({base,rows,close}:Props & {close:()=>void}) {
  const [tab,choose]=useState(0);
  const [query,search]=useState("");
  const [menu,popup]=useState<Tool|null>(null);
  const [defaults,setDefaults]=useState(readDefaults);
  const [settings,update]=useState(defaults);
  const [filter,pickFilter]=useState<"course"|"status"|"date">("course");
  const [finding,find]=useState(false);
  const [writing,write]=useState<{id:string;work:string;title:string;line:string;dueAt:string}|null>(null);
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
  useEffect(()=>{back.current?.focus();},[detail,writing]);
  function options(field:Exclude<keyof typeof factory,"side">,title:string,choices:string[],reset?:string,heading=false) {
    return <section data-field={field} role="group" aria-label={title}>{heading&&<h3>{title}</h3>}{[...new Set(reset?["",...choices]:choices)].map(option=>
      <button key={option} type="button" aria-pressed={settings[field]===option}
        onClick={()=>{update({...settings,[field]:option});toggle([]);select("");}}>
        {option in ORDER_ICON&&(field==="order"||field==="view")&&<ReviewIcon name={ORDER_ICON[option as keyof typeof ORDER_ICON]}/>}
        <span>{option||reset}</span>{field!=="view"&&settings[field]===option&&<ReviewIcon name="check"/>}</button>)}</section>;
  }
  const route=chosen&&"/student/zadatak/"+encodeURIComponent(chosen.id)+"/recenzija-radova";
  if(writing) return <section className={css.writing} aria-label="Moje recenzije"><Suspense fallback={<p role="status">Učitavanje…</p>}>
    <ReviewPage assignmentId={writing.id} taskId={writing.work} from={{title:writing.title,line:writing.line,dueAt:writing.dueAt,
      back:sent=>{write(null);if(sent)retry(n=>n+1);}}}/></Suspense></section>;
  const dirty=menu==="Filtri"?!!(settings.course||settings.status||settings.date):menu==="Poredaj"?settings.order!==factory.order:
    settings.view!==factory.view||settings.group!==factory.group||!settings.side;
  const own=settings.view!==defaults.view||settings.group!==defaults.group||settings.side!==defaults.side;
  const restore=()=>{
    if(menu==="Prikaz"){try{localStorage.removeItem(VIEW_KEY);}catch{/* the view still changes */}setDefaults(factory);}
    update({...settings,...(menu==="Filtri"?{course:"",status:"",date:""}:menu==="Poredaj"?{order:factory.order}:{group:factory.group,view:factory.view,side:true})});
  };
  return <section className={css.screen} aria-label="Moje recenzije" onKeyDown={e=>{
    if(e.key!=="Escape")return;
    e.stopPropagation();e.preventDefault();
    if(menu){popup(null);tools.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();}
    else if(query)search("");else goBack();
  }}>
    <div className={css.heading}>
      <button type="button" ref={back} aria-label={detail?"Moje recenzije":"Moji zadaci"} title={detail?"Moje recenzije":"Moji zadaci"} onClick={goBack}><ReviewIcon name="back"/></button>
      {!detail&&<><h1>Moje recenzije</h1>
        <button type="button" className={css.find} aria-label="Pretraži" aria-expanded={finding} onClick={()=>find(!finding)}><ReviewIcon name="search"/></button>
        <div className={css.search} data-open={finding||!!query||undefined}><ReviewIcon name="search"/>
          <input type="search" aria-label="Pretraži recenzije" placeholder="Traži recenzije" value={query} onChange={e=>{search(e.target.value);toggle([]);}}/></div></>}
    </div>
    {!detail&&<>
      <div role="group" aria-label="Vrsta recenzije" className={css.tabs} style={{"--pos":tab} as CSSProperties}>{tabs.map((name,i)=>
        <button type="button" key={name} aria-pressed={i===tab} onClick={()=>{
          choose(i);select("");toggle([]);popup(null);update({...defaults,view:settings.view,group:settings.group,side:settings.side});
        }}>{name} <b>{value?String(value.items.filter(x=>x.tab===i).length)+(value.partial?"+":""):"–"}</b></button>)}</div>
      <div className={css.tools} ref={tools}>
        {(["Filtri","Poredaj","Prikaz"] as const).map(tool=><button type="button" key={tool} aria-expanded={menu===tool}
          onClick={()=>popup(menu===tool?null:tool)}><ReviewIcon name={tool}/>{tool}</button>)}
        {menu&&<section aria-label={menu} className={css.menu} style={{"--col":["Filtri","Poredaj","Prikaz"].indexOf(menu)} as CSSProperties}>
          <div className={css.line}><h2>{menu}</h2><small>{result.length} od {all.length}</small><button type="button" aria-label="Zatvori" onClick={()=>popup(null)}><ReviewIcon name="close"/></button></div>
          {menu==="Filtri"&&<div className={css.filter} role="group" aria-label="Vrsta filtra">{FILTERS.map(([key,label])=>
            <button type="button" key={key} aria-pressed={filter===key} onClick={()=>pickFilter(key)}>{label}{settings[key]&&<i/>}</button>)}</div>}
          <div className={css.inside}>
            {menu==="Filtri"?filter==="course"?options("course","Kolegij",all.map(x=>x.row.course),"Svi kolegiji")
              :filter==="status"?options("status","Status",all.map(x=>x.status),"Svi statusi")
              :options("date","Rok",all.map(x=>x.dateGroup),"Svi rokovi")
            :menu==="Poredaj"?options("order","Redoslijed",["Prioritet",tab?"Najnovije":"Najbliži rok","Naziv","Kolegij"]):<>
              {options("view","Raspored",["Popis","Kompaktno","Mreža"])}
              {options("group","Grupiranje",["Automatski","Kolegij","Bez grupa"],undefined,true)}
              {!small&&settings.view!=="Mreža"&&<button type="button" className={css.switch} aria-pressed={settings.side} onClick={()=>update({...settings,side:!settings.side})}><ReviewIcon name="side"/><span>Bočni detalji</span><i/></button>}
            </>}
          </div>
          <footer>
            {menu==="Prikaz"&&<button type="button" disabled={!own} onClick={()=>{
              const {view,group,side}=settings;
              try{localStorage.setItem(VIEW_KEY,JSON.stringify({view,group,side}));}catch{/* kept until the page closes */}
              setDefaults({...factory,view,group,side});
            }}>Postavi kao zadano</button>}
            <button type="button" disabled={!dirty} onClick={restore}><ReviewIcon name="reset"/>{menu==="Filtri"?"Očisti filtre":"Vrati zadano"}</button>
          </footer>
        </section>}
      </div>
      {notice}
      {value?.partial&&<p role="status">Prikazan je samo dio recenzija. Brojke označuju učitane stavke. <button type="button" onClick={()=>retry(n=>n+1)}>Pokušaj ponovno</button></p>}
      {value&&!result.length&&<p className={css.empty} role="status">{all.length||query?<>Nema rezultata za taj odabir. <button type="button" onClick={()=>{update(defaults);search("");toggle([]);}}>Očisti filtre</button></>:value.partial?"Nema dostupnih rezultata.":empty[tab]}</p>}
    </>}
    <div className={css.layout} data-split={!single&&!!chosen} data-view={settings.view}>
      {!detail&&<div>{[...groups].map(([name,items])=><div key={name} className={css.group}>
        {name&&<button className={css.fold} type="button" aria-expanded={!fold.includes(name)} onClick={()=>toggle(fold.includes(name)?fold.filter(k=>k!==name):[...fold,name])}>{name} <b>{items.length}</b><ReviewIcon name="right"/></button>}
        {!fold.includes(name)&&items.map(x=><button key={x.key} type="button" className={css.row} aria-current={x===chosen} onClick={()=>select(x.key)}>
          <span><strong>{x.row.title}</strong><small>{x.row.course} / {x.label}</small></span>
          <span className={css.end}><small data-late={x.late||undefined}>{x.late?"Rok prošao, ":""}{shortStamp(x.date)}</small>
            {x.reason?<small className={css.reason}>{x.reason}</small>:(tab||settings.group!=="Automatski")&&<small>{x.status}</small>}</span><ReviewIcon name="right"/></button>)}
      </div>)}</div>}
      {chosen&&route&&<article className={css.details} aria-label="Detalji recenzije">
        <div className={css.line}><span className={css.state} data-kind={chosen.status==="Za doradu"?"rev":chosen.status==="Odobreno"?"ok":undefined}>{chosen.status}</span><div className={css.nav}>
          <button type="button" aria-label="Prethodna recenzija" disabled={position<1} onClick={()=>select(visible[position-1]!.key)}><ReviewIcon name="left"/></button>
          {position+1} / {visible.length}
          <button type="button" aria-label="Sljedeća recenzija" disabled={position+1>=visible.length} onClick={()=>select(visible[position+1]!.key)}><ReviewIcon name="right"/></button>
        </div></div>
        <h2>{chosen.row.title}</h2><p>{chosen.row.course} / {chosen.label}</p>
        <p className={css.date}><RailArt name="calendar"/>{tab===1?"Primljeno: ":chosen.late?"Rok je prošao, ":"Rok: "}{stamp(chosen.date)}</p>
        {chosen.reason&&<section><h3>Nastavnik traži doradu</h3><p className={css.told}>{chosen.reason}</p></section>}
        {chosen.late&&<section><h3>Recenzija je još otvorena</h3><p>Pisanje je dostupno. Mogućnost predaje provjerava se pri slanju.</p></section>}
        {!!chosen.criteria?.length&&<section className={css.rubric}><div className={css.line}><h3>Ispunjeni kriteriji</h3><span>{chosen.criteria.length}</span></div>
          <ul>{chosen.criteria.map(name=><li key={name}><ReviewIcon name="check"/>{name}</li>)}</ul></section>}
        <a className={css.action} href={appHref(base,route+(chosen.work?"/rad/"+encodeURIComponent(chosen.work):tab===1?"/primljene":""))}
          onClick={e=>{
            // A plain click opens the review here; a new tab and a copied address keep working.
            if(!chosen.work||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
            e.preventDefault();popup(null);
            write({id:chosen.id,work:chosen.work,title:chosen.row.title,line:chosen.row.course+", "+chosen.label,dueAt:chosen.date});
          }}>
          {chosen.work?chosen.status==="Za doradu"?"Doradi osvrt":"Napiši osvrt":tab===1?"Primljene recenzije":"Dodijeljene recenzije"}<ReviewIcon name="next"/></a>
        <p className={css.private}><RailArt name="rights"/><span>{chosen.moderated?"Uputu nastavnika vidite samo Vi. Autor vidi odobreni osvrt bez Vašeg imena. ":""}Recenzija je anonimna i ne ulazi u ocjenu.</span></p>
      </article>}
    </div>
  </section>;
}

export function ReviewIndex({base,rows}:Props){
  const [host,setHost]=useState<HTMLElement|null>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const [waiting,count]=useState<number|null>(null);
  const ids=rows.map(row=>row.id).join();
  // The number beside the button waits until the page itself has been read, and is read again after the reviews close.
  useEffect(()=>{
    if(host||!ids)return;
    let live=true;
    const timer=setTimeout(()=>void readIndex(ids.split(","),[false],createApi(),()=>live)
      .then(({items})=>{if(live)count(items.filter(item=>item.tab===0).length);},()=>undefined),1500);
    return()=>{live=false;clearTimeout(timer);};
  },[ids,host]);
  return <section><button type="button" className={`${look.btn} ${css.open}`} ref={trigger} aria-expanded={!!host} aria-label="Moje recenzije"
    title={waiting?`Moje recenzije (${waiting})`:"Moje recenzije"} data-count={waiting||undefined} aria-description={waiting?`Za recenziranje: ${waiting}`:undefined}
    onClick={e=>setHost(e.currentTarget.closest<HTMLElement>("[data-task-desk]")??e.currentTarget.parentElement)}><RailArt name="comment"/><span>Recenzije</span></button>
    {host&&createPortal(<Reviews base={base} rows={rows} close={()=>{setHost(null);requestAnimationFrame(()=>trigger.current?.focus());}}/>,host)}</section>;
}
