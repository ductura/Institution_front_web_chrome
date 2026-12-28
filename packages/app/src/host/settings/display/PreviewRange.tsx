"use client";
import {useEffect,useRef,useState} from "react";

// Keep the thumb native. Only the live surface needs to follow a drag.
export function PreviewRange({value,min,max,step=1,unit="",readout=false,preview,commit}:{
  value:number;min:number;max:number;step?:number;unit?:string;readout?:boolean;
  preview:(n:number)=>void;commit:(n:number)=>void;
}){
  const dragging=useRef(false);
  const [draft,setDraft]=useState<number>();
  const pending=useRef<number|undefined>(undefined);
  const finish=()=>{
    dragging.current=false;
    const next=pending.current;
    pending.current=undefined;
    setDraft(undefined);
    if(next!==undefined)commit(next);
  };
  const latest=useRef(finish);
  latest.current=finish;
  useEffect(()=>{
    const release=()=>{if(dragging.current)latest.current();};
    window.addEventListener("blur",release);
    window.addEventListener("pointerup",release);
    window.addEventListener("pointercancel",release);
    return ()=>{
      window.removeEventListener("blur",release);
      window.removeEventListener("pointerup",release);
      window.removeEventListener("pointercancel",release);
    };
  },[]);
  return <><input type="range" min={min} max={max} step={step} value={draft??value}
    aria-valuetext={(draft??value)+unit} onPointerDown={()=>{dragging.current=true;}} onBlur={finish}
    onChange={event=>{
      const n=event.target.valueAsNumber;
      if(!dragging.current){commit(n);return;}
      pending.current=n;
      setDraft(n);
      preview(n);
    }}/>{readout && <span aria-hidden="true" className="quickValue">{draft??value}{unit}</span>}</>;
}
