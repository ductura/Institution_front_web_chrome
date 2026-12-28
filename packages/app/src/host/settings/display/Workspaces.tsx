"use client";
import {useEffect,useState} from "react";
import "./appearance-workspaces.css";
import type {PageType} from "./PageType";
import type {Reading} from "./ReadingSettings";
import type {PageShape} from "./PageShape";

const presets = {
  write: ["Pisanje", "Focus, Lora i prored 1,5 za dulje pisanje.", "M5 19h4L20 8l-4-4L5 15zM13 7l4 4M4 22h16"],
  learn: ["Učenje", "Minimal i Inter s jasnijim fokusom i podcrtanim poveznicama.", "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"],
  teach: ["Nastava", "Compact i Manrope s gušćim redcima za više zadataka na zaslonu.", "M3 4h18v13H3zM12 17v4M8 21h8M7 9h10M7 12h6"],
  review: ["Pregled", "Glass i Source Serif 4 s jačim kontrastom teksta i širim razmakom slova.", "M5 3h14v18H5zM9 8h6M9 13l2 2 4-4"],
  read: ["Čitanje", "Literata s proredom 1,75 i većim slovima za duge tekstove.", "M5 3h14v18H5zM8 7h8M8 11h8M8 15h5"],
  present: ["Izlaganje", "Sora s velikim slovima i jačim kontrastom za projekciju.", "M3 4h18v13H3zM10 8l5 3-5 3zM8 21l4-4 4 4"],
  code: ["Kod", "JetBrains Mono i istaknut fokus za kretanje tipkovnicom.", "M7 6l-6 6 6 6M17 6l6 6-6 6M14 3l-4 18"],
  plan: ["Planiranje", "Geist, pregledni razmaci i uočljivi rubovi za raspored obveza.", "M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2M8 17h2"],
  access: ["Čitljivost", "OpenDyslexic, širi razmak slova i podcrtane poveznice.", "M2 12Q12-4 22 12 12 28 2 12ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0"],
  notes: ["Bilješke", "Nunito i zaobljeni rubovi s više prostora za kratke zapise.", "M5 3h14v13l-5 5H5zM14 21v-5h5M8 8h8M8 12h5"]
} as const;
type Kind = keyof typeof presets;
type Template={look:string;type:Partial<PageType>&{face:string};reading?:Reading;shape?:PageShape};
export const spaceTemplates:Record<Kind,Template>={
  write:{look:"Focus",type:{face:"Lora",leading:150}},
  learn:{look:"Minimal",type:{face:"Inter"},reading:{focus:true,links:true}},
  teach:{look:"Compact",type:{face:"Manrope"},shape:{height:44,gap:0}},
  review:{look:"Glass",type:{face:"Source Serif 4",spacing:3},reading:{contrast:true}},
  read:{look:"Minimal",type:{face:"Literata",size:115,leading:175}},
  present:{look:"Focus",type:{face:"Sora",size:130,weight:550},reading:{contrast:true}},
  code:{look:"Compact",type:{face:"JetBrains Mono",leading:150},reading:{focus:true}},
  plan:{look:"Original",type:{face:"Geist",weight:450},shape:{height:56,gap:6,rim:40}},
  access:{look:"Minimal",type:{face:"OpenDyslexic",spacing:6,leading:175},reading:{links:true,focus:true,contrast:true}},
  notes:{look:"Glass",type:{face:"Nunito",leading:150},shape:{height:64,gap:10,radius:20}}
};
type Links = Partial<Record<Kind,string>>;
const keys=Object.keys(presets) as Kind[];
type Props = {
  names:string[]; active:number; choose:(n:number)=>void; storage:string;
  create:(name:string,kind:Kind)=>void; preview?:(id?:Kind)=>void;
};

function read(key:string):{names:string[];links:Links} {
  const links:Links={};
  try {
    const data=JSON.parse(localStorage.getItem(key)??"null");
    if(Array.isArray(data?.names) && data.names.length<=10 && data.names.every((n:unknown)=>typeof n==="string")){
      for(const id of keys)if(data.names.includes(data.links?.[id]))links[id]=data.links[id];
      return {names:data.names,links};
    }
  } catch { /* Local choices stay usable if storage is unavailable. */ }
  return {names:[],links};
}

