"use client";
import {watchScreen} from "./screen-changes";
import {useEffect,useLayoutEffect,useMemo,useState} from "react";
import {identify} from "./ScreenLooks";
import {useDesk} from "./DeskSettings";
import {RegionGrid,type Tiles} from "./RegionGrid";
import "./universal-layout.css";

type Props={storage:string;route:string;role?:string|null;enabled:boolean};
type Row={id:number;label:string;el:HTMLElement};
type Group={id:string;container:HTMLElement;rows:Row[];flow:string;offset:number};
type Plan={tiles?:Tiles;keys?:string[];order:number[];locked:number[];widths:number[];density?:"compact"|"airy"};
type Layout=Record<string,Plan>;
type Store=Record<string,Layout>;
const writing='[contenteditable]:not([contenteditable=false]),.ProseMirror,.editor-surface,[data-editor-chrome],[data-node-view-wrapper],[data-work-scroll],[data-submitted-text],[data-submitted-editor]';
const navigation='aside,nav,[data-sidebar],[data-side-shell-nav],[role=navigation]';
const skip=writing+','+navigation+',form,dialog,table,[role=dialog],[role=alert],[role=toolbar],[role=tablist],[data-task-desk],.appearancePanel,.quickAppearance,.regionLayout';
const invisible='[hidden],[aria-hidden=true],[inert]';
function visible(el:HTMLElement,checked:Set<HTMLElement>){
  if(el.closest(skip+","+invisible)||el.parentElement?.closest("details:not([open])"))return false;
  for(let node:HTMLElement|null=el;node;node=node.parentElement){
    if(checked.has(node))return true;
    const css=getComputedStyle(node);
    if(css.display==="none"||css.visibility==="hidden")return false;
  }
  checked.add(el);
  return true;
}
const blocks='section,article,[role=region],[data-card],[data-appearance-block],div:has(>h2,>h3,>header h2,>header h3)';
const widths=[70,85,100];

