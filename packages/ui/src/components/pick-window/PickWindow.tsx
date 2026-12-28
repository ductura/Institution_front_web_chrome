"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";

import { Button } from "../Button";
import { Dialog } from "../Dialog";
import { markedParts } from "./marked";
import styles from "./PickWindow.module.css";

export type PickItem = {
  readonly id: string;
  readonly label: string;
  /** Decorative. */
  readonly icon?: ReactNode;
  /** A line under the name; on a greyed item it says what to do first. */
  readonly note?: string;
  readonly keys?: string;
  readonly disabled?: boolean;
};
export type PickSection = { readonly title: string; readonly items: readonly PickItem[] };
export type PickTab = { readonly id: string; readonly label: string };
/** What stands beside the list for the chosen item: what comes out, one sentence, the faculty's rule and the button. */
export type PickDetail = {
  readonly sheet?: ReactNode; readonly about?: string; readonly rule?: string; readonly action: string;
  /** A short entry the thing needs, drawn under its name; what is entered is the caller's. Enter in it takes the item. */
  readonly form?: ReactNode;
  /** Beside the name, what the entry says now ("3 retka, 3 stupca"). */
  readonly aside?: string;
  /** The entry is still empty or wrong: taking the item leads into it and runs nothing. */
  readonly wanting?: boolean;
};
export type PickLabels = {
  readonly search: string; readonly placeholder: string; readonly close: string; readonly back: string;
  readonly tabs: string; readonly empty: string;
};
export type PickWindowProps = {
  open: boolean;
  title: string;
  labels: PickLabels;
  query: string;
  onQuery: (query: string) => void;
  /** Shown while nothing is typed; a query searches everything. */
  tabs?: readonly PickTab[];
  tab?: string;
  onTab?: (id: string) => void;
  sections: readonly PickSection[];
  /** The item Enter runs while the person has chosen none. */
  first?: string;
  detail: (id: string) => PickDetail;
  /** A rejected form stays open so the user can correct or copy the entry. */
  beforeRun?: (id: string) => boolean;
  /** Runs the item; the window closes first. */
  onRun: (id: string) => void;
  onClose: () => void;
};

const NARROW = "(max-width: 760px)";
const media = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(NARROW) : null);
const follow = (changed: () => void) => {
  const list = media();
  list?.addEventListener?.("change", changed);
  return () => list?.removeEventListener?.("change", changed);
};
const useNarrow = () => useSyncExternalStore(follow, () => media()?.matches ?? false, () => false);

function Search() {
  return <svg className={styles.lens} viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>;
}
function Cap() {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21.4 10.9a1 1 0 0 0 0-1.8l-8.6-3.9a2 2 0 0 0-1.6 0L2.6 9.1a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.6 0zM22 10v6M6 12.5V16a6 3 0 0 0 12 0v-3.5" /></svg>;
}

/**
 * One window for picking a thing to do (SVI-ALATI, Daniel 25 Dec 2026): a search field, tabs by what the person wants,
 * the list, and beside it a small sheet with what comes out, a sentence, the faculty's rule and one button.
 * On a phone it is a sheet from the bottom and the choice opens a second step with a way back.
 *
 * A combobox over a listbox: the focus stays in the field, the arrows move the choice. A greyed item can be reached too,
 * so that everyone gets to know what to do first; Enter and a click do nothing on it.
 */
export function PickWindow(props: PickWindowProps) {
  // Mounted anew on every opening: no choice, step or typed word is left from the last time.
  return props.open ? <Opened {...props} /> : null;
}

