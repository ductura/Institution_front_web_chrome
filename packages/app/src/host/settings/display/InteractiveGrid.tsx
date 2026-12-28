"use client";
import {useRef,useState,type ReactNode,type PointerEvent,type CSSProperties} from "react";

const ids=["header","search","timeline","stats","deadlines","filters","tasks"] as const;
type Id=typeof ids[number];
type Cell={key:Id;span:number;height?:number;fixed?:true;hidden?:true};
export type Grid=Cell[];
export type Sections=Partial<Record<Id,ReactNode>>;
const defaults={header:6,search:6,timeline:12,stats:5,deadlines:7,filters:12,tasks:12};
const labels={search:"Pretraživanje",stats:"Statistika",deadlines:"Rokovi",filters:"Filtri"};
const extra=(id:Id)=>id==="stats"||id==="deadlines"||id==="timeline";
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,Math.round(n)));
export function readGrid(input?:Grid):Grid|undefined{
  if(!Array.isArray(input))return;
  const seen=new Set<Id>();
  const result:Grid=[];
  for(const item of input){
    if(!item||!ids.includes(item.key)||seen.has(item.key))continue;
    const {key,span,height}=item;
    seen.add(key);
    result.push({key,span:Number.isFinite(span)?clamp(span,4,12):defaults[key],
      ...(height&&Number.isFinite(height)?{height:clamp(height,130,1200)}:{}),
      ...(item.fixed===true?{fixed:true}:{}),...(item.hidden===true&&!item.fixed&&extra(key)?{hidden:true}:{})});
  }
  for(const key of ids)if(!seen.has(key))result.push({key,span:defaults[key]});
  return result;
}
type Props={sections:Sections;grid:Grid;editing:boolean;locked?:boolean;optional:boolean;
  titles:{header:string;timeline:string;tasks:string};commit:(items:Grid)=>void};