function discover(root:HTMLElement){
  const groups:Group[]=[];
  const candidates=new Set<HTMLElement>();
  const checked=new Set([root]);
  for(const el of root.querySelectorAll<HTMLElement>(blocks)){
    if(!el.parentElement||el.parentElement.closest("[data-appearance-block]")||!visible(el,checked)||el.querySelector("[data-appearance-group]"))continue;
    const explicit=el.hasAttribute("data-appearance-block");
    if(el.querySelector((explicit?writing+","+navigation:skip)+",h1"))continue;
    if(el.parentElement.matches("main,section,div,article,[role=main]"))candidates.add(el);
    if(candidates.size>=80)break;
  }
  for(const container of new Set([...candidates].map(el=>el.parentElement!))){
    const css=getComputedStyle(container);
    const stack=container.dataset.appearanceFlow==="stack";
    const flow=stack?"stack":css.display==="grid"?"grid":css.display==="flex"&&css.flexDirection==="column"?"column":css.display==="block"?"stack":"";
    if(!flow)continue;
    const children=Array.from(container.children).filter(el=>!container.dataset.appearanceGroup||!el.matches(invisible));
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
        const text=el.getAttribute("aria-label")||el.querySelector(":scope > summary,h2,h3,h4")?.textContent||"";
        rows.push({el,id:rows.length,label:text.trim().replace(/\s+/g," ").slice(0,60)||"Odjeljak "+i});
      }
      // Only a prefix or suffix can move without changing the order of unrelated controls.
      const canMove=(start===0||i===children.length) && rows.every(({el})=>{
        const style=getComputedStyle(el);
        return !["absolute","fixed","sticky"].includes(style.position) && (!style.order||style.order==="0")
          && (stack||((!style.gridRowStart||style.gridRowStart==="auto") && (!style.gridColumnStart||style.gridColumnStart==="auto")));
      });
      const name=container.dataset.appearanceGroup;
      const id=name&&/^[a-z][a-z-]{0,48}$/.test(name)?"group-"+name+"."+start:address+"."+start;
      groups.push({id,container,rows,flow:canMove?flow:"",offset:start===0?-rows.length:1});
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
  return {tiles:saved.tiles,order:[...order,...fallback.order.filter(i=>!order.includes(i))],
    locked:saved.locked.map(i=>previous[i]!).filter(i=>i>=0),
    widths:keys.map(item=>saved.widths[saved.keys!.indexOf(item)]??100)};
}
// When a conditional block is absent, editing its neighbours must not drop its saved settings.
function retain(plan:Plan,keys:string[],saved?:Plan):Plan{
  const previous=saved?.keys;
  if(!saved||!previous)return {...plan,keys};
  const missing=previous.filter(k=>k.startsWith("block-")&&!keys.includes(k));
  if(!missing.length||keys.length+missing.length>60)return {...plan,keys};
  const all=[...keys,...missing];
  const order=[...plan.order],locked=[...plan.locked],widths=[...plan.widths];
  for(const key of missing){
    const from=previous.indexOf(key);
    widths.push(saved.widths[from]!);
    if(saved.locked.includes(from))locked.push(all.indexOf(key));
  }
  saved.order.forEach((v,i)=>{
    const index=all.indexOf(previous[v]!);
    if(index>=keys.length)order.splice(i,0,index);
  });
  return {keys:all,order,locked,widths,tiles:plan.tiles};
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
        if((id!=="frame"&&!/^[0-9.]{3,100}$/.test(id)&&!/^group-[a-z][a-z-]{0,48}\.\d{1,2}$/.test(id))||!Array.isArray(p?.order)||!Array.isArray(p.locked)||!Array.isArray(p.widths))continue;
        const n=p.order.length;
        if((id==="frame"?n!==1:!Array.isArray(p.keys)||p.keys.length!==n||!p.keys.every(k=>typeof k==="string"&&/^[a-z-]{1,60}\.\d{1,2}$/.test(k))||new Set(p.keys).size!==n)||!n||n>60||!initial(n).order.every(i=>p.order.includes(i))||p.widths.length!==n||!p.widths.every(w=>widths.includes(w)))continue;
        const tiles:Tiles={};
        if(id!=="frame"&&p.tiles)for(const token of p.keys??[]){
          const row=p.tiles[token];
          if(!row||!Number.isInteger(row.span)||row.span<4||row.span>12)continue;
          tiles[token]={span:row.span,...(row.height&&Number.isInteger(row.height)&&row.height>=120&&row.height<=1200?{height:row.height}:{}),
            ...(row.hidden===true?{hidden:true}:{})};
        }
        safe[id]={...(Object.keys(tiles).length?{tiles}:{}),...(id==="frame"?{}:{keys:p.keys}),...(id==="frame"&&(p.density==="compact"||p.density==="airy")?{density:p.density}:{}),order:p.order,widths:p.widths,locked:p.order.filter(i=>p.locked.includes(i))};
      }
      if(Object.keys(safe).length)result[scope]=safe;
    }
  }catch{ /* Ignore unavailable or malformed local settings. */ }
  return result;
}

// Never turn navigation, authored content, or a mixed toolbar into a grid.
const eligible=(group:Group)=>!!group.flow&&!group.container.querySelector(writing+","+navigation);
const hideable=(el:HTMLElement)=>!el.querySelector('button,a,input,select,textarea,form,[role=alert],[role=status],[aria-live],[tabindex],[required],summary,[role=button]')&&
  !el.matches('[role=alert],[role=status],[aria-live]')&&!!el.matches('[data-appearance-block],[data-card],article');
