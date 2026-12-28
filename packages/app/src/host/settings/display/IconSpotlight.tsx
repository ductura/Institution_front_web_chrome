"use client";
import {useLayoutEffect,useRef,useState} from "react";
import {identify,type Target} from "./icon-targets";
import {slots} from "./DeskSettings";

type Spot={item:Target;x:number;y:number;r:number;rx:number;ry:number};
const title=(t:Target)=>Object.hasOwn(slots,t.key)?slots[t.key as keyof typeof slots]:t.label;
export function liveElement(target:Target){
  if(target.el.isConnected)return target.el;
  return Array.from(document.querySelectorAll("[data-icon-slot]")).find(el=>el.getAttribute("data-icon-slot")===target.key);
}

export function positionPicker(dialog:HTMLElement,spot:Spot,width:number,height:number){
  const gap=spot.r+16;
  const left=spot.x-gap, right=width-spot.x-gap;
  const side=Math.max(left,right)>=330;
  const above=spot.y-gap,below=height-spot.y-gap;
  const w=Math.min(372,(side?Math.max(left,right):width)-20);
  const h=side?height-24:Math.max(above,below)-12;
  const x=side?(left>right?left-w:spot.x+gap):(width-w)/2;
  const y=side?12:above>below?12:spot.y+gap;
  Object.assign(dialog.style,{top:Math.round(y)+"px",left:Math.round(x)+"px",width:w+"px",maxHeight:h+"px",
    bottom:side?"12px":"auto",right:"auto",margin:side?"auto 0":"0"});
}
export function IconSpotlight({target,choose,finish}:{target?:Target;choose:(item:Target)=>void;finish:()=>void}){
  const [spots,show]=useState<Spot[]>([]);
  const ref=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const layer=ref.current!;
    const host=document.querySelector<HTMLElement>("dialog[open]:not(.iconStudio)");
    if(host && !target && layer.showPopover)layer.showPopover();
    let frame=0;
    function measure(){
      frame=0;
      const w=window.innerWidth,h=window.innerHeight;
      const visible:Spot[]=[];
      const nodes=target?[liveElement(target)]:Array.from(document.querySelectorAll("[data-pickable]"));
      for(const el of nodes){
        if(!el||(!target&&host&&!host.contains(el)))continue;
        const b=el.getBoundingClientRect();
        const x=Math.round(b.left+b.width/2),y=Math.round(b.top+b.height/2);
        if(!b.width||!b.height||x<0||y<0||x>w||y>h||getComputedStyle(el).visibility==="hidden")continue;
        if(!target){
          const hit=document.elementsFromPoint(x,y).find(node=>!node.closest(".iconSpotlight"));
          if(hit && !el.contains(hit)&&!hit.contains(el))continue;
        }
        const item=target??identify(el);
        if(!item)continue;
        const r=Math.max(18,Math.min(40,Math.ceil(Math.max(b.width,b.height)/2)+8));
        visible.push({item,x,y,r,rx:r,ry:r});
      }
      // Neighbouring task icons can be closer together than the height of the page glyph.
      for(const a of visible)for(const b of visible){
        if(a===b)continue;
        const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);
        if(dx*dx+dy*dy>=(a.r+b.r+4)**2)continue;
        if(dx>dy)a.rx=Math.min(a.rx,Math.max(13,Math.floor(dx/2)-2));
        else a.ry=Math.min(a.ry,Math.max(13,Math.floor(dy/2)-2));
      }
      show(visible);
      const dialog=document.querySelector<HTMLElement>("dialog.iconStudio[open]");
      if(visible[0]&&target&&dialog)positionPicker(dialog,visible[0],w,h);
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(measure);}
    const watch=new MutationObserver(records=>{
      if(records.some(r=>r.target instanceof Element&&!r.target.closest(".iconSpotlight,.iconStudio")))schedule();
    });
    watch.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["data-pickable","data-icon-slot","data-custom-icon"]});
    window.addEventListener("scroll",schedule,true);
    window.addEventListener("resize",schedule);
    window.visualViewport?.addEventListener("resize",schedule);
    measure();schedule();
    const settle=window.setTimeout(schedule,320);
    return ()=>{
      watch.disconnect();cancelAnimationFrame(frame);clearTimeout(settle);
      window.removeEventListener("scroll",schedule,true);
      window.removeEventListener("resize",schedule);
      window.visualViewport?.removeEventListener("resize",schedule);
    };
  },[target]);
  const mask=spots.map(({x,y,rx,ry})=>"radial-gradient(ellipse "+rx+"px "+ry+"px at "+x+"px "+y+"px,transparent 97%,black 100%)").join(",");
  const below=spots.some(s=>s.y+s.r>window.innerHeight-80&&Math.abs(s.x-window.innerWidth/2)<162);
  return <div ref={ref} className="iconSpotlight" {...(document.querySelector("dialog[open]:not(.iconStudio)")&&!target?{popover:"manual" as const}:{})}>
    <div className="iconVeil" style={{maskImage:mask,WebkitMaskImage:mask}}/>
    {spots.map(({item,x,y,rx,ry},i)=>{
      const style={top:y,left:x,width:rx*2,height:ry*2};
      return target?<span key={i} style={style} className="spotRing selected"/>:
        <button type="button" className="spotRing" key={item.key+i} style={style} title={title(item)} aria-label={"Promijeni ikonu: "+title(item)} onClick={()=>choose(item)}>
          <span aria-hidden="true">+</span>
        </button>;
    })}
    {!target&&<div className="iconPrompt" data-top={below||undefined}>
      <span>{spots.length?"Odaberi ikonu":"Pomakni stranicu"}</span><button type="button" onClick={finish}>Završi</button>
    </div>}
  </div>;
}
