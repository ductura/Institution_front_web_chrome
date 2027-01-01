"use client";
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";

// Only visual controls belong in undo. Notes, sync cursors and credentials never enter the trail.
export function visualKeys(storage:string,light:boolean){
  return [light?".light.elements":".elements",".regions",".cardFields",".shortcuts",".schedule",".desk.art"].map(s=>storage+s);
}
function capture(keys:string[]){
  try{return keys.map(k=>localStorage.getItem(k));}catch{return keys.map(()=>null);}
}
export function useVisualChanges(storage:string,light:boolean){
  const keys=visualKeys(storage,light);
  const scope=keys[0];
  const [record,set]=useState(()=>({scope,values:capture(keys)}));
  const values=record.scope===scope?record.values:capture(keys);
  useEffect(()=>{
    const update=(e?:Event)=>{
      if(!e||keys.includes((e as CustomEvent).detail))set({scope,values:capture(keys)});
    };
    update();
    window.addEventListener("ductura:visual-change",update);
    return ()=>window.removeEventListener("ductura:visual-change",update);
  },[scope]);
  function restore(target:(string|null)[]){
    keys.forEach((key,i)=>{
      if(target[i]===values[i])return;
      try{
        if(localStorage.getItem(key)!==values[i])return;
        if(target[i]===null)localStorage.removeItem(key);
        else localStorage.setItem(key,target[i]!);
        window.dispatchEvent(new StorageEvent("storage",{key,newValue:target[i]}));
      }catch{ /* Keep the last successful value. */ }
    });
    set({scope,values:capture(keys)});
  }
  return {values,restore};
}

type Trail={past:string[];now:string;future:string[]};
export function step(t:Trail,next:"undo"|"redo"):Trail{
  const {past,now,future}=t;
  if(next==="undo"&&past[0])return {past:past.slice(1),now:past[0],future:[now,...future]};
  if(next==="redo"&&future[0])return {past:[now,...past],now:future[0],future:future.slice(1)};
  return t;
}
export function useChangeTools(key:string,ready:boolean,raw:string,apply:(raw:string)=>void,preview:(raw?:string)=>void,describe:(before:string,now:string)=>string){
  const [trail,set]=useState<Trail>({past:[],now:raw,future:[]});
  const owner=useRef("");
  const restoring=useRef(false);
  const [split,show]=useState(false);
  const caption=useMemo(()=>trail.past[0]?describe(trail.past[0],trail.now):"",[trail]);
  useEffect(()=>{
    if(!ready){owner.current="";return;}
    if(owner.current!==key){
      owner.current=key;set({past:[],now:raw,future:[]});show(false);return;
    }
    const skip=restoring.current;
    restoring.current=false;
    set(t=>t.now===raw?t:skip?{...t,now:raw}:{past:[t.now,...t.past].slice(0,20),now:raw,future:[]});
  },[key,ready,raw]);
  function change(action:"undo"|"redo"){
    const next=step(trail,action);
    if(next===trail)return;
    restoring.current=true;
    set(next);apply(next.now);
  }
  const node=<div className="changeTools" role="group" aria-label="Izmjene izgleda">
    <button type="button" disabled={!trail.past.length} onClick={()=>change("undo")}>Poništi</button>
    <button type="button" disabled={!trail.future.length} onClick={()=>change("redo")}>Ponovi</button>
    <button type="button" disabled={!caption} title={caption||"Promijeni izgled stranice za usporedbu"} onClick={()=>show(true)}>Usporedi</button>
  </div>;
  const comparison=split&&caption&&trail.past[0]&&createPortal(<Comparison caption={caption} start={()=>preview(trail.past[0])} end={()=>preview()} stop={()=>{preview();show(false);}}/>,document.body);
  return {node,comparison,compare:caption?()=>show(true):undefined,undo:trail.past.length?()=>change("undo"):undefined,redo:trail.future.length?()=>change("redo"):undefined};
}

