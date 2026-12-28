"use client";
import {watchScreen} from "./screen-changes";
import {useEffect,useLayoutEffect,useMemo,useState} from "react";
import {identify} from "./ScreenLooks";
import {useDesk} from "./DeskSettings";
import "./universal-layout.css";

type Props={storage:string;route:string;role?:string|null;enabled:boolean};
type Row={id:number;label:string;el:HTMLElement};
type Group={id:string;container:HTMLElement;rows:Row[];flow:string;offset:number};
type Plan={keys?:string[];order:number[];locked:number[];widths:number[];density?:"compact"|"airy"};
type Layout=Record<string,Plan>;
type Store=Record<string,Layout>;
const skip='aside,nav,form,dialog,table,[contenteditable=true],[role=dialog],[role=alert],[role=toolbar],[role=tablist],.ProseMirror,.editor-surface,[data-editor-chrome],[data-task-desk],.appearancePanel,.quickAppearance,.regionLayout';
const blocks='section,article,[role=region],[data-card],[data-appearance-block],div:has(>h2,>h3,>header h2,>header h3)';
const widths=[70,85,100];

function discover(root:HTMLElement){
  const groups:Group[]=[];
  const candidates=new Set<HTMLElement>();
  for(const el of root.querySelectorAll<HTMLElement>(blocks)){
    if(el.closest(skip+",[hidden]") || el.querySelector(skip+",h1") || !el.parentElement || getComputedStyle(el).display==="none")continue;
    if(el.parentElement.matches("main,section,div,article,[role=main]"))candidates.add(el);
    if(candidates.size>=80)break;
  }
  for(const container of new Set([...candidates].map(el=>el.parentElement!))){
    const css=getComputedStyle(container);
    const flow=css.display==="grid"?"grid":css.display==="flex"&&css.flexDirection==="column"?"column":css.display==="block"?"stack":"";
    if(!flow)continue;
    const children=Array.from(container.children);
    if(children.length>60)continue;
    let address="0";
    for(let node=container;node!==root&&node.parentElement;node=node.parentElement){
      address=Array.from(node.parentElement.children).indexOf(node)+"."+address;
    }
    const movable=(el:Element)=>el instanceof HTMLElement&&candidates.has(el);
    for(let i=0;i<children.length;){
      if(!movable(children[i]!)){i++;continue;}
      const start=i;
      const rows:Row[]=[];
      while(i<children.length&&movable(children[i]!)){
        const el=children[i++] as HTMLElement;
        const text=el.querySelector("h2,h3,h4")?.textContent||el.getAttribute("aria-label")||"";
        rows.push({el,id:rows.length,label:text.trim().replace(/\s+/g," ").slice(0,60)||"Odjeljak "+i});
      }
      // Only a prefix or suffix can move without changing the order of unrelated controls.
      const canMove=(start===0||i===children.length) && rows.every(({el})=>{
        const style=getComputedStyle(el);
        return !["absolute","fixed","sticky"].includes(style.position) && (!style.order||style.order==="0")
          && (!style.gridRowStart||style.gridRowStart==="auto") && (!style.gridColumnStart||style.gridColumnStart==="auto");
      });
      groups.push({id:address+"."+start,container,rows,flow:canMove?flow:"",offset:start===0?-rows.length:1});
    }
  }
  return groups;
}
function initial(count:number):Plan{
  return {order:Array.from({length:count},(_,i)=>i),locked:[],widths:Array(count).fill(100)};
}
// Match declared component keys across releases, never persist headings or record IDs.
// Anonymous siblings keep their structural slot. Appending a region preserves the earlier order.
function tokens(rows:Row[]){
  const seen=new Map<string,number>();
  return rows.map(({el})=>{
    const slug=el.dataset.appearanceBlock??"";
    const tag=/^[a-z][a-z-]{0,48}$/.test(slug)?"block-"+slug:el.localName;
    const index=seen.get(tag)??0;
    seen.set(tag,index+1);
    return tag+"."+index;
  });
}
function reconcile(rows:Row[],saved?:Plan):Plan{
  const fallback=initial(rows.length);
  if(!saved?.keys)return fallback;
  const keys=tokens(rows);
  if(keys.every((item,i)=>saved.keys?.[i]===item)&&saved.keys.length===keys.length)return saved;
  const previous=saved.keys.map(item=>keys.indexOf(item));
  const order=saved.order.map(i=>previous[i]!).filter(i=>i>=0);
  return {order:[...order,...fallback.order.filter(i=>!order.includes(i))],
    locked:saved.locked.map(i=>previous[i]!).filter(i=>i>=0),
    widths:keys.map(item=>saved.widths[saved.keys!.indexOf(item)]??100)};
}
function read(key:string):Store{
  const result:Store={};
  try{
    const raw=JSON.parse(localStorage.getItem(key)??"{}") as Store;
    for(const [scope,layout] of Object.entries(raw)){
      const match=/^(student|teacher|admin|operator):([^#]+)#(desktop|tablet|mobile)$/.exec(scope);
      if(!match||identify(match[2]!,match[1]).key+"#"+match[3]!==scope||!layout)continue;
      const safe:Layout={};
      for(const [id,p] of Object.entries(layout)){
        if((id!=="frame"&&!/^[0-9.]{3,100}$/.test(id))||!Array.isArray(p?.order)||!Array.isArray(p.locked)||!Array.isArray(p.widths))continue;
        const n=p.order.length;
        if((id==="frame"?n!==1:!Array.isArray(p.keys)||p.keys.length!==n||!p.keys.every(k=>typeof k==="string"&&/^[a-z-]{1,60}\.\d{1,2}$/.test(k))||new Set(p.keys).size!==n)||!n||n>60||!initial(n).order.every(i=>p.order.includes(i))||p.widths.length!==n||!p.widths.every(w=>widths.includes(w)))continue;
        safe[id]={...(id==="frame"?{}:{keys:p.keys}),...(id==="frame"&&(p.density==="compact"||p.density==="airy")?{density:p.density}:{}),order:p.order,widths:p.widths,locked:p.order.filter(i=>p.locked.includes(i))};
      }
      if(Object.keys(safe).length)result[scope]=safe;
    }
  }catch{ /* Ignore unavailable or malformed local settings. */ }
  return result;
}

function apply(groups:Group[],layout:Layout,page:HTMLElement|null){
  if(page && layout.frame){
    if(layout.frame.widths[0]!==100)page.dataset.regionSize=String(layout.frame.widths[0]);
    if(layout.frame.density)page.dataset.regionDensity=layout.frame.density;
  }
  const marked=new Set<HTMLElement>();
  for(const {id,container,rows,flow,offset} of groups){
    if(!layout[id])continue;
    const plan=reconcile(rows,layout[id]);
    const changed=flow&&plan.order.some((v,i)=>v!==i);
    if(changed){container.dataset.arrangedGroup=flow;marked.add(container);}
    for(const {el,id:index} of rows){
      if(changed){el.dataset.arrangedPosition="";el.style.setProperty("--screen-position",String(offset+plan.order.indexOf(index)));}
      if(plan.widths[index]!==100)el.dataset.arrangedWidth=String(plan.widths[index]);
      marked.add(el);
    }
  }
  return ()=>{
    if(page){delete page.dataset.regionSize;delete page.dataset.regionDensity;}
    for(const el of marked){
      delete el.dataset.arrangedGroup;
      delete el.dataset.arrangedWidth;
      delete el.dataset.arrangedPosition;
      el.style.removeProperty("--screen-position");
    }
  };
}

export function useUniversalLayout({storage,route,role,enabled}:Props){
  const {device}=useDesk();
  const screen=useMemo(()=>identify(route,role),[route,role]);
  const key=storage+".regions",scope=screen.key+"#"+device;
  const [state,set]=useState(()=>({key,store:read(key)}));
  const [undo,setUndo]=useState<{key:string;scope:string;steps:Layout[]}>({key,scope,steps:[]});
  const [groups,show]=useState<Group[]>([]);
  const [available,allow]=useState(false);
  const [panel,mount]=useState(false);
  const [temporary,warn]=useState(false);
  const layout=state.key===key?state.store[scope]:undefined;
  const steps=undo.key===key&&undo.scope===scope?undo.steps:[];
  useEffect(()=>{
    const reload=()=>{set({key,store:read(key)});setUndo({key,scope:"",steps:[]});warn(false);};
    if(state.key!==key)reload();
    const sync=(e:StorageEvent)=>{if(!e.key||e.key===key)reload();};
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key,state.key]);
  useLayoutEffect(()=>{
    if(!enabled||!screen.key||(!panel&&!layout)){show([]);allow(false);return;}
    let clear:(()=>void)|undefined;
    let frame=0;
    function scan(){
      frame=0;
      clear?.();
      const root=document.querySelector<HTMLElement>("main[data-page], [data-shell] > [data-page] main, main#sadrzaj, main, [role=main]");
      if(!root || root.closest(skip)){show([]);allow(false);return;}
      const found=discover(root);
      const page=root!.querySelector(".ProseMirror,.editor-surface,[data-editor-chrome],[contenteditable=true],aside,[data-sidebar]")?null:root!;
      allow(!!page);
      clear=apply(found,layout??{},page);
      if(panel)show(found);
    }
    scan();
    const observer=watchScreen(()=>{
      if(!frame)frame=requestAnimationFrame(scan);
    },["data-appearance-block","data-card","aria-label","class"],true);
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);clear?.();};
  },[scope,enabled,panel,layout,screen.key]);
  function save(next:Layout,reverse=false){
    const store={...(state.key===key?state.store:read(key))};
    if(Object.keys(next).length)store[scope]=next;
    else delete store[scope];
    setUndo({key,scope,steps:reverse?steps.slice(0,-1):[...steps.slice(-19),layout??{}]});
    set({key,store});
    try{
      if(Object.keys(store).length)localStorage.setItem(key,JSON.stringify(store));
      else localStorage.removeItem(key);
      warn(false);
    }catch{warn(true);}
  }
  const size=layout?.frame?.widths[0]??100;
  const density=layout?.frame?.density;
  function pageSettings(width:number,spacing:Plan["density"]){
    const next={...layout};
    if(width===100&&!spacing)delete next.frame;
    else next.frame={...initial(1),widths:[width],...(spacing?{density:spacing}:{})};
    save(next);
  }
  return {hint:screen.label??"Odjeljci",control:<div className="regionLayout">
    <Watch mounted={mount}/>
    <strong>{screen.label}, {device==="mobile"?"Mobitel":device==="tablet"?"Tablet":"Računalo"}</strong>
    {available&&<div className="regionFrame">
      <label>Širina stranice<select value={size} onChange={e=>pageSettings(Number(e.target.value),density)}>
        <option value="100">Zadana</option><option value="85">Srednja</option><option value="70">Uža</option>
      </select></label>
      <label>Razmak odjeljaka<select value={density??""} onChange={e=>pageSettings(size,e.target.value==="airy"?"airy":e.target.value==="compact"?"compact":undefined)}>
        <option value="">Zadan</option><option value="compact">Manji</option><option value="airy">Veći</option>
      </select></label>
    </div>}
    {!groups.length?<p>{available?"Promjene vrijede za ovu vrstu zaslona i uređaja.":"Na ovom zaslonu nema zasebnih odjeljaka za prilagodbu."}</p>:
      <p>Strelice pomiču susjedne odjeljke. Promjene vrijede za ovu vrstu zaslona i uređaja.</p>}
    {groups.map(({id,rows,flow})=>{
      const plan=reconcile(rows,layout?.[id]);
      function change(patch:Partial<Plan>){
        const value={...plan,...patch,keys:tokens(rows)};
        const next={...layout,[id]:value};
        if(!value.locked.length&&value.order.every((v,i)=>v===i)&&value.widths.every(w=>w===100))delete next[id];
        save(next);
      }
      const free=plan.order.filter(n=>!plan.locked.includes(n));
      return <div key={id} className="regionGroup">
        {plan.order.map(index=>{
          const {label}=rows[index]!;
          const locked=plan.locked.includes(index);
          const position=free.indexOf(index);
          function move(delta:number){
            const other=free[position+delta];
            if(locked||other===undefined)return;
            change({order:plan.order.map(i=>i===index?other:i===other?index:i)});
          }
          return <div className="regionRow" key={index} role="group" aria-label={label}>
            <strong>{label}</strong>
            <div className="regionControls">
              {flow&&rows.length>1&&<>
                <button type="button" disabled={position<1} aria-label={"Pomakni gore, "+label} onClick={()=>move(-1)}>↑</button>
                <button type="button" disabled={locked||position===free.length-1} aria-label={"Pomakni dolje, "+label} onClick={()=>move(1)}>↓</button>
              </>}
              <select aria-label={"Širina, "+label} value={plan.widths[index]} disabled={locked} onChange={e=>change({widths:plan.widths.map((w,i)=>i===index?Number(e.target.value):w)})}>
                {widths.map(w=><option key={w} value={w}>{w} %</option>)}
              </select>
              <button type="button" aria-pressed={locked} onClick={()=>change({locked:locked?plan.locked.filter(i=>i!==index):[...plan.locked,index]})}>{locked?"Otključaj":"Zaključaj"}</button>
            </div>
          </div>;
        })}
      </div>;
    })}
    {(layout||steps.length>0)&&<div className="regionControls">
      <button type="button" disabled={!steps.length} onClick={()=>save(steps.at(-1)!,true)}>Poništi</button>
      <button type="button" disabled={!layout} onClick={()=>save({})}>Vrati raspored</button>
    </div>}
    {temporary&&<p role="status">Promjene vrijede samo dok je stranica otvorena.</p>}
  </div>};
}

function Watch({mounted}:{mounted:(on:boolean)=>void}){
  useEffect(()=>{mounted(true);return ()=>mounted(false);},[mounted]);
  return null;
}
