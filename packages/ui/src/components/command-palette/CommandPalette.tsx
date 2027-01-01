"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { Dialog } from "../Dialog";
import { RailArt } from "../side-shell/rail-art";
import styles from "./CommandPalette.module.css";
import {
  moveIndex, pushRecent, readRecent, saveRecent, sections, visibleCommands, type Command,
} from "./palette-logic";

const LAYOUTS = [
  ["Mreža", "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"],
  ["Popis", "M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12"],
  ["Kompaktno", "M3 5h18M3 10h18M3 15h18M3 20h18"],
] as const;

export type CommandPaletteProps = {
  open: boolean;
  commands: readonly Command[];
  contentClassName?: string | undefined;
  inputLabel?: string;
  placeholder?: string;
  /** The dialog's title and the name of its list; "Naredbe" by default. */
  title?: string;
  /** The line shown when nothing matches the query. */
  emptyText?: string;
  clearQueryLabel?: string;
  status?: string | undefined;
  rememberRecent?: boolean;
  browse?: boolean;
  onQueryChange?: (query: string) => void;
  /** Runs the chosen command; the palette closes first. */
  onRun: (id: string) => void;
  onClose: () => void;
};

/**
 * Command palette (Ctrl+K), on the shared Dialog: search field, listbox moved with
 * Up/Down/Enter, groups, disabled items shown. Recent commands are kept locally.
 */
