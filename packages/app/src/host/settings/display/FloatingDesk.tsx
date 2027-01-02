"use client";
import { CloseButton } from "@ductura/ui";
import {zagrebWall} from "@/lib/i18n/zagreb";
import {usePrivateStorage} from "./private-storage";
import {useLayoutEffect,useEffect,useRef,useState,type PointerEvent} from "react";
import {createPortal} from "react-dom";
import "./floating-desk.css";

const names={clock:"Sat",calendar:"Kalendar",notes:"Bilješke",stats:"Statistika",timer:"Odbrojavanje",counter:"Brojač",stopwatch:"Štoperica"};
type Id=keyof typeof names;
const paths:Record<Id,string>={
 counter:"M4 12h16M12 4v16",stopwatch:"M9 2h6M12 6a8 8 0 1 1-8 8 8 8 0 0 1 8-8M12 10v4l3 2",
 clock:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
 calendar:"M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2",
 notes:"M5 3h14v12l-6 6H5zM13 21v-6h6M8 8h8m-8 4h4",
 stats:"M4 20h16M6 16v-5m6 5V4m6 12V8",
 timer:"M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0M9 2h6m-3 0v4m0 8 3-4m3-2 2-2"
};
const ids=Object.keys(names) as Id[];
type Box={x:number;y:number;linked?:boolean;small?:boolean;width?:number;height?:number;tone?:number;large?:boolean};
type Board=Partial<Record<Id,Box>>;
type Size={width:number;height:number};
const bounds=()=>({width:window.innerWidth,height:window.innerHeight});
function workWidth(){
  const panel=document.querySelector<HTMLElement>(".appearancePanel");
  const width=panel?.offsetWidth??0;
  return width&&innerWidth-width>=280?innerWidth-width-10:innerWidth;
}
const clamp=(n:number,max:number)=>Math.max(8,Math.min(n,max));
function dimension(value:unknown,min:number,max:number){
  return typeof value==="number"&&Number.isFinite(value)?Math.min(max,Math.max(min,Math.round(value))):undefined;
}
function fit(b:Box,s:Size){
  return {...b,x:clamp(b.x,s.width-(b.width??264)-8),y:clamp(b.y,s.height-(b.small?60:(b.height??200))-8)};
}
function initial(i:number,s:Size):Box{
  return fit({x:s.width-(s.width>=780?640:258)-(i%2)*248,y:Math.min(s.height-230,64+i*(s.width<780?54:92))},s);
}
export function moveWidgets(board:Board,id:Id,dx:number,dy:number,s:Size){
  const next={...board};
  const members=ids.filter(k=>k===id||board[id]?.linked&&board[k]?.linked);
  const items=members.flatMap(k=>board[k]?[fit(board[k]!,s)]:[]);
  for(const item of items){
    dx=clamp(item.x+dx,s.width-(item.width??264)-8)-item.x;
    dy=clamp(item.y+dy,s.height-(item.small?60:(item.height??200))-8)-item.y;
  }
  for(const k of members){
    const value=board[k];
    if(!value)continue;
    const b=fit(value,s);
    next[k]={...b,x:b.x+dx,y:b.y+dy};
  }
  return next;
}
function readBoard(key:string):Board{
  const result:Board={};
  try{
    const rows=JSON.parse(localStorage.getItem(key)??"{}");
    for(const id of ids){
      const row=rows?.[id];
      if(Number.isFinite(row?.x)&&Number.isFinite(row?.y)){
        result[id]={width:dimension(row.width,240,640),height:dimension(row.height,180,780),x:row.x,y:row.y,linked:row.linked===true,small:row.small===true,large:row.large===true,tone:row.tone===1||row.tone===2?row.tone:0};
      }
    }
  }catch{ /* Storage can be unavailable. */ }
  return result;
}
const eventName="ductura:widgets";
export function FloatingDesk({storage,windows=false}:{storage:string;windows?:boolean}){
  const key=usePrivateStorage(storage);
  if(!key)return windows?null:<p>Prijavi se za korištenje osobnih bilježaka i widgeta.</p>;
  return <Desk key={key} owner={key+".widgets"} windows={windows}/>;
}
function Desk({owner,windows}:{owner:string;windows:boolean}){
  const [board,set]=useState<Board>({});
  const [size,resize]=useState<Size>({width:0,height:0});
  const [temporary,warn]=useState(false);
  const [editing,edit]=useState<Id>();
  const anchor=useRef<HTMLButtonElement|null>(null);
  const grip=useRef<{x:number;y:number;w:number;h:number;start:Board;id:Id}|undefined>(undefined);
  const [front,raise]=useState<Id>();
  const drag=useRef<{id:Id;x:number;y:number;start:Board;pointer:number}|undefined>(undefined);
  useEffect(()=>{
    function refresh(e:Event){
      if(e instanceof CustomEvent&&e.detail?.owner===owner){if(e.detail.added)raise(e.detail.added);set(e.detail.next);warn(e.detail.temporary);}
      if(e instanceof StorageEvent&&(!e.key||e.key===owner))set(readBoard(owner));
    }
    const measure=()=>resize({...bounds(),width:workWidth()});
    const observer=new MutationObserver(measure);
    if(windows)observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-appearance-open"]});
    measure();set(readBoard(owner));
    window.addEventListener(eventName,refresh);
    window.addEventListener("storage",refresh);
    window.addEventListener("resize",measure);
    return ()=>{
      observer.disconnect();
      window.removeEventListener(eventName,refresh);
      window.removeEventListener("storage",refresh);
      window.removeEventListener("resize",measure);
    };
  },[owner]);
  function save(next:Board,added?:Id){
    let temporary=false;
    try{localStorage.setItem(owner,JSON.stringify(next));}catch{temporary=true;}
    window.dispatchEvent(new CustomEvent(eventName,{detail:{owner,next,temporary,added}}));
  }
  function toggle(id:Id){
    const next={...board};
    if(next[id]){delete next[id];if(editing===id)edit(undefined);}
    else {next[id]=initial(ids.indexOf(id),bounds());raise(id);}
    save(next,next[id]?id:undefined);
  }
  const enabled=ids.filter(id=>board[id]);
  if(!windows)return <div className="floatSettings">
    <p>Dodaj prozor pa ga pomakni povlačenjem naslova ili strelicama.</p>
    {ids.map(id=><div key={id}>
      <button type="button" aria-pressed={!!board[id]} onClick={()=>toggle(id)}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[id]}/></svg>{names[id]}<span aria-hidden="true">{board[id]?"−":"+"}</span></button>
      {board[id]&&<label><input type="checkbox" checked={!!board[id]?.linked}
        onChange={e=>save({...board,[id]:{...board[id]!,linked:e.target.checked}})}/>U grupi<span className="floatLabel"> – {names[id]}</span></label>}
    </div>)}
    {enabled.length>0&&<>
      <small>Za zajedničko pomicanje označi barem dva prozora. Bilješke ostaju u ovom pregledniku.</small>
      <div>
        <button type="button" onClick={()=>{
          const next={...board};
          enabled.forEach((id,i)=>next[id]={...board[id]!,...initial(i,bounds())});
          save(next);
        }}>Poravnaj prozore</button>
        <button type="button" onClick={()=>{edit(undefined);save({});}}>Zatvori sve</button>
      </div>
    </>}
    {temporary&&<small role="status">Raspored prozora nije spremljen.</small>}
  </div>;
  if(!size.width||!enabled.length)return null;
  function shift(e:PointerEvent<HTMLButtonElement>,commit:boolean){
    const d=drag.current;
    if(!d||d.pointer!==e.pointerId)return;
    const next=moveWidgets(d.start,d.id,e.clientX-d.x,e.clientY-d.y,size);
    if(commit){drag.current=undefined;save(next);}else set(next);
  }
  return createPortal(<div className="floatLayer" data-element-editor="">
    {enabled.map(id=>{
      const b=fit(board[id]!,size);
      const patch=(change:Partial<Box>)=>save({...board,[id]:{...board[id]!,...change}});
      const adjust=(x:number,y:number,commit:boolean)=>{
        const g=grip.current;
        if(!g||g.id!==id)return;
        const next={...board,[id]:{...b,width:dimension(Math.min(size.width-b.x-8,g.w+x-g.x),240,640),height:dimension(Math.min(size.height-b.y-8,g.h+y-g.y),180,780)}};
        if(commit){grip.current=undefined;save(next);}else set(next);
      };
      return <section key={id} className="floatBox" data-tone={b.tone} data-large={b.large} aria-label={names[id]} onPointerDown={()=>raise(id)}
        onFocus={()=>raise(id)} style={{width:Math.min(b.width??264,size.width-16),height:b.small?undefined:b.height,left:b.x,insetBlockStart:b.y,zIndex:id===front?28:27,maxHeight:size.height-b.y-8}}>
        <div className="floatHead">
          <button type="button" className="floatDrag" aria-label={"Pomakni – "+names[id]}
            onPointerDown={e=>{
              if(e.button!==0||drag.current)return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current={id,x:e.clientX,y:e.clientY,start:board,pointer:e.pointerId};
            }}
            onPointerMove={e=>shift(e,false)} onPointerUp={e=>shift(e,true)}
            onLostPointerCapture={e=>{if(drag.current?.pointer===e.pointerId){set(drag.current.start);drag.current=undefined;}}}
            onKeyDown={e=>{
              const offset:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1]};
              const move=offset[e.key];
              if(!move)return;
              e.preventDefault();
              const by=e.shiftKey?40:8;
              save(moveWidgets(board,id,move[0]*by,move[1]*by,size));
            }}>
            <span aria-hidden="true">⠿</span> {names[id]}{b.linked&&<small> – Grupa</small>}
          </button>
          {!b.small&&<button type="button" title="Prilagodi" aria-label={"Prilagodi – "+names[id]} aria-expanded={editing===id} onClick={e=>{anchor.current=e.currentTarget;edit(editing===id?undefined:id);}}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M3 7h3m6 0h9M3 17h9m6 0h3"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/></svg></button>}
          <button type="button" aria-label={(b.small?"Proširi":"Sažmi")+" – "+names[id]} onClick={()=>save({...board,[id]:{...b,small:!b.small}})}>{b.small?"+":"−"}</button>
          <CloseButton type="button" aria-label={"Zatvori – "+names[id]} onClick={()=>toggle(id)} />
        </div>
        <div className="floatContent" hidden={b.small}>
          {editing===id&&!b.small&&anchor.current&&<WidgetOptions title={names[id]} button={anchor.current} box={b} patch={patch} close={()=>edit(undefined)}/>}
          <article>
          {id==="counter"||id==="stopwatch"?<Meter timer={id==="stopwatch"}/>:id==="notes"?<Note record={owner+".note"}/>:id==="stats"?<Stats/>:id==="timer"?<Timer record={owner+".timer"}/>:<Time calendar={id==="calendar"}/>}
          </article>
        </div>
        {!b.small&&<button className="widgetGrip" type="button" aria-label={"Promijeni veličinu – "+names[id]} title="Povuci kut ili koristi strelice"
          onPointerDown={e=>{if(e.button!==0)return;const rect=e.currentTarget.parentElement!.getBoundingClientRect();grip.current={x:e.clientX,y:e.clientY,w:rect.width,h:rect.height,start:board,id};e.currentTarget.setPointerCapture(e.pointerId);}}
          onPointerMove={e=>adjust(e.clientX,e.clientY,false)} onPointerUp={e=>adjust(e.clientX,e.clientY,true)}
          onLostPointerCapture={()=>{if(grip.current){set(grip.current.start);grip.current=undefined;}}}
          onKeyDown={e=>{if(!["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key))return;e.preventDefault();const rect=e.currentTarget.parentElement!.getBoundingClientRect();patch({width:dimension(rect.width+(e.key==="ArrowLeft"?-16:e.key==="ArrowRight"?16:0),240,640),height:dimension(rect.height+(e.key==="ArrowUp"?-16:e.key==="ArrowDown"?16:0),180,780)});}}>
          <svg width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 13 13 3m-4 10 4-4"/></svg></button>}
      </section>;
    })}
  </div>,document.body);
}

function Note({record}:{record:string}){
  const [value,set]=useState(()=>{try{return localStorage.getItem(record)??"";}catch{return "";}});
  const [failed,warn]=useState(false);
  return <><textarea aria-label="Brza bilješka" placeholder="Zapiši misao…" value={value} rows={4} maxLength={5000} onChange={e=>{
    set(e.target.value);
    try{localStorage.setItem(record,e.target.value);warn(false);}catch{warn(true);}
  }}/>{failed&&<small role="alert">Spremanje nije uspjelo. Kopiraj tekst prije zatvaranja.</small>}</>;
}
function Stats(){
  const [rows,set]=useState<string[]>([]);
  useEffect(()=>{
    function update(){
      const counts=Array.from(document.querySelectorAll(".deskStats button,[aria-label='Prikaz zadataka'] button"));
      const output=counts.slice(0,3).map(button=>(button.textContent??"").replace(/(\d+)(\D)/,"$1 $2").replace(/(\D)(\d+)/,"$1 $2"));
      set(prev=>prev.join("|")===output.join("|")?prev:output);
    }
    update();
    const observer=new MutationObserver(records=>{
      if(records.some(r=>!(r.target as HTMLElement).parentElement?.closest(".floatLayer,.appearancePanel")))update();
    });
    observer.observe(document.querySelector("[data-page=true]")??document.body,{childList:true,characterData:true,subtree:true});
    return ()=>observer.disconnect();
  },[]);
  return rows.length?<>{rows.map((row,i)=><div key={i}>{row}</div>)}</>:<small>Broj zadataka dostupan je na stranici Moji zadaci.</small>;
}
function Time({calendar}:{calendar:boolean}){
  const [now,set]=useState(()=>new Date());
  const [shift,move]=useState(0);
  useEffect(()=>{
    const interval=window.setInterval(()=>set(new Date()),calendar?30000:1000);
    return ()=>clearInterval(interval);
  },[calendar]);
  if(!calendar)return <><time>{now.toLocaleTimeString("hr-HR",{timeZone:"Europe/Zagreb"})}</time><small>{now.toLocaleDateString("hr-HR",{timeZone:"Europe/Zagreb",weekday:"long",day:"numeric",month:"long"})}</small></>;
  const date=zagrebWall(now.getTime());
  const month=new Date(Date.UTC(date.year,date.month-1+shift,1));
  const days=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,0)).getUTCDate();
  return <>
    <div><button type="button" aria-label="Prethodni mjesec" onClick={()=>move(shift-1)}>‹</button>
      <button type="button" title="Danas" onClick={()=>move(0)}>{month.toLocaleDateString("hr-HR",{timeZone:"UTC",month:"long",year:"numeric"})}</button>
      <button type="button" aria-label="Sljedeći mjesec" onClick={()=>move(shift+1)}>›</button></div>
    <div className="floatMonth">
      {["Po","Ut","Sr","Če","Pe","Su","Ne"].map(d=><small key={d}>{d}</small>)}
      {Array.from({length:days},(_,i)=><span key={i} style={i?undefined:{gridColumn:(month.getUTCDay()+6)%7+1}} aria-current={!shift&&date.day===i+1?"date":undefined}>{i+1}</span>)}
    </div>
  </>;
}
function Timer({record}:{record:string}){
  const [end,start]=useState(()=>{try{const n=Number(localStorage.getItem(record));return n>0&&n<=Date.now()+36000000?n:0;}catch{return 0;}});
  const [minutes,edit]=useState(25);
  const [now,tick]=useState(Date.now);
  const [paused,pause]=useState(0);
  const ms=end?Math.max(0,end-now):paused||minutes*60000;
  const seconds=Math.ceil(ms/1000);
  useEffect(()=>{
    if(!end||now>=end)return;
    const interval=window.setInterval(()=>tick(Date.now()),500);
    return ()=>clearInterval(interval);
  },[end,seconds===0]);
  function update(n:number){
    start(n);tick(Date.now());
    try{localStorage.setItem(record,String(n));}catch{ /* In-memory only. */ }
  }
  return <>
    <time>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</time>
    {end>0&&!seconds&&<small role="status">Vrijeme je isteklo.</small>}
    <div>
      {!end&&!paused&&<label><input type="number" aria-label="Trajanje u minutama" min="1" max="600" value={minutes||""} onChange={e=>edit(Math.min(600,Math.max(0,Math.floor(Number(e.target.value)))))} /> min</label>}
      {end>0&&seconds?<button type="button" onClick={()=>{pause(ms);update(0);}}>Pauza</button>:
        <button type="button" disabled={!minutes} onClick={()=>{update(Date.now()+(paused||minutes*60000));pause(0);}}>{paused?"Nastavi":"Pokreni"}</button>}
      {!!(end||paused)&&<button type="button" onClick={()=>{pause(0);update(0);}}>Vrati</button>}
    </div>
  </>;
}

function Meter({timer}:{timer:boolean}){
  const [value,set]=useState(0);
  const [start,run]=useState<number|null>(null);
  const [now,tick]=useState(0);
  useEffect(()=>{
    if(start===null)return;
    const interval=setInterval(()=>tick(Date.now()),250);
    return ()=>clearInterval(interval);
  },[start]);
  const total=Math.floor((value+(start===null?0:now-start))/1000);
  return <><strong style={{fontSize:"1.65em",fontVariantNumeric:"tabular-nums"}}>{timer?Math.floor(total/60)+":"+String(total%60).padStart(2,"0"):value}</strong>
    <div>{timer?<button type="button" onClick={()=>{
      const n=Date.now();
      if(start===null){tick(n);run(n);}else{set(value+n-start);run(null);}
    }}>{start===null?"Pokreni":"Pauza"}</button>:<>
      <button type="button" onClick={()=>set(value-1)}>−1</button>
      <button type="button" onClick={()=>set(value+1)}>+1</button></>}
    <button type="button" onClick={()=>{run(null);set(0);}}>Na nulu</button></div></>;
}

function WidgetOptions({button,title,box,patch,close}:{button:HTMLButtonElement;title:string;box:Box;patch:(p:Partial<Box>)=>void;close:()=>void}){
  const panel=useRef<HTMLDivElement>(null);
  const dismiss=useRef(close);
  dismiss.current=close;
  function finish(){dismiss.current();button.focus({preventScroll:true});}
  useLayoutEffect(()=>{
    const el=panel.current!;
    const widget=button.closest<HTMLElement>(".floatBox")!;
    const place=()=>{
      const r=widget.getBoundingClientRect();
      const w=el.offsetWidth,h=el.offsetHeight;
      const available=workWidth();
      const side=r.left>=w+20?r.left-w-10:r.right+w+20<=available?r.right+10:null;
      const x=side??Math.max(10,Math.min(available-w-10,r.right-w));
      const y=side!==null?r.top:r.bottom+h+20<=innerHeight?r.bottom+10:r.top>=h+20?r.top-h-10:innerHeight-h-10;
      el.style.left=x+"px";
      el.style.top=Math.max(10,Math.min(innerHeight-h-10,y))+"px";
    };
    place();
    el.focus({preventScroll:true});
    const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(place);
    observer?.observe(widget);observer?.observe(el);
    const outside=(e:Event)=>{
      if(e.target instanceof Node&&!el.contains(e.target)&&!button.contains(e.target))dismiss.current();
    };
    window.addEventListener("resize",place);
    document.addEventListener("pointerdown",outside,true);
    document.addEventListener("focusin",outside,true);
    return ()=>{
      observer?.disconnect();
      window.removeEventListener("resize",place);
      document.removeEventListener("pointerdown",outside,true);
      document.removeEventListener("focusin",outside,true);
    };
  },[button]);
  return createPortal(<div ref={panel} className="widgetEdit" data-element-editor="" role="dialog" aria-label={"Prilagodi – "+title} tabIndex={-1}
    onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();finish();}}}>
    <strong>{title}</strong>
    <div className="widgetChoices">
      <fieldset><legend>Veličina prozora</legend>
        <div>{([["Mala",240,200],["Srednja",310,300],["Velika",420,410]] as const).map(([label,width,height])=>
          <button type="button" key={label} aria-pressed={box.width===width&&box.height===height} onClick={()=>patch({width,height})} className="widgetScale">
          <svg aria-hidden="true" viewBox="0 0 48 34" width="48" height="34" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="2" y="2" width="44" height="30" rx="5" opacity=".23"/>
            <rect x="6" y={28-height/18} width={width/12} height={height/18} rx="3" fill="currentColor" fillOpacity=".14"/>
            <path d={`M10 ${32-height/18}h${width/12-8}`} strokeLinecap="round"/>
          </svg>{label}</button>)}</div>
      </fieldset>
      <fieldset><legend>Ton prozora</legend>
        <div>{["Tema","Plava","Kadulja"].map((tone,i)=><button type="button" key={tone} aria-pressed={(box.tone??0)===i} onClick={()=>patch({tone:i})}><span aria-hidden="true"/>{tone}</button>)}</div>
      </fieldset>
      <label>Veći tekst<input type="checkbox" role="switch" checked={!!box.large} onChange={e=>patch({large:e.target.checked})}/></label>
    </div>
    <footer><button type="button" onClick={()=>patch({width:undefined,height:undefined,tone:0,large:false})}>Vrati zadano</button><button type="button" onClick={finish}>Gotovo</button></footer>
  </div>,document.body);
}
