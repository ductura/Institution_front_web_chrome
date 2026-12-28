"use client";
import {useEffect, useState, useSyncExternalStore} from "react";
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
      record:"Zapis o predaji", revision:"Broj revizije",
    },
  },
  admin: {
    title: "Pregled ustanove i kolegiji", fields: {
      intro:"Uvod u pregled", notes:"Objašnjenja uz brojke", students:"Broj upisanih na kolegij", holder:"Nositelj kolegija",
    },
  },
  operator: {
    title: "Nadzor sustava", fields: {
      institutions:"Ustanove s aktivnim sesijama", latest:"Vrijeme posljednjeg događaja", memory:"Potrošnja memorije",
    },
  },
} as const;
type Space=keyof typeof groups;
type Extra=`field:${string}`;
type Field=Extra|{ [R in Space]:keyof typeof groups[R]["fields"] }[Space];
type Preferences=Partial<Record<Space,Field[]>>;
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
    for(const space of Object.keys(groups) as Space[]) {
      const row=raw?.[space];
      if(!Array.isArray(row))continue;
      const hidden=(Object.keys(groups[space].fields) as Field[]).filter(field=>row.includes(field));
      hidden.push(...new Set(row.filter(extra).slice(0,128)));
      if(hidden.length)clean[space]=hidden;
    }
  } catch { /* Default to showing all details. */ }
  return clean;
}

// The panel and the cards are siblings. Publish only optional field names, never card data.
const empty:readonly Field[]=[];
let visiblePage=empty;
const listeners=new Set<()=>void>();
function subscribe(listener:()=>void) {
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
function publish(hidden:readonly Field[]) {
  if(visiblePage===hidden)return;
  visiblePage=hidden;
  for(const notify of listeners)notify();
}
export function useHiddenCardFields(){
  return useSyncExternalStore(subscribe,()=>visiblePage,()=>empty);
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
  const [temporary,warn]=useState(false);
  const group=groups[space];

  const hidden=saved.key===key ? saved.data[space]??empty : empty;
  const extras=useDetails(trial??hidden,props.route,space);
  const fields=[...Object.entries(group.fields),...extras] as [Field,string][];
  const count=fields.filter(([id])=>hidden.includes(id)).length;
  useEffect(()=>{
    const refresh=()=>{set({key,data:read(key)});preview(undefined);warn(false);};
    const sync=(event:StorageEvent)=>{if(event.key===key || event.key===null)refresh();};
    refresh();
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key]);
  useEffect(()=>{preview(undefined);},[space,props.route]);
  useEffect(()=>{publish(trial??hidden);},[trial,hidden]);
  useEffect(()=>()=>publish(empty),[]);
  function save(next:Field[]){
    const data={...saved.data};
    if(next.length)data[space]=next;
    else delete data[space];
    preview(undefined);
    set({key,data});
    try{
      if(Object.keys(data).length)localStorage.setItem(key,JSON.stringify(data));
      else localStorage.removeItem(key);
      warn(false);
    }catch{warn(true);}
  }
  const hint=(fields.length-count)+" / "+fields.length;
  const control=<fieldset className="cardFields">
    <legend>Sadržaj kartica</legend>
    <PreviewCleanup clear={preview}/>
    <strong>{group.title}</strong>
    <small>Odaberi dodatne podatke. Naslovi, upozorenja i radnje ostaju vidljivi.</small>
    {fields.map(([id,label])=>{
      const checked=!hidden.includes(id);
      const next=checked?[...hidden,id]:hidden.filter(item=>item!==id);
      return <button key={id} type="button" role="switch" aria-checked={checked} data-card-option={id}
        onPointerEnter={e=>{if(e.pointerType==="mouse")preview(next);}}
        onPointerLeave={()=>preview(undefined)} onClick={()=>save(next)}>
        {label}<i aria-hidden="true"/>
      </button>;
    })}
    <div>
      <button type="button" disabled={count===fields.length} onClick={()=>save([...new Set([...hidden,...fields.map(([id])=>id)])])}>Samo osnovno</button>
      <button type="button" disabled={!count} onClick={()=>save(hidden.filter(id=>!fields.some(([field])=>field===id)))}>Prikaži sve</button>
    </div>
    {temporary && <small role="status">Promjena vrijedi samo na otvorenoj stranici.</small>}
  </fieldset>;
  return {control,hint};
}