function apply(groups:Group[],layout:Layout,page:HTMLElement|null){
  if(page && layout.frame){
    if(layout.frame.widths[0]!==100)page.dataset.regionSize=String(layout.frame.widths[0]);
    if(layout.frame.density)page.dataset.regionDensity=layout.frame.density;
  }
  const marked=new Set<HTMLElement>();
  for(const group of groups){
    const {id,container,rows,flow,offset}=group;
    if(!layout[id])continue;
    const plan=reconcile(rows,layout[id]);
    const keys=tokens(rows);
    const grid=plan.tiles&&eligible(group);
    if(grid){
      container.dataset.regionGrid="";
      marked.add(container);
    }
    const changed=flow&&plan.order.some((v,i)=>v!==i);
    if(changed){container.dataset.arrangedGroup=flow;marked.add(container);}
    for(const {el,id:index} of rows){
      if(changed){el.dataset.arrangedPosition="";el.style.setProperty("--screen-position",String(offset+plan.order.indexOf(index)));}
      if(grid){
        const tile=plan.tiles?.[keys[index]!];
        el.dataset.regionTile="";
        el.style.setProperty("--region-span",String(tile?.span??12));
        if(tile?.height){el.dataset.regionHeight="";el.style.setProperty("--region-height",tile.height+"px");}
        if(tile?.hidden&&hideable(el))el.dataset.regionOmitted="";
      }else if(plan.widths[index]!==100)el.dataset.arrangedWidth=String(plan.widths[index]);
      marked.add(el);
    }
  }
  return ()=>{
    if(page){delete page.dataset.regionSize;delete page.dataset.regionDensity;}
    for(const el of marked){
      delete el.dataset.regionGrid;
      delete el.dataset.regionTile;
      delete el.dataset.regionHeight;
      delete el.dataset.regionOmitted;
      el.style.removeProperty("--region-span");
      el.style.removeProperty("--region-height");
      delete el.dataset.arrangedGroup;
      delete el.dataset.arrangedWidth;
      delete el.dataset.arrangedPosition;
      el.style.removeProperty("--screen-position");
    }
  };
}

