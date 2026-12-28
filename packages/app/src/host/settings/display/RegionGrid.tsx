"use client";
import {useLayoutEffect,useRef,useState,type PointerEvent} from "react";
import {createPortal} from "react-dom";

export type Tile={span:number;height?:number;hidden?:boolean};
export type Tiles=Record<string,Tile>;
type Region={id:number;el:HTMLElement;key:string;label:string;locked:boolean;tile:Tile;group:string;canHide:boolean};
type Box={x:number;y:number;width:number;height:number};
type Props={regions:Region[];change:(r:Region,patch:Partial<Tile>)=>void;move:(r:Region,other:Region)=>void;
  lock:(r:Region)=>void;close:(settings:boolean)=>void;undo?:()=>void;redo?:()=>void};
const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,Math.round(v)));
const token=(r:Region)=>r.group+"-"+r.key;
export function RegionGrid({regions,change,move,lock,close,undo,redo}:Props){
  const [boxes,show]=useState<Record<string,Box>>({});
  const [active,pick]=useState("");
  const [guide,aim]=useState<{box:Box;label:string}>();
  const pointer=useRef<{id:number;startX:number;startY:number;box:Box;unit:number;target?:Region;draft?:Partial<Tile>}|null>(null);
  const current=regions.find(r=>token(r)===active);
  const box=current&&boxes[token(current)];
  useLayoutEffect(()=>{
    let frame=0;
    function measure(){
      frame=0;
      const next:Record<string,Box>={};
      for(const row of regions){
        const {x,y,width,height}=row.el.getBoundingClientRect();
        if(width&&height&&y<innerHeight&&y+height>0)next[token(row)]={x,y,width,height};
      }
      show(next);
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(schedule);
    for(const row of regions)observer?.observe(row.el);
    measure();
    window.addEventListener("resize",schedule);
    window.addEventListener("scroll",schedule,true);
    return ()=>{observer?.disconnect();cancelAnimationFrame(frame);window.removeEventListener("resize",schedule);window.removeEventListener("scroll",schedule,true);};
  },[regions]);
  function cancel(){pointer.current=null;aim(undefined);}
  function grip(row:Region,area:Box,mode:"move"|"width"|"height"){
    const label=mode==="move"?"Premjesti":mode==="width"?"Širina":"Visina";
    const peers=regions.filter(r=>r.group===row.group&&!r.locked&&!r.tile.hidden);
    function drag(e:PointerEvent<HTMLButtonElement>){
      const state=pointer.current;
      if(!state||e.pointerId!==state.id)return;
      const {box,unit}=state;
      if(mode==="move"){
        if(e.clientY<45||e.clientY>innerHeight-45)window.scrollBy(0,e.clientY<45?-18:18);
        state.target=peers.find(other=>{
          const b=boxes[token(other)];
          return b&&e.clientX>=b.x&&e.clientX<=b.x+b.width&&e.clientY>=b.y&&e.clientY<=b.y+b.height;
        });
        aim(state.target&&state.target!==row?{box:boxes[token(state.target)]!,label:state.target.label}:undefined);
      }else if(mode==="width"){
        const span=clamp((box.width+16+e.clientX-state.startX)/unit,4,12);
        state.draft={span};
        aim({box:{...box,width:unit*span-16},label:span+"/12"});
      }else{
        const raw=box.height+e.clientY-state.startY;
        const edges=regions.filter(peer=>peer!==row&&peer.group===row.group)
          .map(peer=>boxes[token(peer)]).filter((b):b is Box=>!!b)
          .map(b=>b.y+b.height-box.y).filter(h=>Math.abs(h-raw)<=10&&h>=120&&h<=1200);
        const snap=edges.sort((a,b)=>Math.abs(a-raw)-Math.abs(b-raw))[0];
        const height=clamp(snap??raw,120,1200);
        state.draft={height};
        aim({box:{...box,height},label:height+" px"+(snap?" – poravnato":"")});
      }
    }
    return <button type="button" className={"regionGrip "+mode} aria-label={label+", "+row.label}
      onFocus={()=>pick(token(row))}
      onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0)return;
        pick(token(row));
        pointer.current={id:e.pointerId,startX:e.clientX,startY:e.clientY,box:area,unit:((row.el.parentElement?.clientWidth||area.width)+16)/12};
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={drag} onPointerCancel={cancel} onLostPointerCapture={cancel}
      onPointerUp={e=>{
        const state=pointer.current;
        if(!state||e.pointerId!==state.id)return;
        if(state.target&&state.target!==row)move(row,state.target);
        if(state.draft)change(row,state.draft);
        cancel();
      }}
      onKeyDown={e=>{
        if(!["ArrowUp","ArrowLeft","ArrowRight","ArrowDown"].includes(e.key))return;
        e.preventDefault();
        const step=e.key==="ArrowLeft"||e.key==="ArrowUp"?-1:1;
        if(mode==="move"){
          const other=peers[peers.indexOf(row)+step];
          if(other)move(row,other);
        }else if(mode==="width")change(row,{span:clamp(row.tile.span+step,4,12)});
        else change(row,{height:clamp(area.height+step*24,120,1200)});
      }}>{mode==="move"?row.label:null}</button>;
  }
  return createPortal(<div data-element-editor="" className="regionOverlay" onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();if(pointer.current)cancel();else close(false);}}}>
    {regions.map(row=>{
      const area=boxes[token(row)];
      if(!area)return null;
      return <div key={token(row)} className="regionBox" data-current={current===row||undefined}
        style={{left:area.x,insetBlockStart:area.y,width:area.width,height:area.height}}>
        {row.locked?<button type="button" className="regionGrip move" onClick={()=>lock(row)}>Otključaj – {row.label}</button>:
          <>{grip(row,area,"move")}{grip(row,area,"width")}{grip(row,area,"height")}</>}
      </div>;
    })}
    {guide&&<div className="regionGuide" style={{left:guide.box.x,insetBlockStart:guide.box.y,width:guide.box.width,height:guide.box.height}}><span>{guide.label}</span></div>}
    <div className="regionBar" role="group" aria-label="Uređivanje mreže" data-top={box&&box.y>innerHeight/2||undefined}>
      <button type="button" onClick={()=>close(true)}>Raspored</button>
      <button type="button" disabled={!undo} onClick={undo}>Poništi</button>
      <button type="button" disabled={!redo} onClick={redo}>Ponovi</button>
      {current&&<><button type="button" onClick={()=>lock(current)}>{current.locked?"Otključaj":"Zaključaj"}</button>
        {!current.locked&&<button type="button" onClick={()=>change(current,{span:12,height:undefined})}>Izvorna veličina</button>}
        {!current.locked&&current.canHide&&<button type="button" onClick={()=>change(current,{hidden:!current.tile.hidden})}>{current.tile.hidden?"Prikaži":"Sakrij"}</button>}</>}
      {regions.filter(r=>r!==current&&r.tile.hidden&&!r.locked&&r.canHide).map(r=>
        <button type="button" key={token(r)} onClick={()=>change(r,{hidden:false})}>Prikaži – {r.label}</button>)}
      <button type="button" onClick={()=>close(false)}>Gotovo</button>
    </div>
  </div>,document.body);
}
