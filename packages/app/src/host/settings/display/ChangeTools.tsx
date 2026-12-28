"use client";
import {useEffect,useRef,useState} from "react";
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
export function useChangeTools(key:string,ready:boolean,raw:string,apply:(raw:string)=>void,preview:(raw?:string)=>void){
  const [trail,set]=useState<Trail>({past:[],now:raw,future:[]});
  const owner=useRef("");
  const restoring=useRef(false);
  const [split,show]=useState(false);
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
  return <div className="changeTools" role="group" aria-label="Izmjene izgleda">
    <button type="button" disabled={!trail.past.length} onClick={()=>change("undo")}>Poništi</button>
    <button type="button" disabled={!trail.future.length} onClick={()=>change("redo")}>Ponovi</button>
    <button type="button" disabled={!trail.past.length} onClick={()=>show(true)}>Usporedi</button>
    {split&&trail.past[0]&&createPortal(<Comparison start={()=>preview(trail.past[0])} stop={()=>{preview();show(false);}}/>,document.body)}
  </div>;
}

// Freeze the current page locally before showing the earlier version underneath.
// No scripts, form values, storage or network requests are copied to the comparison.
function Comparison({start,stop}:{start:()=>void;stop:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  const latest=useRef(stop);latest.current=stop;
  useEffect(()=>{
    const dialog=ref.current!;
    const frame=dialog.querySelector("iframe")!;
    const doc=frame.contentDocument;
    if(!doc)return;
    const root=document.documentElement;
    for(const a of root.attributes)if(a.name.startsWith("data-")||["style","class","lang"].includes(a.name))doc.documentElement.setAttribute(a.name,a.value);
    const copy=document.body.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("script,iframe,object,embed,video,audio,form,dialog,.quickAppearance,[contenteditable]").forEach(n=>n.remove());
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
    return ()=>{dialog.close();latest.current();};
  },[]);
  return <dialog ref={ref} className="changeSplit" data-element-editor="" aria-label="Prije i poslije" onCancel={e=>{e.preventDefault();stop();}}>
    <iframe title="Sadašnji izgled" tabIndex={-1} sandbox="allow-same-origin"/>
    <div><span>Prije</span><input aria-label="Granica usporedbe" type="range" min={0} max={100} defaultValue={50}
      onInput={e=>ref.current?.style.setProperty("--split",e.currentTarget.value+"%")}/><span>Sada</span><button type="button" onClick={stop}>Gotovo</button></div>
  </dialog>;
}
