"use client";
import {AppearanceIcon} from "./AppearanceIcon";
import {authored,watchScreen} from "./screen-changes";
import { useEffect, useMemo, useRef, useState } from "react";
import { targets, previewOnPage, toggles } from "./LiveMotion";
import { groups, parts, play, reduced, standard, resolveMotion, curves, directions, durationMs, motionStyles, type Tuning, type Point, type Motion, type Part } from "./motion-catalogue";

const page = '[data-shell] > [data-page="true"]';
const excluded = authored+',.quickAppearance,.appearancePanel,.editor-surface,aside,nav,[data-sidebar],[data-side-shell-nav],[role=navigation],[data-element-editor]';
const entries = {
  dialog: 'dialog[open],[role="dialog"]:not([hidden],[aria-hidden=true])',
  menu: '[role="menu"],[role="listbox"],details[open] > :not(summary)',
  loading: '[role="progressbar"],progress,[aria-busy="true"]',
  status: '[role="status"],[role="alert"]',
  content: 'article,section,[role="tabpanel"],[data-appearance-card],[data-appearance-element],[data-appearance-block]',
};
const selectors = Object.values(entries).join(",");

export function useMotion(settings: Motion, route: string) {
  const value=useMemo(()=>resolveMotion(settings),[settings]);
  useEffect(()=>{
    if(value.dialog===undefined)return;
    const root=document.documentElement;
    root.dataset.customDialogMotion="true";
    return ()=>{delete root.dataset.customDialogMotion;};
  },[value.dialog]);
  const last = useRef<string | null>(null);
  useEffect(() => {
    const changed = last.current !== route;
    last.current = route;
    if (!parts.some(key => value[key] !== undefined)) return;
    const run = (el: Element | null, part: Part) => {
      const index = value[part];
      if (index === undefined || !el || el.closest(excluded) || !el.isConnected) return;
      if (!el.closest(page) && !el.closest(entries.dialog)) return;
      play(el, part, index, value.tuning?.[part]);
    };
    const frame = changed && value.page !== undefined ? requestAnimationFrame(() => run(document.querySelector(page), "page")) : null;
    const interact = (e: Event) => {
      if (!(e.target instanceof Element)) return;
      if (e.type === "focusin") {
        run(e.target.closest('input:not([type=checkbox],[type=radio]),select,textarea'), "focus");
        return;
      }
      if (e.type === "change") {
        run(e.target.closest('input[type=checkbox],input[type=radio]'), "check");
        return;
      }
      if (e.type === "drop" || e.type === "dragend") {
        run(e.target.closest('[draggable=true],[role=listitem],li,[data-drop-target]'), "drop");
        return;
      }
      const el = e.target.closest('button,a[href],[role=button],[role=tab],summary,' + toggles);
      if (!el) return;
      if (e.type === "pointerover" && "pointerType" in e && e instanceof MouseEvent) {
        if (e.pointerType === "touch" || (e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) return;
        run(el, "hover");
      } else {
        if (value.check !== undefined && el.matches(toggles)) return run(el, "check");
        if (value.expand !== undefined && el.matches('[aria-expanded],summary')) return run(el, "expand");
        run(el, value.tabs !== undefined && el.matches('[role=tab],[aria-pressed],[aria-selected]') ? "tabs" : "press");
      }
    };
    const events = ["pointerover", "click", "drop", "dragend", "focusin", "change"];
    for (const event of events) document.addEventListener(event, interact, true);
    const observer = new MutationObserver(records => {
      const seen = new Set<Element>();
      const visit = (el: Element) => {
        if (seen.size >= 8 || seen.has(el) || el.matches(".motionLoadingSample") || el.closest(excluded)) return;
        for (const part of Object.keys(entries) as (keyof typeof entries)[]) {
          if (value[part] !== undefined && el.matches(entries[part])) {
            seen.add(el);
            run(el, part);
            return;
          }
        }
      };
      for (const rec of records) {
        if (rec.type === "attributes" && rec.target instanceof Element) visit(rec.target);
        for (const node of rec.addedNodes) {
          if (!(node instanceof Element) || node.closest(excluded) || seen.size >= 8) continue;
          visit(node);
          if (!seen.has(node)) node.querySelectorAll(selectors).forEach(visit);
        }
      }
    });
    if (Object.keys(entries).some(part => value[part as Part] !== undefined)) {
      observer.observe(document.body, { childList: true, subtree: true, attributes: true,
        attributeFilter: ["open", "aria-busy", "hidden", "aria-hidden"] });
    }
    return () => {
      observer.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      for (const event of events) document.removeEventListener(event, interact, true);
    };
  }, [value, route]);
}

const pointControls=[
  ["x","Vodoravno",-48,48," px"],["y","Okomito",-48,48," px"],["scale","Mjerilo",80,120," %"],
  ["turn","Zakret",-18,18,"°"],["opacity","Vidljivost",10,100," %"],
] as const;
function MotionPath({tuning,adjust}:{tuning:Tuning;adjust:(t:Tuning)=>void}){
  const [selected,select]=useState(0);
  const path=tuning.path;
  const index=Math.min(selected,(path?.length??1)-1);
  const point=path?.[index];
  if(!path||!point)return <button type="button" className="motionMore" onClick={()=>{
    select(0);adjust({...tuning,path:[{x:0,y:12,scale:95,turn:0,opacity:70},{x:0,y:-4,scale:102,turn:0,opacity:100}]});
  }}>Izradi vlastitu putanju</button>;
  return <div data-unfold="" className="motionAdvanced" role="group" aria-label="Vlastita putanja">
    <strong>Vlastita putanja</strong>
    <small>Uredi do četiri točke. Na kraju se element vraća u početni položaj.</small>
    <div className="extraRow" role="group" aria-label="Točke putanje">
      {path.map((_,i)=><button type="button" key={i} aria-label={"Točka "+(i+1)} aria-pressed={i===index} onClick={()=>select(i)}>{i+1}</button>)}
      {path.length<4&&<button type="button" aria-label="Dodaj točku" onClick={()=>{
        select(path.length);adjust({...tuning,path:[...path,{...point}]});
      }}>+</button>}
    </div>
    <div className="motionTune">
      {pointControls.map(([field,name,min,max,unit])=><label key={field}>
        <span>{name}<span aria-hidden="true">{point[field]}{unit}</span></span>
        <input type="range" min={min} max={max} value={point[field]} aria-valuetext={point[field]+unit}
          onChange={event=>{
            const next:Point={...point,[field]:event.currentTarget.valueAsNumber};
            adjust({...tuning,path:path.map((p,i)=>i===index?next:p)});
          }}/>
      </label>)}
      <button type="button" disabled={path.length===1} onClick={()=>adjust({...tuning,path:path.filter((_,i)=>i!==index)})}>Ukloni točku</button>
    </div>
    <button type="button" onClick={()=>adjust(catalogueTuning(tuning))}>Vrati putanju iz kataloga</button>
  </div>;
}
function catalogueTuning(value:Tuning){
  const next={...value};
  delete next.path;
  return next;
}

export function MotionPicker({ value, change }: { value: Motion; change: (next: Motion) => void }) {
  const [part, setPart] = useState<Part>("tabs");
  const [trial, setTrial] = useState<number>();

  const [items, list] = useState<ReturnType<typeof targets>>([]);
  const origin=useRef<number|null>(null);
  const retry=useRef(false);
  const [which, pick] = useState(0);
  const cancel = useRef<(() => void) | undefined>(undefined);
  const [opened, open] = useState(false);
  const [custom, tune] = useState<Tuning>();
  const [advanced,more]=useState(false);
  const effective=useMemo(()=>resolveMotion(value),[value]);
  const tuning = custom ?? effective.tuning?.[part] ?? standard;
  const [cycling, cycle] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const stop = () => { window.clearTimeout(timer.current); cycle(false); };
  const group = groups[part];
  const index = trial ?? effective[part] ?? 0;
  useEffect(() => {
    if (!opened) return;
    const sample=document.createElement("progress");
    sample.className="motionLoadingSample";
    sample.setAttribute("aria-label","Primjer učitavanja");
    sample.value=.65;
    sample.max=1;
    const update = () => {
      const next = targets(part).filter(row=>row.el!==sample);
      if(part==="loading" && !next.length){
        const page=document.querySelector<HTMLElement>("[data-shell] > [data-page=true]");
        if(page){
          if(sample.parentElement!==page)page.append(sample);
          const box=page.getBoundingClientRect();
          const side=document.querySelector(".appearancePanel")?.getBoundingClientRect().left??0;
          const right=side>innerWidth/3?Math.min(side,box.right):box.right;
          const x=Math.round((box.left+right)/2)+"px";
          if(sample.style.getPropertyValue("--sample-x")!==x)sample.style.setProperty("--sample-x",x);
          next.push({el:sample,name:"Primjer učitavanja"});
        }
      } else sample.remove();
      if(retry.current && next[0]){
        retry.current=false;
        if(!reduced())cancel.current=previewOnPage(next[0].el,part,index,tuning);
      }
      list(old => old.length === next.length && old.every((item,i) => item.el === next[i]?.el && item.name === next[i]?.name) ? old : next);
    };
    update();
    let frame=0;
    function schedule(){
      if(!frame)frame=requestAnimationFrame(()=>{frame=0;update();});
    }
    const observer=watchScreen(schedule,["open","aria-busy","aria-label","aria-pressed","aria-expanded","title","placeholder","data-appearance-element","data-appearance-block","data-appearance-card","aria-labelledby","aria-haspopup","data-motion-toggle","aria-selected","draggable","data-drop-target","href","type","class","style"],true);
    window.addEventListener("resize",schedule);
    return () => {
      observer.disconnect();
      sample.remove();
      window.removeEventListener("resize",schedule);
      if(frame)cancelAnimationFrame(frame);
      window.clearTimeout(timer.current);
      cancel.current?.();
    };
  }, [opened, part]);
  const active = items[which] ?? items[0];
  const preview = (i: number, target = active, settings = tuning, series = false, requested=false) => {
    if (!series) stop();
    cancel.current?.();
    setTrial(i);

    if ((requested||!reduced()) && target?.el.isConnected) cancel.current = previewOnPage(target.el, part, i, settings,requested);
  };
  const sequence = (start:number) => {
    if (cycling) { stop(); cancel.current?.(); return; }
    if (!active) return;
    if(tuning.path)tune(catalogueTuning(tuning));
    cycle(true);
    function step(n: number) {
      if (n >= group.effects.length || !active?.el.isConnected) { stop(); return; }
      const i = n;
      preview(i, active, catalogueTuning(tuning), true,true);
      const option = document.querySelectorAll<HTMLElement>(".motionOptions button")[i];
      const row = option?.parentElement;
      if (row && option) {
        const a = option.getBoundingClientRect(), b = row.getBoundingClientRect();
        row.scrollBy(a.left - b.left + (a.width - b.width) / 2, a.top - b.top + (a.height - b.height) / 2);
      }
      timer.current = window.setTimeout(() => step(n + 1), durationMs(part,i,tuning)+(tuning.delay??0)+950);
    }
    step(start);
  };
  const adjust=(next:Tuning)=>{
    tune(next);
    preview(index,active,next);
  };
  const slider = (key:"strength"|"speed"|"duration"|"delay"|"elasticity",caption:string,max:number,min=50,unit=" %")=>{
    const n=tuning[key] ?? (key==="duration"?durationMs(part,index,tuning):0);
    return <label><span>{caption} <span aria-hidden="true">{n}{unit}</span></span>
      <input type="range" min={min} max={max} step={key==="duration"?1:5} value={n} aria-valuetext={n+unit}
        onChange={event=>{
          const next={...tuning,[key]:event.target.valueAsNumber};
          if(key==="speed")delete next.duration;
          if(key==="duration")next.speed=100;
          adjust(next);
        }} />
    </label>;
  };
  const setStyle=(name:string)=>{
    const next={...value};
    const style=motionStyles.find(key=>key===name);
    if(style)next.style=style;
    else delete next.style;
    const applied=resolveMotion(next);
    tune(undefined);
    change(next);
    preview(applied[part]??0,active,applied.tuning?.[part]??standard);
  };
  return <details className="motionCatalogue" onToggle={event => {
    stop(); retry.current=false; open(event.currentTarget.open);
    const panel = event.currentTarget.closest(".appearancePanel");
    const body=panel?.querySelector<HTMLElement>(":scope > .inner");
    if(body&&!panel?.querySelector(".settingsLayout[data-all]")){
      if(event.currentTarget.open)body.scrollTop=0;
      else if(origin.current!==null){body.scrollTop=origin.current;origin.current=null;}
    }
  }}>
    <summary onClick={event=>{
      if(!event.currentTarget.closest("details")?.open)origin.current=event.currentTarget.closest<HTMLElement>(".appearancePanel > .inner")?.scrollTop??null;
    }}><AppearanceIcon title={opened?"Natrag":"Animacije"}/>Animacije <span>{opened ? "Zatvori" : parts.reduce((sum,key) => sum + groups[key].effects.length, 0) + " efekata"}</span></summary>
    {opened && <div className="motionBody">
    {reduced() && <p role="status">Kretanje je ograničeno. Ručni pregled pokreće animacije samo ovdje, bez promjene tvojih postavki.</p>}
    <label>Dio sučelja
      <select value={part} onChange={e => {
        const next = e.target.value as Part;
        retry.current=true; stop(); tune(undefined); setPart(next); list(targets(next)); pick(0); setTrial(undefined);
      }}>
        {parts.map(key => <option key={key} value={key}>{groups[key].title} ({groups[key].effects.length})</option>)}
      </select>
    </label>
    {active ? <label>Prikaži na
      <select value={items.indexOf(active)} onChange={e => {
        const next = Number(e.target.value);
        pick(next);
        preview(index,items[next]);
      }}>
        {items.map(({name},i) => <option key={i} value={i}>{name}</option>)}
      </select>
    </label> : <p role="status">Ovaj dio trenutačno nije prikazan. Otvori ga za pregled ili odaberi drugu skupinu.</p>}
    {active && part === "dialog" && active.el.matches("[aria-haspopup=dialog]") &&
      <small>Za pregled otvaranja odaberi efekt pa otvori dijalog na stranici.</small>}
    <div className="motionStyle">
      <label>Stil animacija
        <select value={value.style??"Custom"} onChange={e=>setStyle(e.target.value)}>
          {["Custom",...motionStyles].map(key=><option key={key}>{key}</option>)}
        </select>
      </label>
      <small>{value.style?"Ručni odabiri imaju prednost pred stilom.":"Custom koristi samo ručno odabrane efekte."}</small>
    </div>
    <div className="motionPlay">
    <button className="repeatMotion" type="button" disabled={!active} onClick={() => preview(index,active,tuning,false,true)}>
      <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M4 2v12l10-6Z"/></svg>
      Ponovi na stranici
    </button>
    <button className="cycleMotion" type="button" disabled={!active} onClick={()=>sequence(0)}>{cycling ? "Zaustavi " + (index + 1) + "/" + group.effects.length : "Isprobaj sve"}</button>
    </div>

    <div className="motionOptions" role="group" aria-label="Isprobaj efekt">
      {group.effects.map(([name], i) => <button key={name} type="button" aria-pressed={!tuning.path && i === index}
        onPointerEnter={e=>{if(e.pointerType==="mouse" && !cycling && active && !reduced()){
          cancel.current?.();cancel.current=previewOnPage(active.el,part,i,catalogueTuning(tuning));
        }}} onClick={() => {const next=catalogueTuning(tuning);tune(next);preview(i,active,next,false,true);}}>{!effective.tuning?.[part]?.path && i === effective[part] && "✓ "}{name}</button>)}
    </div>
    <div className="extraRow" role="group" aria-label="Predlošci animacije">
      {([["Suptilno",55,85],["Prirodno",100,100],["Živahno",145,125]] as const).map(([name,strength,speed])=>
        <button type="button" key={name} aria-pressed={tuning.strength===strength&&tuning.speed===speed}
          onClick={()=>{const preset={...tuning,strength,speed};delete preset.duration;tune(preset);preview(index,active,preset);}}>{name}</button>)}
    </div>
    <div className="motionTune">{slider("strength","Intenzitet",200)}{slider("speed","Brzina",150)}</div>
    <button className="motionMore" type="button" aria-expanded={advanced} onClick={()=>more(!advanced)}>
      Prilagodi kretanje <span aria-hidden="true">{advanced?"−":"+"}</span>
    </button>
    {advanced && <div data-unfold="" className="motionAdvanced">
      <div className="motionTune">
        {slider("duration","Trajanje",1600,80," ms")}
        {slider("delay","Odgoda",400,0," ms")}
      </div>
      <div className="motionTune">
        <label>Krivulja
          <select value={tuning.curve??"auto"} onChange={e=>adjust({...tuning,curve:e.target.value as Tuning["curve"]})}>
            {Object.entries(curves).map(([key,title])=><option key={key} value={key}>{title}</option>)}
          </select>
        </label>
        <label>Smjer
          <select disabled={!!tuning.path} value={tuning.direction??"auto"} onChange={e=>adjust({...tuning,direction:e.target.value as Tuning["direction"]})}>
            {Object.entries(directions).map(([key,title])=><option key={key} value={key}>{title}</option>)}
          </select>
        </label>
      </div>
      <MotionPath tuning={tuning} adjust={adjust}/>
      <div className="motionTune">{slider("elasticity","Elastičnost",100,0)}<button type="button" onClick={()=>adjust(standard)}>Vrati parametre</button></div>
    </div>}
    <small aria-live="polite">Pregled – {tuning.path?"Vlastita putanja":group.effects[index]?.[0]} / Spremljeno – {effective.tuning?.[part]?.path?"Vlastita putanja":group.effects[effective[part] ?? -1]?.[0] ?? "Zadano"}</small>
    <div className="motionActions">
      <button type="button" onClick={() => { stop(); change({ ...value, [part]: index, tuning:{ ...value.tuning, [part]:tuning } }); }}>Primijeni efekt</button>
      <button type="button" onClick={() => {
        stop(); cancel.current?.(); tune(undefined);
        const next:Motion={...value};
        const remaining={...value.tuning};
        delete remaining[part];
        delete next[part];
        if(Object.keys(remaining).length)next.tuning=remaining;
        else delete next.tuning;
        change(next);
        setTrial(undefined);
      }}>Vrati zadano</button>
    </div>
    </div>}
  </details>;
}
