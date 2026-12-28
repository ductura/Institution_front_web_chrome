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
export function useSectionShortcuts(storage:string) {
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
      if (!digits.includes(digit) || !title) return;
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
  },[key,prefs]);
  function save(next:Prefs) {
    setPrefs(next);
    try { localStorage.setItem(key,JSON.stringify(next)); warn(false); }
    catch { warn(true); }
  }
  return {prefs,temporary,save,target,jump};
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
      <summary>Favoriti i prečaci</summary>
      <p>Zvjezdicom prikvači kategoriju. Za otvaranje sa stranice dodijeli joj Alt i broj.</p>
      {titles.map(name=>{
        const pinned=pins.includes(name);
        const digit=shortcut(name);
        return <div key={name}>
          <button type="button" aria-pressed={pinned} onClick={()=>save({
            pins:pinned ? pins.filter(p=>p!==name) : [...pins,name],digits:assigned,
          })}>
            <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor"
              strokeWidth="1.6" strokeLinejoin="round" fill={pinned?"currentColor":"none"} aria-hidden="true">
              <path d="M12 2.5 15 9l7 .8-5.2 4.9 1.4 7L12 18l-6.2 3.7 1.4-7L2 9.8 9 9Z"/>
            </svg>{name}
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