export function CommandPalette({ browse = false, open, commands, contentClassName, inputLabel = "Pretraga naredbi", placeholder = "Upišite naredbu", title = "Naredbe", emptyText = "Nema takve naredbe.", rememberRecent = true, clearQueryLabel, status, onQueryChange, onRun, onClose }: CommandPaletteProps) {
  const [scope,setScope]=useState("");
  const [layout,setLayout]=useState("Mreža");
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const keyboardSelection = useRef(false);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setScope("");
    setQuery("");
    setSelectedId(null);
    setRecent(rememberRecent ? readRecent() : []);
  }, [open, rememberRecent]);

  const scopes = useMemo(() => browse ? [...new Set(commands.filter(c=>!c.searchOnly||query.trim()).map(c=>c.group))] : [],[browse,commands,query]);
  const selectedScope=scopes.includes(scope)?scope:"";
  const items = useMemo(() => {
    const source=selectedScope?commands.filter(c=>c.group===selectedScope):commands;
    if(browse&&!query.trim())return source.filter(c=>!c.searchOnly);
    return visibleCommands(source,query,recent);
  },[commands,selectedScope,browse,query,recent]);
  const groups = useMemo(() => sections(items, query, recent), [items, query, recent]);
  // Display order follows the groups, so keyboard order does too.
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  // Late results can insert a group before the option the user chose.
  const selected = flat.findIndex((c) => c.id === selectedId && !c.disabled);
  const active = selected >= 0 ? selected : flat.findIndex((c) => !c.disabled);

  useEffect(() => {
    keyboardSelection.current = false;
    if (list.current) list.current.scrollTop = 0;
  }, [query, open, selectedScope, layout]);

  useEffect(() => {
    if (keyboardSelection.current && active >= 0) {
      document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: "nearest" });
    }
  }, [active, listId]);

  useEffect(() => {
    if (!open || !list.current) return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    // Mobile keyboards often resize the visual viewport without changing dvh.
    const element = list.current.closest("dialog");
    if (!element || document.documentElement.hasAttribute("data-editor-look")) return;
    const resize = () => {
      // The keyboard may also pan the viewport. Leave pinch zoom to the browser.
      if (viewport.scale > 1 || !viewport.height) return;
      element.style.setProperty("--palette-height", `${viewport.height}px`);
      element.style.setProperty("--palette-top", `${viewport.offsetTop || 0}px`);
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
    };
  }, [open]);

  const changeQuery = (value: string) => {
    setSelectedId(null);
    setQuery(value);
    onQueryChange?.(value);
  };

  const run = (command: Command | undefined) => {
    if (!command || command.disabled) return;
    if (rememberRecent) saveRecent(pushRecent(recent, command.id));
    onClose();
    onRun(command.id);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      // Search inputs otherwise consume Escape to clear their text before the dialog handles it.
      event.preventDefault();
      onClose();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = moveIndex(flat, active, event.key === "ArrowDown" ? 1 : -1);
      keyboardSelection.current = true;
      setSelectedId(flat[next]?.id ?? null);
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(flat[active]);
    }
  };

  return (
    <Dialog open={open} title={title} onClose={onClose} initialFocus={field} headed={browse} closeLabel="Zatvori pretragu"
      headTools={browse ? <div className={styles.views} role="group" aria-label="Prikaz stranica">
        {LAYOUTS.map(([label, path]) => <button type="button" key={label} title={label} aria-label={label} aria-pressed={layout === label}
          onClick={() => { setLayout(label); field.current?.focus({ preventScroll: true }); }}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
        </button>)}
      </div> : undefined}
      actions={browse ? undefined : <span className={styles.foot}>↑ ↓ odabir, Enter potvrda, Esc zatvori</span>}>
      <div className={[styles.content, browse && styles.browse, contentClassName].filter(Boolean).join(" ")}>
        <div className={styles.search}>
          {browse && <RailArt name="search" className={styles.lens} />}
          <input onKeyDown={onKeyDown} ref={field} className={styles.field} type="search" role="combobox" aria-expanded="true"
            aria-controls={listId} aria-autocomplete="list" aria-label={inputLabel}
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            placeholder={placeholder} autoComplete="off" value={query}
            onChange={(e) => changeQuery(e.target.value)} />
          {!browse && <button type="button" className={styles.close} aria-label="Zatvori pretragu" onClick={onClose}>×</button>}
        </div>
        {browse&&scopes.length>1&&<div className={styles.scopes} role="group" aria-label="Područje pretrage">
          {["",...scopes].map(group=><button type="button" key={group} aria-pressed={selectedScope===group}
            onClick={()=>{setSelectedId(null);setScope(group);field.current?.focus({preventScroll:true});}}>{group||"Sve"}</button>)}
        </div>}
        {status && flat.length > 0 ? <p className={styles.empty} role="status">{status}</p> : null}
        {flat.length === 0 && clearQueryLabel ? (
          <div className={styles.recovery}>
            <p className={styles.empty} role="status">{emptyText}</p>
            {query.trim() && <button type="button" className={styles.reset} onClick={() => {
              changeQuery("");
              field.current?.focus();
            }}>{clearQueryLabel}</button>}
          </div>
        ) : null}
        <div ref={list} data-layout={browse?layout:undefined} id={listId} role="listbox" aria-label={title} className={styles.list}>
          {flat.length === 0 && !clearQueryLabel ? <p className={styles.empty}>{emptyText}</p> : null}
          {groups.map((g) => (
            <div key={g.title} role="group" aria-label={g.title} data-tiles={browse && layout === "Mreža" && g.items.every(c => !c.hint && !c.detail) ? "" : undefined}>
              <div className={styles.group} aria-hidden="true">{g.title}</div>
              {g.items.map((c) => {
                const i = flat.indexOf(c);
                return (
                  <div key={c.id} id={`${listId}-${i}`} role="option" className={styles.item}
                    aria-selected={i === active} aria-disabled={c.disabled || undefined}
                    onMouseMove={() => { if (!c.disabled) { keyboardSelection.current = false; setSelectedId(c.id); } }}
                    onClick={() => run(c)}>
                    {c.art && <RailArt name={c.art} className={styles.art} />}
                    {c.detail ? <span><span>{c.label}</span><small>{c.detail}</small></span> : <span>{c.label}</span>}
                    {c.hint ? <small className={styles.hint}>{c.dated && <RailArt name="calendar" className={styles.date} />}{c.hint}</small> : null}
                    {browse && (c.hint || c.detail) ? <svg className={styles.go} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg> : null}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}

/** Ctrl/Cmd+K toggles; a hook so the host decides where to listen. */
export function usePaletteShortcut(toggle: () => void): void {
  useEffect(() => {
    const on = (e: globalThis.KeyboardEvent) => {
      if (!e.defaultPrevented && !e.repeat && !e.isComposing && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggle();
      }
    };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, [toggle]);
}
