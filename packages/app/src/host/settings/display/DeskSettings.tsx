"use client";
import "./desk-layout.css";
import {InteractiveGrid,readGrid,type Grid,type Sections} from "./InteractiveGrid";
import {preload} from "react-dom";
import { useRef, useLayoutEffect, cloneElement, isValidElement, createContext, Fragment, useContext, useEffect, useState, useMemo, useSyncExternalStore, type ReactNode } from "react";

const boards = {
  student:{title:"Moji zadaci",header:"Naslov i pretraga",timeline:"Vremenska crta",tasks:"Popis zadataka"},
  teacher:{title:"Zbirni pregled",header:"Filtri i izvoz",timeline:"Legenda",tasks:"Zadaci i predaje"},
  admin:{title:"Pregled ustanove",header:"Pregled",timeline:"Za obradu",tasks:"Postavke"},
  operator:{title:"Pregled sustava",header:"Stanje sustava",timeline:"Poveznice",tasks:"Pokazatelji"}
};
type Board=keyof typeof boards;
type Part="header"|"timeline"|"tasks";
const optional=(board:Board)=>(board==="student"||board==="teacher");
const slots = { find:"Pretraga", create:"Novi rad", sort:"Poredaj", clear:"Očisti pretragu", done:"Prikaži sve" };
type Slot = string;
type Layout = { canvas?:Grid; pinned?:Part[]; hideTimeline?:boolean; sizes?:Partial<Record<Part,number>>; order:Part[]; side:"left"|"right"|"below"; width?:"wide"|"slim"; height?:"tall"|"short"; grid?:boolean };
type Device = "desktop" | "tablet" | "mobile";
const deviceNames = {desktop:"Računalo",tablet:"Tablet",mobile:"Mobitel"} as const;
type Arrangement = Layout & {locked?:boolean};
type BoardLayout = Arrangement & { devices?:{tablet:Arrangement;mobile:Arrangement} };
type ExtraBoard=Exclude<Board,"student">;
type Settings=BoardLayout & {icons:Partial<Record<Slot,number>>; boards?:Partial<Record<ExtraBoard,BoardLayout>>};
const desktop = ():Device=>"desktop";
function breakpoint():Device {
  return window.innerWidth < 641 ? "mobile" : window.innerWidth < 900 ? "tablet" : "desktop";
}
function listen(resize:()=>void) {
  window.addEventListener("resize",resize);
  return ()=>window.removeEventListener("resize",resize);
}
const original:Settings = { order:["header","timeline","tasks"], side:"right", icons:{} };
// A legacy record is the common starting point for all three devices.
function arrangement(data:Arrangement):Arrangement {
  const order = Array.isArray(data.order) && data.order.length === 3 && original.order.every(k=>data.order.includes(k)) ? data.order : original.order;
  const pinned=original.order.filter(part=>Array.isArray(data.pinned)&&data.pinned.includes(part));
  const sizes:Layout["sizes"]={};
  for(const part of original.order){
    const size=data.sizes?.[part];
    if(typeof size==="number"&&Number.isInteger(size)&&size>=60&&size<100)sizes[part]=size;
  }
  return {order,...(Array.isArray(data.canvas)?{canvas:readGrid(data.canvas)}:{}),...(pinned.length?{pinned}:{}),...(data.hideTimeline===true?{hideTimeline:true}:{}),
    ...(Object.keys(sizes).length?{sizes}:{}),side:data.side==="left" || data.side==="below" ? data.side : "right",
    ...(data.width==="wide" || data.width==="slim" ? {width:data.width} : {}),
    ...(data.height==="tall" || data.height==="short" ? {height:data.height} : {}),
    ...(data.grid===true ? {grid:true} : {}), ...(data.locked===true ? {locked:true} : {})};
}
function pack(base:Arrangement,tablet:Arrangement,mobile:Arrangement):BoardLayout {
  const common=JSON.stringify(base);
  return JSON.stringify(tablet)===common && JSON.stringify(mobile)===common
    ? base : {...base,devices:{tablet,mobile}};
}
function readBoard(data:BoardLayout){
  const base=arrangement(data);
  return pack(base,arrangement(data.devices?.tablet??base),arrangement(data.devices?.mobile??base));
}
function combine(student:BoardLayout,extra:Settings["boards"],icons:Settings["icons"]):Settings{
  const kept:Settings["boards"]={};
  for(const board of ["teacher","admin","operator"] as const){
    const entry=extra?.[board];
    if(entry && JSON.stringify(entry)!==JSON.stringify(arrangement(original)))kept[board]=entry;
  }
  return {...student,icons,...(Object.keys(kept).length?{boards:kept}:{})};
}
export function deskSettings(raw:string|null):Settings {
  try {
    const data = JSON.parse(raw ?? "null");
    const icons:Settings["icons"] = {};
    for (const k of Object.keys(data.icons ?? {})) {
      if(!Object.hasOwn(slots,k) && !/^(?:svg-[a-z0-9]{1,7}-[a-z0-9]{1,7}|(?:tool|next|symbol)-[a-z0-9]{1,7})$/.test(k))continue;
      const n = data.icons?.[k];
      if (Number.isInteger(n) && n >= 0 && n < 173*27) icons[k]=n;
    }
    const extra:Settings["boards"]={};
    for(const id of ["teacher","admin","operator"] as const){
      const entry=data.boards?.[id];
      if(entry)extra[id]=readBoard(entry);
    }
    return combine(readBoard(data),extra,icons);
  } catch { return original; }
}
const Owner = createContext<(key:string)=>void>(()=>{});
function iconPreview(){
  const empty:Settings["icons"]={};
  let current=empty;
  let frame=0;
  const listeners=new Set<()=>void>();
  const clear=()=>{
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    if(current===empty)return;
    current=empty;
    listeners.forEach(fn=>fn());
  };
  return {
    read:()=>current,
    subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};},
    clear,
    queue(slot?:Slot,n?:number){
      if(frame)cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        frame=0;
        if(!slot||n===undefined){clear();return;}
        if(current[slot]===n)return;
        current={[slot]:n};
        listeners.forEach(fn=>fn());
      });
    }
  };
}
const idle = {value:original, reflow:(_patch:Partial<Layout>)=>{}, undo:()=>{}, redo:()=>{}, canUndo:false, canRedo:false, lock:()=>{}};
const Context = createContext({ ...idle, board:"student" as Board, boardTitle:"", available:false, register:(_board?:Board)=>{}, inspect:(_value?:Settings)=>{}, device:desktop(), snapshot:original, forDevice:(_target:Device)=>idle, returning:false, back:(_on:boolean)=>{}, owner:"", loaded:false, previews:iconPreview(), preview:(_slot?:Slot,_n?:number)=>{}, update:(_patch:Partial<Settings>)=>{}, editing:false, edit:(_on:boolean)=>{}, temporary:false });
export const useDesk = () => useContext(Context);
export function useTrialIcons(){
  const {previews}=useDesk();
  return useSyncExternalStore(previews.subscribe,previews.read,previews.read);
}
export function useDeskOwner(key:string,slot:HTMLElement|null) {
  const set = useContext(Owner);
  const {update} = useDesk();
  useEffect(()=>{set(key+".desk");return ()=>set("");},[set,key]);
  useEffect(()=>{
    const reset=()=>update(original);
    slot?.addEventListener("reset",reset);
    return ()=>slot?.removeEventListener("reset",reset);
  },[slot,update]);
}
export function DeskProvider({children}:{children:ReactNode}) {
  const [key,set] = useState("");
  const previews=useMemo(iconPreview,[key]);
  useEffect(()=>()=>previews.clear(),[previews]);
  const [returning,back]=useState(false);
  const [editing,edit] = useState(false);
  const [temporary,warn] = useState(false);
  const device=useSyncExternalStore(listen,breakpoint,desktop);
  const [mounted,register]=useState<Board>();
  const board=mounted??"student";
  const [past,setPast]=useState<Record<string,Arrangement[]>>({});
  const [future,setFuture]=useState<Record<string,Arrangement[]>>({});
  const [data,save] = useState({key:"",value:original});
  const snapshot = data.key===key ? data.value : original;
  const [sample,inspect]=useState<Settings>();
  useEffect(()=>inspect(undefined),[key]);
  const forBoard=(record:Settings)=>board==="student"?record:record.boards?.[board]??original;
  const trial=sample&&forBoard(sample);
  const shown=trial&&(device==="desktop"?trial:trial.devices?.[device]??trial);
  const current=forBoard(snapshot);
  const layouts={desktop:arrangement(current),tablet:current.devices?.tablet??arrangement(current),mobile:current.devices?.mobile??arrangement(current)};
  useEffect(()=>{edit(false);},[device,mounted]);
  useEffect(()=>{
    edit(false);back(false);
    warn(false);
    function load() {
      setPast({});setFuture({});
      try { save({key,value:key ? deskSettings(localStorage.getItem(key)) : original}); }
      catch { save({key,value:original});warn(true); }
    }
    load();
    const sync=(e:StorageEvent)=>{if(e.key===key || !e.key)load();};
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key]);
  useEffect(()=>{
    if(!key || data.key!==key)return;
    const sheets=new Set([0,2]);
    for(const n of Object.values(snapshot.icons))if(n!==undefined)sheets.add(Math.floor(n/405));
    for(const sheet of sheets){
      preload("/aplikacija/ikone-"+sheet+".webp",{as:"image",fetchPriority:sheet===0||sheet===2?"auto":"high"});
    }
  },[key,data.key,snapshot.icons]);
  function update(patch:Partial<Settings>) {
    if(patch.order && patch.icons) {
      setPast({});setFuture({});
      persist({...original,...patch});
      return;
    }
    write(device,{...layouts[device],...patch},patch.icons);
  }
  function write(target:Device,next:Arrangement,icons=snapshot.icons) {
    const changed={...layouts,[target]:arrangement(next)};
    const record=pack(changed.desktop,changed.tablet,changed.mobile);
    persist(board==="student" ? combine(record,snapshot.boards,icons) :
      combine(readBoard(snapshot),{...snapshot.boards,[board]:record},icons));
  }
  function forDevice(target:Device) {
    const layout=layouts[target];
    const id=board+"."+target;
    const steps=past[id]??[];
    const forward=future[id]??[];
    return {
      value:{...layout,icons:snapshot.icons},
      lock:()=>write(target,{...layout,locked:!layout.locked}),
      canUndo:steps.length>0, canRedo:forward.length>0,
      reflow(patch:Partial<Layout>) {
        const next=arrangement({...layout,...patch});
        if(layout.locked || JSON.stringify(next)===JSON.stringify(layout))return;
        if(layout.pinned?.some(part=>next.pinned?.includes(part) && (
          layout.order.indexOf(part)!==next.order.indexOf(part) || layout.sizes?.[part]!==next.sizes?.[part] ||
          (part==="timeline" && layout.hideTimeline!==next.hideTimeline) ||
          (part==="tasks" && (layout.grid!==next.grid || layout.side!==next.side || layout.width!==next.width || layout.height!==next.height))
        )))return;
        setFuture({...future,[id]:[]});
        setPast({...past,[id]:[...steps.slice(-19),layout]});
        write(target,next);
      },
      undo(){
        const last=steps.at(-1);
        if(!last || layout.locked)return;
        setPast({...past,[id]:steps.slice(0,-1)});
        setFuture({...future,[id]:[...forward,layout]});
        write(target,last);
      },
      redo(){
        const next=forward.at(-1);
        if(!next || layout.locked)return;
        setPast({...past,[id]:[...steps,layout]});
        setFuture({...future,[id]:forward.slice(0,-1)});
        write(target,next);
      }
    };
  }
  function persist(next:Settings) {
    previews.clear();
    save({key,value:next});
    try { if(key)localStorage.setItem(key,JSON.stringify(next)); warn(false); }
    catch { warn(true); }
  }
  return <Owner.Provider value={set}><Context.Provider value={{board,boardTitle:mounted?boards[board].title:"Po zaslonu",register,available:!!mounted,...forDevice(device),...(sample&&shown?{value:{...shown,icons:sample.icons}}:{}),inspect,device,snapshot,forDevice,returning,back,owner:key,loaded:data.key===key,previews,preview:previews.queue,update,editing,edit,temporary}}>{children}</Context.Provider></Owner.Provider>;
}
export function movePart(order:Part[],from:number,to:number) {
  const next=order.slice();
  if (from>=0 && to>=0 && from<next.length && to<next.length) next.splice(to,0,...next.splice(from,1));
  return next;
}
function Handle({index,target}:{index:number;target?:Device}) {
  const desk=useDesk();
  const {value,reflow}=desk.forDevice(target??desk.device);
  const part=value.order[index]!;
  const title=boards[desk.board][part];
  const pinned=value.pinned??[];
  const fixed=pinned.includes(part);
  const size=value.sizes?.[part]??100;
  const [expanded,toggle]=useState(false);
  const [drag,previewWidth]=useState<number>();
  const live=drag??size;
  const adjustable=!target&&!fixed&&!value.locked&&!(part==="timeline"&&value.hideTimeline);
  const commit=(width:number)=>{
    previewWidth(undefined);
    reflow({sizes:{...value.sizes,[part]:width}});
  };
  const adjacent=(step:number)=>{
    let at=index+step;
    while(value.order[at] && pinned.includes(value.order[at]!))at+=step;
    return at;
  };
  const move=(from:number,to:number)=>{
    const free=value.order.filter(k=>!pinned.includes(k));
    const a=free.indexOf(value.order[from]!),b=free.indexOf(value.order[to]!);
    if(a<0||b<0)return;
    const moved=movePart(free,a,b);
    reflow({order:value.order.map(k=>pinned.includes(k)?k:moved.shift()!)});
  };
  const handle=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const host=handle.current?.parentElement;
    if(!host||drag===undefined)return;
    host.style.setProperty("--block-preview",drag+"%");
    return ()=>{host.style.removeProperty("--block-preview");};
  },[drag]);
  return <div className="deskHandle" ref={handle}
    data-resize={drag===undefined?undefined:part} draggable={!value.locked&&!fixed&&drag===undefined} onDragStart={e=>{
    e.dataTransfer.setData("application/x-ductura-section",String(index));e.dataTransfer.effectAllowed="move";
  }} onDragOver={e=>{if(!fixed&&e.dataTransfer.types.includes("application/x-ductura-section"))e.preventDefault();}}
    onDrop={e=>{
      const from=e.dataTransfer.getData("application/x-ductura-section");
      if(from){e.preventDefault();move(Number(from),index);}
    }}>
    <svg width="16" height="22" viewBox="0 0 16 22" fill="currentColor" aria-hidden="true">
      {[5,11].flatMap(x=>[5,11,17].map(y=><circle key={x+"-"+y} cx={x} cy={y} r="1.5"/>))}
    </svg>
    <span>{title}{fixed && <small>Zaključano</small>}{part==="timeline"&&value.hideTimeline&&optional(desk.board)&&<small>Skriveno</small>}</span>
    <button type="button" disabled={value.locked || fixed || adjacent(-1)<0} aria-label={"Pomakni gore, "+title} onClick={()=>move(index,adjacent(-1))}>↑</button>
    <button type="button" disabled={value.locked || fixed || adjacent(1)>2} aria-label={"Pomakni dolje, "+title} onClick={()=>move(index,adjacent(1))}>↓</button>
    <button type="button" aria-expanded={expanded} aria-label={"Prilagodi, "+title} onClick={()=>toggle(!expanded)}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
        {[5,12,19].map(x=><circle key={x} cx={x} cy="12" r="1.8"/>)}
      </svg>
    </button>
    {adjustable&&<label className="deskResize">
      <span>Širina {live}%</span>
      <input type="range" min={60} max={100} value={live} aria-label={"Širina, "+title}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);previewWidth(size);}}
        onChange={e=>{const width=Number(e.currentTarget.value);if(drag===undefined)commit(width);else previewWidth(width);}}
        onPointerUp={e=>commit(Number(e.currentTarget.value))} onPointerCancel={()=>previewWidth(undefined)}/>
    </label>}
    {expanded && <div data-unfold="" className="blockOptions">
      <button type="button" aria-pressed={fixed} disabled={value.locked} onClick={()=>reflow({pinned:fixed?pinned.filter(k=>k!==part):[...pinned,part]})}>{fixed?"Otključaj":"Zaključaj"}</button>
      {part==="timeline" && optional(desk.board) && <button type="button" disabled={fixed||value.locked} onClick={()=>reflow({hideTimeline:!value.hideTimeline})}>{value.hideTimeline?"Prikaži":"Sakrij"}</button>}
      <div role="group" aria-label={"Širina, "+title}>
        <small>Širina</small>
        {[70,85,100].map(n=><button type="button" key={n} disabled={fixed||value.locked} aria-pressed={size===n} onClick={()=>reflow({sizes:{...value.sizes,[part]:n}})}>{n}%</button>)}
      </div>
    </div>}
  </div>;
}
function newCanvas(layout:Layout,board:Board):Grid{
  const columns=readGrid([])!;
  const groups={header:["header","search"],timeline:["timeline","stats","deadlines"],tasks:["filters","tasks"]};
  return layout.order.flatMap(key=>columns.filter(c=>groups[key].includes(c.key))).map(cell=>{
    if(cell.key==="timeline"&&layout.hideTimeline&&optional(board))return {...cell,hidden:true};
    return board==="student"?cell:{...cell,span:12};
  });
}
export function DeskParts({board="student",header,timeline,tasks,sections}:{sections?:Sections;board?:Board;header:ReactNode;timeline:ReactNode;tasks:ReactNode}) {
  const {value:active,editing,edit,reflow,back,register,board:current}=useDesk();
  useEffect(()=>{register(board);return ()=>register(undefined);},[board,register]);
  const value=board===current?active:original;
  const [before,remember]=useState(value.order);
  useEffect(()=>{if(!editing)remember(value.order);},[editing,value.order]);
  const blocks={header,timeline,tasks};
  const render=(part:Part)=>{
    if(part==="timeline" && optional(board) && value.hideTimeline)return null;
    const width=value.sizes?.[part];
    const node=blocks[part];
    if(board==="student" && part==="tasks")return node;
    if(board==="student" && part==="header" && isValidElement<{style?:React.CSSProperties}>(node))
      return width?cloneElement(node,{style:{...node.props.style,width:"max(min(100%, 300px), "+width+"%)"}}):node;
    return <div className="deskBlock" data-block-width={width} style={width?{width:"max(min(100%,320px),"+width+"%)"}:undefined}>{node}</div>;
  };
  return <>
    {editing && <div className="deskEdit"><button type="button" className="backToLayout" onClick={()=>{
      edit(false);back(true);window.dispatchEvent(new Event("ductura:appearance"));
    }}>← Raspored</button>
    <LayoutActions/>
    {!value.canvas&&<button type="button" disabled={value.locked||!!value.pinned?.length} onClick={()=>reflow({canvas:newCanvas(value,board)})}>Interaktivna mreža</button>}
    {!value.canvas&&<button type="button" disabled={value.locked || before.join()===value.order.join() || value.pinned?.some(k=>value.order.indexOf(k)!==before.indexOf(k))} onClick={()=>reflow({order:before})}>Poništi pomake</button>}
    <button type="button" onClick={()=>edit(false)}>Gotovo</button></div>}
    {value.canvas?<InteractiveGrid sections={{...blocks,...sections}} grid={value.canvas} titles={board==="student"?{...boards.student,header:"Naslov",timeline:"Kalendar"}:boards[board]}
      editing={editing} locked={value.locked} optional={optional(board)} commit={canvas=>reflow({canvas})}/>:
      value.order.map((key,i)=><Fragment key={key}>{editing && <Handle index={i}/>}{render(key)}</Fragment>)}
  </>;
}
function LayoutActions({target}:{target?:Device}){
  const desk=useDesk();
  const {value,lock,undo,canUndo,redo,canRedo}=desk.forDevice(target??desk.device);
  return <>
    <button type="button" className="undoLayout" disabled={!canUndo || value.locked} onClick={undo} aria-label="Poništi zadnju izmjenu">Poništi</button>
    <button type="button" className="redoLayout" disabled={!canRedo || value.locked} onClick={redo} aria-label="Ponovi zadnju izmjenu">Ponovi</button>
    <button type="button" className="lockLayout" aria-pressed={!!value.locked} onClick={lock}>{value.locked?"Otključaj raspored":"Zaključaj raspored"}</button>
  </>;
}
export function LayoutSettings() {
  const {device,forDevice,edit,temporary,owner,board,available}=useDesk();
  const [target,pick]=useState(device);
  useEffect(()=>pick(device),[device,owner]);
  const {value,reflow}=forDevice(target);
  if(!available)return <p>Raspored se uređuje na zaslonima Moji zadaci, Zbirni pregled, Pregled ustanove i Pregled sustava.</p>;
  const taskLock=value.pinned?.includes("tasks");
  return <div className="layoutEditor">
    <div className="deskDevices" role="group" aria-label="Raspored za uređaj">
      {(["desktop","tablet","mobile"] as const).map(id=>
        <button type="button" key={id} aria-pressed={target===id} aria-current={device===id?"true":undefined}
          onClick={()=>pick(id)}>{deviceNames[id]}</button>)}
    </div>
    <p>{target===device?"Uređuješ trenutačni prikaz.":"Ovaj raspored primijenit će se na drugoj širini zaslona."} {target==="desktop"?"Od 900 px.":target==="tablet"?"Od 641 do 899 px.":"Do 640 px."}</p>
    <div className="layoutActions"><LayoutActions target={target}/></div>
    <fieldset className="layoutChoices" disabled={value.locked}>
    <button type="button" className="canvasSwitch" aria-pressed={!!value.canvas}
      disabled={!!value.pinned?.length||value.canvas?.some(c=>c.fixed)}
      onClick={()=>reflow({canvas:value.canvas?undefined:newCanvas(value,board)})}>
      {value.canvas?"Vrati klasični prikaz":"Interaktivna mreža"}</button>
    {value.canvas?<p>Za pomicanje povuci točkice, a za veličinu desni ili donji rub. Možeš koristiti i strelice na tipkovnici. Klik na dimenzije vraća izvornu veličinu.</p>:<>

    {board==="student" && <div className="extraRow" role="group" aria-label="Predlošci rasporeda">
      {([["Rokovi","header","timeline","tasks"],["Zadaci","tasks","header","timeline"],["Plan","timeline","tasks","header"]] as const).map(([title,...order])=>
        <button type="button" key={title} disabled={value.pinned?.some(k=>value.order.indexOf(k)!==order.indexOf(k))} aria-pressed={order.join()===value.order.join()} onClick={()=>reflow({order})}>{title}</button>)}
    </div>}
    <p>{value.locked?"Za promjene prvo otključaj raspored.":"Redak pomakni povlačenjem ili strelicama. Tri točke otvaraju dodatne opcije."}</p>
    {value.order.map((key,i)=><Handle key={key} index={i} target={target}/>)}
    {board==="student" && <fieldset className="taskDimensions" disabled={taskLock}>
    {target==="desktop" && <><label>Detalji na računalu
      <select value={value.side} onChange={e=>reflow({side:e.target.value as Settings["side"]})}>
        <option value="right">Desno</option><option value="left">Lijevo</option><option value="below">Ispod popisa</option>
      </select>
    </label>
    <label>Širina popisa
      <select value={value.width ?? ""} onChange={e=>reflow({width:(e.target.value || undefined) as Layout["width"]})}>
        <option value="slim">Uži popis</option><option value="">Zadana</option><option value="wide">Širi popis</option>
      </select>
    </label></>}
    <label>Visina redaka
      <select value={value.height ?? ""} onChange={e=>reflow({height:(e.target.value || undefined) as Layout["height"]})}>
        <option value="short">Niži</option><option value="">Zadani</option><option value="tall">Viši</option>
      </select>
    </label>
    {target==="desktop" && <><label>Prikaz zadataka
      <select value={value.grid?"grid":"list"} onChange={e=>reflow({grid:e.target.value==="grid"})}>
        <option value="list">Popis</option><option value="grid">Mreža</option>
      </select>
    </label>
    {value.grid && <p>Mreža se prilagođava prostoru. Za više stupaca postavi detalje ispod popisa.</p>}</>}
    </fieldset>}
    </>}
    {target===device && <button type="button" className="editOnDesk" onClick={e=>{
      edit(true);
      e.currentTarget.closest(".appearancePanel")?.querySelector<HTMLButtonElement>(".close")?.click();
      window.scrollTo({top:0,behavior:"instant"});
    }}>Uredi na stranici</button>}
    <button type="button" disabled={!!value.pinned?.length||value.canvas?.some(c=>c.fixed)} onClick={()=>reflow({canvas:undefined,order:original.order,side:"right",width:undefined,height:undefined,grid:undefined,hideTimeline:false,sizes:{}})}>Vrati raspored</button>
    {value.pinned?.length||value.canvas?.some(c=>c.fixed) ? <small>Za vraćanje cijelog rasporeda otključaj dijelove.</small>:null}
    </fieldset>
    {temporary && <p role="status">Promjene vrijede samo na ovoj stranici.</p>}
  </div>;
}
export { slots, type Slot };