function Opened({ title, labels, query, onQuery, tabs = [], tab, onTab, sections, first, detail, beforeRun, onRun, onClose }: PickWindowProps) {
  const narrow = useNarrow();
  const id = useId();
  const [chosen, setChosen] = useState<string | null>(null);
  const [step, setStep] = useState(false);
  const start = useRef<HTMLElement | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const shut = useRef<HTMLButtonElement>(null);
  const go = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(resting.current), []);

  const flat = sections.flatMap((section) => section.items);
  const typed = query.trim() !== "";
  // A phone marks nothing until something is typed: there is no list beside the sheet to point at.
  const wanted = chosen ?? (narrow && !typed ? null : first ?? null);
  const active = flat.findIndex((item) => item.id === wanted);
  const item = flat[active];
  const second = narrow && step && item !== undefined;
  const showTabs = tabs.length > 0 && !typed && !second;
  const about = item && (!narrow || second) ? detail(item.id) : null;

  const enterForm = () => form.current?.querySelector<HTMLElement>('textarea, input, button:not([tabindex="-1"])')?.focus();

  // On a phone the field would bring up the keyboard over half of the tools.
  useLayoutEffect(() => { start.current = narrow ? shut.current : field.current; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!second) return;
    if (about?.wanting && !item.disabled) enterForm();
    else (item.disabled ? back : go).current?.focus();
  }, [second]); // eslint-disable-line react-hooks/exhaustive-deps

  // The gold line glides to the open tab.
  useLayoutEffect(() => {
    const place = () => {
      const open = row.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!open || !line.current) return;
      line.current.style.left = `${open.offsetLeft}px`;
      line.current.style.width = `${open.offsetWidth}px`;
      open.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [tab, showTabs]);

  const choose = (at: number) => {
    clearTimeout(resting.current);
    const next = flat[at];
    if (!next) return;
    setChosen(next.id);
    document.getElementById(`${id}-${at}`)?.scrollIntoView?.({ block: "nearest" });
  };
  const run = (one: PickItem | undefined) => {
    if (!one || one.disabled) return;
    if (detail(one.id).wanting) {
      setChosen(one.id);
      // Its entry is in the page after this render.
      setTimeout(enterForm, 0);
      return;
    }
    if (beforeRun && !beforeRun(one.id)) return;
    onClose();
    onRun(one.id);
  };
  const pick = (one: PickItem) => {
    setChosen(one.id);
    if (narrow) setStep(true);
    else run(one);
  };
  const leave = () => {
    if (!second) { onClose(); return; }
    setStep(false);
    // The list is back after this render; the person stands where they were.
    setTimeout(() => shut.current?.focus(), 0);
  };
  // The sheet follows the pointer only where it rests: on the way to the gold button it crosses other items.
  // Nor does it leave an entry the person is writing in.
  const rest = (to: string) => { clearTimeout(resting.current); if (to !== item?.id && !form.current?.contains(document.activeElement)) resting.current = setTimeout(() => setChosen(to), 70); };
  const change = (next: string) => { clearTimeout(resting.current); setChosen(null); onQuery(next); if (list.current) list.current.scrollTop = 0; };
  const openTab = (next: string) => { clearTimeout(resting.current); setChosen(null); onTab?.(next); if (list.current) list.current.scrollTop = 0; };

  /**
   * A letter typed beside the field goes into it: on a phone with a keyboard the focus opens on "Close", where a space
   * would shut the window and the rest would be written over the text behind it. A first space still presses the button.
   */
  const toField = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key.length !== 1 || event.key === " " || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target !== field.current) field.current?.focus();
  };
  const onFieldKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      // A search field would clear its text first; Escape closes the window.
      event.preventDefault();
      onClose();
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && flat.length > 0) {
      event.preventDefault();
      const by = event.key === "ArrowDown" ? 1 : -1;
      choose(active < 0 ? (by === 1 ? 0 : flat.length - 1) : (active + by + flat.length) % flat.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = item ?? flat.find((one) => one.id === first);
      if (target) { if (narrow) pick(target); else run(target); }
    }
  };
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    toField(event);
    const at = tabs.findIndex((one) => one.id === tab);
    const next = event.key === "ArrowRight" ? (at + 1) % tabs.length : event.key === "ArrowLeft" ? (at - 1 + tabs.length) % tabs.length
      : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    openTab(tabs[next]!.id);
    row.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

  const described = (one: PickItem, at: number) => [
    one.note || one.keys ? `${id}-${at}-n` : "", at === active && about?.about ? `${id}-about` : "", at === active && about?.rule ? `${id}-rule` : "",
  ].filter(Boolean).join(" ") || undefined;

  return (
    <Dialog open bare title={title} onClose={leave} initialFocus={start}>
      <div className={styles.head} onKeyDown={toField}>
        {second ? <button ref={back} type="button" className={styles.back} onClick={leave}><span aria-hidden="true">‹</span> {labels.back}</button> : <>
          <Search />
          <input ref={field} className={styles.input} type="search" role="combobox" aria-label={labels.search} aria-expanded="true" aria-controls={`${id}-list`}
            aria-autocomplete="list" aria-activedescendant={item ? `${id}-${active}` : undefined} placeholder={labels.placeholder} autoComplete="off"
            value={query} onChange={(event) => change(event.target.value)} onKeyDown={onFieldKey} />
        </>}
        <button ref={shut} type="button" className={styles.close} onClick={onClose}>{narrow ? labels.close : <><span className="visually-hidden">{labels.close} </span><kbd>Esc</kbd></>}</button>
      </div>
      {showTabs ? (
        <div ref={row} className={styles.tabs} role="tablist" aria-label={labels.tabs} onKeyDown={onTabKey}>
          {tabs.map((one) => (
            <button key={one.id} type="button" role="tab" id={`${id}-tab-${one.id}`} aria-selected={one.id === tab} aria-controls={`${id}-panel`} tabIndex={one.id === tab ? 0 : -1}
              onClick={() => openTab(one.id)}>{one.label}</button>
          ))}
          <span ref={line} className={styles.line} aria-hidden="true" />
        </div>
      ) : null}
      <div className={styles.main} data-ruled={showTabs ? undefined : ""} data-narrow={narrow || undefined}>
        <div ref={list} id={`${id}-panel`} className={styles.list} hidden={second} tabIndex={0} onKeyDown={toField} role={showTabs ? "tabpanel" : undefined} aria-labelledby={showTabs ? `${id}-tab-${tab}` : undefined}>
          {/* A press leaves the focus in the field, so the arrows go on from the pressed item. */}
          <div id={`${id}-list`} role="listbox" aria-label={title} onMouseDown={(event) => event.preventDefault()}>
            {sections.map((section) => (
              <section key={section.title} role="group" aria-label={section.title}>
                <h3 aria-hidden="true">{section.title}</h3>
                {section.items.map((one) => {
                  const at = flat.indexOf(one);
                  return (
                    // Its name is the text of <b>; the line and the keys are its description, not read twice.
                    <div key={one.id} id={`${id}-${at}`} role="option" className={styles.item} aria-selected={at === active} aria-disabled={one.disabled || undefined}
                      aria-describedby={described(one, at)} onPointerMove={(event) => { if (!narrow && event.pointerType === "mouse" && (event.movementX || event.movementY)) rest(one.id); }} onPointerLeave={() => clearTimeout(resting.current)} onClick={() => pick(one)}>
                      {one.icon}
                      <span className={styles.name}>
                        <b>{typed ? markedParts(one.label, query).map((part, k) => (part.hit ? <mark key={k}>{part.text}</mark> : part.text)) : one.label}</b>
                        {one.note ? <small id={`${id}-${at}-n`} aria-hidden="true">{one.note}</small> : null}
                      </span>
                      {one.keys ? <kbd id={one.note ? undefined : `${id}-${at}-n`} aria-hidden="true">{one.keys}</kbd> : null}
                    </div>
                  );
                })}
              </section>
            ))}
          </div>
          {flat.length === 0 ? <p className={styles.empty} role="status">{labels.empty}</p> : null}
        </div>
        {item && about ? (
          <aside className={styles.side} aria-label={item.label}>
            <div key={item.id} className={styles.detail}>
              {about.sheet ? <div className={styles.sheet} aria-hidden="true">{about.sheet}</div> : null}
              {about.aside ? <div className={styles.headed}><h3>{item.label}</h3><span aria-live="polite">{about.aside}</span></div> : <h3>{item.label}</h3>}
              {about.form ? (
                <div ref={form} className={styles.form} onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  run(item);
                }}>{about.form}</div>
              ) : null}
              {about.about ? <p id={`${id}-about`}>{about.about}</p> : null}
              {about.rule ? <p id={`${id}-rule`} className={styles.rule}><Cap /><span>{about.rule}</span></p> : null}
            </div>
            <div className={styles.foot}>
              {item.disabled && item.note ? <p id={`${id}-why`}>{item.note}</p> : null}
              <Button ref={go} tone="primary" data-pick-run="" disabled={item.disabled} aria-describedby={item.disabled && item.note ? `${id}-why` : undefined} onClick={() => run(item)}>
                {about.action}{narrow || item.disabled ? null : <kbd aria-hidden="true">Enter</kbd>}
              </Button>
            </div>
          </aside>
        ) : null}
      </div>
    </Dialog>
  );
}
