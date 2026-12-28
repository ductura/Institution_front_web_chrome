"use client";
import {watchScreen} from "./screen-changes";
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {identify} from "./ScreenLooks";
import "./element-studio.css";

const kinds={
  task:"Zadatak",heading:"Naslov",subtitle:"Podnaslov",filter:"Filtar",field:"Polje",
  button:"Gumb",link:"Poveznica",card:"Kartica",block:"Odjeljak",tool:"Alat editora",tab:"Kartica prikaza",summary:"Sažetak",table:"Tablica",facts:"Podaci",group:"Grupa",progress:"Napredak"
};
type Kind=keyof typeof kinds;
const limits={size:[12,32,16],radius:[0,32,12],pad:[0,24,8],gap:[0,24,0],opacity:[0,100,90],blur:[0,24,0],shadow:[0,40,0]} as const;
const fonts=["Izvorno","Manrope","Geist","Lora","Inter"] as const;
const motion=["Izvorno","Podizanje","Povećanje","Sjaj"] as const;
type Style=Partial<Record<keyof typeof limits,number>>&{ink?:string;paper?:string;face?:number;effect?:number};
type Rules=Record<string,Style>;
type Target={el:HTMLElement;kind:Kind;id:string;name:string};
const roots='main,[role=main],[data-page=true],[data-editor-chrome],[data-student-tools]';
const groupSelector='fieldset,[role=radiogroup],[role=group]:is([aria-label],[aria-labelledby])';
const fields='input:is([type=search],[type=text],[type=number],[type=date],[type=time],[type=datetime-local],:not([type])),textarea,select';
const selector=[
  '[data-appearance-element],[data-appearance-block],h1,h2,h3,h4,h5,h6,button,a[href],article,section,[data-card]',
  '[role=tab],[role=button],[role=heading],[role=article],summary,table,[role=table],dl,progress,meter,[role=progressbar]',
  fields,groupSelector
].join(",");
const writing='[data-work-scroll],[data-submitted-text],[data-submitted-editor],[contenteditable]:not([contenteditable=false]),.ProseMirror,[data-node-view-wrapper]';
const skip=writing+',aside,nav,dialog,[role=dialog],[role=navigation],[data-sidebar],[data-side-shell-nav],.appearancePanel,[role=alert],[aria-live=assertive],[data-element-editor],[hidden],[inert],[aria-hidden=true]';
function surfaces(){
  return Array.from(document.querySelectorAll<HTMLElement>(roots)).filter(el=>
    !el.closest(skip) && (el.matches("[data-editor-chrome],[data-student-tools]") || !el.querySelector("[data-work-scroll]")));
}
function watch(schedule:()=>void,layout=false){
  return watchScreen(schedule,["id","name","href","type","data-toolbar-action","data-tool","aria-labelledby","data-appearance-element","data-appearance-block",
    "data-card","aria-pressed",...(layout?["class","style","open","aria-label","title","placeholder"]:[])],layout);
}
function key(text:string){
  let n=2166136261;
  for(let i=0;i<text.length;i++)n=Math.imul(n^text.charCodeAt(i),16777619);
  return (n>>>0).toString(36);
}
// Labels are for the open chooser only. Neither text, field values nor URLs identify a saved style.
// Keep native control / task IDs opaque. For repeated anonymous controls use a structural slot.
function locate(screen:string,rules:Rules){
  const found:Target[]=[];
  const seen=new Set<HTMLElement>();
  const slots=new Map<string,number>();
  function slot(token:string){
    const n=slots.get(token)??0;
    slots.set(token,n+1);
    return n?token+"."+n:token;
  }
  for(const root of surfaces()){
    const region=slot(root.matches("[data-editor-chrome],[data-student-tools]")?"chrome":root.tagName);
    for(const el of root.querySelectorAll<HTMLElement>(selector)){
      if(seen.has(el)||el.closest(skip)||el.matches(":disabled,[aria-disabled=true]"))continue;
      if(el.querySelector(writing+',aside,nav,[data-sidebar],[role=alert],[aria-live=assertive]'))continue;
      const tool=el.closest("[data-editor-chrome],[data-student-tools]");
      if(tool && !el.matches("button,[role=button],a[href],select,[role=tab]"))continue;
      seen.add(el);
      const kind:Kind=tool?"tool":el.matches("li[data-kind]>button[id]")?"task":el.matches("h1,[role=heading][aria-level='1']")?"heading":
        el.matches("h2,h3,h4,h5,h6,[role=heading]")?"subtitle":el.matches(fields)?"field":el.matches("[role=tab]")?"tab":
        el.matches("button[aria-pressed]")?"filter":el.matches("button,[role=button]")?"button":el.matches("a")?"link":
        el.matches("section,[data-appearance-block]")?"block":el.tagName==="SUMMARY"?"summary":el.matches("table,[role=table]")?"table":
        el.tagName==="DL"?"facts":el.matches(groupSelector)?"group":el.matches("progress,meter,[role=progressbar]")?"progress":"card";
      const labelledBy=el.getAttribute("aria-labelledby")?.split(/\s+/)[0];
      const label=el.getAttribute("aria-label")||(labelledBy&&document.getElementById(labelledBy)?.textContent)||
        el.getAttribute("placeholder")||el.getAttribute("title")||
        (kind==="field"?(el as HTMLInputElement).labels?.[0]?.textContent:el.textContent)||"";
      const name=label.trim().replace(/\s+/g," ").slice(0,42);
      // Future components can expose a non-personal, translation-independent key such as course-progress.
      const explicit=el.getAttribute("data-appearance-element");
      const custom=explicit&&/^[a-z][a-z0-9-]{0,63}$/.test(explicit)?explicit:null;
      const stable=custom||el.getAttribute("data-toolbar-action")||el.getAttribute("data-tool")||(!/^[:_]/.test(el.id)&&el.id)||el.getAttribute("name");
      let token=stable||region;
      if(!stable){
        for(let node:HTMLElement|null=el;node && node!==root;node=node.parentElement){
          const anchor=node.parentElement?.id;
          token+="/"+node.tagName;
          if(anchor && !/^[:_]/.test(anchor)){token+="#"+anchor;break;}
        }
      }
      let id=key(slot(kind+"-"+token));
      // Preserve an existing heading rule on upgrade. Never create a new rule based on text.
      if(!stable&&(kind==="heading"||kind==="subtitle")){
        const legacy=key(kind+"-"+name.replace(/\d+$/,""));
        if(rules[screen+"."+kind+"."+legacy])id=legacy;
      }
      found.push({el,kind,name:name||kinds[kind],id});
    }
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
  // Keep the catalogue and sheet alive while sliders move. Only structural mutations
  // invalidate the catalogue; repeated input is coalesced into a single paint.
  const current=useRef(rules);
  const repaint=useRef<(()=>void)|null>(null);
  const enabled=Object.keys(rules).length>0;
  useLayoutEffect(()=>{
    current.current=rules;
    repaint.current?.();
  },[rules]);
  useLayoutEffect(()=>{
    if(!enabled)return;
    const sheet=document.createElement("style");
    document.head.append(sheet);
    let frame=0;
    let marked=new Set<HTMLElement>();
    let catalogue:Target[]|undefined;
    function apply(){
      frame=0;
      const lines:string[]=[];
      const next=new Set<HTMLElement>();
      const rules=current.current;
      catalogue??=locate(screen,rules);
      const tags=new Map<string,string>();
      for(const {el,kind,id} of catalogue){
        const all=rules[kind],page=rules[screen+"."+kind],one=rules[screen+"."+kind+"."+id];
        if(!all&&!page&&!one)continue;
        const token=one?kind+":"+id:kind;
        const tag=tags.get(token)??"e"+tags.size;
        if(el.dataset.personalElement!==tag)el.setAttribute("data-personal-element",tag);
        next.add(el);
        if(tags.has(token))continue;
        tags.set(token,tag);
        const style={...all,...page,...one};
        const sel='html body [data-personal-element="'+tag+'"]';
        lines.push(sel+"{"+elementCss(style)+"}");
        const effect=typeof style.effect==="number"?["","translate:0 -2px","scale:1.025","box-shadow:0 0 18px currentColor"][style.effect]:null;
        if(effect)lines.push('@media(hover:hover) and (prefers-reduced-motion:no-preference){html:not([data-focus-session],[data-animation=less],[data-animation=off],[data-display-motion=reduce],[data-look=Focus]) body [data-personal-element="'+tag+'"]{transition:translate .2s,scale .2s,box-shadow .2s}'+sel.replace("html","html:not([data-focus-session],[data-animation=less],[data-animation=off],[data-display-motion=reduce],[data-look=Focus])")+":hover{"+effect+" !important}}");
      }
      for(const el of marked)if(!next.has(el))el.removeAttribute("data-personal-element");
      marked=next;
      const css=lines.join("\n");
      if(sheet.textContent!==css)sheet.textContent=css;
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(apply);}
    repaint.current=schedule;
    apply();
    const observer=watch(()=>{catalogue=undefined;schedule();});
    return ()=>{repaint.current=null;observer.disconnect();cancelAnimationFrame(frame);sheet.remove();for(const el of marked)el.removeAttribute("data-personal-element");};
  },[enabled,screen]);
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
  const [query,search]=useState("");
  const [filter,filterBy]=useState<Kind|"">("");
  const [inspected,inspect]=useState("");
  const [mini,fold]=useState(false);
  const [compare,original]=useState(false);
  const [lost,message]=useState(false);
  const saved=useRef(initial);
  saved.current=initial;
  useLayoutEffect(()=>{
    const layer=dialog.current!;
    layer.showModal();
    return ()=>layer.close();
  },[]);
  useLayoutEffect(()=>{
    dialog.current?.querySelector<HTMLElement>(target?".elementSheet select":".elementSheet .elementListToggle")?.focus({preventScroll:true});
  },[target]);
  useLayoutEffect(()=>{
    let frame=0;
    const observed=new Set<HTMLElement>();
    const trackedMotion=new WeakSet<Animation>();
    let connected=true;
    let catalogue:Target[]|undefined;
    function measure(){
      frame=0;
      const visible:Spot[]=[];
      if(!catalogue){
        catalogue=locate(screen,saved.current);
        const tracked=new Set([...surfaces(),...catalogue.map(item=>item.el)]);
        for(const el of observed)if(!tracked.has(el)){observer?.unobserve(el);observed.delete(el);}
        for(const el of tracked)if(!observed.has(el)){observer?.observe(el);observed.add(el);}
      }
      for(const item of catalogue){
        if(target&&item.el!==target.el&&scope===0)continue;
        const rect=item.el.getBoundingClientRect();
        const x=Math.max(rect.left,4),y=Math.max(rect.top,4);
        const w=Math.min(rect.right,innerWidth-4)-x,h=Math.min(rect.bottom,innerHeight-4)-y;
        if(w<12||h<12)continue;
        const css=getComputedStyle(item.el);
        if(css.visibility!=="visible"||css.display==="none"||css.opacity==="0"||
          item.el.checkVisibility?.({opacityProperty:true,visibilityProperty:true})===false){
          // Scripted entrances do not dispatch a CSS animationend event.
          for(const animation of item.el.getAnimations?.()??[]){
            if(trackedMotion.has(animation)||animation.playState!=="running"||animation.effect?.getTiming().iterations===Infinity)continue;
            trackedMotion.add(animation);
            const done=()=>{if(connected)schedule();};
            animation.finished.then(done,done);
          }
          continue;
        }
        visible.push({...item,x,y,w,h});
      }
      if(target&&!visible.some(item=>item.el===target.el&&item.id===target.id)){
        pick(undefined);original(false);fold(false);mark(false);update(saved.current);message(true);
      }
      visible.sort((a,b)=>b.w*b.h-a.w*a.h);
      show(previous=>previous.length===visible.length && previous.every((old,i)=>{
        const item=visible[i]!;
        return old.el===item.el&&old.id===item.id&&old.name===item.name&&old.x===item.x&&old.y===item.y&&old.w===item.w&&old.h===item.h;
      })?previous:visible);
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(schedule);
    measure();
    const changes=watch(()=>{catalogue=undefined;schedule();},true);
    const after=window.setTimeout(schedule,360);
    window.addEventListener("resize",schedule);
    const scroll=(event:Event)=>{if(!(event.target instanceof Element && dialog.current?.contains(event.target)))schedule();};
    window.addEventListener("scroll",scroll,true);
    return ()=>{connected=false;changes.disconnect();observer?.disconnect();window.clearTimeout(after);cancelAnimationFrame(frame);window.removeEventListener("resize",schedule);window.removeEventListener("scroll",scroll,true);};
  },[target,scope,screen]);
  const start=(item:Spot)=>{
    message(false);inspect("");fold(false);original(false);choose(0);pick(item);position(item.y+item.h/2>innerHeight/2);expand(false);search("");filterBy("");
  };
  const cancel=()=>{if(target){pick(undefined);original(false);fold(false);mark(false);update(initial);}else exit();};
  const ids=target?[screen+"."+target.kind+"."+target.id,screen+"."+target.kind,target.kind]:[];
  const id=ids[scope]??"";
  const current=rules[id]??{};
  function change(patch:Style|null){
    const next={...rules};
    if(patch)next[id]={...current,...patch};else delete next[id];
    original(false);update(next);mark(true);
  }
  const active=spots.find(s=>s.id===(target?.id??(list?inspected:"")));
  const types=useMemo(()=>Array.from(new Set(spots.map(s=>s.kind))),[spots]);
  const choices=useMemo(()=>{
    const text=query.trim().toLocaleLowerCase("hr");
    return spots.filter(s=>(!filter||s.kind===filter)&&(kinds[s.kind]+" "+s.name).toLocaleLowerCase("hr").includes(text));
  },[spots,query,filter]);
  const highlights=useMemo(()=>{
    if(target&&scope)return spots.filter(item=>item.kind===target.kind);
    if(active)return [active];
    return list?choices:spots;
  },[active,spots,list,choices,scope,target]);
  const mask=useMemo(()=>{
    const nested=new Set<Element>();
    for(const spot of highlights)for(let el=spot.el.parentElement;el;el=el.parentElement)nested.add(el);
    const holes=highlights.filter(s=>!nested.has(s.el));
    if(!holes.length||holes.length>90)return "none";
    return "path(evenodd, 'M0 0 H"+innerWidth+" V"+innerHeight+" H0 Z "+
      holes.map(s=>"M"+s.x+" "+s.y+"h"+s.w+"v"+s.h+"h-"+s.w+"z").join(" ")+"')";
  },[highlights]);
  const corner=target&&target.x+target.w/2>innerWidth/2?"left":"right";
  return createPortal(<dialog data-element-editor="" ref={dialog} className="elementPicker" aria-label="Uređivanje elemenata"
    onCancel={e=>{e.preventDefault();cancel();}}>
    <LiveRules rules={compare?initial:rules} screen={screen}/>
    {mask!=="none"&&<div className="elementHaze" data-muted={!!active} style={{clipPath:mask}}/>}
    {!target&&(list?choices:spots).map(s=><button type="button" className="elementSpot" key={s.id} tabIndex={-1} style={{left:s.x,insetBlockStart:s.y,width:s.w,height:s.h}}
        aria-label={kinds[s.kind]+", "+s.name} onClick={()=>start(s)}/>)}
    {(active?highlights:[]).map(s=><div key={s.id} className="elementPointer" style={{left:s.x,insetBlockStart:s.y,width:s.w,height:s.h}}/>)}
    <section className={"elementSheet "+corner+(topSide?" above":"")} key={target?.id??"pick"} data-mini={mini}>
      <header><strong>{target?kinds[target.kind]:"Odaberi element"}</strong>
        {target&&<button type="button" className="elementFold" aria-expanded={!mini} aria-label={mini?"Proširi uređivanje":"Sažmi uređivanje"} onClick={()=>fold(!mini)}>{mini?"＋":"−"}</button>}
        <button type="button" onClick={cancel}>{target?"Odustani":"Natrag"}</button>
        {target&&<button className="elementDone" type="button" onClick={()=>{if(dirty)save(rules);original(false);fold(false);pick(undefined);mark(false);}}>Gotovo</button>}</header>
      {!target?<>{lost&&<small role="status">Element više nije vidljiv. Odaberi drugi.</small>}
        <button type="button" aria-live="polite" className="elementListToggle" onClick={()=>{expand(!list);inspect("");}} aria-expanded={list}>Popis elemenata ({spots.length})</button>
        {list&&<>
          <input type="search" aria-label="Pretraži elemente" placeholder="Pretraži elemente" value={query} onChange={e=>search(e.currentTarget.value)}/>
          <label>Vrsta<select value={filter} onChange={e=>filterBy(e.currentTarget.value as Kind|"")}>
            <option value="">Sve vrste</option>
            {types.map(kind=><option key={kind} value={kind}>{kinds[kind]}</option>)}
          </select></label>
          <small role="status">{choices.length?"Pronađeno elemenata ("+choices.length+")":"Nema dostupnih elemenata."}</small>
          {choices.map((s,i)=><button key={s.id} className="elementChoice" type="button"
            onPointerEnter={()=>inspect(s.id)} onPointerLeave={()=>inspect("")} onFocus={()=>inspect(s.id)} onBlur={()=>inspect("")} onClick={()=>start(s)}>
            <small>{kinds[s.kind]} ({i+1})</small>{s.name}
          </button>)}
        </>}</>:<>
        <div className="elementSource"><small>{target.name}</small>
          <button type="button" aria-pressed={compare} disabled={!dirty} onClick={()=>original(!compare)}>{compare?"Prikaži izmjene":"Usporedi"}</button>
        </div>
        <label>Primijeni na<select value={scope} onChange={e=>choose(Number(e.target.value))}>
          <option value="0">Ovaj element</option><option value="1">Iste na zaslonu</option><option value="2">Iste u aplikaciji</option>
        </select></label>
        {scope>0&&<small role="status">Označeno na zaslonu ({highlights.length})</small>}
        <div className="elementPresets" role="group" aria-label="Brzi stilovi">
          <button type="button" onClick={()=>change({radius:8,pad:5,shadow:0,blur:0})}>Zbijeno</button>
          <button type="button" onClick={()=>change({radius:18,pad:12,shadow:12,blur:0})}>Meko</button>
          <button type="button" onClick={()=>change({radius:16,pad:10,shadow:14,blur:12,paper:document.documentElement.dataset.theme==="light"?"#ffffff":"#15171a",opacity:38})}>Staklo</button>
        </div>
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
  },[owner]);
  function save(next:Rules){
    set({owner,rules:next});
    try{localStorage.setItem(owner,JSON.stringify(next));notice(false);}catch{notice(true);}
  }
  const count=Object.keys(rules).length;
  return {hint:count?String(count)+" stilova":"Na zaslonu",layers:<>
    {!picking&&<LiveRules rules={rules} screen={screen}/>}
    {picking&&<Picker key={screen+"."+key(route)} initial={rules} screen={screen} save={save} exit={()=>{start(false);window.dispatchEvent(new Event("ductura:appearance"));}}/>}
  </>,control:<div className="accountDisplay elementEntry">
    <p>Popis se osvježava dok se zaslon mijenja. Stil se sprema na ovom uređaju za aktivnu temu.</p>
    <button type="button" onClick={e=>{e.currentTarget.closest(".appearancePanel")?.querySelector<HTMLButtonElement>(".close")?.click();start(true);}}>Odaberi element na zaslonu</button>
    {count>0&&<button type="button" onClick={()=>save({})}>Ukloni sve prilagodbe elemenata ({count})</button>}
    {warn&&<p role="status">Promjene vrijede do zatvaranja stranice.</p>}
  </div>};
}