// Names are unique within a theme. Only follow a rename when exactly one entry changed in place.
function reconcile(saved:ReturnType<typeof read>,names:string[]) {
  const renamed=saved.names.length===names.length && saved.names.filter((n,i)=>n!==names[i]).length===1;
  const links:Links={};
  for(const id of keys){
    const previous=saved.links[id];
    if(!previous)continue;
    const name=names.includes(previous)?previous:renamed?names[saved.names.indexOf(previous)]:undefined;
    if(name)links[id]=name;
  }
  return links;
}

export function Workspaces(props:Props){
  return <SpacePicker key={props.storage} {...props}/>;
}

function SpacePicker({storage,names,active,choose,create,preview}:Props) {
  const key=storage+".spaces";
  const [saved,setSaved]=useState(()=>read(key));
  const links=reconcile(saved,names);
  const [selected,pick]=useState<Kind>(()=>keys.find(id=>links[id]===names[active])??"write");
  const [temporary,warn]=useState(false);
  const title=presets[selected][0];
  const template=spaceTemplates[selected];
  const linked=links[selected];
  function save(list:string[],next:Links){
    const record={names:list,links:next};
    setSaved(record);
    try {
      if(keys.some(id=>next[id]))localStorage.setItem(key,JSON.stringify(record));
      else localStorage.removeItem(key);
      warn(false);
    }catch{warn(true);}
  }
  useEffect(()=>{
    if(keys.some(id=>saved.links[id]) && JSON.stringify(saved.names)!==JSON.stringify(names))save(names,links);
  },[names,saved]);
  useEffect(()=>{
    const sync=(e:StorageEvent)=>{if(e.key===key || !e.key)setSaved(read(key));};
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key]);
  function add(){
    if(names.length>=10)return;
    let name:string=title;
    for(let i=2;names.some(n=>n.toLocaleLowerCase("hr")===name.toLocaleLowerCase("hr"));i++)name=title+" "+i;
    create(name,selected);
    save([...names,name],{...links,[selected]:name});
  }
  return <div className="workspaces">
    <div className="spaceSample" aria-live="polite">
      <small>{template.look} / {template.type.face}</small>
      <strong>{title}</strong>
      <p>{presets[selected][1]}</p>
      {preview&&<button type="button" onPointerDown={e=>{if(e.isTrusted)e.currentTarget.setPointerCapture?.(e.pointerId);preview(selected);}}
        onPointerUp={()=>preview()} onPointerCancel={()=>preview()} onLostPointerCapture={()=>preview()}
        onBlur={()=>preview()} onKeyDown={e=>{if(!e.repeat&&(e.key===" "||e.key==="Enter"))preview(selected);}}
        onKeyUp={()=>preview()} onContextMenu={e=>e.preventDefault()}>
        Drži za pregled
      </button>}
    </div>
    <div className="spaceGrid" role="group" aria-label="Radni prostori">
      {keys.map(id=>{
        const [label,,path]=presets[id];
        const assigned=links[id];
        return <button type="button" key={id} aria-pressed={selected===id}
          onPointerEnter={e=>{if(e.pointerType==="mouse")preview?.(id);}} onPointerLeave={()=>preview?.()} onClick={()=>{
          preview?.();
          pick(id);
          if(assigned && names.indexOf(assigned)!==active)choose(names.indexOf(assigned));
        }}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>
          <strong>{label}</strong>
          {assigned&&<small>{assigned===names[active]?"Aktivan, ":""}{assigned}</small>}
        </button>;
      })}
    </div>
    <label>Povezani izgled
      <select value={linked??""} onChange={event=>{
        const name=event.target.value;
        save(names,{...links,[selected]:name || undefined});
        if(name)choose(names.indexOf(name));
      }}>
        <option value="">Nije povezan</option>
        {names.map(name=><option key={name}>{name}</option>)}
      </select>
    </label>
    <p aria-live="polite">{linked ? "Odabirom prostora primjenjuje se izgled „"+linked+"”." : "Poveži postojeći izgled ili stvori novi prema predlošku."}</p>
    <div className="spaceTemplate">

      {names.length<10 ? <button type="button" onClick={add}>Stvori izgled „{title}”</button> :
        <p>Svih 10 mjesta je zauzeto. Poveži postojeći izgled.</p>}
    </div>
    {temporary && <small role="status">Veza vrijedi samo dok su postavke otvorene.</small>}
  </div>;
}
