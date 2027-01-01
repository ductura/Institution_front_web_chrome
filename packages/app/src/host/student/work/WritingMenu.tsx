"use client";
import {useEffect,useId,useRef,useState} from "react";
import {RailArt} from "@ductura/ui";
import {usePrivateStorage} from "../../settings/display/private-storage";
import {pagePerson} from "../../../../../../src/client/page-person";
import {useLastWorkspace} from "../courses/WorksPage.resume";
import {NEW_SKICA,skicaHref} from "../skica/links";
import {SkicaStore,type SkicaMeta} from "../skica/store";
import styles from "./WritingMenu.module.css";

const stores=new WeakMap<object,SkicaStore>();
type WritingProps={
  base:string;workspace:string;owner:string;preview?:boolean;current?:boolean;
  /** In the dock of a phone: one button, and the same links in a small window above it. */
  compact?:boolean;
};
export function WritingMenu(props:WritingProps){
  const key=usePrivateStorage("ductura.pins.v1.writing."+props.owner);
  return <WritingLinks key={key??props.owner} {...props} storage={key}/>;
}
function WritingLinks({base,workspace,storage,preview=false,current=false,compact=false}:WritingProps&{storage:string|null}){
  const last=useLastWorkspace();
  const [open,setOpen]=useState(true);
  const [draft,setDraft]=useState<SkicaMeta>();
  const [unavailable,warn]=useState(false);
  const identity=useRef({});
  const popup=useId(),trigger=useRef<HTMLButtonElement>(null),[shown,show]=useState(false);
  useEffect(()=>{
    if(storage)try{setOpen(sessionStorage.getItem(storage)!=="0");}catch{/* optional */}
  },[storage]);
  useEffect(()=>{
    if(!open||preview)return;
    const person=pagePerson();
    if(!person)return;
    let live=true;
    const store=stores.get(identity.current)??new SkicaStore(person);
    stores.set(identity.current,store);
    store.list().then(rows=>{
      if(live&&pagePerson()===person){setDraft(rows[0]);warn(false);}
    },()=>{if(live)warn(true);});
    return ()=>{live=false;};
  },[open,preview,workspace]);
  const resume=last?workspace+"?zadatak="+encodeURIComponent(last):workspace;
  const newWork=<a href={skicaHref(base,NEW_SKICA)}><svg className={styles.small} viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg><span>Novi rad</span></a>;
  if(compact)return <>
    <button ref={trigger} type="button" popoverTarget={popup} aria-expanded={shown} aria-controls={popup} aria-current={current?"page":undefined}>
      <RailArt name="workspace"/><span>Radni prostor</span>
    </button>
    <div id={popup} popover="auto" className={styles.popup} onToggle={event=>{
      const on=event.newState==="open";
      show(on);
      const button=trigger.current?.getBoundingClientRect();
      if(!on||!button)return;
      const box=event.currentTarget,zoom=Number(getComputedStyle(box).getPropertyValue("--shell-zoom"))||1;
      box.style.bottom=(window.innerHeight-button.top+10)/zoom+"px";
      box.style.left=Math.max(8,Math.min(window.innerWidth-box.getBoundingClientRect().width-8,button.left+button.width/2-box.getBoundingClientRect().width/2))/zoom+"px";
    }}>
      <strong>Radni prostor</strong>
      <a href={resume}><RailArt name="journal" className={styles.small}/><span>Nastavi pisati</span></a>
      {newWork}
      {draft&&<a href={skicaHref(base,draft.id)}><RailArt name="works" className={styles.small}/><span>Posljednja skica<small>{draft.title||"Bez naslova"}</small></span></a>}
      {last&&<a href={workspace}><RailArt name="tasks" className={styles.small}/><span>Radovi u tijeku</span></a>}
    </div>
  </>;
  return <div className={styles.writing}>
    <button type="button" aria-expanded={open} aria-current={current?"page":undefined} onClick={()=>{
      setOpen(!open);
      if(storage)try{sessionStorage.setItem(storage,open?"0":"1");}catch{/* optional */}
    }}>
      <RailArt name="workspace" className={styles.icon}/><span>Radni prostor</span>
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
    <div className={styles.options}>
      <a href={resume}><RailArt name="journal" className={styles.small}/><span>Nastavi pisati</span></a>
      {open&&<>
      {newWork}
      {draft&&<a href={skicaHref(base,draft.id)}>Posljednja skica<small>{draft.title||"Bez naslova"}</small></a>}
      {last&&<a href={workspace}>Radovi u tijeku</a>}
      {unavailable&&<small>Skice na uređaju nisu dostupne.</small>}
      </>}
    </div>
  </div>;
}
