"use client";
import { useEffect, useRef, useState } from "react";
import { targets, previewOnPage, toggles } from "./LiveMotion";
import { groups, parts, play, reduced, standard, type Tuning, type Motion, type Part } from "./motion-catalogue";

const page = '[data-shell] > [data-page="true"]';
const excluded = '.quickAppearance,.appearancePanel,.editor-surface,[contenteditable=true],[data-shell] > aside,[data-shell] > nav';
const entries = {
  dialog: 'dialog[open],[role="dialog"]:not([hidden],[aria-hidden=true])',
  menu: '[role="menu"],[role="listbox"],details[open] > :not(summary)',
  loading: '[role="progressbar"],progress,[aria-busy="true"]',
  status: '[role="status"],[role="alert"]',
  content: 'article,section,[role="tabpanel"],[data-appearance-card]',
};
const selectors = Object.values(entries).join(",");

export function useMotion(value: Motion, route: string) {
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
        if (seen.size >= 8 || seen.has(el) || el.closest(excluded)) return;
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

export function MotionPicker({ value, change }: { value: Motion; change: (next: Motion) => void }) {
  const [part, setPart] = useState<Part>("tabs");
  const [trial, setTrial] = useState<number>();
  const [blocked, warn] = useState(false);
  const [items, list] = useState<ReturnType<typeof targets>>([]);
  const [which, pick] = useState(0);
  const cancel = useRef<(() => void) | undefined>(undefined);
  const [opened, open] = useState(false);
  const [custom, tune] = useState<Tuning>();
  const tuning = custom ?? value.tuning?.[part] ?? standard;
  const [cycling, cycle] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const stop = () => { window.clearTimeout(timer.current); cycle(false); };
  const group = groups[part];
  const index = trial ?? value[part] ?? 0;
  useEffect(() => {
    if (!opened) return;
    const update = () => {
      const next = targets(part);
      list(old => old.length === next.length && old.every((item,i) => item.el === next[i]?.el && item.name === next[i]?.name) ? old : next);
    };
    update();
    let frame=0;
    function schedule(){
      if(!frame)frame=requestAnimationFrame(()=>{frame=0;update();});
    }
    const observer = new MutationObserver(schedule);
    const main = document.querySelector("[data-shell] > [data-page]");
    if (main) observer.observe(main, {childList:true,subtree:true,attributes:true,attributeFilter:["open","aria-busy","hidden"]});
    window.addEventListener("resize",schedule);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize",schedule);
      if(frame)cancelAnimationFrame(frame);
      window.clearTimeout(timer.current);
      cancel.current?.();
    };
  }, [opened, part]);
  const active = items[which] ?? items[0];
  const preview = (i: number, target = active, settings = tuning, series = false) => {
    if (!series) stop();
    cancel.current?.();
    setTrial(i);
    warn(reduced());
    if (!reduced() && target?.el.isConnected) cancel.current = previewOnPage(target.el, part, i, settings);
  };
  const startNew = group.effects.findIndex(recipe=>typeof recipe[1]==="string");
  const sequence = (start:number) => {
    if (cycling) { stop(); cancel.current?.(); return; }
    if (!active || reduced()) { warn(reduced()); return; }
    cycle(true);
    function step(n: number) {
      if (n >= group.effects.length || reduced() || !active?.el.isConnected) { stop(); return; }
      const i = n;
      preview(i, active, tuning, true);
      const option = document.querySelectorAll<HTMLElement>(".motionOptions button")[i];
      const row = option?.parentElement;
      if (row && option) {
        const a = option.getBoundingClientRect(), b = row.getBoundingClientRect();
        row.scrollBy(a.left - b.left + (a.width - b.width) / 2, a.top - b.top + (a.height - b.height) / 2);
      }
      timer.current = window.setTimeout(() => step(n + 1), group.duration * 100 / tuning.speed + 950);
    }
    step(start);
  };
  const slider = (key: keyof Tuning, caption: string, max: number) =>
    <label>{caption}
      <input type="range" min="50" max={max} step="5" value={tuning[key]} aria-valuetext={tuning[key] + " %"}
        onChange={event => {
          const next = { ...tuning, [key]:event.target.valueAsNumber };
          tune(next);
          preview(index, active, next);
        }} />
    </label>;
  return <details className="motionCatalogue" onToggle={event => {
    stop(); open(event.currentTarget.open);
    const panel = event.currentTarget.closest(".appearancePanel");
    if (panel && !panel.querySelector(".settingsLayout[data-all]")) panel.scrollTop = 0;
  }}>
    <summary>Animacije <span>{opened ? "Zatvori" : parts.reduce((sum,key) => sum + groups[key].effects.length, 0) + " efekata"}</span></summary>
    {opened && <div className="motionBody">
    <label>Dio sučelja
      <select value={part} onChange={e => {
        const next = e.target.value as Part;
        stop(); tune(undefined); setPart(next); list(targets(next)); pick(0); setTrial(undefined); warn(false);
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
    <div className="motionPlay">
    <button className="repeatMotion" type="button" disabled={!active} onClick={() => preview(index)}>
      <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M4 2v12l10-6Z"/></svg>
      Ponovi na stranici
    </button>
    <button className="cycleMotion" type="button" disabled={!active} onClick={()=>sequence(0)}>{cycling ? "Zaustavi " + (index + 1) + "/" + group.effects.length : "Isprobaj sve"}</button>
    </div>
    <button className="tryNewMotion" type="button" disabled={!active || cycling} onClick={()=>sequence(startNew)}>
      Isprobaj nove efekte ({group.effects.length-startNew})
    </button>
    {blocked && <p role="status">Animacije su ograničene u postavkama uređaja, kretanja ili stila Fokus.</p>}
    <div className="motionOptions" role="group" aria-label="Isprobaj efekt">
      {group.effects.map(([name], i) => <button key={name} type="button" aria-pressed={i === index}
        onPointerEnter={e=>{if(e.pointerType==="mouse" && !cycling && active && !reduced()){
          cancel.current?.();cancel.current=previewOnPage(active.el,part,i,tuning);
        }}} onClick={() => preview(i)}>{i === value[part] && "✓ "}{name}</button>)}
    </div>
    <div className="extraRow" role="group" aria-label="Predlošci animacije">
      {([["Suptilno",55,85],["Prirodno",100,100],["Živahno",145,125]] as const).map(([name,strength,speed])=>
        <button type="button" key={name} aria-pressed={tuning.strength===strength&&tuning.speed===speed}
          onClick={()=>{const preset={strength,speed};tune(preset);preview(index,active,preset);}}>{name}</button>)}
    </div>
    <div className="motionTune">{slider("strength","Intenzitet",200)}{slider("speed","Brzina",150)}</div>
    <small aria-live="polite">Pregled: {group.effects[index]?.[0]} / Spremljeno: {group.effects[value[part] ?? -1]?.[0] ?? "Zadano"}</small>
    <div className="motionActions">
      <button type="button" onClick={() => { stop(); change({ ...value, [part]: index, tuning:{ ...value.tuning, [part]:tuning } }); }}>Primijeni efekt</button>
      <button type="button" onClick={() => {
        stop(); cancel.current?.(); tune(undefined);
        const next = { ...value, tuning:{ ...value.tuning } };
        delete next.tuning[part];
        delete next[part];
        change(next);
        setTrial(undefined);
      }}>Vrati zadano</button>
    </div>
    </div>}
  </details>;
}
