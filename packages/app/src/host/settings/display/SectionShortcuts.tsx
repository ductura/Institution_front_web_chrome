"use client";
import {useEffect, useState} from "react";
import {usePersonalSetting} from "../personal/use-personal-setting";
import {SHORTCUT_KEYS} from "../../shell/shortcuts/shell-shortcuts";
import type {ShortcutListGroup} from "@ductura/ui";
import "./appearance-settings-shortcuts.css";

type Prefs = {pins:string[]; digits:Record<string,string>};
const digits = [..."1234567890"];
const letters=[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
const combinations=[...digits,...letters];
const chord=(key:string)=>digits.includes(key)?"Alt+"+key:"Alt+Shift+"+key;
const actions=["Pretraga","Otvori obavijesti","Na vrh stranice","Postavke izgleda"];
const targets:Record<string,string>={
  "Pretraga":'[data-shell] button[data-rail-art="search"]',
  "Otvori obavijesti":'[data-shell] button[data-rail-art="bell"]',
  "Na vrh stranice":"button.backTop",
};
function button(title:string){
  const selector=targets[title];
  const el=selector?document.querySelector<HTMLButtonElement>(selector):null;
  return el&&!el.closest(":disabled,[aria-disabled=true],[hidden],[inert],[aria-hidden=true]")?el:null;
}
const categories = ["Raspored", "Ikone", "Pozadina", "Tipografija", "Boje i akcenti", "Stakleni prozori",
  "Uvećanje prikaza", "Obavijesti", "Razmaci i oblik", "Pristupačnost", "Moj račun", "Radni prostori", "Pametne teme", "Povijest izgleda", "Izgled po zaslonu", "Sinkronizacija", "Uredi element", "Sadržaj kartica", "Fokus", "Animacije", "Vlastiti stil", "Pametne radnje", "Widgeti i prozori", "Zaključavanje izgleda"];

function read(key:string):Prefs {
  const clean:Prefs = {pins:[],digits:{}};
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    if (Array.isArray(saved.pins)) {
      for (const name of saved.pins) if (categories.includes(name) && !clean.pins.includes(name)) clean.pins.push(name);
    }
    for (const digit of combinations) {
      const title = saved.digits?.[digit];
      if ((categories.includes(title)||actions.includes(title)) && !Object.values(clean.digits).includes(title)) clean.digits[digit] = title;
    }
  } catch { /* Defaults also work when storage is disabled. */ }
  return clean;
}

// The signed-in page stays mounted while the appearance panel is closed.
export function useSectionShortcuts(storage:string,editor=false) {
  const key = storage + ".shortcuts";
  const {value:enabled}=usePersonalSetting(SHORTCUT_KEYS.enabled,true);
  const [prefs,setPrefs] = useState(()=>read(key));
  const [temporary,warn] = useState(false);
  const [target,jump] = useState("");
  useEffect(()=>{
    const visit = (event: Event) => {
      if (!(event instanceof CustomEvent) || typeof event.detail !== "string" || editor) return;
      const title = event.detail === "Izgled prema uređaju" ? "Sinkronizacija" : event.detail;
      if ((categories.includes(title) && title !== "Fokus") ||
        ["Tema", "Stil sučelja", "Vrati zadani izgled", "Spremljeni izgledi", "Uvoz i izvoz"].includes(title)) jump(title);
    };
    window.addEventListener("ductura:appearance",visit);
    return ()=>window.removeEventListener("ductura:appearance",visit);
  },[editor]);
  useEffect(()=>{
    function sync(event:StorageEvent) {
      if (event.key===key || event.key===null) setPrefs(read(key));
    }
    const available=(title:string)=>editor?["Raspored","Uredi element","Fokus","Postavke izgleda"].includes(title):title!=="Fokus";
    function describe(event:Event){
      if(!enabled)return;
      const items=Object.entries(prefs.digits)
        .filter(([,name])=>available(name)&&(!targets[name]||button(name)))
        .map(([id,label])=>({id:"personal-"+id,label,keys:chord(id)}));
      if(items.length)(event as CustomEvent<ShortcutListGroup[]>).detail?.push({id:"personal",title:"Moji prečaci",items});
    }
    function keydown(event:KeyboardEvent) {
      if (!enabled || !event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
        event.defaultPrevented || event.repeat || event.getModifierState?.("AltGraph")) return;
      const digit=event.shiftKey?
        (/^[a-z]$/i.test(event.key)?event.key.toUpperCase():/^Key[A-Z]$/.test(event.code)?event.code.slice(-1):""):
        /^Digit\d$/.test(event.code)?event.code.slice(-1):event.key;
      if(!(event.shiftKey?letters:digits).includes(digit))return;
      const title=prefs.digits[digit];
      if(!title||!available(title))return;
      if (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable],[role=textbox],[role=combobox],.editor-surface')) return;
      if (document.querySelector('dialog[open],[role=dialog]:not(dialog,[hidden],[hidden] *,[aria-hidden=true],[aria-hidden=true] *,[inert],[inert] *,[data-open=false]),[data-picking-icon],.deskEdit')) return;
      if(targets[title]){
        const trigger=button(title);
        if(!trigger)return;
        event.preventDefault();
        trigger.click();
        return;
      }
      event.preventDefault();
      jump(title==="Postavke izgleda"?"":title);
      window.dispatchEvent(new Event("ductura:appearance"));
    }
    window.addEventListener("ductura:list-shortcuts",describe);
    window.addEventListener("keydown",keydown);
    window.addEventListener("storage",sync);
    return ()=>{
      window.removeEventListener("ductura:list-shortcuts",describe);
      window.removeEventListener("keydown",keydown);
      window.removeEventListener("storage",sync);
    };
  },[key,prefs,editor,enabled]);
  function save(next:Prefs) {
    setPrefs(next);
    try { localStorage.setItem(key,JSON.stringify(next));
      window.dispatchEvent(new CustomEvent("ductura:visual-change",{detail:key})); warn(false); }
    catch { warn(true); }
  }
  return {prefs,temporary,save,target,jump,enabled,editor};
}