// Freeze the current page locally before showing the earlier version underneath.
// No scripts, form values, storage or network requests are copied to the comparison.
function Comparison({caption,start,end,stop}:{caption:string;start:()=>void;/** Puts the page back; also when the effect is only run again. */end:()=>void;stop:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  const latest=useRef(end);latest.current=end;
  const slider=useRef<HTMLDivElement>(null);
  function setPosition(n:number){
    const value=Math.max(0,Math.min(100,Math.round(n)));
    ref.current?.setAttribute("data-moved","");
    slider.current?.setAttribute("aria-valuenow",String(value));
    ref.current?.style.setProperty("--split",value+"%");
  }
  function move(x:number){
    const rect=slider.current!.getBoundingClientRect();
    if(rect.width)setPosition((x-rect.left)*100/rect.width);
  }
  useLayoutEffect(()=>{
    const dialog=ref.current!;
    const frame=dialog.querySelector("iframe")!;
    const doc=frame.contentDocument;
    if(!doc){stop();return;}
    const root=document.documentElement;
    const previous=root.getAttribute("data-appearance-open");
    const trigger=document.activeElement;
    const panel=document.querySelector<HTMLElement>(".appearancePanel");
    const body=panel?.querySelector<HTMLElement>(":scope > .inner")??panel;const scroll=body?.scrollTop??0;
    root.removeAttribute("data-appearance-open");
    root.setAttribute("data-comparing","");
    for(const a of root.attributes)if(a.name.startsWith("data-")||["style","class","lang"].includes(a.name))doc.documentElement.setAttribute(a.name,a.value);
    const copy=document.body.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("script,iframe,object,embed,video,audio,form,dialog,.appearancePanel,.quickAppearance,[contenteditable]").forEach(n=>n.remove());
    copy.querySelectorAll<HTMLInputElement>("input,textarea").forEach(n=>{n.value="";});
    copy.querySelectorAll("[src],[srcset]").forEach(n=>{n.removeAttribute("src");n.removeAttribute("srcset");});
    copy.inert=true;
    const css=doc.createElement("style");
    css.textContent=Array.from(document.styleSheets,s=>{try{return Array.from(s.cssRules,r=>r.cssText).join("\n");}catch{return "";}}).join("\n")+
      "\n*{animation:none!important;transition:none!important}html{overflow:hidden!important}";
    doc.head.append(css);doc.body.replaceWith(copy);
    frame.contentWindow?.scrollTo(0,window.scrollY);
    dialog.showModal();
    start();
    slider.current?.focus({preventScroll:true});
    return ()=>{
      root.removeAttribute("data-comparing");
      if(previous!==null&&panel?.isConnected)root.setAttribute("data-appearance-open",previous);
      dialog.close();
      latest.current();
      if(body?.isConnected)body.scrollTop=scroll;
      if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus({preventScroll:true});
    };
  },[]);
  return <dialog ref={ref} className="changeSplit" data-element-editor="" aria-label="Prije i poslije"
      onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();stop();}}}
      onCancel={e=>{e.preventDefault();stop();}}>
    <iframe title="Sadašnji izgled" tabIndex={-1} sandbox="allow-same-origin"/>
    <div ref={slider} className="splitSurface" role="slider" aria-label="Granica usporedbe" aria-valuemin={0} aria-valuemax={100} aria-valuenow={50} tabIndex={0}
      onPointerDown={e=>{if(e.button!==0||!e.isPrimary)return;e.currentTarget.setPointerCapture(e.pointerId);move(e.clientX);}}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))move(e.clientX);}}
      onKeyDown={e=>{
        const current=Number(e.currentTarget.getAttribute("aria-valuenow"));
        const positions:Record<string,number>={ArrowLeft:current-1,ArrowRight:current+1,ArrowUp:current+1,ArrowDown:current-1,PageUp:current+10,PageDown:current-10,Home:0,End:100};
        if(Object.hasOwn(positions,e.key)){e.preventDefault();setPosition(positions[e.key]!);}
      }}>
      <span className="splitGrip" aria-hidden="true">
        <svg width="26" height="22" viewBox="0 0 26 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m8 6-5 5 5 5m10-10 5 5-5 5"/></svg>
      </span>
    </div>
    <div className="splitBar"><span>{caption}</span><button type="button" onClick={stop}>Gotovo</button></div>
    <span className="splitHint">Prije ← Povuci → Sada</span>
  </dialog>;
}
