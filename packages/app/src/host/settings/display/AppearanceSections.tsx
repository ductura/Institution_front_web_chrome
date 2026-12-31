"use client";
import {useAppearanceLock} from "./AppearanceLock";
import {AppearanceIcon} from "./AppearanceIcon";
import {useGuideHints} from "./GuideHints";
import {AppearanceGuide} from "./AppearanceGuide";
import {AppearanceFinder} from "./AppearanceFinder";
import {SectionShortcuts, type useSectionShortcuts} from "./SectionShortcuts";
import { useDesk } from "./DeskSettings";
import { Fragment, useLayoutEffect, useEffect, useRef, useState, type ReactNode } from "react";

const groups=[
  ["Vizualni stil",["Pozadina","Boje i akcenti","Tipografija","Ikone","Stakleni prozori","Animacije","Vlastiti stil"]],
  ["Raspored i sadržaj",["Raspored","Uredi element","Sadržaj kartica","Razmaci i oblik","Widgeti i prozori"]],
  ["Čitljivost i obavijesti",["Uvećanje prikaza","Pristupačnost","Obavijesti","Fokus"]],
  ["Moji izgledi",["Radni prostori","Izgled po zaslonu","Pametne teme","Pametne radnje","Povijest izgleda","Zaključavanje izgleda"]],
  ["Račun i podaci",["Moj račun","Sinkronizacija"]],
] as const;

