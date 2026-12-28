"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";

const samples={
  height:"[data-task-layout] li[data-kind] > button,td,th",
  gap:"[data-task-layout] li[data-kind] + li[data-kind]",
  radius:"button,input[type=search],select",
  rim:"[data-task-layout]>section,section[aria-labelledby],article,[data-appearance-card]",
  shade:"[data-task-layout]>section,section[aria-labelledby],article,[data-appearance-card]",
  links:"a[href],[role=link]",
  contrast:"time,small,[data-task-status]",
  focus:"button:not(:disabled),a[href],input:not(:disabled)",
};
type Sample=keyof typeof samples;

// One non-interactive cutout, measured at most once per frame. Never move keyboard focus.
export function usePreviewArea(){
  const [sample,select]=useState<Sample>();
  const layer=useRef<HTMLDivElement>(null);
  const timeout=useRef<number>(0);
  function show(key?:Sample,brief=false){
    window.clearTimeout(timeout.current);
    select(key);
    if(brief)timeout.current=window.setTimeout(()=>select(undefined),1450);
  }
  useEffect(()=>()=>window.clearTimeout(timeout.current),[]);
  useEffect(()=>{
    const veil=layer.current;
    const main=document.querySelector<HTMLElement>("[data-shell]>main[data-page]");
    if(!sample||!veil||!main)return;
    const nodes=main.querySelectorAll<HTMLElement>(samples[sample]);
    let frame=0;
    function measure(){
      frame=0;
      const panel=document.querySelector(".appearancePanel")?.getBoundingClientRect();
      const bounds=main!.getBoundingClientRect();
      const x=Math.max(0,bounds.left),y=Math.max(0,bounds.top);
      const right=Math.min(innerWidth,bounds.right,panel&&panel.left>innerWidth/3?panel.left:innerWidth);
      const bottom=Math.min(innerHeight,bounds.bottom,panel&&panel.left<=innerWidth/3?panel.top:innerHeight);
      veil!.hidden=true;
      if(right-x<72||bottom-y<50)return;
      for(const node of nodes){
        if(node.closest("aside,nav,[data-sidebar],[inert],[hidden],[aria-hidden=true],[contenteditable],.editor-surface,[data-submitted-text]"))continue;
        const b=node.getBoundingClientRect();
        const l=Math.max(b.left-6,x+4),t=Math.max(b.top-6,y+4),r=Math.min(b.right+6,right-4),d=Math.min(b.bottom+6,bottom-4);
        if(r-l<22||d-t<18||getComputedStyle(node).visibility!=="visible")continue;
        Object.assign(veil!.style,{left:x+"px",insetBlockStart:y+"px",width:right-x+"px",height:bottom-y+"px",
          clipPath:"polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,"+
            [ [l,t],[l,d],[r,d],[r,t],[l,t] ].map(([a,b])=>(a!-x)+"px "+(b!-y)+"px").join(",")+")"});
        const ring=veil!.firstElementChild as HTMLElement;
        Object.assign(ring.style,{left:l-x-2+"px",insetBlockStart:t-y-2+"px",width:r-l+4+"px",height:d-t+4+"px"});
        veil!.hidden=false;
        break;
      }
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(measure);}
    schedule();
    const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(schedule);
    observer?.observe(main);
    window.addEventListener("resize",schedule);
    window.addEventListener("scroll",schedule,true);
    return ()=>{observer?.disconnect();cancelAnimationFrame(frame);window.removeEventListener("resize",schedule);window.removeEventListener("scroll",schedule,true);};
  },[sample]);
  return {show,overlay:sample?createPortal(<div hidden ref={layer} className="appearanceVeil" aria-hidden="true"><i/></div>,document.body):null};
}
