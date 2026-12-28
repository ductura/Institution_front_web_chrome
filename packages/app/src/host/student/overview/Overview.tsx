"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { Find, LookPage } from "../look/Look";
import look from "../look/look.module.css";
import styles from "./overview.module.css";

export const none = {params: undefined, query: undefined, body: undefined};
export function useRead<T>(load: () => Promise<T>, key = "") {
  const [attempt, retry] = useState(0);
  const [read, set] = useState<{key:string; value?:T; error?:string}>();
  useEffect(() => {
    let live = true;
    set(undefined);
    queueMicrotask(() => {
      if (!live) return;
      void load().then(value => {if(live)set({key,value});}).catch((status:unknown) => {
        if(live)set({key,error: status === 401 ? "Prijava je istekla." : status === 403 ? "Nemate pravo na ovaj pregled." : "Podaci nisu dostupni."});
      });
    });
    return () => {live=false;};
  }, [key,attempt]);
  const result=read?.key===key?read:undefined;
  const notice = !result ? <p role="status">Učitavanje…</p> : result.error ?
    <div role="alert">{result.error} <button type="button" className={look.btn} onClick={()=>retry(n=>n+1)}>Pokušaj ponovno</button></div> : null;
  return {value:result?.value, notice};
}
export function Select({label, value, options, change}:{label:string;value:string;options:Map<string,string>;change:(key:string)=>void}) {
  return <select value={value} aria-label={label} onChange={event=>change(event.currentTarget.value)}>
    <option value="">{label}</option>
    {Array.from(options,([id,text])=><option key={id} value={id}>{text}</option>)}
  </select>;
}
export type Item = {id:string; title:string; kind:string; note:string; action?:ReactNode};
export function Overview({title, sub, rows, tools, notice, empty, ready}:{title:string;sub:string;rows:Item[];tools?:ReactNode;notice:ReactNode;empty:string;ready:boolean}) {
  const [q,setQ]=useReturnState(title+"-query","");
  const [kind,pick]=useReturnState(title+"-kind","");
  useReturnScroll(ready);
  const kinds=new Map(rows.map(r=>[r.kind,r.kind]));
  const query=q.trim().toLocaleLowerCase("hr");
  const visible=rows.filter(r=>(!kinds.has(kind)||kind===r.kind)&&[r.title,r.note,r.kind].join(" ").toLocaleLowerCase("hr").includes(query));
  return <LookPage title={title} sub={sub} actions={<Find label="Pretraži popis" value={q} onChange={setQ}/>}>
    <div className={styles.tools}>{tools}{kinds.size>1?<Select label="Sve vrste" value={kinds.has(kind)?kind:""} options={kinds} change={pick}/>:null}</div>
    {notice}
    {ready?<p role="status" className={look.quiet}>{!rows.length?empty:!visible.length?"Nema rezultata za odabrane uvjete.":"Prikazano "+visible.length+" od "+rows.length}</p>:null}
    <ul className={styles.rows}>{visible.map(r=><li key={r.id}><div><strong>{r.title}</strong><small>{r.kind} — {r.note}</small></div>{r.action}</li>)}</ul>
  </LookPage>;
}
