"use client";
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore} from "react";
import {createPortal} from "react-dom";
import {watchScreen} from "./screen-changes";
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
      assignmentTotal:"Broj zadataka", record:"Zapis o predaji", revision:"Broj revizije",
    },
  },
  admin: {
    title: "Pregled ustanove i kolegiji", fields: {
      intro:"Uvod u pregled", notes:"Objašnjenja uz brojke", students:"Broj upisanih na kolegij", holder:"Nositelj kolegija", team:"Nastavni tim",
    },
  },
  operator: {
    title: "Nadzor sustava", fields: {
      healthInfo:"Opis urednog stanja sustava", institutions:"Ustanove s aktivnim sesijama", latest:"Vrijeme posljednjeg događaja", memory:"Potrošnja memorije",
    },
  },
} as const;
const additions={
  instructor:"Nastavnik",deadline:"Točan rok",workState:"Status rada",edited:"Posljednja izmjena",
  feedback:"Stanje komentara",words:"Broj riječi",urgency:"Prioritet prema roku",
} as const;
type Added=keyof typeof additions;
const added=Object.keys(additions) as Added[];
type Space=keyof typeof groups;
type Extra=`field:${string}`;
type Field="remaining"|Added|Extra|{ [R in Space]:keyof typeof groups[R]["fields"] }[Space];
type Preferences=Partial<Record<Space,Field[]>>&{added?:Added[]};
type Props={storage:string;route:string;role?:string|null};
function spaceFor({role,route}:Props):Space {
  if(role && Object.hasOwn(groups,role))return role as Space;
  if(role==="institution_admin")return "admin";
  const path=route.split(/[?#]/)[0]??"";
  if(/\/operater(\/|$)/.test(path))return "operator";
  if(/\/ustanova(\/|$)/.test(path))return "admin";
  return /\/nastavnik(\/|$)/.test(path)?"teacher":"student";
}

// Only static, explicitly tagged metadata is eligible. Never infer a key from text, ids or URLs.
const forbidden="h1,h2,h3,h4,h5,h6,header,summary,label,button,a,input,select,textarea,details,form,[onclick],[contenteditable],[aria-live],[role=heading],[role=button],[role=link],[role=alert],[role=alertdialog],[role=status],[data-title],[data-action]";
const excluded="aside,nav,dialog,[role=dialog],[role=navigation],[data-sidebar],[data-side-shell-nav],.appearancePanel,.quickAppearance,.ProseMirror,[data-submitted-text],[data-work-scroll],[data-editor-chrome]";
function validSlug(slug:string){
  return slug.length<=44 && /^[a-z]+(?:-[a-z]+)*$/.test(slug) &&
    !/(^|-)(id|uuid|title|heading|action|actions|alert|warning|error|status|button|link|name|email|password|token|key|naslov|radnja|upozorenje)(-|$)/.test(slug);
}
function extra(value:unknown):value is Extra {
  return typeof value==="string"&&value.startsWith("field:")&&validSlug(value.slice(6));
}
type Detail={id:Extra;label:string;el:HTMLElement};
function discover():Detail[]{
  const rows:Detail[]=[];
  const labels=new Map<string,string>();
  for (const el of document.querySelectorAll<HTMLElement>("[data-appearance-field][data-appearance-label]")){
    const slug=el.dataset.appearanceField??"";
    const label=el.dataset.appearanceLabel?.trim()??"";
    if(!validSlug(slug)||!label||label.length>60||!el.matches("span,p,small,time,dd,div,em")||
      !el.closest("main,[role=main],[data-page=true]")||el.closest(excluded+","+forbidden)||
      el.hasAttribute("tabindex")||el.querySelector(forbidden+",[data-appearance-field],[tabindex]")||el.onclick) continue;
    if(!labels.has(slug)&&labels.size>=32)continue;
    labels.set(slug,labels.has(slug)&&labels.get(slug)!==label?"":label);
    rows.push({id:`field:${slug}`,label,el});
  }
  return rows.filter(row=>labels.get(row.id.slice(6))===row.label);
}
function useDetails(hidden:readonly Field[],route:string,space:Space){
  const [rows,setRows]=useState<Detail[]>([]);
  useEffect(()=>{
    let frame=0;
    function scan(){
      frame=0;
      const next=discover();
      setRows(old=>old.length===next.length&&old.every((row,i)=>row.el===next[i]?.el&&row.id===next[i]?.id&&row.label===next[i]?.label)?old:next);
    }
    function refresh(){if(!frame)frame=requestAnimationFrame(scan);}
    const subscription=watchScreen(refresh,["data-appearance-field","data-appearance-label","aria-live","tabindex","onclick","data-title","data-action"]);
    scan();
    return ()=>{subscription.disconnect();if(frame)cancelAnimationFrame(frame);};
  },[route,space]);
  useEffect(()=>{
    const marked=rows.filter(({id})=>hidden.includes(id));
    for (const {el} of marked)el.setAttribute("data-appearance-field-hidden","");
    return ()=>{for(const {el} of marked)el.removeAttribute("data-appearance-field-hidden");};
  },[rows,hidden]);
  return Array.from(new Map(rows.map(({id,label})=>[id,label])));
}

function read(key:string):Preferences {
  const clean:Preferences={};
  try {
    const raw=JSON.parse(localStorage.getItem(key)??"null");
    if(Array.isArray(raw?.added))clean.added=added.filter(id=>raw.added.includes(id));
    for(const space of Object.keys(groups) as Space[]) {
      const row=raw?.[space];
      if(!Array.isArray(row))continue;
      const hidden=(Object.keys(groups[space].fields) as Field[]).filter(field=>row.includes(field));
      if(space==="student"&&row.includes("remaining"))hidden.push("remaining");
      hidden.push(...new Set(row.filter(extra).slice(0,128)));
      if(hidden.length)clean[space]=hidden;
    }
  } catch { /* Default to showing all details. */ }
  return clean;
}

// The panel and the cards are siblings. Publish only optional field names, never card data.
const empty:readonly Field[]=[];
let visiblePage=empty;
let addedPage=empty;
const listeners=new Set<()=>void>();
function subscribe(listener:()=>void) {
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
function publish(hidden:readonly Field[],enabled:readonly Field[]=empty) {
  if(visiblePage===hidden&&addedPage===enabled)return;
  addedPage=enabled;
  visiblePage=hidden;
  for(const notify of listeners)notify();
}
export function useHiddenCardFields(){
  return useSyncExternalStore(subscribe,()=>visiblePage,()=>empty);
}

export function useAdditionalTaskFields(){
  return useSyncExternalStore(subscribe,()=>addedPage,()=>empty);
}
type Box={x:number;y:number;w:number;h:number};
const tileIndex:Record<string,number>={healthInfo:1,institutions:2,latest:3,memory:4};
function fieldElements(id:Field) {
  const tile=tileIndex[id];
  const selector=tile?'[data-card-tiles~="'+id+'"] > figure:nth-child('+tile+') > [role=group] > p:nth-child(2)':
    '[data-card-detail="'+id+'"]';
  return extra(id)?discover().filter(row=>row.id===id).map(row=>row.el):Array.from(document.querySelectorAll<HTMLElement>(selector));
}
// A temporary, read-only view over the real page. Nothing from the page enters storage.
function FieldPreview({id,label,shown,close,apply}:{id:Field;label:string;shown:boolean;close:()=>void;apply:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [boxes,setBoxes]=useState<Box[]>([]);
  useLayoutEffect(()=>{
    const layer=dialog.current!;
    const previous=document.activeElement;
    layer.showModal();
    let frame=0;
    function measure(){
      frame=0;
      const next:Box[]=[];
      for(const el of fieldElements(id)){
        if(el.closest(excluded+",[hidden],[role=alert],[aria-live=assertive]")||el.checkVisibility?.({opacityProperty:true,visibilityProperty:true})===false)continue;
        const rect=el.getBoundingClientRect();
        const x=Math.max(rect.left-3,3),y=Math.max(rect.top-2,3);
        const w=Math.min(rect.right+3,innerWidth-3)-x,h=Math.min(rect.bottom+2,innerHeight-3)-y;
        if(w>=8&&h>=8)next.push({x,y,w,h});
        if(next.length===48)break;
      }
      setBoxes(next);
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    const watch=watchScreen(schedule,["data-card-detail","data-card-tiles","data-appearance-field","data-appearance-label","data-appearance-field-hidden"]);
    schedule();
    window.addEventListener("resize",schedule);
    window.addEventListener("scroll",schedule,true);
    return ()=>{
      watch.disconnect();cancelAnimationFrame(frame);
      window.removeEventListener("resize",schedule);window.removeEventListener("scroll",schedule,true);
      layer.close();
      if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
    };
  },[id]);
  const above=boxes.length>0&&boxes[0]!.y>innerHeight/2;
  const mask="path(evenodd, 'M0 0 H"+innerWidth+" V"+innerHeight+" H0 Z "+
    boxes.map(box=>"M"+box.x+" "+box.y+"h"+box.w+"v"+box.h+"h-"+box.w+"z").join(" ")+"')";
  return createPortal(<dialog data-element-editor="" className="cardPreview" aria-label="Pregled podatka na karticama" ref={dialog} onCancel={event=>{event.preventDefault();close();}}>
    {boxes.length>0&&<div className="cardPreviewHaze" style={{clipPath:mask}}/>}
    {boxes.map((box,i)=><div className="cardPreviewOutline" key={i} style={{left:box.x,insetBlockStart:box.y,width:box.w,height:box.h}}/>)}
    <div className="cardPreviewBar" data-above={above}>
      <strong>{label}</strong>
      <small role="status">{boxes.length?(shown?"Trenutno prikazano":"Privremeno prikazano"):"Podatak nije u vidljivom dijelu stranice."}</small>
      <button type="button" onClick={close}>Natrag</button>
      <button type="button" onClick={apply}>{shown?"Sakrij":"Prikaži"}</button>
    </div>
  </dialog>,document.body);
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
  const [selected,spot]=useState<Field>();
  const [temporary,warn]=useState(false);
  const group=groups[space];

  const [tasks,onTasks]=useState(false);
  useEffect(()=>{
    if(space!=="student"){onTasks(false);return;}
    let frame=0;
    const refresh=()=>{frame=0;onTasks(!!document.querySelector("[data-task-layout]"));};
    refresh();
    const observer=watchScreen(()=>{if(!frame)frame=requestAnimationFrame(refresh);},["data-task-layout"]);
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);};
  },[space,props.route]);
  const hidden=useMemo(()=>{
    const base=saved.key===key?saved.data[space]??empty:empty;
    return tasks&&space==="student"?[...base,...added.filter(id=>!saved.data.added?.includes(id))]:base;
  },[saved,key,tasks,space]);
  const visible=useMemo(()=>selected?hidden.filter(field=>field!==selected):trial??hidden,[selected,trial,hidden]);
  const extras=useDetails(visible,props.route,space);
  const fields=[...Object.entries(group.fields),...(tasks&&space==="student"?[["remaining","Preostalo vrijeme"],...Object.entries(additions)]:[]),...extras] as [Field,string][];
  const count=fields.filter(([id])=>hidden.includes(id)).length;
  useEffect(()=>{
    if(selected&&extra(selected)&&!extras.some(([id])=>id===selected))spot(undefined);
  },[selected,extras]);
  useEffect(()=>{
    const refresh=()=>{set({key,data:read(key)});preview(undefined);warn(false);};
    const sync=(event:StorageEvent)=>{if(event.key===key || event.key===null)refresh();};
    refresh();
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key]);
  useEffect(()=>{preview(undefined);spot(undefined);},[key,space,props.route]);
  const clear=useCallback(()=>{preview(undefined);spot(undefined);},[]);
  useLayoutEffect(()=>{
    if(tasks&&space==="student")publish(visible.filter(id=>!Object.hasOwn(additions,id)),added.filter(id=>!visible.includes(id)));
    else publish(visible);
  },[visible,space,tasks]);
  useEffect(()=>()=>publish(empty),[]);
  function save(next:Field[]){
    spot(undefined);
    const data={...(saved.key===key?saved.data:read(key))};
    if(tasks&&space==="student"){
      const enabled=added.filter(id=>!next.includes(id));
      if(enabled.length)data.added=enabled;
      else delete data.added;
      next=next.filter(id=>!Object.hasOwn(additions,id));
    }
    if(next.length)data[space]=next;
    else delete data[space];
    preview(undefined);
    set({key,data});
    try{
      if(Object.keys(data).length)localStorage.setItem(key,JSON.stringify(data));
      else localStorage.removeItem(key);
      window.dispatchEvent(new CustomEvent("ductura:visual-change",{detail:key}));
      warn(false);
    }catch{warn(true);}
  }
  const hint=(fields.length-count)+" / "+fields.length;
  const control=<fieldset className="cardFields">
    <legend>Sadržaj kartica</legend>
    <PreviewCleanup clear={clear}/>
    <div className="cardCount"><strong>{group.title}</strong><span aria-live="polite">{hint}</span></div>
    <small>Ikona oka pokazuje gdje se podatak nalazi. Naslovi, upozorenja i radnje ostaju vidljivi.</small>
    {fields.map(([id,label],index)=>{
      const checked=!hidden.includes(id);
      const next=checked?[...hidden,id]:hidden.filter(item=>item!==id);
      return <div key={id} className="cardFieldRow">
        {id==="instructor"&&<><strong>Dodatno na zadatku</strong><small>Prikazuju se samo dostupni podaci. Prioritet se određuje prema roku.</small></>}
        {extras.length>0&&index===fields.length-extras.length&&<strong>Na ovoj stranici</strong>}
        <button type="button" role="switch" aria-checked={checked} data-card-option={id}
        onPointerEnter={e=>{if(e.pointerType==="mouse")preview(next);}}
        onPointerLeave={()=>preview(undefined)} onClick={()=>save(next)}>
        {label}<i aria-hidden="true"/>
        </button>
        <button type="button" className="cardFind" aria-haspopup="dialog" aria-label={"Pronađi na stranici, "+label} title="Pronađi na stranici"
          onClick={()=>{preview(undefined);spot(id);}}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
          </svg>
        </button>
        {selected===id&&<FieldPreview id={id} label={label} shown={checked} close={clear} apply={()=>save(next)}/>}
      </div>;
    })}
    <div className="cardActions">
      <button type="button" disabled={count===fields.length} onClick={()=>save([...new Set([...hidden,...fields.map(([id])=>id)])])}>Samo osnovno</button>
      <button type="button" disabled={!count} onClick={()=>save(hidden.filter(id=>!fields.some(([field])=>field===id)))}>Prikaži sve</button>
    </div>
    <button type="button" onClick={()=>save([...hidden.filter(id=>!fields.some(([field])=>field===id)),...fields.filter(([id])=>!hidden.includes(id)).map(([id])=>id)])}>Obrni odabir</button>
    {temporary && <small role="status">Promjena vrijedi samo na otvorenoj stranici.</small>}
  </fieldset>;
  return {control,hint};
}
