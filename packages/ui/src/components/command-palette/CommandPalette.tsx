"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { Dialog } from "../Dialog";
import styles from "./CommandPalette.module.css";
import {
  moveIndex, pushRecent, readRecent, saveRecent, sections, visibleCommands, type Command,
} from "./palette-logic";

export type CommandPaletteProps = {
  open: boolean;
  commands: readonly Command[];
  inputLabel?: string;
  placeholder?: string;
  /** The dialog's title and the name of its list; "Naredbe" by default. */
  title?: string;
  /** The line shown when nothing matches the query. */
  emptyText?: string;
  status?: string | undefined;
  rememberRecent?: boolean;
  onQueryChange?: (query: string) => void;
  /** Runs the chosen command; the palette closes first. */
  onRun: (id: string) => void;
  onClose: () => void;
};

/**
 * Command palette (Ctrl+K), on the shared Dialog: search field, listbox moved with
 * Up/Down/Enter, groups, disabled items shown. Recent commands are kept locally.
 */
export function CommandPalette({ open, commands, inputLabel = "Pretraga naredbi", placeholder = "Upišite naredbu", title = "Naredbe", emptyText = "Nema takve naredbe.", rememberRecent = true, status, onQueryChange, onRun, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setRecent(rememberRecent ? readRecent() : []);
  }, [open, rememberRecent]);

  const items = useMemo(() => visibleCommands(commands, query, recent), [commands, query, recent]);
  const groups = useMemo(() => sections(items, query, recent), [items, query, recent]);
  // Display order follows the groups, so keyboard order does too.
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  useEffect(() => setActive(flat.findIndex((c) => !c.disabled)), [flat]);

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
      setActive(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView?.({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(flat[active]);
    }
  };

  return (
    <Dialog open={open} title={title} onClose={onClose} initialFocus={field}
      actions={<span className={styles.foot}>↑ ↓ odabir, Enter potvrda, Esc zatvori</span>}>
      <div onKeyDown={onKeyDown}>
        <input ref={field} className={styles.field} type="search" role="combobox" aria-expanded="true"
          aria-controls={listId} aria-autocomplete="list" aria-label={inputLabel}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          placeholder={placeholder} autoComplete="off" value={query}
          onChange={(e) => { setQuery(e.target.value); onQueryChange?.(e.target.value); }} />
        {status && flat.length > 0 ? <p className={styles.empty} role="status">{status}</p> : null}
        <div id={listId} role="listbox" aria-label={title} className={styles.list}>
          {flat.length === 0 ? <p className={styles.empty}>{emptyText}</p> : null}
          {groups.map((g) => (
            <div key={g.title} role="group" aria-label={g.title}>
              <div className={styles.group} aria-hidden="true">{g.title}</div>
              {g.items.map((c) => {
                const i = flat.indexOf(c);
                return (
                  <div key={c.id} id={`${listId}-${i}`} role="option" className={styles.item}
                    aria-selected={i === active} aria-disabled={c.disabled || undefined}
                    onMouseMove={() => { if (!c.disabled) setActive(i); }}
                    onClick={() => run(c)}>
                    <span>{c.label}</span>{c.hint ? <small>{c.hint}</small> : null}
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
