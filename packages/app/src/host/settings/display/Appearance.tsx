"use client";
import {useGuideHints} from "./GuideHints";
import { useEffect, useState, useContext, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { RailArt, applyDisplay, browserStorage, readDisplay, saveDisplay, onDisplayChange } from "@ductura/ui";
import { useLocale } from "../../../i18n";
import { Row } from "../pane/Pane";
import pane from "../pane/settings.module.css";
import { IconStudio } from "./IconStudio";
import { DeskProvider,useDesk } from "./DeskSettings";
import { BackgroundSlot } from "./StudentBackground";
import { useLockedTheme, type LockedTheme } from "./theme-lock";
import {Appearance,SetAppearance,choices,defaults,faces,looks,parseAppearance,type Preferences} from "./LookState";
export {parseAppearance} from "./LookState";
const symbols = [
  "M4 5h16M4 12h3m4 0h9M4 19h3m4 0h9",
  "M4 8h16M4 16h10",
  "M4 5h16M4 10h16M4 15h16M4 20h16",
  "M4 4h12v12H4zM9 16v4h11V9h-4",
  "M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M9 12h6",
];
function Icon({ d }: { d: string }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}
const key = "ductura.appearance.v1";
const themeKey = "ductura.theme";
function keptTheme(): string | null {
  try {
    return localStorage.getItem(themeKey);
  } catch {
    return null; // Storage blocked, or the page is drawn on the server.
  }
}
export function ProfileAppearance() {
  const prefs = useAppearance();
  const set = useContext(SetAppearance);
  if (!set) return null;
  return (
    <>
      <Row name="Stil prikaza">
        <div className={pane.modes} role="group" aria-label="Stil prikaza">
          {looks.map((name, i) => <button type="button" key={name} onClick={() => set({ ...prefs, look: name })}
            aria-pressed={prefs.look === name}><Icon d={symbols[i]!} />{name}</button>)}
        </div>
      </Row>
      <Row name="Font">
        <select aria-label="Font" value={prefs.face} onChange={event => set({ ...prefs, face: event.target.value })}>
          {faces.map(face => <option key={face}>{face}</option>)}
        </select>
      </Row>
    </>
  );
}
export function useAppearance() {
  return useContext(Appearance);
}
const OPEN = "ductura:appearance";
const CLOSE = "ductura:appearance-close";
/** "Sve postavke" open next to the look; it is no obstacle for the keys and tools of the look. */
const PAIR = "dialog[data-pair][open]";
const views = [
  ["grid", "Mreža", "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"],
  ["list", "Popis", "M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12"],
  ["compact", "Kompaktno", "M3 5h18M3 10h18M3 15h18M3 20h18"],
] as const;
export function AppearanceButton({ className, art }: { className?: string; art?: ReactNode }) {
  return (
    <button
      type="button"
      className={className ?? "appearanceButton"}
      onClick={() => window.dispatchEvent(new Event(OPEN))}
    >
      {art ?? (
        <Icon d="M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0" />
      )}
      <span>Postavke izgleda</span>
    </button>
  );
}
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [prefs, set] = useState(defaults),
    [ready, start] = useState(false),
    [open, toggle] = useState(false),
    [beside, place] = useState<Element | null>(null);
  // The institution's lock decides what is shown; the person's own choice stays kept for when the lock is gone.
  const locked = useLockedTheme();
  const theme = locked ?? prefs.theme;
  // The theme this provider knows of: another one kept meanwhile is a choice made while the page was loading.
  const [first] = useState(keptTheme);
  const known = useRef(first);
  const close = () => toggle(false);
  useEffect(() => {
    function read() {
      try {
        set(parseAppearance(localStorage.getItem(key), keptTheme()));
      } catch {
        /* storage blocked */
      }
    }
    read();
    start(true);
    const show = (event: Event) => {
      place(document.querySelector(PAIR));
      toggle(true);
      // Asked for the whole look while one part is open: back to the list.
      if (event instanceof CustomEvent && event.detail === "")
        document.querySelector<HTMLButtonElement>(`${PAIR} .settingsPart[data-current] > .sectionLink`)?.click();
    };
    const hide = () => toggle(false);
    const sync = (e: StorageEvent) => {
      if (e.key === key) read();
    };
    window.addEventListener(OPEN, show);
    window.addEventListener(CLOSE, hide);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(OPEN, show);
      window.removeEventListener(CLOSE, hide);
      window.removeEventListener("storage", sync);
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    const system = window.matchMedia?.("(prefers-color-scheme: dark)");
    const wanted = () => (theme === "system" ? (system?.matches ? "dark" : "light") : theme);
    const apply = () => {
      root.dataset.theme = wanted();
    };
    const early = keptTheme();
    if (locked === null && early !== known.current && early === root.dataset.theme && early !== wanted()) {
      // The shell's switch was used before the settings were on the page: that choice is the newer one.
      known.current = early;
      if (early === "dark" || early === "light") {
        set((old) => ({ ...old, theme: early }));
        return;
      }
    }
    root.dataset.glide = prefs.glide;
    root.dataset.look = prefs.look;
    root.dataset.profileFace = prefs.face;
    root.dataset.face = root.dataset.pageFace || prefs.face;
    root.dataset.surface = prefs.surface;
    root.dataset.animation = prefs.motion;
    root.dataset.textSize = String(Math.round(prefs.size * 100));
    apply();
    known.current = root.dataset.theme!;
    try {
      localStorage.setItem(key, JSON.stringify(prefs));
      localStorage.setItem(themeKey, root.dataset.theme!);
    } catch {
      /* live preview still works */
    }
    system?.addEventListener?.("change", apply);
    const observer = new MutationObserver(() => {
      const picked = root.dataset.theme;
      if (locked !== null) {
        // The shell's switch does not know the lock: put the locked theme back, also for the next page load.
        if (picked === wanted()) return;
        apply();
        try {
          localStorage.setItem(themeKey, wanted());
        } catch {
          /* storage blocked */
        }
        return;
      }
      // Only a saved choice from the shell switch should replace the preference.
      try {
        if (localStorage.getItem(themeKey) !== picked) return;
      } catch {
        // With storage disabled the switch still works for this page.
      }
      if ((picked === "dark" || picked === "light") && picked !== wanted()) set((old) => ({ ...old, theme: picked }));
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      system?.removeEventListener?.("change", apply);
      observer.disconnect();
    };
  }, [prefs, ready, locked, theme]);
  // STU-POSTAVKE-PRIKAZA-2: the root layout holds this provider, so the display settings reach every page, also the
  // ones without the side shell (the editor, the submission steps, the error screens).
  useEffect(() => {
    applyDisplay(document.documentElement, readDisplay(browserStorage));
    return onDisplayChange((display) => applyDisplay(document.documentElement, display));
  }, []);
  useEffect(
    () =>
      onDisplayChange((display) =>
        set((old) => ({
          ...old,
          size: display.textSize === "100" ? old.size : 1,
          // Both "less" and "off" map to the profile's reduced motion.
          // An unrelated contrast or spacing edit must preserve the stronger choice.
          motion: display.motion === "system" ? "normal" : old.motion === "off" ? "off" : "less",
        })),
      ),
    [],
  );
  function applyProfile(next:Preferences){
    if(next.motion!==prefs.motion || next.size!==prefs.size){
      const current=readDisplay(browserStorage);
      saveDisplay({...current,
        textSize:next.size===prefs.size?current.textSize:"100",
        motion:next.motion===prefs.motion?current.motion:next.motion==="normal"?"system":"reduce"
      },browserStorage);
    }
    set(next);
  }
  const panel = open ? <Panel beside={beside !== null} slot={slot} setSlot={setSlot} prefs={prefs} set={set} close={close} locked={locked} /> : null;
  return (
    <DeskProvider><IconStudio/><Appearance.Provider value={prefs}>
      <SetAppearance.Provider value={applyProfile}><BackgroundSlot.Provider value={slot}>{children}</BackgroundSlot.Provider></SetAppearance.Provider>
      {panel && beside ? createPortal(panel, beside) : panel}
    </Appearance.Provider></DeskProvider>
  );
}
type PanelProps = { beside: boolean; slot: HTMLElement | null; setSlot: (node: HTMLDivElement | null) => void; prefs: Preferences; set: (p: Preferences) => void; close: () => void; locked: LockedTheme | null };
function Panel({ beside, slot, setSlot, prefs, set, close, locked }: PanelProps) {
  const panel = useRef<HTMLElement>(null);
  const [custom, setCustom] = useState(false);
  useEffect(() => {
    if (!slot) return;
    const sync = () => setCustom(slot.childElementCount > 0 && !slot.querySelector('[data-standalone-tools]'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(slot, { childList: true });
    return () => observer.disconnect();
  }, [slot]);
  const lockNote = useId();
  const lockText = useLocale().app.profile.display.theme.locked;
  useEffect(() => {
    const previous = document.activeElement;
    const fromQuick = previous?.closest(".quickAppearance");
    const root = document.documentElement;
    root.dataset.appearanceOpen = "true";
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || document.querySelector("dialog[open]:not([data-pair])")) return;
      // The shell also handles Escape on window. Leave its drawer open.
      event.preventDefault();
      if (event.repeat) return;
      const current = panel.current;
      if (current && !current.querySelector(".settingsLayout[data-all]")) {
        const motion = current.querySelector<HTMLDetailsElement>(".motionCatalogue[open]");
        if (motion) {
          motion.open = false;
          motion.querySelector("summary")?.focus({ preventScroll: true });
          return;
        }
        const category = current.querySelector<HTMLButtonElement>(".settingsPart[data-current] > .sectionLink");
        if (category) {
          category.click();
          return;
        }
      }
      close();
    };
    document.addEventListener("keydown", escape);
    panel.current?.querySelector<HTMLButtonElement>("header .close")?.focus({ preventScroll: true });
    return () => {
      delete root.dataset.appearanceOpen;
      document.removeEventListener("keydown", escape);
      if (fromQuick) {
        requestAnimationFrame(() => {
          if (root.dataset.appearanceOpen || document.activeElement !== document.body) return;
          const trigger = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-quick-launch], .quickAppearance .lookToggle"))
            .find(item => item.getClientRects().length > 0);
          trigger?.focus({ preventScroll: true });
        });
        return;
      }
      if (!(previous instanceof HTMLElement) || !previous.isConnected) return;
      // A pointer press inside the panel closes the account menu behind it.
      const menu = previous.closest("[inert]");
      const target = menu
        ? Array.from(document.querySelectorAll<HTMLButtonElement>("button[aria-controls]"))
            .find(button => button.getAttribute("aria-controls") === menu.id)
        : previous;
      target?.focus({ preventScroll: true });
    };
  }, []);
  const restore = useRef<(()=>void)|undefined>(undefined);
  useEffect(()=>()=>{restore.current?.();},[]);
  const trial=(field:"look"|"glide",next:string)=>{
    if(beside)return; // The page lies behind the window; only a real choice changes it.
    restore.current?.();
    const root=document.documentElement;
    const before=root.dataset[field];
    root.dataset[field]=next;
    restore.current=()=>{
      if(root.dataset[field]===next){
        if(before===undefined)delete root.dataset[field];else root.dataset[field]=before;
      }
      restore.current=undefined;
    };
  };
  function change(patch: Partial<Preferences>) {
    restore.current=undefined;
    const current = readDisplay(browserStorage);
    if (patch.size !== undefined || patch.motion !== undefined)
      saveDisplay(
        {
          ...current,
          ...(patch.size !== undefined ? { textSize: "100" as const } : {}),
          ...(patch.motion !== undefined
            ? { motion: patch.motion === "normal" ? ("system" as const) : ("reduce" as const) }
            : {}),
        },
        browserStorage,
      );
    set({ ...prefs, ...patch });
  }
  const {owner}=useDesk();
  const hints=useGuideHints(owner);
  const viewKey = owner + ".settingsView";
  const [view, setView] = useState(() => {
    try { return views.find(([id]) => id === localStorage.getItem(viewKey))?.[0] ?? "list"; }
    catch { return "list"; }
  });
  const center = document.querySelector<HTMLElement>("[data-shell][data-settings-center]")?.dataset.settingsCenter;
  const askKey=owner+".skipReset";
  const [skip,omit]=useState(false);
  const [unchanged,inform]=useState(false);
  useEffect(()=>{if(!unchanged)return;const id=window.setTimeout(()=>inform(false),2200);return ()=>window.clearTimeout(id);},[unchanged]);
  useEffect(()=>{
    try{omit(localStorage.getItem(askKey)==="1");}catch{omit(false);}
  },[askKey]);
  function skipQuestion(next:boolean){
    omit(next);
    try{if(next)localStorage.setItem(askKey,"1");else localStorage.removeItem(askKey);}catch{/* current panel only */}
  }
  const reset = () => {
    restore.current?.();
    if(slot && !slot.dispatchEvent(new CustomEvent("request-reset",{cancelable:true,detail:{skip,disable:()=>skipQuestion(true),unchanged:()=>inform(true)}})))return;
    slot?.dispatchEvent(new Event("reset"));
    change(locked === null ? defaults : { ...defaults, theme: prefs.theme });
  };
  const select = (title: string, name: "face" | "motion" | "surface", pairs: string[][]) => (
    <label>
      {title}
      <select value={prefs[name]} onChange={(e) => change({ [name]: e.target.value })}>
        {pairs.map(([x, y]) => (
          <option key={x} value={x}>
            {y}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <aside className="appearancePanel" aria-label="Postavke izgleda" data-view={view} data-from-settings={center === "active" || undefined} ref={panel}>
      <header>
        {beside && <button className="besideBack" type="button" aria-label="Natrag u postavke" title="Natrag u postavke" onClick={close}><Icon d="M15 5l-7 7 7 7" /></button>}
        <div>
          <small>Postavke</small>
          <h2>Izgled</h2>
        </div>
        {center && !beside && <button className="appearanceCenter" type="button" onClick={() => {
          if (!window.dispatchEvent(new Event("ductura:settings-center", { cancelable: true }))) close();
        }}><RailArt name="settings" />{center === "active" ? "Natrag u postavke" : "Sve postavke"}</button>}
        <button className="close" aria-label={beside ? "Zatvori izgled" : "Zatvori postavke"} onClick={close}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg><span>Zatvori</span>
        </button>
      </header>
      <div className="inner">
        <div className="appearanceViews" role="group" aria-label="Prikaz kategorija izgleda">
          {views.map(([key, title, path]) => <button key={key} type="button" title={title} aria-label={title} aria-pressed={key === view}
            onClick={() => {
              setView(key);
              try { localStorage.setItem(viewKey, key); } catch { /* For this visit. */ }
            }}><Icon d={path} /></button>)}
        </div>
        <div className="modes" role="group" aria-label="Stil">
          {looks.map((name, i) => (
            <button key={name} onPointerEnter={e=>{if(e.pointerType==="mouse")trial("look",name);}} onPointerLeave={()=>restore.current?.()} onClick={() => change({ look: name })} aria-pressed={prefs.look === name}>
              <Icon d={symbols[i]!} />
              {name}
            </button>
          ))}
        </div>
        <div className="themes" role="group" aria-label="Tema" aria-describedby={locked === null ? undefined : lockNote}>
          {(
            [
              ["light", "Svijetla"],
              ["dark", "Tamna"],
              ["system", "Sistemska"],
            ] as const
          ).map(([key, title]) => (
            <button key={key} disabled={locked !== null} aria-pressed={(locked ?? prefs.theme) === key} onClick={() => change({ theme: key })}>
              {title}
            </button>
          ))}
        </div>
        {locked === null ? null : <p id={lockNote}>{lockText}</p>}
        <div ref={setSlot} className="studentBackgroundSlot" />
        {!custom && <>
        {select(
          "Font",
          "face",
          faces.map((f) => [f, f]),
        )}
        <div className="size">
          Veličina teksta
          <div>
            <button
              disabled={prefs.size <= 0.9}
              aria-label="Smanji tekst"
              onClick={() => change({ size: +(prefs.size - 0.1).toFixed(1) })}
            >
              −
            </button>
            <output>{Math.round(prefs.size * 100)}%</output>
            <button
              aria-label="Povećaj tekst"
              disabled={prefs.size >= 1.3}
              onClick={() => change({ size: +(prefs.size + 0.1).toFixed(1) })}
            >
              +
            </button>
          </div>
        </div>
        </>}
        <details className="extraAppearance" open={!custom || undefined}>
        <summary>Dodatne postavke</summary>
        <div className="themeStyles"><strong>Klizač teme</strong>
          {["Glatko","Opruga","Brzo","Polako","Odmah"].map((label,i)=>{
            const mode=choices.glide[i]!;
            return <button type="button" key={mode} aria-pressed={prefs.glide===mode}
              onPointerEnter={e=>{if(e.pointerType==="mouse")trial("glide",mode);}} onPointerLeave={()=>restore.current?.()}
              onClick={()=>change({glide:mode})}>{label}<i aria-hidden="true"/></button>;
          })}
        </div>
        {select("Animacije", "motion", [
          ["normal", "Standardne"],
          ["less", "Smanjene"],
          ["off", "Isključene"],
        ])}
        {select("Prozirnost", "surface", [
          ["normal", "Standardna"],
          ["less", "Smanjena"],
          ["off", "Isključena"],
        ])}
        {slot&&<label className="hintSwitch">Prikaži „Kako se koristi?”<input role="switch" type="checkbox" checked={hints.shown} onChange={e=>hints.change(e.target.checked)}/></label>}
        {custom && <label className="askReset"><input type="checkbox" checked={!skip} onChange={e=>skipQuestion(!e.target.checked)}/>Pitaj prije vraćanja izgleda</label>}
        </details>
        <p>Postavke vrijede za sve uloge. Osobni izgledi čuvaju se u ovom pregledniku do odjave.</p>
        {unchanged && <small role="status">Već koristiš zadani izgled.</small>}
        <button className="reset" onClick={() => reset()}>
          Vrati zadani izgled
        </button>
      </div>
    </aside>
  );
}
