"use client";
import {watchScreen} from "./screen-changes";
import { useLayoutEffect,useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { slots, useDesk,useTrialIcons } from "./DeskSettings";
import { IconSpotlight } from "./IconSpotlight";
import { IconArtLayer,useIconArt } from "./IconArt";
import { IconSelection } from "./IconSelection";
import { pickIconEvent, control, excluded, identify, paintIcon, targets, type Target } from "./icon-targets";

function Editor({target,close}:{target:Target;close:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  const {temporary}=useDesk();
  useLayoutEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>("header button")?.focus({preventScroll:true});
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} className="iconStudio" aria-label="Promijeni ikonu"
    onCancel={e=>{e.preventDefault();close();}} onClick={e=>{
      const r=e.currentTarget.getBoundingClientRect();
      if(e.target===e.currentTarget && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))close();
    }}>
    <header><div><small>Promijeni ikonu</small><strong>{Object.hasOwn(slots,target.key)?slots[target.key as keyof typeof slots]:target.label}</strong></div>
      <button type="button" onClick={close}>Gotovo</button></header>
    {temporary && <p role="status">Promjena vrijedi do zatvaranja stranice.</p>}
    <IconSelection target={target}/>
  </dialog>;
}

export function IconStudio(){
  const {owner,value,preview}=useDesk();
  const trial=useTrialIcons();
  const [picking,setPicking]=useState(false);
  const [target,setTarget]=useState<Target>();
  const registry=useRef(new Map<Element,string>());
  const choices=useRef<typeof value.icons>({});
  const {styles}=useIconArt(owner);
  const styled=Object.keys(styles).length>0;
  const active=!!owner && (styled||picking || [...Object.keys(value.icons),...Object.keys(trial)].some(k=>!Object.hasOwn(slots,k)));
  useEffect(()=>{setPicking(false);setTarget(undefined);},[owner]);
  useEffect(()=>{
    const next={...value.icons,...trial};
    for(const [el,key] of registry.current) {
      if(!el.hasAttribute("data-icon-slot") && choices.current[key]!==next[key])paintIcon(el,next[key]);
    }
    choices.current=next;
  },[value.icons,trial]);
  useEffect(()=>{
    if(!active)return;
    const entries=registry.current;
    function forget(el:Element){
      if(el.hasAttribute("data-custom-icon"))paintIcon(el);
      el.removeAttribute("data-pickable");
      el.removeAttribute("data-icon-art");
      entries.delete(el);
    }
    function register(el:Element){
      const item=identify(el);
      if(!item){if(entries.has(el))forget(el);return;}
      entries.set(el,item.key);
      if(styled)el.setAttribute("data-icon-art",item.key);
      if(picking)el.setAttribute("data-pickable","");
      if(el.hasAttribute("data-icon-slot"))return;
      const n=choices.current[item.key];
      if(n!==undefined||el.hasAttribute("data-custom-icon"))paintIcon(el,n);
    }
    document.querySelectorAll(targets).forEach(register);
    const observer=watchScreen(records=>{
      const changed=new Set<Element>();
      let removed=false;
      for(const r of records){
        if(r.removedNodes.length)removed=true;
        const node=r.target instanceof Element?r.target:r.target.parentElement;
        if(!node)continue;
        if(r.type==="attributes") {
          if(entries.has(node))changed.add(node);
          node.querySelectorAll(targets).forEach(el=>changed.add(el));
        }
        if(node.closest(excluded))continue;
        if(r.type!=="attributes")node.closest(control)?.querySelectorAll(targets).forEach(el=>changed.add(el));
        const svg=node.closest("svg");
        if(svg) changed.add(svg);
        if(node.matches(targets))changed.add(node);
        for(const node of r.addedNodes)if(node instanceof Element){
          if(node.matches(targets))changed.add(node);
          node.querySelectorAll(targets).forEach(el=>changed.add(el));
        }
      }
      changed.forEach(register);
      if(removed)for(const el of entries.keys())if(!el.isConnected||el.closest(excluded))forget(el);
    },["data-tool","aria-label","title","d","points","data-icon-slot","data-action","data-testid","href","viewBox","data-rail-lead","data-start-wizard","x","y","cx","cy","r","rx","ry","x1","x2","y1","y2","height","width","transform"],true);
    return ()=>{observer.disconnect();for(const el of entries.keys())forget(el);};
  },[active,owner,picking,styled]);
  useEffect(()=>{
    if(!owner||target)return;
    const begin=()=>setPicking(true);
    function pick(e:MouseEvent|KeyboardEvent) {
      if(!(e.target instanceof Element)||e.target.closest(excluded))return;
      const direct=e.target.closest(targets);
      const box=e.target.closest(control);
      const icons=box?Array.from(box.querySelectorAll(targets)):[];
      const selected=direct && identify(direct) || icons.map(identify).find(Boolean);
      if(!selected)return;
      e.preventDefault();e.stopImmediatePropagation();
      setTarget(selected);
    }
    let hold=0;
    const cancel=()=>window.clearTimeout(hold);
    const press=(e:PointerEvent)=>{
      cancel();
      if(e.pointerType!=="touch"||!e.isPrimary||picking||!(e.target instanceof Element)||e.target.closest(excluded))return;
      const icon=e.target.closest(targets) || e.target.closest(control)?.querySelector(targets);
      const item=icon && identify(icon);
      if(item)hold=window.setTimeout(()=>{if(item.el.isConnected)setTarget(item);},700);
    };
    window.addEventListener("pointerdown",press,true);
    window.addEventListener("pointerup",cancel,true);
    window.addEventListener("pointercancel",cancel,true);
    window.addEventListener("scroll",cancel,true);
    const click=(e:MouseEvent)=>{
      if(picking && e.target instanceof Element){
        if(e.target.closest(".iconSpotlight"))return;
        if(!e.target.closest("[data-pickable]")){e.preventDefault();e.stopImmediatePropagation();return;}
      }
      if(picking||e.altKey)pick(e);
    };
    const key=(e:KeyboardEvent)=>{
      if(picking && e.key==="Tab"){
        const actions=Array.from(document.querySelectorAll<HTMLButtonElement>(".iconSpotlight button"));
        const current=actions.indexOf(document.activeElement as HTMLButtonElement);
        if(actions.length){
          e.preventDefault();
          actions[current<0?0:(current+(e.shiftKey?-1:1)+actions.length)%actions.length]?.focus({preventScroll:true});
        }
        return;
      }
      if(e.altKey&&e.shiftKey&&e.code==="KeyI"){e.preventDefault();setPicking(!picking);}
      if(picking && e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();setPicking(false);}
      if(picking && (e.key==="Enter"||e.key===" "))pick(e);
    };
    window.addEventListener(pickIconEvent,begin);
    window.addEventListener("click",click,true);
    window.addEventListener("keydown",key,true);
    return ()=>{
      cancel();
      window.removeEventListener("pointerdown",press,true);
      window.removeEventListener("pointerup",cancel,true);
      window.removeEventListener("pointercancel",cancel,true);
      window.removeEventListener("scroll",cancel,true);
      window.removeEventListener(pickIconEvent,begin);
      window.removeEventListener("click",click,true);
      window.removeEventListener("keydown",key,true);
    };
  },[owner,picking,target]);
  useEffect(()=>{
    if(!picking||target)return;
    document.body.dataset.pickingIcon="";
    return ()=>{delete document.body.dataset.pickingIcon;};
  },[picking,target]);
  if(!owner)return null;
  if(!target&&!picking&&!styled)return null;
  return createPortal(<>
    {styled&&<IconArtLayer styles={styles}/>}
    {target && <Editor target={target} close={()=>{preview();setTarget(undefined);setPicking(true);}}/>}
    {(target||picking)&&<IconSpotlight target={target} choose={setTarget} finish={()=>setPicking(false)}/>}
  </>,document.body);
}
