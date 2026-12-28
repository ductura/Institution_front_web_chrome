"use client";
import {SectionShortcuts, type useSectionShortcuts} from "./SectionShortcuts";
import { useDesk } from "./DeskSettings";
import { useEffect, useRef, useState, type ReactNode } from "react";

type Section = [title:string, hint:string, icon:string, content:ReactNode];
export function AppearanceSections({ storage, sections, motion, shortcuts }: {
  shortcuts:ReturnType<typeof useSectionShortcuts>;
  storage:string; sections:Section[]; motion:ReactNode;
}) {
  const key = storage + ".layout";
  const [all, setAll] = useState(() => {
    try { return localStorage.getItem(key) === "all"; } catch { return false; }
  });
  const {returning,back}=useDesk();
  const first=useRef<HTMLButtonElement>(null);
  const [active, pick] = useState(returning&&!all?"Raspored":"");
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
  const {target,jump}=shortcuts;
  useEffect(()=>{
    if (!target) return;
    const slot=first.current?.closest(".studentBackgroundSlot");
    const animation=slot?.querySelector<HTMLDetailsElement>(".motionCatalogue");
    const showMotion=target==="Animacije";
    if(animation)animation.open=showMotion;
    pick(all||showMotion ? "" : target);
    jump("");
    requestAnimationFrame(()=>{
      const index=sections.findIndex(([title])=>title===target);
      const node=showMotion ? animation?.querySelector("summary") :
        slot?.querySelectorAll<HTMLButtonElement>(".sectionLink")[index];
      const focus=all && !showMotion ? node?.parentElement : node;
      focus?.focus({preventScroll:true});
      const panel=slot?.closest(".appearancePanel");
      if(panel&&!all)panel.scrollTop=0;
      else focus?.scrollIntoView?.({block:"center"});
    });
  },[target,all,jump,sections]);
  function layout(next:boolean) {
    setAll(next);
    pick("");
    try { localStorage.setItem(key, next ? "all" : "single"); } catch { /* Session only. */ }
  }
  return <>
    <div className="settingsLayout" data-all={all || undefined} role="group" aria-label="Prikaz postavki">
      <button type="button" aria-pressed={!all} onClick={() => layout(false)}>Po kategorijama</button>
      <button type="button" aria-pressed={all} onClick={() => layout(true)}>Sve zajedno</button>
    </div>
    <SectionShortcuts shortcuts={shortcuts} titles={[...sections.map(([title])=>title),...(motion?["Animacije"]:[])]} />
    {sections.map(([title,hint,icon,content]) => {
      const current = title === active;
      return <div key={title} className="settingsPart" tabIndex={all?-1:undefined} data-current={current || undefined} data-inline={all || undefined}>
        <button ref={title==="Raspored"?first:undefined} type="button" className="sectionLink" aria-expanded={all || current} disabled={all}
          onClick={event => {
            pick(current ? "" : title);
            const panel = event.currentTarget.closest(".appearancePanel");
            if (panel) panel.scrollTop = 0;
          }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={current ? "M20 12H4m7-7-7 7 7 7" : icon}/>
          </svg>
          <span>{title}</span>
          {!all && <span className="sectionHint">{current ? "Natrag" : hint}</span>}
          {!all && !current && <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>}
        </button>
        <div className="sectionContents" hidden={!all && !current}>{content}</div>
      </div>;
    })}
    {motion}
  </>;
}
