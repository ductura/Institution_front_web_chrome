"use client";
import {useLayoutEffect,useRef,useState,type RefObject} from "react";

import {pagePerson} from "@/client/page-person";
import {bookKey,readBook,type Note} from "./element-notes";
import {placePanel} from "./panel-placement";

type Point={x:number;y:number};
export function usePanelPosition(sheet:RefObject<HTMLElement|null>,view:string,targets:{x:number;y:number;w:number;h:number}[]){
  const panelPosition=useRef<Point|null>(null);
  const drag=useRef<(Point&{pointer:number})|null>(null);
  const queued=useRef<Point|null>(null);
  const frame=useRef(0);
  const move=(point:Point,manual=true)=>{
    const el=sheet.current;
    if(!el)return;
    const x=Math.max(8,Math.min(innerWidth-el.offsetWidth-8,point.x));
    const y=Math.max(8,Math.min(innerHeight-el.offsetHeight-8,point.y));
    if(manual)panelPosition.current={x,y};
    el.style.inset=y+"px auto auto "+x+"px";
    el.style.translate="none";
  };
  const flush=()=>{
    frame.current=0;
    if(queued.current)move(queued.current);
    queued.current=null;
  };
  useLayoutEffect(()=>()=>{cancelAnimationFrame(frame.current);frame.current=0;queued.current=null;drag.current=null;},[view]);
  useLayoutEffect(()=>{
    const el=sheet.current;
    if(!el)return;
    const fit=()=>{
      if(drag.current||(!panelPosition.current&&!targets.length))return;
      const rect=el.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      const wanted=panelPosition.current??{x:rect.left,y:rect.top};
      move(placePanel(wanted,rect.width,rect.height,targets,innerWidth,innerHeight),false);
    };
    fit();
    const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(fit);
    if(el)observer?.observe(el);
    window.addEventListener("resize",fit);
    return ()=>{observer?.disconnect();window.removeEventListener("resize",fit);};
  },[view,targets]);
  return <button type="button" className="studioGrip" title="Povuci panel ili ga premjesti strelicama" aria-label="Premjesti panel. Povuci ili koristi strelice. Tipkom Enter promijeni kut."
    onPointerDown={event=>{
      const rect=sheet.current?.getBoundingClientRect();
      if(!rect||event.button!==0||!event.isPrimary)return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current={pointer:event.pointerId,x:event.clientX-rect.left,y:event.clientY-rect.top};
    }}
    onPointerMove={event=>{
      const anchor=drag.current;
      if(anchor?.pointer!==event.pointerId)return;
      queued.current={x:event.clientX-anchor.x,y:event.clientY-anchor.y};
      if(!frame.current)frame.current=requestAnimationFrame(flush);
    }}
    onLostPointerCapture={event=>{
      if(drag.current?.pointer!==event.pointerId)return;
      cancelAnimationFrame(frame.current);flush();drag.current=null;
      const rect=sheet.current?.getBoundingClientRect();
      if(targets.length&&rect&&panelPosition.current){
        move(placePanel(panelPosition.current,rect.width,rect.height,targets,innerWidth,innerHeight),false);
      }
    }}
    onKeyDown={event=>{
      const rect=sheet.current?.getBoundingClientRect();
      if(!rect||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key))return;
      event.preventDefault();
      const step=event.shiftKey?48:12;
      move({x:rect.left+(event.key==="ArrowLeft"?-step:event.key==="ArrowRight"?step:0),
        y:rect.top+(event.key==="ArrowUp"?-step:event.key==="ArrowDown"?step:0)});
    }}
    onClick={event=>{
      if(event.detail)return;
      const rect=sheet.current?.getBoundingClientRect();
      if(rect)move({x:rect.left+rect.width/2>innerWidth/2?8:innerWidth,y:rect.top+rect.height/2>innerHeight/2?8:innerHeight});
    }}>
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        {[5,10,15].map(y=><g key={y}><circle cx="7" cy={y} r="1.45"/><circle cx="13" cy={y} r="1.45"/></g>)}
      </svg>
  </button>;
}


function readNotes(storage:string):Note[]{
  try {
    const data=JSON.parse(localStorage.getItem(storage)??"[]");
    if(Array.isArray(data))return data.filter(row=>row&&typeof row.text==="string"&&row.text.length<=600&&
      Array.isArray(row.ids)&&row.ids.length>0&&row.ids.every((id:unknown)=>typeof id==="string"&&/^[a-z0-9]+$/.test(id)));
  } catch { /* Browser storage is optional. */ }
  return [];
}
export function useElementNotes(storage:string,screen:string){
  const [scope]=useState(pagePerson);
  const key=scope?bookKey(scope):storage;
  const load=()=>scope?(readBook(key)[screen]??[]):readNotes(storage);
  const [notes,set]=useState(()=>{try{return load();}catch{return [];}});
  const [failed,warn]=useState(false);
  useLayoutEffect(()=>{
    const refresh=(event:StorageEvent)=>{
      if(event.key&&event.key!==key)return;
      try{set(load());}catch{warn(true);}
    };
    window.addEventListener("storage",refresh);
    return ()=>window.removeEventListener("storage",refresh);
  },[key,screen]);
  function write(ids:string[],text:string){
    const signature=[...ids].sort().join(".");
    try{
      if(scope!==pagePerson())throw Error();
      const book=scope?readBook(key):null;
      const next=(book?book[screen]??[]:readNotes(storage)).filter(note=>note.ids.join(".")!==signature);
      if(text.trim())next.unshift({ids:[...ids].sort(),text:text.trim()});
      if(book){
        if(next.length)book[screen]=next;
        else delete book[screen];
      }
      localStorage.setItem(key,JSON.stringify(book??next));
      set(next);warn(false);return true;
    } catch {warn(true);return false;}
  }
  return {notes,write,failed,account:!!scope};
}
