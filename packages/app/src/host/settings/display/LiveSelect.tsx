"use client";
import {useEffect,useRef,useState} from "react";

/** Native navigation for touch and keyboard. Mouse users can audition each option before choosing. */
export function LiveSelect({title,value,options,preview,choose}:{
  title:string; value:string; options:readonly (readonly [string,string])[];
  preview:(id?:string)=>void; choose:(id:string)=>void;
}) {
  const [open,show]=useState(false);
  const root=useRef<HTMLDivElement>(null);
  const reset=useRef(preview);
  reset.current=preview;
  useEffect(()=>{
    if(!open)return;
    const dismiss=(e:Event)=>{if(e.target instanceof Node && !root.current?.contains(e.target))show(false);};
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();show(false);}};
    document.addEventListener("pointerdown",dismiss);
    document.addEventListener("focusin",dismiss);
    document.addEventListener("keydown",key,true);
    return ()=>{
      document.removeEventListener("pointerdown",dismiss);
      document.removeEventListener("focusin",dismiss);
      document.removeEventListener("keydown",key,true);
      reset.current();
    };
  },[open]);
  function commit(id:string){preview();choose(id);show(false);}
  return <div ref={root} className="liveSelect">
    <label>{title}
      <select value={value} onChange={event=>commit(event.target.value)} onMouseDown={event=>{
        if(event.button!==0 || !window.matchMedia?.("(hover:hover) and (pointer:fine)").matches)return;
        event.preventDefault();
        event.currentTarget.focus({preventScroll:true});
        show(!open);
      }}>
        {options.map(([id,text])=><option key={id} value={id}>{text}</option>)}
      </select>
    </label>
    {open && <div className="liveOptions" onPointerLeave={()=>preview()}>
      {options.map(([id,text])=><button type="button" key={id} aria-pressed={id===value}
        onPointerEnter={event=>{if(event.pointerType==="mouse")preview(id);}}
        onClick={()=>commit(id)}>{text}</button>)}
    </div>}
  </div>;
}
