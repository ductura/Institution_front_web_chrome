"use client";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {identify} from "./ScreenLooks";
import "./element-studio.css";

const kinds={
  task:"Zadatak",heading:"Naslov",subtitle:"Podnaslov",filter:"Filtar",field:"Polje",
  button:"Gumb",link:"Poveznica",card:"Kartica",block:"Odjeljak"
};
type Kind=keyof typeof kinds;
const limits={size:[12,32,16],radius:[0,32,12],pad:[0,24,8],gap:[0,24,0],opacity:[0,100,90],blur:[0,24,0],shadow:[0,40,0]} as const;
const fonts=["Izvorno","Manrope","Geist","Lora","Inter"] as const;
const motion=["Izvorno","Podizanje","Povećanje","Sjaj"] as const;
type Style=Partial<Record<keyof typeof limits,number>>&{ink?:string;paper?:string;face?:number;effect?:number};
type Rules=Record<string,Style>;
type Target={el:HTMLElement;kind:Kind;id:string;name:string};
const selector='h1,h2,h3,button,a[href],input:is([type=search],[type=text],:not([type])),select,article,section,[data-card]';
const skip='aside,nav,dialog,[contenteditable=true],[data-editor-chrome],.ProseMirror,.appearancePanel,[role=alert],[aria-live=assertive],[data-element-editor]';
function key(text:string){
  let n=2166136261;
  for(let i=0;i<text.length;i++)n=Math.imul(n^text.charCodeAt(i),16777619);
  return (n>>>0).toString(36);
}
function locate(root:HTMLElement){
  const found:Target[]=[];
  for(const el of root.querySelectorAll<HTMLElement>(selector)){
    if(el.closest(skip)||el.matches(":disabled,[hidden]"))continue;
    const kind:Kind=el.matches("li[data-kind]>button[id]")?"task":el.matches("h1")?"heading":el.matches("h2,h3")?"subtitle":
      el.matches("input,select")?"field":el.matches("button[aria-pressed],[role=tab]")?"filter":el.matches("button")?"button":
      el.matches("a")?"link":el.matches("section")?"block":"card";
    const label=el.getAttribute("aria-label")||el.getAttribute("placeholder")||el.textContent||"";
    const name=label.trim().replace(/\s+/g," ").slice(0,42);
    const token=el.id||el.getAttribute("name")||el.getAttribute("href")||name.replace(/\d+$/,"");
    found.push({el,kind,name:name||kinds[kind],id:key(kind+"-"+token)});
  }
  return found;
}
function read(storage:string):Rules{
  try{
    const rows=JSON.parse(localStorage.getItem(storage)??"{}");
    const safe:Rules={};
    for(const [id,row] of Object.entries(rows).slice(0,300)){
      if(!/^[a-z0-9.]+$/.test(id)||!row||typeof row!=="object")continue;
      const style:Style={};
      for(const field of [...Object.keys(limits),"face","effect"] as (keyof typeof limits|"face"|"effect")[]){
        const value=(row as Style)[field];
        if(typeof value==="number"&&Number.isFinite(value))style[field]=value;
      }
      for(const field of ["ink","paper"] as const){
        const value=(row as Style)[field];
        if(typeof value==="string"&&/^#[a-f0-9]{6}$/i.test(value))style[field]=value;
      }
      if(Object.keys(style).length)safe[id]=style;
    }
    return safe;
  }catch{return {};}
}
export function elementCss(style:Style){
  const css:string[]=[];
  const set=(name:string,value:string)=>css.push(name+":"+value+" !important");
  for(const prop of ["ink","paper"] as const){
    const value=style[prop];
    if(typeof value!=="string"||!/^#[0-9a-f]{6}$/i.test(value))continue;
    if(prop==="ink")set("color",value);
    else set("background-color",value+Math.round(2.55*Math.max(0,Math.min(100,Number(style.opacity??100)||0))).toString(16).padStart(2,"0"));
  }
  for(const id of Object.keys(limits) as (keyof typeof limits)[]){
    const value=style[id];
    if(typeof value!=="number"||!Number.isFinite(value))continue;
    const [min,max]=limits[id],px=Math.min(max,Math.max(min,value))+"px";
    if(id==="size")set("font-size",px);
    if(id==="radius")set("border-radius",px);
    if(id==="pad")set("padding",px);
    if(id==="gap")set("margin-block",px);
    if(id==="blur")set("backdrop-filter","blur("+px+")");
    if(id==="shadow")set("box-shadow","0 4px "+px+" rgb(0 0 0 / .26)");
  }
  if(typeof style.face==="number"&&Number.isInteger(style.face)&&style.face>0&&style.face<fonts.length)
    set("font-family",['','Manrope, sans-serif','Geist, sans-serif','"Lora Variable", serif','"Inter Variable", sans-serif'][style.face]!);
  return css.join(";");
}

function LiveRules({rules,screen}:{rules:Rules;screen:string}){
  useLayoutEffect(()=>{
    if(!Object.keys(rules).length)return;
    const root=document.querySelector<HTMLElement>("main[data-page],main#sadrzaj,main");
    if(!root)return;
    const sheet=document.createElement("style");
    document.head.append(sheet);
    let frame=0;
    const marked=new Set<HTMLElement>();
    function apply(){
      frame=0;
      const lines:string[]=[];
      for(const el of marked)el.removeAttribute("data-personal-element");
      marked.clear();
      for(const {el,kind,id} of locate(root!)){
        const style={...rules[kind],...rules[screen+"."+kind],...rules[screen+"."+kind+"."+id]};
        if(!Object.keys(style).length)continue;
        const tag="e"+marked.size;
        el.setAttribute("data-personal-element",tag);marked.add(el);
        const sel='html main [data-personal-element="'+tag+'"]';
        lines.push(sel+"{"+elementCss(style)+"}");
        const effect=typeof style.effect==="number"?["","translate:0 -2px","scale:1.025","box-shadow:0 0 18px currentColor"][style.effect]:null;
        if(effect)lines.push('@media(hover:hover) and (prefers-reduced-motion:no-preference){html:not([data-focus-session],[data-animation=less],[data-animation=off],[data-display-motion=reduce],[data-look=Focus]) main [data-personal-element="'+tag+'"]{transition:translate .2s,scale .2s,box-shadow .2s}'+sel.replace("html","html:not([data-focus-session],[data-animation=less],[data-animation=off],[data-display-motion=reduce],[data-look=Focus])")+":hover{"+effect+" !important}}");
      }
      sheet.textContent=lines.join("\n");
    }
    apply();
    const observer=new MutationObserver(()=>{if(!frame)frame=requestAnimationFrame(apply);});
    observer.observe(root,{childList:true,subtree:true});
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);sheet.remove();for(const el of marked)el.removeAttribute("data-personal-element");};
  },[rules,screen]);
  return null;
}

