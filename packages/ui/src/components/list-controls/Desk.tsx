"use client";

import { useId, useRef, useState, type ReactNode, type RefObject } from "react";
import styles from "./Desk.module.css";

/** Opt in at the list root. No global tokens or shell changes. */
export const deskMetrics = styles.metrics!;

export function DeskSearch({ value, onChange, label, clearLabel, icon, clearIcon, className, recent, inputRef }: {
  value: string; onChange: (value: string) => void; label: string;
  recent?: { terms: readonly string[]; commit: (text: string) => void } | undefined;
  inputRef?: RefObject<HTMLInputElement | null> | undefined;
  clearLabel: string; icon: ReactNode; clearIcon: ReactNode; className?: string;
}) {
  const id = useId();
  const own = useRef<HTMLInputElement>(null);
  const field = inputRef ?? own;
  const searching = value.trim() !== "";
  return <search className={className}>
    {icon}
    <input ref={field} type="search" value={value} placeholder={label} aria-label={label} autoComplete="off" enterKeyHint="search"
      list={recent ? id : undefined} onBlur={recent ? event => recent.commit(event.target.value) : undefined}
      onChange={event => onChange(event.target.value)}
      onKeyDown={event => {
        if (event.key !== "Escape" || !searching || event.nativeEvent.isComposing) return;
        event.preventDefault();
        onChange("");
      }} />
    {recent && <datalist id={id}>{recent.terms.map(text => <option value={text} key={text} />)}</datalist>}
    {searching && <button type="button" aria-label={clearLabel} onClick={() => { onChange(""); field.current?.focus(); }}>{clearIcon}</button>}
  </search>;
}

export function DeskCategories<T extends string>({ label, items, selected, onSelect, className, after }: {
  label: string; items: readonly {id:T; label:string; count:number}[]; selected:T;
  onSelect:(id:T)=>void; className?:string;
  /** An action on the same line that is not a category. */
  after?:ReactNode;
}) {
  const buttons = items.map(item => <button key={item.id} type="button" aria-pressed={item.id === selected}
      onClick={() => onSelect(item.id)}>{item.label}<span>{item.count}</span></button>);
  if (!after) return <div className={className} role="group" aria-label={label}>{buttons}</div>;
  return <div className={className}>
    <div className={styles.categories} role="group" aria-label={label}>{buttons}</div>
    {after}
  </div>;
}

export function DeskChoices({ labels, selected, fallback, preview, change, className }: {
  labels:readonly string[]; selected:string; fallback?:string; className?:string;
  preview?:(option:string|null)=>void; change:(option:string)=>void;
}) {
  return <div className={className}>{(fallback ? ["", ...labels] : labels).map(label =>
    <button key={label} type="button" aria-pressed={selected === label}
      onPointerMove={event => {
        // A shorter result list can move the menu under a stationary pointer.
        if (event.pointerType === "mouse" && (event.movementX || event.movementY)) preview?.(label);
      }}
      onPointerLeave={() => preview?.(null)}
      onClick={() => { preview?.(null); change(label); }}>{label || fallback}</button>)}</div>;
}

type Menu = "Filtri" | "Poredaj" | "Prikaz";
export function DeskToolbar({ active, clear, classes, children, panel, omitFilters }: {
  active:Record<Menu,boolean>; clear:()=>void;
  classes: {controls?:string; bar?:string; options?:string};
  panel?:boolean;
  omitFilters?:boolean;
  children:(menu:Menu,close:()=>void,switchMenu:(next:Menu)=>void)=>ReactNode;
}) {
  const [menu, setMenu] = useState<Menu | "">("");
  const opener = useRef<HTMLButtonElement | null>(null);
  const close = () => { setMenu(""); clear(); opener.current?.focus({ preventScroll: true }); };
  return <div className={classes.controls}
    onBlur={e => { if (!panel && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) { clear(); setMenu(""); } }}
    onKeyDown={e => { if (e.key === "Escape" && menu) { e.preventDefault(); close(); } }}>
    <div className={classes.bar}>
      {(["Filtri", "Poredaj", "Prikaz"] as const).filter(label => !omitFilters || label !== "Filtri").map(label =>
        <button key={label} type="button" aria-label={label === "Poredaj" ? "Način poretka, Poredaj" : label}
          data-active={active[label] || undefined}
          aria-expanded={menu === label} onClick={e => {
            if (panel && menu) clear();
            opener.current = e.currentTarget;
            setMenu(menu === label ? "" : label);
          }}><svg aria-hidden="true" viewBox="0 0 24 24">
            <path d={label === "Filtri" ? "M3 5h18M6 12h12M9 19h6" : label === "Poredaj" ? "M7 4v16m-4-4 4 4 4-4M17 20V4m-4 4 4-4 4 4" : "M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v5H3zM14 15h7v5h-7z"} />
          </svg>{label}</button>)}
    </div>
    {menu && (panel ? children(menu, close, next => { clear(); setMenu(next); }) : <div key={menu} className={[classes.options, styles.reveal].filter(Boolean).join(" ")}>
      {children(menu,close,setMenu)}
    </div>)}
  </div>;
}