function Favorite({active=false}:{active?:boolean}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor"
    strokeWidth="1.7" strokeLinejoin="round" fill={active?"currentColor":"none"} aria-hidden="true">
    <path d="M11 3.7q1-2 2 0l2.2 4.5 5 .7q2.2.3.6 1.9l-3.6 3.5.9 5q.4 2.2-1.6 1.1L12 18l-4.5 2.4q-2 1.1-1.6-1.1l.9-5-3.6-3.5q-1.6-1.6.6-1.9l5-.7Z"/>
  </svg>;
}
type Options=ReturnType<typeof useSectionShortcuts>;
export function SectionShortcuts({shortcuts,titles}:{shortcuts:Options;titles:string[]}) {
  const {prefs:{pins,digits:assigned},save,jump,temporary}=shortcuts;
  const shortcut=(name:string)=>combinations.find(d=>assigned[d]===name);
  const localActions=shortcuts.editor?["Postavke izgleda"]:actions;
  function mapping(name:string){
    const digit=shortcut(name);
    return <select aria-label={"Prečac za "+name} value={digit??""} onChange={event=>{
      const next={...assigned};
      if(digit)delete next[digit];
      const selected=event.target.value;
      if(selected){
        if(!combinations.includes(selected)||next[selected])return;
        next[selected]=name;
      }
      save({pins,digits:next});
    }}>
      <option value="">Bez</option>
      {combinations.map(d=><option key={d} value={d} disabled={!!assigned[d]&&digit!==d}>{chord(d)}</option>)}
    </select>;
  }
  return <>
    {pins.length>0 && <div role="group" aria-label="Favoriti" className="pinnedSections">
      {pins.filter(name=>titles.includes(name)).map(name=><button type="button" key={name}
        aria-keyshortcuts={shortcut(name)&&shortcuts.enabled ? chord(shortcut(name)!) : undefined}
        onClick={()=>jump(name)}>{name}{shortcut(name)&&shortcuts.enabled&&<kbd>{chord(shortcut(name)!).replaceAll("+"," + ")}</kbd>}</button>)}
    </div>}
    <details className="sectionShortcuts">
      <summary><Favorite active={pins.length>0}/>Favoriti i prečaci
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m5 3 5 5-5 5"/></svg>
      </summary>
      <p>Odaberi Alt i broj ili Alt, Shift i slovo. Prečaci rade izvan polja za unos i dijaloga.</p>
      {!shortcuts.enabled&&<p role="status">Prečaci su isključeni u osobnim postavkama.</p>}
      <strong>Radnje u aplikaciji</strong>
      {localActions.map(name=><div key={name}><span>{name}</span>{mapping(name)}</div>)}
      <strong>Kategorije izgleda</strong>
      <p>Zvjezdicom prikvači omiljene kategorije.</p>
      {titles.map(name=>{
        const pinned=pins.includes(name);
        return <div key={name}>
          <button type="button" aria-pressed={pinned} onClick={()=>save({
            pins:pinned ? pins.filter(p=>p!==name) : [...pins,name],digits:assigned,
          })}>
            <Favorite active={pinned}/>{name}
          </button>
          {mapping(name)}
        </div>;
      })}
      {Object.keys(assigned).length>0&&<button type="button" onClick={()=>save({pins,digits:{}})}>Ukloni moje prečace</button>}
      {temporary&&<small role="status">Promjene vrijede samo na otvorenoj stranici.</small>}
    </details>
  </>;
}
