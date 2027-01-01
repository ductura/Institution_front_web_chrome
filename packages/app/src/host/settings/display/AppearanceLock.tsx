"use client";
import {useEffect,useSyncExternalStore} from "react";

const eventName="ductura:appearance-lock";
const temporary=new Map<string,boolean>();
function subscribe(refresh:()=>void){
  window.addEventListener(eventName,refresh);
  window.addEventListener("storage",refresh);
  return ()=>{window.removeEventListener(eventName,refresh);window.removeEventListener("storage",refresh);};
}
export function useAppearanceLock(storage:string){
  const key=storage+".protect";
  return useSyncExternalStore(subscribe,()=>{
    try{return localStorage.getItem(key)==="1";}catch{return temporary.get(key)??false;}
  },()=>false);
}
export function AppearanceLock({storage,runtime=false}:{storage:string;runtime?:boolean}){
  const key=storage+".protect";
  const locked=useAppearanceLock(storage);
  useEffect(()=>{
    if(!runtime||!locked)return;
    const root=document.documentElement;
    root.setAttribute("data-appearance-locked","");
    const protect=(e:Event)=>{
      if(!(e.target instanceof Element))return;
      const el=e.target.closest("button,input,textarea,select,label,summary,[role=button],[role=slider]");
      if(!el?.closest(".appearancePanel,.lookPopover")||el.closest("dialog[open]:not([data-pair])"))return;
      if(el.closest(".guideStart,.guideCard,.explainSetting,.resumeGuide,.lookTabs,.openPalette,.quickGuide,.close,.besideBack,.settingsLayout,.sectionLink,.appearanceFinder,.protectLook,.lockedHint,.appearancePanel summary,.lookToggle"))return;
      if(e.type==="wheel"&&!el.matches("input,select"))return;
      if(e instanceof KeyboardEvent&&["Tab","Escape"].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
    };
    const types=["pointerdown","click","keydown","beforeinput","wheel"];
    types.forEach(type=>document.addEventListener(type,protect,{capture:true,passive:false}));
    return ()=>{root.removeAttribute("data-appearance-locked");types.forEach(type=>document.removeEventListener(type,protect,true));};
  },[runtime,locked]);
  if(runtime)return null;
  return <div className="protectLook">
    <p>Zaštiti postavke od slučajnih dodira u brzom izborniku i panelu. Automatska pravila ostaju aktivna.</p>
    <button type="button" aria-pressed={locked} onClick={()=>{
      try{if(locked)localStorage.removeItem(key);else localStorage.setItem(key,"1");}catch{temporary.set(key,!locked);}
      window.dispatchEvent(new Event(eventName));
    }}>{locked?"Otključaj izgled":"Zaključaj izgled"}</button>
  </div>;
}