export function InteractiveGrid({sections,grid,editing,locked,optional,titles,commit}:Props){
  const [preview,set]=useState<Cell>();
  const host=useRef<HTMLDivElement>(null);
  const title={...titles,...labels};
  const shown=grid.filter(cell=>sections[cell.key]!=null&&!(cell.hidden&&optional));
  const free=shown.filter(cell=>!cell.fixed);
  function patch(row:Cell,change:Partial<Cell>){
    commit(grid.map(c=>c.key===row.key?{...row,...change}:c));
  }
  function move(item:Cell,to:number){
    const from=free.indexOf(item);
    if(from<0||!free[to]||from===to||locked)return;
    const next=free.slice();
    next.splice(to,0,...next.splice(from,1));
    commit(grid.map(c=>free.includes(c)?next.shift()!:c));
  }
  const pointer=useRef<{id:number;x:number;y:number;width:number;height:number;unit:number;draft?:Cell}|undefined>(undefined);
  function start(e:PointerEvent<HTMLButtonElement>){
    if(e.button!==0||!e.isPrimary||!host.current)return;
    const grid=e.currentTarget.closest<HTMLElement>("[data-grid-key]")!;
    const box=grid.getBoundingClientRect();
    pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY,width:box.width,height:grid.querySelector<HTMLElement>(".gridBody")!.offsetHeight,unit:(host.current.getBoundingClientRect().width+16)/12};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function drag(e:PointerEvent<HTMLButtonElement>,cell:Cell,kind:"move"|"width"|"height"){
    const state=pointer.current;
    if(!state||e.pointerId!==state.id||!host.current)return;
    if(kind==="move"){
      if(e.clientY<45||e.clientY>innerHeight-45)window.scrollBy(0,e.clientY<45?-18:18);
      host.current.dataset.guides="move";
      const over=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-grid-key]");
      for(const row of host.current!.querySelectorAll<HTMLElement>("[data-grid-key]"))row.toggleAttribute("data-drop",row===over&&free.some(c=>c.key===row.dataset.gridKey&&c!==cell));
    }else{
      const raw=state.height+e.clientY-state.y;
      let height=raw;
      if(kind==="height"){
        const currentCell=e.currentTarget.parentElement!.querySelector<HTMLElement>(".gridBody")!;
        const top=currentCell.getBoundingClientRect().top;
        let delta=11;
        for(const peer of host.current.querySelectorAll<HTMLElement>(":scope > [data-grid-key] > .gridBody")){
          if(peer===currentCell)continue;
          const aligned=peer.getBoundingClientRect().bottom-top;
          if(aligned>=130&&Math.abs(raw-aligned)<delta){height=aligned;delta=Math.abs(raw-aligned);}
        }
      }
      state.draft=kind==="width"?{...cell,span:clamp((state.width+16+e.clientX-state.x)/state.unit,4,12)}:
        {...cell,height:clamp(height,130,1200)};
      host.current.dataset.guides=kind;
      set(state.draft);
    }
  }
  function clear(){
    pointer.current=undefined;
    if(host.current)delete host.current.dataset.guides;
    set(undefined);
    for(const row of host.current?.querySelectorAll("[data-drop]")??[])row.removeAttribute("data-drop");
  }
  function grip(cell:Cell,kind:"move"|"width"|"height"){
    const label=kind==="move"?"Premjesti":kind==="width"?"Širina":"Visina";
    return <button type="button" className={"gridGrip grid-"+kind} aria-label={label+", "+title[cell.key]} title={label+" – povuci ili koristi strelice"}
      onPointerDown={start} onPointerMove={e=>drag(e,cell,kind)}
      onPointerCancel={clear} onLostPointerCapture={clear}
      onPointerUp={e=>{
        if(pointer.current?.id!==e.pointerId)return;
        if(!pointer.current.draft&&kind!=="move"&&(pointer.current.x!==e.clientX||pointer.current.y!==e.clientY))drag(e,cell,kind);
        if(kind==="move"){
          const key=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-grid-key]")?.dataset.gridKey;
          move(cell,free.findIndex(c=>c.key===key));
        }else if(pointer.current.draft)patch(cell,pointer.current.draft);
        clear();
      }}
      onKeyDown={e=>{
        if(e.key==="Escape"&&pointer.current){e.preventDefault();e.stopPropagation();clear();return;}
        if(!["ArrowUp","ArrowLeft","ArrowRight","ArrowDown"].includes(e.key))return;
        e.preventDefault();
        const step=e.key==="ArrowLeft"||e.key==="ArrowUp"?-1:1;
        if(kind==="move")move(cell,free.indexOf(cell)+step);
        if(kind==="width")patch(cell,{span:clamp(cell.span+step,4,12)});
        if(kind==="height")patch(cell,{height:clamp((cell.height??e.currentTarget.parentElement!.querySelector<HTMLElement>(".gridBody")!.offsetHeight)+step*24,130,1200)});
      }}>{kind==="move"?<svg aria-hidden="true" width="18" height="22" fill="currentColor">{[5,12].flatMap(x=>[5,11,17].map(y=><circle key={x+"-"+y} cx={x} cy={y} r="1.5"/>))}</svg>:null}</button>;
  }
  function preset(template:"stack"|"split"|"overview"){
    commit(grid.map(cell=>{
      if(cell.fixed)return cell;
      const span=template==="stack"?12:template==="split"?6:
        cell.key==="tasks"||cell.key==="timeline"?12:cell.key==="stats"?4:cell.key==="deadlines"?8:6;
      return {...cell,span,height:undefined};
    }));
  }
  return <div className="deskGridFrame">
    {editing&&!locked&&<div className="gridTemplates" role="group" aria-label="Predlošci mreže">
      <button type="button" className="gridRestore" onClick={()=>preset("stack")}>Jedan stupac</button>
      <button type="button" className="gridRestore" onClick={()=>preset("split")}>Dva stupca</button>
      <button type="button" className="gridRestore" onClick={()=>preset("overview")}>Široki pregled</button>
    </div>}
    {editing&&grid.filter(cell=>cell.fixed&&sections[cell.key]==null).map(cell=>
      <button key={cell.key} className="gridRestore" type="button" disabled={locked} onClick={()=>patch(cell,{fixed:undefined})}>Otključaj – {title[cell.key]}</button>)}
    {editing&&optional&&grid.filter(cell=>cell.hidden&&sections[cell.key]!=null).map(cell=>
      <button key={cell.key} className="gridRestore" type="button" disabled={locked||cell.fixed} onClick={()=>patch(cell,{hidden:undefined})}>Prikaži – {title[cell.key]}</button>)}
    <div className="deskGrid" ref={host} data-editing={editing||undefined}>
      {shown.map(cell=>{
        const item=preview?.key===cell.key?preview:cell;
        const index=free.indexOf(cell);
        const changeable=editing&&!locked&&!cell.fixed;
        return <div key={cell.key} data-grid-key={cell.key} data-guide={preview?.key===cell.key||undefined} style={{gridColumn:"span "+item.span,"--cell-width":(100*item.span/12)+"%"} as CSSProperties}>
          {editing&&<div className="gridHead" role="group" aria-label={title[cell.key]}>
            {changeable&&grip(cell,"move")}
            <strong>{title[cell.key]}</strong>
            {changeable&&<>
              <button type="button" disabled={index<=0} aria-label={"Pomakni ranije, "+title[cell.key]} onClick={()=>move(cell,index-1)}>↑</button>
              <button type="button" disabled={index===free.length-1} aria-label={"Pomakni kasnije, "+title[cell.key]} onClick={()=>move(cell,index+1)}>↓</button>
              {optional&&extra(cell.key)&&<button type="button" onClick={()=>patch(cell,{hidden:true})}>Sakrij</button>}
            </>}
            <button type="button" disabled={locked} aria-pressed={!!cell.fixed} onClick={()=>patch(cell,{fixed:cell.fixed?undefined:true})}>{cell.fixed?"Otključaj":"Zaključaj"}</button>
            {changeable&&<button type="button" title="Vrati izvornu veličinu" onClick={()=>patch(cell,{span:defaults[cell.key],height:undefined})}>
              {item.span}/12 – {item.height?item.height+" px":"Auto"}
            </button>}
          </div>}
          <div className="gridBody" style={item.height?{height:item.height,overflow:"auto"}:undefined}>{sections[cell.key]}</div>
          {changeable&&<>{grip(cell,"width")}{grip(cell,"height")}</>}
        </div>;
      })}
    </div>
  </div>;
}