export function useUniversalLayout({storage,route,role,enabled}:Props){
  const {device,back}=useDesk();
  const screen=useMemo(()=>identify(route,role),[route,role]);
  const key=storage+".regions",scope=screen.key+"#"+device;
  const [state,set]=useState(()=>({key,store:read(key)}));
  const [undo,setUndo]=useState<{key:string;scope:string;steps:Layout[];redo?:Layout[]}>({key,scope,steps:[]});
  const [groups,show]=useState<Group[]>([]);
  const [available,allow]=useState(false);
  const [panel,mount]=useState(false);
  const [editing,edit]=useState("");
  const onPage=enabled&&editing===key+scope;
  useEffect(()=>edit(""),[key,scope,route,enabled]);
  const [temporary,warn]=useState(false);
  const layout=state.key===key?state.store[scope]:undefined;
  const redo=undo.key===key&&undo.scope===scope?undo.redo??[]:[];
  const steps=undo.key===key&&undo.scope===scope?undo.steps:[];
  useEffect(()=>{
    const reload=()=>{set({key,store:read(key)});setUndo({key,scope:"",steps:[]});warn(false);};
    if(state.key!==key)reload();
    const sync=(e:StorageEvent)=>{if(!e.key||e.key===key)reload();};
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key,state.key]);
  useLayoutEffect(()=>{
    if(!enabled||!screen.key||(!panel&&!layout&&!onPage)){show([]);allow(false);return;}
    let clear:(()=>void)|undefined;
    let frame=0;
    function scan(){
      frame=0;
      clear?.();
      const checked=new Set<HTMLElement>();
      const root=Array.from(document.querySelectorAll<HTMLElement>("main,[role=main]")).find(el=>visible(el,checked))
        ??Array.from(document.querySelectorAll<HTMLElement>("[data-page=true]")).find(el=>!el.querySelector("main,[role=main]")&&visible(el,checked));
      if(!root){show([]);allow(false);return;}
      const found=discover(root);
      const page=root.querySelector(writing+",aside,[data-sidebar],[data-side-shell-nav]")?null:root;
      allow(!!page);
      clear=apply(found,layout??{},page);
      if(panel||onPage)show(found);
    }
    scan();
    const observer=watchScreen(()=>{
      if(!frame)frame=requestAnimationFrame(scan);
    },["data-appearance-block","data-appearance-group","data-appearance-flow","data-card","data-submitted-text","data-submitted-editor","aria-label","open","class"],true);
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);clear?.();};
  },[scope,enabled,panel,layout,screen.key,route,onPage]);
  function save(next:Layout,action:"back"|"forward"|"edit"="edit"){
    const store={...(state.key===key?state.store:read(key))};
    if(Object.keys(next).length)store[scope]=next;
    else delete store[scope];
    setUndo({key,scope,steps:action==="back"?steps.slice(0,-1):[...steps.slice(-19),layout??{}],
      redo:action==="back"?[...redo.slice(-19),layout??{}]:action==="forward"?redo.slice(0,-1):[]});
    set({key,store});
    try{
      if(Object.keys(store).length)localStorage.setItem(key,JSON.stringify(store));
      else localStorage.removeItem(key);
      window.dispatchEvent(new CustomEvent("ductura:visual-change",{detail:key}));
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
  const regions=useMemo(()=>groups.filter(eligible).flatMap(group=>{
    const plan=reconcile(group.rows,layout?.[group.id]),keys=tokens(group.rows);
    return plan.order.map(index=>{
      const row=group.rows[index]!,key=keys[index]!;
      return {...row,key,group:group.id,locked:plan.locked.includes(index),canHide:hideable(row.el),tile:plan.tiles?.[key]??{span:12}};
    });
  }),[groups,layout]);
  function modify(id:string,transform:(p:Plan)=>Plan){
    const group=groups.find(g=>g.id===id);
    if(!group||!eligible(group))return;
    const plan=transform(reconcile(group.rows,layout?.[id]));
    save({...layout,[id]:retain(plan,tokens(group.rows),layout?.[id])});
  }
  function preset(count:number){
    const next={...layout};
    for(const group of groups.filter(eligible)){
      const plan=reconcile(group.rows,layout?.[group.id]),keys=tokens(group.rows);
      const tiles={...plan.tiles};
      keys.forEach((key,i)=>{
        if(!plan.locked.includes(i))tiles[key]={...tiles[key],span:12/Math.min(count,keys.length),height:undefined};
      });
      next[group.id]=retain({...plan,tiles},keys,layout?.[group.id]);
    }
    save(next);
  }
  const layer=onPage?<RegionGrid regions={regions}
    change={(row,patch)=>{if(!row.locked)modify(row.group,p=>({...p,tiles:{...p.tiles,[row.key]:{...row.tile,...patch}}}));}}
    lock={row=>modify(row.group,p=>({...p,locked:row.locked?p.locked.filter(i=>i!==row.id):[...p.locked,row.id]}))}
    move={(from,to)=>{if(!from.locked&&!to.locked&&from.group===to.group)modify(from.group,p=>({...p,
      order:p.order.map(i=>i===from.id?to.id:i===to.id?from.id:i)}));}}
    undo={steps.length?()=>save(steps.at(-1)!,"back"):undefined}
    redo={redo.length?()=>save(redo.at(-1)!,"forward"):undefined}
    close={settings=>{edit("");if(settings){back(true);window.dispatchEvent(new Event("ductura:appearance"));}}}/>:null;
  return {hint:screen.label??"Odjeljci",layer,control:<div className="regionLayout">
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
      <p>Povuci odjeljak ili ga pomakni strelicama. Promjene vrijede za ovu vrstu zaslona i uređaja.</p>}
    {regions.length>0&&<div className="regionPresets">
      <button type="button" onClick={()=>preset(1)}>Stupac</button>
      <button type="button" onClick={()=>preset(2)}>Dva stupca</button>
      <button type="button" onClick={()=>preset(3)}>Tri stupca</button>
      <button type="button" className="regionLaunch" onClick={e=>{
        edit(key+scope);
        e.currentTarget.closest(".appearancePanel")?.querySelector<HTMLButtonElement>(".close")?.click();
      }}>Uredi mrežu na stranici</button>
    </div>}
    {groups.map(({id,rows,flow})=>{
      const plan=reconcile(rows,layout?.[id]);
      function change(patch:Partial<Plan>){
        const value=retain({...plan,...patch},tokens(rows),layout?.[id]);
        const next={...layout,[id]:value};
        if(!value.tiles&&value.keys?.length===rows.length&&!value.locked.length&&value.order.every((v,i)=>v===i)&&value.widths.every(w=>w===100))delete next[id];
        save(next);
      }
      const free=plan.order.filter(n=>!plan.locked.includes(n));
      return <div key={id} className="regionGroup">
        {plan.order.map(index=>{
          const {label}=rows[index]!;
          const region=regions.find(r=>r.group===id&&r.id===index);
          const locked=plan.locked.includes(index);
          const position=free.indexOf(index);
          function move(delta:number){
            const other=free[position+delta];
            if(locked||other===undefined)return;
            change({order:plan.order.map(i=>i===index?other:i===other?index:i)});
          }
          const movable=!!flow&&!locked&&free.length>1;
          const dragType="application/x-ductura-region";
          return <div className="regionRow" key={index} role="group" aria-label={label} draggable={movable}
            onDragStart={e=>{
              e.dataTransfer.effectAllowed="move";
              e.dataTransfer.setData(dragType,id+":"+position);
            }}
            onDragOver={e=>{if(movable&&e.dataTransfer.types.includes(dragType))e.preventDefault();}}
            onDrop={e=>{
              const [group,from]=e.dataTransfer.getData(dragType).split(":");
              if(!movable||group!==id||!from||!/^\d+$/.test(from)||Number(from)===position)return;
              e.preventDefault();
              move(Number(from)-position);
            }}>
            <strong>{label}</strong>
            <div className="regionControls">
              {flow&&rows.length>1&&<>
                <button type="button" disabled={position<1} aria-label={"Pomakni gore, "+label} onClick={()=>move(-1)}>↑</button>
                <button type="button" disabled={locked||position===free.length-1} aria-label={"Pomakni dolje, "+label} onClick={()=>move(1)}>↓</button>
              </>}
              {region?.canHide&&<button type="button" disabled={locked} onClick={()=>change({tiles:{...plan.tiles,
                [region.key]:{...region.tile,hidden:!region.tile.hidden}}})}>{region.tile.hidden?"Prikaži":"Sakrij"}</button>}
              {region&&plan.tiles?<select aria-label={"Širina, "+label} value={region.tile.span} disabled={locked}
                onChange={e=>change({tiles:{...plan.tiles,[region.key]:{...region.tile,span:Number(e.target.value)}}})}>
                {Array.from({length:9},(_,i)=><option key={i} value={i+4}>{i+4}/12</option>)}
              </select>:<select aria-label={"Širina, "+label} value={plan.widths[index]} disabled={locked} onChange={e=>change({widths:plan.widths.map((w,i)=>i===index?Number(e.target.value):w)})}>
                {widths.map(w=><option key={w} value={w}>{w} %</option>)}
              </select>}
              <button type="button" aria-pressed={locked} onClick={()=>change({locked:locked?plan.locked.filter(i=>i!==index):[...plan.locked,index]})}>{locked?"Otključaj":"Zaključaj"}</button>
            </div>
          </div>;
        })}
      </div>;
    })}
    {(layout||steps.length>0||redo.length>0)&&<div className="regionControls">
      <button type="button" disabled={!steps.length} onClick={()=>save(steps.at(-1)!,"back")}>Poništi</button>
      <button type="button" disabled={!redo.length} onClick={()=>save(redo.at(-1)!,"forward")}>Ponovi</button>
      <button type="button" disabled={!layout} onClick={()=>save({})}>Vrati raspored</button>
    </div>}
    {temporary&&<p role="status">Promjene vrijede samo dok je stranica otvorena.</p>}
  </div>};
}

function Watch({mounted}:{mounted:(on:boolean)=>void}){
  useEffect(()=>{mounted(true);return ()=>mounted(false);},[mounted]);
  return null;
}
