"use client";
import {useEffect,useRef,useState} from "react";
import {RailArt} from "@ductura/ui";
import {pagePerson} from "../../../../../../src/client/page-person";
import {useLastWorkspace} from "../courses/WorksPage.resume";
import {NEW_SKICA,skicaHref} from "../skica/links";
import {SkicaStore,type SkicaMeta} from "../skica/store";
import styles from "./WritingMenu.module.css";

const stores=new WeakMap<object,SkicaStore>();
export function WritingMenu({base,workspace,owner,preview=false,current=false}:{
  base:string;workspace:string;owner:string;preview?:boolean;current?:boolean;
}){
  const last=useLastWorkspace();
  const key="ductura.pins.v1.writing."+owner;
  const [open,setOpen]=useState(false);
  const [draft,setDraft]=useState<SkicaMeta>();
  const [unavailable,warn]=useState(false);
  const identity=useRef({});
  useEffect(()=>{
    try{setOpen(sessionStorage.getItem(key)==="1");}catch{/* optional */}
  },[key]);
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
  return <div className={styles.writing}>
    <button type="button" aria-expanded={open} aria-current={current?"page":undefined} onClick={()=>{
      setOpen(!open);
      try{sessionStorage.setItem(key,open?"0":"1");}catch{/* optional */}
    }}>
      <RailArt name="workspace" className={styles.icon}/><span>Radni prostor</span>
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
    {open&&<div className={styles.options}>
      <a href={resume}>Nastavi pisati</a>
      <a href={skicaHref(base,NEW_SKICA)}>Novi rad</a>
      {draft&&<a href={skicaHref(base,draft.id)}>Posljednja skica<small>{draft.title||"Bez naslova"}</small></a>}
      {last&&<a href={workspace}>Radovi u tijeku</a>}
      {unavailable&&<small>Skice na uređaju nisu dostupne.</small>}
    </div>}
  </div>;
}
