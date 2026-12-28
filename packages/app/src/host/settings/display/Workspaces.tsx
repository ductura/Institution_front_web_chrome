"use client";
import {useEffect,useState} from "react";
import "./appearance-workspaces.css";

const presets = {
  write: ["Pisanje", "Focus, Lora i prored 1,5 za dulje pisanje.", "M5 19h4L20 8l-4-4L5 15zM13 7l4 4M4 22h16"],
  learn: ["Učenje", "Minimal i Inter s jasnijim fokusom i podcrtanim poveznicama.", "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"],
  teach: ["Nastava", "Compact i Manrope s gušćim redcima za više zadataka na zaslonu.", "M3 4h18v13H3zM12 17v4M8 21h8M7 9h10M7 12h6"],
  review: ["Pregled", "Glass i Source Serif 4 s jačim kontrastom teksta i širim razmakom slova.", "M5 3h14v18H5zM9 8h6M9 13l2 2 4-4"]
} as const;
type Kind = keyof typeof presets;
type Links = Partial<Record<Kind,string>>;
const keys=Object.keys(presets) as Kind[];
type Props = {
  names:string[]; active:number; choose:(n:number)=>void; storage:string;
  create:(name:string,kind:Kind)=>void;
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

function SpacePicker({storage,names,active,choose,create}:Props) {
  const key=storage+".spaces";
  const [saved,setSaved]=useState(()=>read(key));
  const links=reconcile(saved,names);
  const [selected,pick]=useState<Kind>(()=>keys.find(id=>links[id]===names[active])??"write");
  const [temporary,warn]=useState(false);
  const title=presets[selected][0];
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
    <div className="spaceGrid" role="group" aria-label="Radni prostori">
      {keys.map(id=>{
        const [label,,path]=presets[id];
        const assigned=links[id];
        return <button type="button" key={id} aria-pressed={selected===id} onClick={()=>{
          pick(id);
          if(assigned && names.indexOf(assigned)!==active)choose(names.indexOf(assigned));
        }}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>
          <strong>{label}</strong>
          <small>{assigned ? (assigned===names[active]?"Aktivan, ":"")+assigned : "Predložak"}</small>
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
      <strong>Predložak „{title}”</strong>
      <p>{presets[selected][1]}</p>
      {names.length<10 ? <button type="button" onClick={add}>Stvori i poveži novi izgled</button> :
        <p>Svih 10 mjesta je zauzeto. Poveži postojeći izgled.</p>}
    </div>
    {temporary && <small role="status">Veza vrijedi samo dok su postavke otvorene.</small>}
  </div>;
}
