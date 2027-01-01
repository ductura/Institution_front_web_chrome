"use client";
import {useEffect,useId,useRef,useState} from "react";
import {createPortal} from "react-dom";
import type {SideShellItem} from "./SideShell";
import s from "./RailPreferences.module.css";

type Model={
  order:string[];
  stars:string[];
  hidden:string[];
  promoted:string[];
  visits:[string,number][];
  smart:"recent"|"frequent"|"off";
  fold:boolean;
  more:boolean;
  left?:string;
  favorites:boolean;
  groups:[string,string][];
};
const defaults:Model={order:[],stars:[],hidden:[],promoted:[],visits:[],smart:"recent",fold:false,more:false,favorites:true,groups:[]};
const GROUP_LENGTH=28;
// Never put names, tenant slugs, raw hrefs or query strings into the stored record.
function code(item:SideShellItem){
  const tail=item.href.split(/[?#]/)[0]?.split("/").filter(Boolean).pop()??"";
  return /^[a-z-]+$/.test(tail)?tail+(item.href.includes("?")?"-guide":""):"";
}
const codes=(input:unknown)=>Array.isArray(input)?input.filter((v):v is string=>typeof v==="string"&&/^[a-z-]+$/.test(v)).slice(0,128):[];
// A group's name is the person's own word for it; only its page is a code.
const groupsOf=(input:unknown):[string,string][]=>Array.isArray(input)?input.filter((v):v is [string,string]=>
  Array.isArray(v)&&codes(v.slice(0,1)).length===1&&typeof v[1]==="string"&&v[1].trim()!=="").map(([id,name])=>[id,name.slice(0,GROUP_LENGTH)] as [string,string]).slice(0,128):[];
const plain=(text:string)=>text.toLocaleLowerCase("hr").normalize("NFD").replace(/\p{M}/gu,"").replace(/đ/g,"d");
function read(key:string):Model{
  try {
    const data=JSON.parse(localStorage.getItem(key)??"null");
    if(!data)return defaults;
    return {order:codes(data.order),stars:codes(data.stars),hidden:codes(data.hidden),promoted:codes(data.promoted),
      smart:["recent","frequent","off"].includes(data.smart)?data.smart:"recent",fold:data.fold===true,favorites:data.favorites!==false,groups:groupsOf(data.groups),more:data.more===true,left:codes([data.left])[0]??"",
      visits:Array.isArray(data.visits)?data.visits.filter((v:unknown)=>Array.isArray(v)&&codes(v.slice(0,1)).length&&Number.isSafeInteger(v[1])&&v[1]>0).slice(0,64):[]};
  }catch{return defaults;}
}
const flip=(list:string[],id:string)=>list.includes(id)?list.filter(v=>v!==id):[...list,id];

export function useRailPreferences(owner:string|undefined,role:string|null,items:readonly SideShellItem[],current:string|undefined){
  const key=owner?"ductura.rail.v1."+owner+"."+(role??"operator"):"";
  const [data,set]=useState({key:"",prefs:defaults});
  const [chosen,select]=useState<string|null>(null);
  const [temporary,warn]=useState(false);
  const prefs=key&&data.key===key?data.prefs:defaults;
  const last=useRef("");
  const here=items.find(item=>current === item.href);
  const active=here?code(here):"";
  function save(next:Model){
    if(!key)return;
    set({key,prefs:next});
    try{localStorage.setItem(key,JSON.stringify(next));warn(false);}catch{warn(true);}
  }
  useEffect(()=>{
    if(!key)return;
    const update=()=>set({key,prefs:read(key)});
    select(null);update();
    const sync=(event:StorageEvent)=>{if(!event.key||event.key===key)update();};
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key]);
  useEffect(()=>{
    if(!key||key!==data.key||!active||last.current===key+":"+active)return;
    last.current=key+":"+active;
    const count=prefs.visits.find(([id])=>id===active)?.[1]??0;
    if(prefs.smart!=="off")save({...prefs,visits:[[active,count+1],...prefs.visits.filter(([id])=>id!==active).slice(0,63)]});
  },[key,data.key,active]);
  const rank=(item:SideShellItem)=>{const index=prefs.order.indexOf(code(item));return index<0?Infinity:index;};
  const ordered=[...items].sort((a,b)=>rank(a)-rank(b));
  const starred=(item:SideShellItem)=>prefs.stars.includes(code(item));
  const favorite=(item:SideShellItem)=>prefs.favorites&&starred(item);
  const groupName=(item:SideShellItem)=>prefs.groups.find(([id])=>id===code(item))?.[1]??"";
  const secondary=(item:SideShellItem)=>item.group==="more"?!prefs.promoted.includes(code(item)):prefs.hidden.includes(code(item));
  const inGroup=(item:SideShellItem)=>groupName(item).trim()!=="";
  const primary=ordered.filter(item=>!favorite(item)&&!secondary(item)&&!inGroup(item));
  const groups:{name:string;items:SideShellItem[]}[]=[];
  for(const item of ordered){
    if(favorite(item)||secondary(item)||!inGroup(item))continue;
    const name=groupName(item).trim();
    const same=groups.find(group=>plain(group.name)===plain(name));
    if(same)same.items.push(item);else groups.push({name,items:[item]});
  }
  const more=ordered.filter(item=>!favorite(item)&&secondary(item));
  const stars=ordered.filter(favorite);
  const smart=(prefs.smart==="off"?[]:prefs.smart==="recent"?prefs.visits:[...prefs.visits].sort((a,b)=>b[1]-a[1]))
    .flatMap(([id])=>ordered.filter(item=>code(item)===id&&id!==active&&!favorite(item)&&!prefs.hidden.includes(id)&&!item.href.endsWith("/student/nastavi-pisati"))).slice(0,3);
  const edit=(patch:Partial<Model>)=>save({...prefs,...patch});
  const focus=ordered.find(item=>chosen === item.href);
  const toggleStar=(item:SideShellItem)=>edit({stars:flip(prefs.stars,code(item))});
  const toggleSection=(item:SideShellItem)=>{
    const field=item.group==="more"?"promoted":"hidden";
    edit({[field]:flip(prefs[field],code(item)),stars:prefs.stars.filter(v=>v!==code(item))});
  };
  function move(item:SideShellItem,by:number){
    const from=ordered.indexOf(item);
    const order=ordered.map(code);
    order.splice(from,1);order.splice(from+by,0,code(item));edit({order});
  }
  function place(id:string,target:string){
    const order=ordered.map(code).filter(v=>v!==id);
    const before=ordered.findIndex(item=>code(item)===id)>ordered.findIndex(item=>code(item)===target);
    order.splice(order.indexOf(target)+(before?0:1),0,id);edit({order});
  }
  const rename=(item:SideShellItem,name:string)=>edit({groups:[...prefs.groups.filter(([id])=>id!==code(item)),...(name===""?[]:[[code(item),name] as [string,string]])]});
  const [grouping,setGrouping]=useState(false);
  const [filter,setFilter]=useState("");
  const [dragged,setDragged]=useState("");
  const names=useId();
  const shown=ordered.filter(item=>plain(item.label+" "+groupName(item)).includes(plain(filter.trim())));
  const dialog=useRef<HTMLDialogElement>(null);
  const opener=useRef<HTMLElement|null>(null);
  useEffect(()=>{
    const d=dialog.current;
    if(!d||chosen===null)return;
    const from=document.activeElement;
    if(from instanceof HTMLElement&&from!==document.body&&!d.contains(from))opener.current=from;
    d.showModal();
    return ()=>{d.close();opener.current?.focus({preventScroll:true});};
  },[chosen,key]);
  const modal=chosen!==null&&key&&data.key===key?createPortal(
    <dialog ref={dialog} className={s.dialog} aria-label="Uredi navigaciju" onCancel={()=>select(null)}>
      <header><h2>{focus?.label??"Uredi navigaciju"}</h2><button type="button" aria-label="Zatvori" onClick={()=>select(null)}><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16" /></svg><span>Zatvori</span></button></header>
      <div className={s.body}>
      {temporary&&<small role="status">Promjene vrijede dok je stranica otvorena.</small>}
      {focus?<div className={s.actions}>
        <button type="button" onClick={()=>toggleStar(focus)}>{starred(focus)?"Ukloni iz favorita":"Dodaj u favorite"}</button>
        <button type="button" onClick={()=>toggleSection(focus)}>{secondary(focus)?"Premjesti u glavnu navigaciju":"Premjesti u Ostalo"}</button>
        <button type="button" onClick={()=>select("")}>Uredi navigaciju</button>
      </div>:<>
        <label>Automatski sažmi na računalu<input type="checkbox" role="switch" checked={prefs.fold} onChange={e=>edit({fold:e.target.checked})}/></label>
        <label>Brzi pristup<select value={prefs.smart} onChange={e=>edit({smart:e.target.value as Model["smart"],...(e.target.value==="off"?{visits:[]}: {})})}>
          <option value="recent">Nedavno otvoreno</option><option value="frequent">Najčešće</option><option value="off">Isključeno</option></select></label>
        <label>Prikaži favorite<input type="checkbox" role="switch" checked={prefs.favorites} onChange={e=>edit({favorites:e.target.checked})}/></label>
        <label>Uredi grupe<input type="checkbox" role="switch" checked={grouping} onChange={e=>setGrouping(e.target.checked)}/></label>
        <p>{grouping?"Upiši isti naziv za povezane stranice. Prazno polje vraća stranicu iz grupe.":"Povuci redak ili koristi strelice. Zvjezdica dodaje stranicu u favorite."}</p>
        <datalist id={names}>{groups.map(group=><option key={group.name} value={group.name}/>)}</datalist>
        <div className={s.filter}><input type="search" aria-label="Filtriraj navigaciju" placeholder="Pronađi stavku ili grupu…" value={filter} onChange={e=>setFilter(e.target.value)}/>
          <output>{shown.length} / {ordered.length}</output></div>
        {shown.length===0&&<p role="status">Nema rezultata.</p>}
        {shown.map(item=>{const i=ordered.indexOf(item);return <div key={item.href} className={s.row} data-dragged={dragged===code(item)||undefined} draggable={!grouping&&code(item)!==""}
          onDragStart={e=>{e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",item.label);setDragged(code(item));}}
          onDragOver={e=>{if(dragged)e.preventDefault();}} onDragEnd={()=>setDragged("")}
          onDrop={e=>{e.preventDefault();if(dragged&&dragged!==code(item)&&code(item))place(dragged,code(item));setDragged("");}}>
          <button type="button" aria-label={"Favorit · "+item.label} aria-pressed={starred(item)} onClick={()=>toggleStar(item)}>{starred(item)?"★":"☆"}</button>
          <div>{item.label}{grouping?<input className={s.group} list={names} maxLength={GROUP_LENGTH} placeholder="Naziv grupe" aria-label={"Grupa, "+item.label} value={groupName(item)} onChange={e=>rename(item,e.target.value)}/>:<button type="button" aria-label={(secondary(item)?"Premjesti u glavnu navigaciju · ":"Premjesti u Ostalo · ")+item.label} onClick={()=>toggleSection(item)}>{secondary(item)?"U glavnu":"U Ostalo"}</button>}</div>
          <button type="button" aria-label={"Pomakni gore · "+item.label} disabled={i===0} onClick={()=>move(item,-1)}>↑</button>
          <button type="button" aria-label={"Pomakni dolje · "+item.label} disabled={i===ordered.length-1} onClick={()=>move(item,1)}>↓</button>
        </div>;})}
        <button type="button" onClick={()=>save(defaults)}>Vrati zadanu navigaciju</button>
      </>}
      </div>
    </dialog>,document.body):null;
  return {prefs,primary,groups,more,stars,smart,select,modal,loaded:!!key&&data.key===key,scope:key,savedGroup:prefs.left===active,remember:(more:boolean)=>edit({more,left:active})};
}
