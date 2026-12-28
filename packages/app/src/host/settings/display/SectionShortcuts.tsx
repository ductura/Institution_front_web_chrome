"use client";
import {useEffect, useState} from "react";
import "./appearance-settings-shortcuts.css";

type Prefs = {pins:string[]; digits:Record<string,string>};
const digits = [..."1234567890"];
const categories = ["Raspored", "Ikone", "Pozadina", "Tipografija", "Boje i akcenti", "Stakleni prozori",
  "Uvećanje prikaza", "Obavijesti", "Razmaci i oblik", "Pristupačnost", "Moj račun", "Radni prostori", "Pametne teme", "Povijest izgleda", "Izgled po zaslonu", "Sinkronizacija", "Uredi element", "Sadržaj kartica", "Fokus", "Animacije"];

function read(key:string):Prefs {
  const clean:Prefs = {pins:[],digits:{}};
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    if (Array.isArray(saved.pins)) {
      for (const name of saved.pins) if (categories.includes(name) && !clean.pins.includes(name)) clean.pins.push(name);
    }
    for (const digit of digits) {
      const title = saved.digits?.[digit];
      if (categories.includes(title) && !Object.values(clean.digits).includes(title)) clean.digits[digit] = title;
    }
  } catch { /* Defaults also work when storage is disabled. */ }
  return clean;
}

// The signed-in page stays mounted while the appearance panel is closed.
export function useSectionShortcuts(storage:string,editor=false) {
  const key = storage + ".shortcuts";
  const [prefs,setPrefs] = useState(()=>read(key));
  const [temporary,warn] = useState(false);
  const [target,jump] = useState("");
  useEffect(()=>{
    function sync(event:StorageEvent) {
      if (event.key===key || event.key===null) setPrefs(read(key));
    }
    function keydown(event:KeyboardEvent) {
      if (!event.altKey || event.shiftKey || event.ctrlKey || event.metaKey || event.isComposing ||
        event.defaultPrevented || event.repeat || event.getModifierState?.("AltGraph")) return;
      const digit = /^Digit\d$/.test(event.code) ? event.code.slice(-1) : event.key;
      const title=prefs.digits[digit];
      if (!digits.includes(digit) || !title || (editor ? !["Raspored","Uredi element","Fokus"].includes(title) : title==="Fokus")) return;
      if (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable],[role=textbox],[role=combobox],.editor-surface')) return;
      if (document.querySelector('dialog[open],[role=dialog]:not(dialog,[hidden],[hidden] *,[aria-hidden=true],[aria-hidden=true] *,[inert],[inert] *,[data-open=false]),[data-picking-icon],.deskEdit')) return;
      event.preventDefault();
      jump(title);
      window.dispatchEvent(new Event("ductura:appearance"));
    }
    window.addEventListener("keydown",keydown);
    window.addEventListener("storage",sync);
    return ()=>{
      window.removeEventListener("keydown",keydown);
      window.removeEventListener("storage",sync);
    };
  },[key,prefs,editor]);
  function save(next:Prefs) {
    setPrefs(next);
    try { localStorage.setItem(key,JSON.stringify(next)); warn(false); }
    catch { warn(true); }
  }
  return {prefs,temporary,save,target,jump};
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
  const shortcut=(name:string)=>digits.find(d=>assigned[d]===name);
  return <>
    {pins.length>0 && <div role="group" aria-label="Favoriti" className="pinnedSections">
      {pins.filter(name=>titles.includes(name)).map(name=><button type="button" key={name}
        aria-keyshortcuts={shortcut(name) ? "Alt+"+shortcut(name) : undefined}
        onClick={()=>jump(name)}>{name}{shortcut(name)&&<kbd>Alt + {shortcut(name)}</kbd>}</button>)}
    </div>}
    <details className="sectionShortcuts">
      <summary><Favorite active={pins.length>0}/>Favoriti i prečaci
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m5 3 5 5-5 5"/></svg>
      </summary>
      <p>Zvjezdicom prikvači kategoriju. Za otvaranje sa stranice dodijeli joj Alt i broj.</p>
      {titles.map(name=>{
        const pinned=pins.includes(name);
        const digit=shortcut(name);
        return <div key={name}>
          <button type="button" aria-pressed={pinned} onClick={()=>save({
            pins:pinned ? pins.filter(p=>p!==name) : [...pins,name],digits:assigned,
          })}>
            <Favorite active={pinned}/>{name}
          </button>
          <select aria-label={"Prečac za "+name} value={digit??""} onChange={event=>{
            const next={...assigned};
            if(digit)delete next[digit];
            const selected=event.target.value;
            if(selected)next[selected]=name;
            save({pins,digits:next});
          }}>
            <option value="">Bez</option>
            {digits.map(d=><option key={d} value={d} disabled={!!assigned[d]&&digit!==d}>Alt + {d}</option>)}
          </select>
        </div>;
      })}
      {temporary&&<small role="status">Promjene vrijede samo na otvorenoj stranici.</small>}
    </details>
  </>;
}
