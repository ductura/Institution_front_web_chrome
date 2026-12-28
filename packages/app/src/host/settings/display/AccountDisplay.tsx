"use client";
import {useContext,useEffect,useState} from "react";
import {browserStorage,onDisplayChange,readDisplay,saveDisplay} from "@ductura/ui";
import {personalSettingsPort,type PersonalSetting,type PersonalSettingsPort} from "@/client/personal-settings";
import {personalStore} from "../personal/store";
import {Appearance,SetAppearance} from "./LookState";
import {useLockedTheme} from "./theme-lock";
import "./account-display.css";

const fields=[
  ["display.theme","Tema",["system","light","dark"]],
  ["display.text_size","Veličina iz profila",["100","115","130"]],
  ["display.contrast","Kontrast profila",["standard","more"]],
  ["display.spacing","Razmak iz profila",["standard","wide"]],
  ["display.reduced_motion","Smanjeno kretanje",[true,false]],
  ["a11y.focus_strong","Istaknuti fokus",[true,false]],
  ["a11y.underline_links","Podcrtane poveznice",[true,false]],
] as const;
type Key=typeof fields[number][0];
type Values=Record<Key,string|boolean>;
const labels:Record<string,string>={system:"Sustav",dark:"Tamna",light:"Svijetla",true:"Da",false:"Ne",standard:"Zadano",wide:"Šire",more:"Jači"};
function label(v:string|boolean){return labels[String(v)]??v+" %";}

export function AccountDisplay({focus,links,applyReading,port}:{
  focus:boolean;links:boolean;applyReading:(values:{focus?:boolean;links?:boolean},theme:string)=>void;port?:PersonalSettingsPort;
}){
  const [rows,setRows]=useState<readonly PersonalSetting[]>();
  const [selected,choose]=useState<Key[]>([]);
  const [busy,wait]=useState(false);
  const [message,tell]=useState("");
  const profile=useContext(Appearance), apply=useContext(SetAppearance), locked=useLockedTheme();
  const [display,update]=useState(()=>readDisplay(browserStorage));
  useEffect(()=>onDisplayChange(update),[]);
  const local:Values={"display.theme":locked??profile.theme,"display.text_size":display.textSize,
    "display.contrast":display.contrast,"display.spacing":display.spacing,"display.reduced_motion":display.motion==="reduce"||profile.motion!=="normal",
    "a11y.focus_strong":focus,"a11y.underline_links":links};
  const items=fields.flatMap(([key,title,allowed])=>{
    const row=rows?.find(r=>r.key===key);
    if(!row || typeof row.value==="number" || !allowed.some(v=>v===row.value))return [];
    return [{key,title,remote:row.value,blocked:!!(row.bound && "locked" in row.bound)||(key==="display.theme"&&locked!==null)}];
  });
  const marked=items.filter(item=>!item.blocked && selected.includes(item.key));
  async function compare(){
    wait(true);tell("");choose([]);setRows(undefined);
    const answer=await (port??personalSettingsPort()).read();
    wait(false);
    if(answer.kind!=="ready"){tell("Povezivanje s računom nije uspjelo. Provjeri prijavu i vezu.");return;}
    setRows(answer.values);
  }
  async function upload(){
    wait(true);tell("");
    const changes=marked.map(({key})=>({key,value:local[key]}));
    const result=await (port??personalSettingsPort()).save(changes);
    wait(false);
    if(result.kind!=="saved" || !changes.every(c=>result.values.some(r=>r.key===c.key&&r.value===c.value))){
      tell("Spremanje nije potvrđeno. Ponovno usporedi postavke.");return;
    }
    setRows(result.values);choose([]);tell("Odabrane postavke spremljene su na račun.");
    if(!port)void personalStore().load(true);
  }
  function download(){
    const next={...display},reading:{focus?:boolean;links?:boolean}={};
    let theme=profile.theme;
    for(const {key,remote:v} of marked){
      if(key==="display.theme" && typeof v==="string")theme=v;
      if(key==="display.text_size" && (v==="100"||v==="115"||v==="130"))next.textSize=v;
      if(key==="display.contrast" && (v==="standard"||v==="more"))next.contrast=v;
      if(key==="display.spacing" && (v==="standard"||v==="wide"))next.spacing=v;
      if(key==="display.reduced_motion")next.motion=v?"reduce":"system";
      if(key==="a11y.focus_strong")reading.focus=!!v;
      if(key==="a11y.underline_links")reading.links=!!v;
    }
    if(Object.keys(reading).length)applyReading(reading,locked??theme);
    if(theme!==profile.theme)apply?.({...profile,theme});
    if(marked.some(r=>r.key.startsWith("display.")&&r.key!=="display.theme"))saveDisplay(next,browserStorage);
    choose([]);tell("Odabrane postavke primijenjene su na ovom uređaju.");
  }
  return <section className="accountDisplay">
    <p>Usporedi osnovne postavke prikaza i odaberi koje želiš prenijeti. Za cijeli izgled koristi uvoz i izvoz u Mojim izgledima.</p>
    <button type="button" disabled={busy} onClick={compare}>{busy?"Povezivanje…":"Usporedi s računom"}</button>
    {rows && <>
      {items.length<fields.length && <small>Neke postavke nisu dostupne za prijenos.</small>}
      {items.map(({key,title,remote,blocked})=><button type="button" key={key} disabled={busy||blocked}
        aria-pressed={selected.includes(key)} onClick={()=>choose(selected.includes(key)?selected.filter(v=>v!==key):[...selected,key])}>
        <strong>{title}</strong><small>{blocked?"Zaključano":"Uređaj "+label(local[key])+" / Račun "+label(remote)}</small>
      </button>)}
      <button type="button" disabled={busy||!marked.length} onClick={upload}>Spremi na račun</button>
      <button type="button" disabled={busy||!marked.length} onClick={download}>Primijeni s računa</button>
    </>}
    {message && <small role="status">{message}</small>}
  </section>;
}