type Section = [title:string, hint:string, icon:string, content:ReactNode];
export function AppearanceSections({ storage, sections, motion, shortcuts }: {
  shortcuts:ReturnType<typeof useSectionShortcuts>;
  storage:string; sections:Section[]; motion:ReactNode;
}) {
  const locked=useAppearanceLock(storage);
  const key = storage + ".layout";
  const [all, setAll] = useState(() => {
    try { return localStorage.getItem(key) === "all"; } catch { return false; }
  });
  const {returning,back,owner}=useDesk();
  const hints=useGuideHints(owner);
  const first=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    const animation=first.current?.closest(".studentBackgroundSlot")?.querySelector<HTMLDetailsElement>(".motionCatalogue");
    if(animation&&all)animation.open=true;
  },[all]);
  const [active, pick] = useState(returning&&!all?"Raspored":"");
  const position=useRef<{top:number;button:HTMLElement|null}|null>(null);
  function openPart(title:string, trigger?:HTMLButtonElement){
    const body=first.current?.closest<HTMLElement>(".appearancePanel > .inner");
    if(body&&title&&!active&&!all&&!position.current){
      position.current={top:body.scrollTop,button:trigger ?? (document.activeElement instanceof HTMLElement&&body.contains(document.activeElement)?document.activeElement:null)};
    }
    pick(title);
  }
  useLayoutEffect(()=>{
    const body=first.current?.closest<HTMLElement>(".appearancePanel > .inner");
    if(!body)return;
    if(all){position.current=null;return;}
    if(active){
      body.scrollTop=0;
      body.querySelector<HTMLButtonElement>(".settingsPart[data-current] > .sectionLink")?.focus({preventScroll:true});
      return;
    }
    const saved=position.current;
    if(saved){
      position.current=null;
      saved.button?.focus({preventScroll:true});
      body.scrollTop=saved.top;
    }
  },[active,all]);
  useEffect(()=>{
    if(!returning)return;
    if(!all)pick("Raspored");
    back(false);
    requestAnimationFrame(()=>{
      const el=all?first.current?.parentElement?.querySelector<HTMLButtonElement>(".layoutEditor button"):first.current;
      el?.focus({preventScroll:true});
      first.current?.scrollIntoView?.({block:"start"});
    });
  },[returning,all,back]);
  const available=new Map(sections.map(row=>[row[0],row]));
  if(motion)available.set("Animacije",["Animacije","","",motion]);
  const ordered:Section[]=[];
  const headings=new Map<string,string>();
  for(const [name,titles] of groups){
    const start=ordered.length;
    for(const title of titles){
      const row=available.get(title);
      if(row){ordered.push(row);available.delete(title);}
    }
    if(ordered[start])headings.set(ordered[start]![0],name);
  }
  ordered.push(...available.values());
  const {target,jump}=shortcuts;
  useEffect(()=>{
    if (!target) return;
    const slot=first.current?.closest(".studentBackgroundSlot");
    const animation=slot?.querySelector<HTMLDetailsElement>(".motionCatalogue");
    const showMotion=target==="Animacije";
    const panel=slot?.closest(".appearancePanel");
    const direct = target === "Tema" ? ".themes button[aria-pressed=true]" :
      target === "Stil sučelja" ? ".modes button[aria-pressed=true]" :
      target === "Vrati zadani izgled" ? "button.reset" : "";
    const library = target === "Spremljeni izgledi" || target === "Uvoz i izvoz";
    if(animation)animation.open=all||showMotion;
    if (library || direct) {
      openPart("");
      jump("");
      requestAnimationFrame(() => {
        if (!panel?.isConnected) return;
        if (direct) {
          const field = panel.querySelector<HTMLElement>(direct);
          const control = field?.matches(":disabled") ? field.parentElement : field;
          if (!control) return;
          if (control !== field) control.tabIndex = -1;
          control.focus({preventScroll:true});
          control.scrollIntoView?.({block:"center"});
          return;
        }
        const dialog = panel.querySelector<HTMLDialogElement>("dialog.lookLibrary");
        if (!dialog || dialog.open) return;
        if (document.querySelector('[data-settings-center="active"]')) {
          dialog.addEventListener("close", () => {
            if (panel.isConnected) panel.querySelector<HTMLButtonElement>(":scope > header .close")?.click();
          }, {once:true});
        }
        panel.querySelector<HTMLButtonElement>(".lookName")?.click();
        if (target === "Uvoz i izvoz") requestAnimationFrame(() => {
          const files = dialog.querySelector<HTMLDetailsElement>(".lookFiles");
          if (!dialog.open || !files) return;
          files.open = true;
          files.querySelector("summary")?.focus({preventScroll:true});
          files.scrollIntoView?.({block:"nearest"});
        });
      });
      return;
    }
    openPart(all||showMotion ? "" : target);
    jump("");
    requestAnimationFrame(()=>{

      const node=showMotion ? animation?.querySelector("summary") :
        Array.from(slot?.querySelectorAll<HTMLButtonElement>(".sectionLink")??[]).find(el=>el.dataset.section===target);
      if (!slot?.isConnected || (showMotion && !animation?.open) || (!all && !showMotion && !node?.closest("[data-current]"))) return;
      const focus=all && !showMotion ? node?.parentElement : node;
      focus?.focus({preventScroll:true});
      const panel=slot?.closest(".appearancePanel");
      if(panel&&!all)(panel.querySelector<HTMLElement>(":scope > .inner")??panel).scrollTop=0;
      else focus?.scrollIntoView?.({block:"center"});
    });
  },[target,all,jump,sections]);
  function layout(next:boolean) {
    const motionPanel=first.current?.closest(".studentBackgroundSlot")?.querySelector<HTMLDetailsElement>(".motionCatalogue");
    if(motionPanel)motionPanel.open=next;
    setAll(next);
    pick("");
    try { localStorage.setItem(key, next ? "all" : "single"); } catch { /* Session only. */ }
  }
  return <>
    {locked&&<button type="button" className="lockedHint" onClick={()=>jump("Zaključavanje izgleda")}>Izgled je zaključan – Otključaj</button>}
    <div className="settingsLayout" data-all={all || undefined} role="group" aria-label="Prikaz postavki">
      <button type="button" aria-pressed={!all} onClick={() => layout(false)}>Po kategorijama</button>
      <button type="button" aria-pressed={all} onClick={() => layout(true)}>Sve zajedno</button>
    </div>
    <AppearanceFinder titles={ordered.map(([title])=>title)} jump={jump}/>
    <AppearanceGuide titles={ordered.map(([title])=>title)} full={!!motion} pick={openPart} all={all}/>
    <SectionShortcuts shortcuts={shortcuts} titles={ordered.map(([title])=>title)} />
    {ordered.flatMap(([title,hint,icon,content]) => {
      const heading=headings.get(title);
      const label=heading?<h3 className="appearanceCategory" key={"group-"+heading}>{heading}</h3>:null;
      if(title==="Animacije")return [label,<Fragment key={title}>{content}</Fragment>];
      const current = title === active;
      return [label,<div key={title} className="settingsPart" tabIndex={all?-1:undefined} data-current={current || undefined} data-inline={all || undefined}>
        <button ref={title==="Raspored"?first:undefined} type="button" className="sectionLink" data-section={title} aria-expanded={all || current} disabled={all}
          onClick={event=>openPart(current ? "" : title,event.currentTarget)}>
          <AppearanceIcon title={current?"Natrag":title} fallback={icon}/>
          <span>{title}</span>
          {!all && <span className="sectionHint">{current ? "Natrag" : hint}</span>}
          {!all && !current && <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>}
        </button>
        <div data-unfold={!all&&current?"":undefined} className="sectionContents" hidden={!all && !current}>
          {hints.shown&&<button type="button" className="explainSetting" onClick={event=>event.currentTarget.dispatchEvent(new CustomEvent("ductura:explain",{bubbles:true,detail:title}))}>
            Kako se koristi?
          </button>}
          {content}</div>
      </div>];
    })}
  </>;
}
