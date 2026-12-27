"use client";
import { useEffect, useRef, useState } from "react";
import { targets, previewOnPage } from "./LiveMotion";
import { groups, parts, play, reduced, type Motion, type Part } from "./motion-catalogue";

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
    if (!Object.keys(value).length) return;
    const run = (el: Element | null, part: Part) => {
      const index = value[part];
      if (index === undefined || !el || el.closest(excluded) || !el.isConnected) return;
      if (!el.closest(page) && !el.closest(entries.dialog)) return;
      play(el, part, index);
    };
    const frame = changed && value.page !== undefined ? requestAnimationFrame(() => run(document.querySelector(page), "page")) : null;
    const interact = (e: Event) => {
      if (!(e.target instanceof Element)) return;
      if (e.type === "drop" || e.type === "dragend") {
        run(e.target.closest('[draggable=true],[role=listitem],li,[data-drop-target]'), "drop");
        return;
      }
      const el = e.target.closest('button,a[href],[role=button],[role=tab],summary');
      if (!el) return;
      if (e.type === "pointerover" && "pointerType" in e && e instanceof MouseEvent) {
        if (e.pointerType === "touch" || (e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) return;
        run(el, "hover");
      } else {
        run(el, value.tabs !== undefined && el.matches('[role=tab],[aria-pressed],[aria-selected]') ? "tabs" : "press");
      }
    };
    const events = ["pointerover", "click", "drop", "dragend"];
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
  const group = groups[part];
  const index = trial ?? value[part] ?? 0;
  useEffect(() => {
    if (!opened) return;
    const update = () => {
      const next = targets(part);
      list(old => old.length === next.length && old.every((item,i) => item.el === next[i]?.el && item.name === next[i]?.name) ? old : next);
    };
    update();
    const observer = new MutationObserver(update);
    const main = document.querySelector("[data-shell] > [data-page]");
    if (main) observer.observe(main, {childList:true,subtree:true,attributes:true,attributeFilter:["open","aria-busy","hidden"]});
    window.addEventListener("resize",update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize",update);
      cancel.current?.();
    };
  }, [opened, part]);
  const active = items[which] ?? items[0];
  const preview = (i: number, target = active) => {
    cancel.current?.();
    setTrial(i);
    warn(reduced());
    if (!reduced() && target?.el.isConnected) cancel.current = previewOnPage(target.el, part, i);
  };
  return <details className="motionCatalogue" onToggle={event => {
    open(event.currentTarget.open);
    const panel = event.currentTarget.closest(".appearancePanel");
    if (panel) panel.scrollTop = 0;
  }}>
    <summary>Animacije <span>{opened ? "Zatvori" : "100 efekata"}</span></summary>
    {opened && <div className="motionBody">
    <label>Dio sučelja
      <select value={part} onChange={e => {
        const next = e.target.value as Part;
        setPart(next); list(targets(next)); pick(0); setTrial(undefined); warn(false);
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
    <button className="repeatMotion" type="button" disabled={!active} onClick={() => preview(index)}>
      <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M4 2v12l10-6Z"/></svg>
      Ponovi na stranici
    </button>
    {blocked && <p role="status">Animacije su ograničene u postavkama uređaja, kretanja ili stila Fokus.</p>}
    <div className="motionOptions" role="group" aria-label="Isprobaj efekt">
      {group.effects.map(([name], i) => <button key={name} type="button" aria-pressed={i === index}
        onClick={() => preview(i)}>{i === value[part] && "✓ "}{name}</button>)}
    </div>
    <small aria-live="polite">Trenutno je odabrano „{group.effects[value[part] ?? -1]?.[0] ?? "Zadano"}”</small>
    <div className="motionActions">
      <button type="button" onClick={() => change({ ...value, [part]: index })}>Primijeni efekt</button>
      <button type="button" onClick={() => {
        const next = { ...value };
        delete next[part];
        change(next);
        setTrial(undefined);
      }}>Vrati zadano</button>
    </div>
    </div>}
  </details>;
}