type Spot=Target&{x:number;y:number;w:number;h:number};
const sliders={size:"Tekst",radius:"Zaobljenost",pad:"Unutarnji razmak",gap:"Vanjski razmak",opacity:"Podloga",blur:"Zamućenje",shadow:"Sjena"};
function Picker({screen,initial,save,exit}:{screen:string;initial:Rules;save:(rules:Rules)=>void;exit:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [spots,show]=useState<Spot[]>([]);
  const [target,pick]=useState<Spot>();
  const [scope,choose]=useState(0);
  const [rules,update]=useState(initial);
  const [dirty,mark]=useState(false);
  const [list,expand]=useState(false);
  const [topSide,position]=useState(false);
  useLayoutEffect(()=>{
    const layer=dialog.current!;
    layer.showModal();
    let frame=0;
    function measure(){
      frame=0;
      const root=document.querySelector<HTMLElement>("main[data-page],main#sadrzaj,main");
      if(!root)return;
      const visible:Spot[]=[];
      for(const item of locate(root)){
        const rect=item.el.getBoundingClientRect();
        const x=Math.max(rect.left,4),y=Math.max(rect.top,4);
        const w=Math.min(rect.right,innerWidth-4)-x,h=Math.min(rect.bottom,innerHeight-4)-y;
        if(w<12||h<12||getComputedStyle(item.el).visibility==="hidden")continue;
        visible.push({...item,x,y,w,h});
      }
      show(visible.sort((a,b)=>b.w*b.h-a.w*a.h));
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    measure();
    const observer=new ResizeObserver(schedule);
    const root=document.querySelector("main[data-page],main#sadrzaj,main");
    if(root){
      observer.observe(root);
      if(target)observer.observe(target.el);
    }
    const after=window.setTimeout(schedule,360);
    window.addEventListener("resize",schedule);
    window.addEventListener("scroll",schedule,true);
    return ()=>{observer.disconnect();window.clearTimeout(after);layer.close();cancelAnimationFrame(frame);window.removeEventListener("resize",schedule);window.removeEventListener("scroll",schedule,true);};
  },[target]);
  const start=(item:Spot)=>{
    choose(0);pick(item);position(item.y+item.h/2>innerHeight/2);expand(false);
  };
  const cancel=()=>{if(target){pick(undefined);mark(false);update(initial);}else exit();};
  const ids=target?[screen+"."+target.kind+"."+target.id,screen+"."+target.kind,target.kind]:[];
  const id=ids[scope]??"";
  const current=rules[id]??{};
  function change(patch:Style|null){
    const next={...rules};
    if(patch)next[id]={...current,...patch};else delete next[id];
    update(next);mark(true);
  }
  const active=spots.find(s=>s.el===target?.el)??target;
  const corner=target&&target.x+target.w/2>innerWidth/2?"left":"right";
  return createPortal(<dialog data-element-editor="" ref={dialog} className="elementPicker" aria-label="Uređivanje elemenata"
    onCancel={e=>{e.preventDefault();cancel();}}>
    <LiveRules rules={rules} screen={screen}/>
    {!target&&<>
      <div className="elementHaze" style={{clipPath:"path(evenodd, 'M0 0 H"+innerWidth+" V"+innerHeight+" H0 Z "+
        spots.filter(s=>!spots.some(b=>s.el!==b.el&&s.el.contains(b.el))).map(s=>"M"+s.x+" "+s.y+"h"+s.w+"v"+s.h+"h-"+s.w+"z").join(" ")+"')"}}/>
      {spots.map((s,i)=><button type="button" className="elementSpot" key={i} style={{left:s.x,insetBlockStart:s.y,width:s.w,height:s.h}}
        aria-label={kinds[s.kind]+", "+s.name} onClick={()=>start(s)}/>)}
    </>}
    {active&&<div className="elementPointer" style={{left:active.x,insetBlockStart:active.y,width:active.w,height:active.h}}/>}
    <section className={"elementSheet "+corner+(topSide?" above":"")} key={target?.id??"pick"}>
      <header><strong>{target?kinds[target.kind]:"Odaberi element"}</strong>
        <button type="button" onClick={cancel}>{target?"Odustani":"Natrag"}</button>
        {target&&<button className="elementDone" type="button" onClick={()=>{if(dirty)save(rules);pick(undefined);mark(false);}}>Gotovo</button>}</header>
      {!target?<><button type="button" onClick={()=>expand(!list)} aria-expanded={list}>Popis elemenata ({spots.length})</button>
        {list&&spots.map((s,i)=><button key={i} type="button" onClick={()=>start(s)}>{kinds[s.kind]} ({s.name})</button>)}</>:<>
        <small>{target.name}</small>
        <label>Primijeni na<select value={scope} onChange={e=>choose(Number(e.target.value))}>
          <option value="0">Ovaj element</option><option value="1">Iste na zaslonu</option><option value="2">Iste u aplikaciji</option>
        </select></label>
        <div className="elementSwatches">
          <label>Tekst<input type="color" value={current.ink??"#e7e7e5"} onChange={e=>change({ink:e.target.value})}/></label>
          <label>Podloga<input type="color" value={current.paper??"#242424"} onChange={e=>change({paper:e.target.value})}/></label>
        </div>
        <label>Font<select value={current.face??0} onChange={e=>change({face:Number(e.target.value)})}>{fonts.map((f,i)=><option key={f} value={i}>{f}</option>)}</select></label>
        {(Object.keys(limits) as (keyof typeof limits)[]).map(k=>{
          const [min,max,fallback]=limits[k],v=current[k]??fallback;
          return <label className="elementRange" key={k}>{sliders[k]}<output>{current[k]===undefined?"Izvorno":v+(k==="opacity"?" %":" px")}</output>
            <input type="range" min={min} max={max} value={v} onChange={e=>change({[k]:Number(e.target.value),...(k==="opacity"?{paper:current.paper??"#242424"}:{})})}/></label>;
        })}
        <label>Prelazak mišem<select value={current.effect??0} onChange={e=>change({effect:Number(e.target.value)})}>{motion.map((f,i)=><option key={f} value={i}>{f}</option>)}</select></label>
        <button type="button" disabled={!rules[id]} onClick={()=>change(null)}>Vrati izvorni stil</button>

      </>}
    </section>
  </dialog>,document.body);
}

export function useElementStudio({storage,route,role,light}:{storage:string;route:string;role?:string|null;light:boolean}){
  const screen=key(identify(route,role).key||role||"page");
  const owner=storage+(light?".light":"")+".elements";
  const [state,set]=useState(()=>({owner,rules:read(owner)}));
  const [picking,start]=useState(false);
  const [warn,notice]=useState(false);
  const rules=state.owner===owner?state.rules:read(owner);
  useEffect(()=>{
    const load=()=>set({owner,rules:read(owner)});
    const refresh=(e:StorageEvent)=>{if(!e.key||e.key===owner)load();};
    load();start(false);
    window.addEventListener("storage",refresh);
    return ()=>window.removeEventListener("storage",refresh);
  },[owner,screen]);
  function save(next:Rules){
    set({owner,rules:next});
    try{localStorage.setItem(owner,JSON.stringify(next));notice(false);}catch{notice(true);}
  }
  const count=Object.keys(rules).length;
  return {hint:count?String(count)+" stilova":"Na zaslonu",layers:<>
    {!picking&&<LiveRules rules={rules} screen={screen}/>}
    {picking&&<Picker initial={rules} screen={screen} save={save} exit={()=>{start(false);window.dispatchEvent(new Event("ductura:appearance"));}}/>}
  </>,control:<div className="accountDisplay elementEntry">
    <p>Odaberi naslov, karticu, polje ili gumb. Stil se sprema na ovom uređaju za aktivnu temu.</p>
    <button type="button" onClick={e=>{e.currentTarget.closest(".appearancePanel")?.querySelector<HTMLButtonElement>(".close")?.click();start(true);}}>Odaberi element na zaslonu</button>
    {count>0&&<button type="button" onClick={()=>save({})}>Ukloni sve prilagodbe elemenata ({count})</button>}
    {warn&&<p role="status">Promjene vrijede do zatvaranja stranice.</p>}
  </div>};
}
