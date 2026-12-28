"use client";
import {useLayoutEffect,useRef,useState,type RefObject} from "react";

type Point={x:number;y:number};
export function usePanelPosition(sheet:RefObject<HTMLElement|null>,view:string){
  const panelPosition=useRef<Point|null>(null);
  const drag=useRef<(Point&{pointer:number})|null>(null);
  const move=(point:Point)=>{
    const el=sheet.current;
    if(!el)return;
    const x=Math.max(8,Math.min(innerWidth-el.offsetWidth-8,point.x));
    const y=Math.max(8,Math.min(innerHeight-el.offsetHeight-8,point.y));
    panelPosition.current={x,y};
    el.style.inset=y+"px auto auto "+x+"px";
    el.style.translate="none";
  };
  useLayoutEffect(()=>{
    const el=sheet.current;
    const fit=()=>{if(panelPosition.current)move(panelPosition.current);};
    fit();
    const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(fit);
    if(el)observer?.observe(el);
    window.addEventListener("resize",fit);
    return ()=>{observer?.disconnect();window.removeEventListener("resize",fit);};
  },[view]);
  return <button type="button" className="studioGrip" title="Povuci panel ili ga premjesti strelicama" aria-label="Premjesti panel. Povuci ili koristi strelice. Tipkom Enter promijeni kut."
    onPointerDown={event=>{
      const rect=sheet.current?.getBoundingClientRect();
      if(!rect||event.button!==0||!event.isPrimary)return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current={pointer:event.pointerId,x:event.clientX-rect.left,y:event.clientY-rect.top};
    }}
    onPointerMove={event=>{
      const anchor=drag.current;
      if(anchor?.pointer===event.pointerId)move({x:event.clientX-anchor.x,y:event.clientY-anchor.y});
    }}
    onLostPointerCapture={()=>{drag.current=null;}}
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

type Note={ids:string[];text:string};
function readNotes(storage:string):Note[]{
  try {
    const data=JSON.parse(localStorage.getItem(storage)??"[]");
    if(Array.isArray(data))return data.filter(row=>row&&typeof row.text==="string"&&row.text.length<=600&&
      Array.isArray(row.ids)&&row.ids.length>0&&row.ids.every((id:unknown)=>typeof id==="string"&&/^[a-z0-9]+$/.test(id)));
  } catch { /* Browser storage is optional. */ }
  return [];
}
export function useElementNotes(storage:string){
  const [notes,set]=useState(()=>readNotes(storage));
  const [failed,warn]=useState(false);
  function write(ids:string[],text:string){
    const signature=[...ids].sort().join(".");
    const next=notes.filter(note=>note.ids.join(".")!==signature);
    if(text.trim())next.unshift({ids:[...ids].sort(),text:text.trim()});
    try{
      localStorage.setItem(storage,JSON.stringify(next));
      set(next);warn(false);return true;
    } catch {warn(true);return false;}
  }
  return {notes,write,failed};
}
