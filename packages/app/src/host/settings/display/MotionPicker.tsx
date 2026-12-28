"use client";
import { useEffect, useRef, useState } from "react";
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
  const [part, setPart] = useState<Part>("page");
  const [trial, setTrial] = useState<number>();
  const [blocked, warn] = useState(false);
  const sample = useRef<HTMLDivElement>(null);
  const group = groups[part];
  const index = trial ?? value[part] ?? 0;
  const preview = (i: number) => {
    setTrial(i);
    warn(reduced());
    if (sample.current) play(sample.current, part, i);
  };
  return <details className="motionCatalogue" onToggle={event => {
    if (event.currentTarget.open) event.currentTarget.scrollIntoView?.({ block: "start" });
  }}>
    <summary>Animacije <span>100 efekata</span></summary>
    <label>Dio sučelja
      <select value={part} onChange={e => { setPart(e.target.value as Part); setTrial(undefined); warn(false); }}>
        {parts.map(key => <option key={key} value={key}>{groups[key].title} ({groups[key].effects.length})</option>)}
      </select>
    </label>
    <div className="motionStage">
      <div ref={sample} data-example={part}>
        {part === "status" && "✓ "}{group.sample}
        {part === "loading" && <progress max={100} value={68} />}
      </div>
    </div>
    <button className="repeatMotion" type="button" onClick={() => preview(index)}>Ponovi pregled</button>
    {blocked && <p role="status">Animacije su ograničene u postavkama uređaja, kretanja ili stila Fokus.</p>}
    <div className="motionOptions" role="group" aria-label="Isprobaj efekt">
      {group.effects.map(([name], i) => <button key={name} type="button" aria-pressed={i === index}
        onClick={() => preview(i)}>{i === value[part] && "✓ "}{name}</button>)}
    </div>
    <small aria-live="polite">Aktivno za ovu skupinu: {group.effects[value[part] ?? -1]?.[0] ?? "Zadano"}</small>
    <div className="motionActions">
      <button type="button" onClick={() => change({ ...value, [part]: index })}>Primijeni efekt</button>
      <button type="button" onClick={() => {
        const next = { ...value };
        delete next[part];
        change(next);
        setTrial(undefined);
      }}>Vrati zadano</button>
    </div>
  </details>;
}
