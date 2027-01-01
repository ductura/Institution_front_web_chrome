"use client";
import {AppearanceLock} from "./AppearanceLock";
import {FloatingDesk} from "./FloatingDesk";
import {SmartActions} from "./SmartActions";
import {PersonalMedia} from "./PersonalMedia";

import { createContext, useContext, useEffect, useState, useSyncExternalStore,useRef,useImperativeHandle,type Ref } from "react";
import { createPortal } from "react-dom";

import { parseShape, ShapeSettings, usePageShape, type PageShape } from "./PageShape";
import {useUniversalLayout} from "./UniversalLayout";
import {useEditorLayout} from "./EditorLayout";
import {useElementStudio} from "./ElementStudio";
import {useCardFields} from "./CardFields";
import {useFocusSession} from "./FocusSession";
import {useScreenLooks} from "./ScreenLooks";
import {useLookSync} from "./LookSync";
import {useSectionShortcuts} from "./SectionShortcuts";
import {useSmartTheme} from "./SmartTheme";
import {useChangeTools,useVisualChanges} from "./ChangeTools";
import {LookHistory,useLookHistory} from "./LookHistory";
import {Workspaces,spaceTemplates} from "./Workspaces";
import {AccountDisplay} from "./AccountDisplay";
import {ReadingSettings,parseReading,useReading,type Reading} from "./ReadingSettings";
import {PreviewRange} from "./PreviewRange";
import { warmFonts,originalType, PageTypePicker, parseType, usePageType, type PageType } from "./PageType";
import { defaultPalette, PagePalette, parsePalette, selected as paletteSample, usePalette, type Palette } from "./PagePalette";
import { usePageZoom, zoomLevel } from "./PageZoom";
import { MotionPicker, useMotion } from "./MotionPicker";
import { parseMotion, type Motion } from "./motion-catalogue";
import {glyphs} from "./catalogue-icons";
import { NoticeSettings, readGlass, useWindowGlass, WindowGlass, type Glass } from "./WindowGlass";
import { LiveSelect } from "./LiveSelect";
import {Appearance,SetAppearance,defaults,parseAppearance,type Preferences} from "./LookState";
import { lazyPart } from "../../lazy-part";
import {ResetLook,type Keep,type Request} from "./ResetLook";
const QuickAppearance = lazyPart(() => import("./QuickAppearance").then((m) => m.QuickAppearance));
const IconSelection = lazyPart(() => import("./IconSelection").then((m) => m.IconSelection));
const SavedLooks = lazyPart(() => import("./SavedLooks").then((m) => m.SavedLooks));
const AppearanceSections = lazyPart(() => import("./AppearanceSections").then((m) => m.AppearanceSections));
import { LayoutSettings, useDeskOwner, useDesk, deskSettings } from "./DeskSettings";
import { publishLook } from "./LookHub";

// The panel lives outside the signed-in subtree. Only a regular signed-in page fills this slot.
export const BackgroundSlot = createContext<HTMLElement | null>(null);
type Tune = { depth: number; texture: number };
type Choice = { mirror?: boolean; id: string; color: string; settings: Record<string, Tune> };
const presets = [
  ["black", "Crna", "linear-gradient(125deg,#393a40,transparent 86%)", 0, 0],
  ["graphite", "Grafit", "linear-gradient(125deg,#222326,#111214 49%,#090a0b)", 50, 36],
  ["night", "Ponoć", "radial-gradient(ellipse at 90% 0%,#1e2b40,#05070a 82%)", 50, 0],
  ["amber", "Jantar", "radial-gradient(ellipse at 12% 0%,#302419,#0e0c0a 78%)", 50, 0],
  ["pine", "Bor", "radial-gradient(ellipse at 70% 8%,#132e2a,#060d0c 76%)", 50, 0],
  ["silk", "Svila", "linear-gradient(116deg,#0a090e 6%,#211d28 29%,#100e15 47%,#191821 64%,#09090d 91%)", 50, 0],
  ["coal", "Crni grafit", "radial-gradient(ellipse at 15% 0%,#101112,#050506 56%,#000000 98%)", 50, 17],
  ["onyx", "Crna svila", "linear-gradient(118deg,#010102 3%,#0f0d12 26%,#040305 43%,#0a090c 59%,#000000 83%)", 50, 11],
  ["obsidian", "Obsidijan", "radial-gradient(ellipse at 97% 12%,#0b1117,#000000 74%)", 50, 17],
  ["satin", "Crni saten", "linear-gradient(138deg,#100e0b,#010101 38%,#0a0908 59%,#000000 82%)", 50, 11],
  ["custom", "Vlastita boja", "linear-gradient(125deg,#303030,transparent 86%)", 0, 0],
] as const;
const initial: Choice = { id: "black", color: "#141310", settings: {} };
const percent = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 100;

export function parseBackground(raw: string | null): Choice {
  try {
    const value = JSON.parse(raw ?? "null");
    if (!presets.some(([id]) => id === value?.id)) return initial;
    const settings: Record<string, Tune> = {};
    for (const [id] of presets) {
      const tune = value.settings?.[id];
      if (percent(tune?.depth) && percent(tune?.texture)) settings[id] = { depth: tune.depth, texture: tune.texture };
    }
    const color = typeof value.color === "string" && /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : initial.color;
    return { id: value.id, color, settings, ...(value.mirror===true?{mirror:true}:{}) };
  } catch {
    return initial;
  }
}

// Keep custom colours dark enough for the page's secondary ink, preserving their hue.
export function darkColor(hex: string): string {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const scale = 40 / Math.max(40, ...rgb);
  return "#" + rgb.map(c => Math.round(c * scale).toString(16).padStart(2, "0")).join("");
}

const paleNames = ["Bijela", "Srebro", "Jutro", "Pijesak", "Kadulja", "Svila", "Biser", "Lila", "Led", "Saten", "Vlastita boja"];
const white: Choice = { ...initial, color: "#f4f1ed" };

function paleColor(hex: string) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const scale = 35 / Math.max(35, ...rgb.map(c => 255 - c));
  return "#" + rgb.map(c => Math.round(255 - (255 - c) * scale).toString(16)).join("");
}

// Lift the palette towards white while retaining the warm/cool direction of its highlights.
function paleStop(hex: string) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const peak = Math.max(...rgb);
  return "#" + rgb.map(c => Math.round(255 - Math.min(42, peak * 0.6 + peak - c)).toString(16)).join("");
}

function observeTheme(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

type Snapshot = {profile:Preferences;desk:ReturnType<typeof deskSettings>;zoom:number};
type Variant = Glass & {reading?:Reading;shape?:PageShape; snapshot?:Snapshot; motion: Motion; palette: Palette; name: string; background: Choice; type: PageType };
type Collection = { items: Variant[]; selected: number };
export function comparisonLabel(before:string,now:string,light:boolean){
  function view(raw:string){
    const {pair,snapshot}=JSON.parse(raw) as {pair:Collection;snapshot:Snapshot};
    return {...pair.items[pair.selected]!,...snapshot};
  }
  const a=view(before),b=view(now);
  if(a.profile.look!==b.profile.look)return a.profile.look+" → "+b.profile.look;
  if(a.zoom!==b.zoom)return a.zoom+" % → "+b.zoom+" %";
  function background(row:typeof a){
    const i=presets.findIndex(([id])=>id===row.background.id);
    return light?paleNames[i]:presets[i]?.[1];
  }
  if(a.background.id!==b.background.id)return background(a)+" → "+background(b);
  const id=a.background.id;
  const diff=(x:unknown,y:unknown)=>JSON.stringify(x)!==JSON.stringify(y);
  if((id==="custom"&&a.background.color!==b.background.color)||diff(a.background.settings[id],b.background.settings[id])||!!a.background.mirror!==!!b.background.mirror)return "Pozadina";
  if(a.type.face!==b.type.face)return (a.type.face||"Zadano")+" → "+(b.type.face||"Zadano");
  if(a.type.size!==b.type.size)return a.type.size+" % → "+b.type.size+" %";
  if(diff(a.type,b.type))return "Tipografija";
  if(diff(a.palette,b.palette))return "Boje i akcenti";
  if(diff(a.shape,b.shape))return "Razmaci i oblik";
  if(diff(a.reading,b.reading))return "Pristupačnost";
  if(diff(a.desk,b.desk))return "Raspored i ikone";
  return "";
}
function fresh(light: boolean): Collection {
  return { items: [{ motion: {}, palette: defaultPalette, name: "A", background: light ? white : initial, type: originalType }], selected: 0 };
}
function read(key: string, light: boolean, snapshot?: string | null): Collection {
  const fallback = fresh(light);
  try {
    const raw = snapshot === undefined ? localStorage.getItem(key) : snapshot;
    if (!raw) return fallback;
    const saved = JSON.parse(raw);
    // Migrate both the original background and the A/B comparison without writing on load.
    if (saved?.id) return { items: [{ motion: {}, palette: defaultPalette, name: "A", background: parseBackground(raw), type: originalType }], selected: 0 };
    const source: unknown[] = Array.isArray(saved?.items) ? saved.items : [saved?.a, saved?.b];
    const items: Variant[] = [];
    for (const entry of source.slice(0, 10)) {
      const row = entry as Partial<Variant> | null;
      if (!row?.background) continue;
      const name = typeof row.name === "string" ? row.name.trim().slice(0, 28) : "";
      const snapshot=row.snapshot ? {profile:parseAppearance(JSON.stringify(row.snapshot.profile)),
        desk:deskSettings(JSON.stringify(row.snapshot.desk)),zoom:zoomLevel(row.snapshot.zoom)} : undefined;
      items.push({ snapshot,reading:parseReading(row.reading),shape:parseShape(row.shape),...readGlass(row), motion: parseMotion(row.motion), palette: parsePalette(row.palette), name: name || String.fromCharCode(65 + items.length),
        background: parseBackground(JSON.stringify(row.background)), type: parseType(row.type) });
    }
    const selected = saved.selected === "b" ? 1 : saved.selected;
    return items.length ? { items, selected: Number.isInteger(selected) && items[selected] ? selected : 0 } : fallback;
  } catch { return fallback; }
}

// Do not apply page scale or typography to authored content.
export function EditorGlass({ owner,route="",role }: { owner:string;route?:string;role?:string|null }) {
  const storage="ductura.student.background.v1."+owner;
  const slot=useContext(BackgroundSlot);
  const focus=useFocusSession({storage,route,role});
  useSmartTheme("ductura.student.background.v1."+owner);
  useDeskOwner("ductura.student.background.v1." + owner,null);
  const light = useSyncExternalStore(observeTheme, () => document.documentElement.dataset.theme === "light", () => false);
  const key = "ductura.student.background.v1." + owner + (light ? ".light" : "");
  const raw = useSyncExternalStore(subscribeGlass, () => {
    try { return localStorage.getItem(key); } catch { return null; }
  }, () => null);
  const pair = read(key, light, raw);
  useWindowGlass(pair.items[pair.selected]!, light);
  const elements=useElementStudio({storage,route,role,light});
  const editor=useEditorLayout({storage,route,role});
  const universal=useUniversalLayout({storage,route,role,enabled:!!route&&!editor.hint});
  const layout=editor.hint?editor:universal;
  const shortcuts=useSectionShortcuts(storage,true);
  if(!route)return null;
  return <>{focus.indicator}{elements.layers}{universal.layer}
    <FloatingDesk storage={storage} windows/>
    <PersonalMedia key={storage+String(light)} storage={storage+(light?".light":"")} runtime/>
    <SmartActions key={storage} storage={storage} route={route} runtime editor/>
    <AppearanceLock storage={storage} runtime/>
    {slot?createPortal(<><span hidden data-standalone-tools=""/>
      <AppearanceSections storage={storage} shortcuts={shortcuts} motion={null} sections={[
        ["Vlastiti stil","Lokalno","M3 5h18v14H3zM3 16l5-6 4 4 3-3 6 6",<PersonalMedia key={storage+String(light)} storage={storage+(light?".light":"")}/>],
      ["Widgeti i prozori","Na zaslonu","M3 3h12v12H3zM10 15v6h11V9h-6",<FloatingDesk storage={storage}/>],
      ["Pametne radnje","Pravila","M13 2 4 14h7l-1 8 10-13h-8z",<SmartActions storage={storage} route={route} editor/>],
      ["Zaključavanje izgleda","Zaštita","M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",<AppearanceLock storage={storage}/>],
      ["Raspored",layout.hint,"M3 4h18v16H3zM3 10h18M12 10v10",layout.control],
        ["Uredi element",elements.hint,"M4 3l15 9-7 1-3 7zM13 14a1 1 0 0 0 1 1l5 6",elements.control],
        ["Fokus",focus.hint,"M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",focus.control],
      ]}/>
    </>,slot):<EditorAppearanceButton/>}
  </>;
}
// A body:has() selector for this button forces the browser to recalculate
// styles for every paragraph on each keystroke. Only watch changes to overlays.
const overlay="dialog[open]:not(.savedLooks dialog,.iconStudio), [role=dialog]:not([hidden],[inert],[data-open=false],[aria-hidden=true]), aside[data-open=true], [data-shell] aside [role=group][data-open=true]";
const candidate="dialog, [role=dialog], aside, [role=group]";
function EditorAppearanceButton(){
  const [covered,setCovered]=useState(false);
  useEffect(()=>{
    const refresh=()=>setCovered(!!document.querySelector(overlay));
    const observer=new MutationObserver(records=>{
      for(const row of records){
        if(row.type==="attributes"){
          if(row.attributeName==="role"||row.target instanceof Element&&row.target.matches(candidate)){
            refresh();return;
          }
        }else for(const node of [...row.addedNodes,...row.removedNodes]){
          if(node instanceof Element&&(node.matches(candidate)||node.querySelector(candidate))){
            refresh();return;
          }
        }
      }
    });
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,
      attributeFilter:["role","open","data-open","aria-hidden","inert","hidden"]});
    refresh();
    return ()=>observer.disconnect();
  },[]);
  return <div hidden={covered} className="quickAppearance standaloneAppearance">
      <button className="lookToggle" type="button" aria-label="Izgled" title="Izgled" onClick={()=>window.dispatchEvent(new Event("ductura:appearance"))}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M3 7h3m4 0h11M3 17h11m4 0h3"/><circle cx="8" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>
        </svg>
      </button>
    </div>;
}
function subscribeGlass(refresh: () => void) {
  window.addEventListener("storage", refresh);
  return () => window.removeEventListener("storage", refresh);
}

export function StudentBackground({ owner, route = "", role, accounts, account=false }: { accounts?:readonly string[];role?:string|null; owner: string; route?: string; account?:boolean }) {
  const light = useSyncExternalStore(observeTheme, () => document.documentElement.dataset.theme === "light", () => false);
  const storage = "ductura.student.background.v1." + owner;
  return <PageAppearance accounts={accounts} key={storage} role={role} account={account} route={route} storage={storage} light={light} />;
}

function PageAppearance({ storage, light, route,account,role,accounts }: { accounts?:readonly string[];role?:string|null;account:boolean;route: string; storage: string; light: boolean }) {
  const slot = useContext(BackgroundSlot);
  useDeskOwner(storage,slot);
  const shortcuts=useSectionShortcuts(storage);
  const schedule=useSmartTheme(storage);
  const zoom = usePageZoom(storage, slot);
  const desk=useDesk();
  const profile=useContext(Appearance);
  const setProfile=useContext(SetAppearance);
  const [request,ask]=useState<Request>();
  const [dark, setDark] = useState(() => read(storage, false));
  const [pale, setPale] = useState(() => read(storage + ".light", true));
  const pair = light ? pale : dark;
  const current = pair.items[pair.selected]!;
  const surface=useRef<PreviewHandle>(null);
  const stage=(patch:Partial<Variant>)=>surface.current?.queue(patch);
  const {background:choice,type}=current;
  const testBackground=(id?:string)=>stage(id ? {background:{...current.background,id}} : {});
  const [comparison,compare]=useState<Variant>();
  useMotion(comparison?.motion??current.motion, route);
  useEffect(()=>{
    if(!comparison?.snapshot)return;
    const {profile:before,desk:layout,zoom:level}=comparison.snapshot;
    desk.inspect(layout);
    zoom.inspect(level);
    const root=document.documentElement;
    const prior=root.dataset.look;
    root.dataset.look=before.look;
    return ()=>{
      desk.inspect(undefined);
      zoom.inspect(undefined);
      if(root.dataset.look===before.look){
        if(prior===undefined)delete root.dataset.look;else root.dataset.look=prior;
      }
    };
  },[comparison,desk.inspect,zoom.inspect]);
  useEffect(()=>compare(undefined),[light,slot,current]);
  useEffect(()=>{surface.current?.clear();},[slot,current,light]);
  useEffect(()=>{
    if(!slot || !document.fonts?.load)return;
    const idle=window.setTimeout(()=>warmFonts(),80);
    return ()=>window.clearTimeout(idle);
  },[slot]);
  const [temporary, warn] = useState(false);
  const [id, , , depth, texture] = presets.find(([name]) => name === choice.id) ?? presets[0];
  const tune = choice.settings[id] ?? { depth, texture };

  function save(next: Collection,targetLight=light) {
    (targetLight ? setPale : setDark)(next);
    try {
      localStorage.setItem(storage + (targetLight ? ".light" : ""), JSON.stringify(next));
      warn(false);
    } catch { warn(true); }
  }
  function patch(changes: Partial<Variant>) {
    surface.current?.clear();
    save({ ...pair, items: pair.items.map((row, i) => i === pair.selected ? { ...row, ...changes } : row) });
  }
  const update = (background: Choice) => patch({ background });
  const snapshot={profile,desk:desk.snapshot,zoom:zoom.level};
  function workspace(kind:keyof typeof spaceTemplates,name:string):Variant {
    const {look,type,reading,shape}=spaceTemplates[kind];
    return {...current,name,type:{...current.type,heading:undefined,...type},
      shape:shape?{...current.shape,...shape}:current.shape,
      reading:reading?{...current.reading,...reading}:current.reading,
      snapshot:{...snapshot,profile:{...profile,look}}};
  }
  const ready=desk.owner===storage+".desk";
  const universal=useUniversalLayout({storage,route,role,enabled:!desk.available});
  const elements=useElementStudio({storage,route,role,light});
  const fields=useCardFields({storage,route,role});
  const focus=useFocusSession({storage,route,role});
  const screens=useScreenLooks({accounts,storage:storage+(light?".light":""),route,role,
    names:pair.items.map(v=>v.name),active:pair.selected,choose:activate,ready});
  const sync=useLookSync({storage,account,ready:ready&&!temporary,
    capture:()=>({dark,pale,snapshot}),
    apply:doc=>{
      surface.current?.clear();
      const decode=(value:unknown,isLight:boolean)=>read(storage,isLight,JSON.stringify(value));
      const d=decode(doc.dark,false),p=decode(doc.pale,true);
      save(d,false);
      save(p,true);
      const data=doc.snapshot;
      desk.update(deskSettings(JSON.stringify(data.desk)));
      zoom.save(zoomLevel(data.zoom));
      setProfile?.(parseAppearance(JSON.stringify(data.profile)));
    }});
  const history=useLookHistory(storage+(light?".light":"")+".versions",
    JSON.stringify({...current,snapshot}),desk.owner===storage+".desk");
  const version=(raw:string):Variant=>{
    try{return read(storage,light,JSON.stringify({items:[JSON.parse(raw)]})).items[0]!;}
    catch{return fresh(light).items[0]!;}
  };
  const visual=useVisualChanges(storage,light);
  const tools=useChangeTools(storage+String(light),ready&&desk.loaded,JSON.stringify({pair,snapshot,extras:visual.values}),raw=>{
    const value=JSON.parse(raw);
    visual.restore(value.extras);
    save(value.pair);
    restoreSnapshot({...value.pair.items[value.pair.selected],snapshot:value.snapshot});
  },raw=>{
    if(!raw){compare(undefined);return;}
    const {pair,snapshot}=JSON.parse(raw);
    compare({...pair.items[pair.selected],snapshot});
  },(before,now)=>comparisonLabel(before,now,light));
  function activate(selected:number){
    const row=pair.items[selected];
    if(!row||selected===pair.selected)return;
    const items=pair.items.map((v,i)=>i===pair.selected?{...v,snapshot}:v);
    save({items,selected});
    restoreSnapshot(row);
  }
  function restoreSnapshot(row:Variant){
    if(row.snapshot){
      desk.update(row.snapshot.desk);
      zoom.save(row.snapshot.zoom);
      setProfile?.({...row.snapshot.profile,theme:profile.theme});
    }
  }
  function reset(keep:Keep[],name:string,skip:boolean){
    const base=fresh(light).items[0]!;
    const original=deskSettings(null);
    const next:Variant={...base,name:current.name};
    if(keep.includes("Pristupačnost"))next.reading=current.reading;
    if(keep.includes("Razmaci i oblik"))next.shape=current.shape;
    if(keep.includes("Pozadina"))next.background=current.background;
    if(keep.includes("Tipografija"))next.type=current.type;
    if(keep.includes("Boje i akcenti"))next.palette=current.palette;
    if(keep.includes("Animacije"))next.motion=current.motion;
    if(keep.includes("Stakleni prozori"))Object.assign(next,{solid:current.solid,blur:current.blur,transparency:current.transparency,
      reflection:current.reflection,saturation:current.saturation,angle:current.angle});
    if(keep.includes("Obavijesti"))Object.assign(next,{notice:current.notice,noticeSize:current.noticeSize});
    const items=pair.items.map((v,i)=>i===pair.selected?next:v);
    if(name){
      if(items.length>=10)return false;
      items.push({...current,name,snapshot});
    }
    const result={items,selected:pair.selected};
    try{localStorage.setItem(storage+(light?".light":""),JSON.stringify(result));}
    catch{if(name)return false;warn(true);}
    (light?setPale:setDark)(result);
    desk.update({...(keep.includes("Raspored")?desk.snapshot:original),icons:keep.includes("Ikone")?desk.snapshot.icons:{}});
    if(!keep.includes("Uvećanje"))zoom.save(100);
    setProfile?.({...defaults,theme:profile.theme,
      ...(keep.includes("Stil sučelja")?{look:profile.look}:{}),
      ...(keep.includes("Stakleni prozori")?{surface:profile.surface}:{}),
      ...(keep.includes("Tipografija")?{face:profile.face,size:profile.size}:{}),
      ...(keep.includes("Animacije")?{motion:profile.motion,glide:profile.glide}:{})});
    if(skip)request?.disable();
    ask(undefined);surface.current?.clear();
    return true;
  }
  useEffect(()=>{
    const listener=(e:Event)=>{
      e.preventDefault();
      const detail=(e as CustomEvent<Request>).detail;
      const bg=current.background;
      const clean=!current.reading && !current.shape && bg.id==="black" && !bg.mirror && !Object.keys(bg.settings).length &&
        !current.type.face && !current.type.heading && !current.type.spacing && !current.type.leading && current.type.size===100 && current.type.weight===400 &&
        !current.solid && current.blur===undefined && current.transparency===undefined &&
        current.reflection===undefined && current.saturation===undefined && current.angle===undefined &&
        (!current.notice || current.notice==="Usklađene") && (!current.noticeSize||current.noticeSize===100) &&
        current.palette.id==="original" && !current.palette.tint && !Object.keys(current.motion).length &&
        zoom.level===100 && JSON.stringify(desk.snapshot)===JSON.stringify(deskSettings(null)) &&
        (Object.keys(defaults) as (keyof Preferences)[]).every(k=>k==="theme"||defaults[k]===profile[k]);
      if(clean){detail.unchanged();return;}
      if(detail.skip)reset([],"",false);
      else ask(detail);
    };
    slot?.addEventListener("request-reset",listener);
    return ()=>slot?.removeEventListener("request-reset",listener);
  });
  useEffect(()=>ask(undefined),[slot,light]);
  const accent=paletteSample(current.palette);
  useEffect(()=>{
    publishLook({name:current.name,look:profile.look,light,theme:profile.theme==="system"?"Sustavska":light?"Svijetla":"Tamna",accent:accent[light?3:2],zoom:zoom.level,
      values:{
        "Tema":profile.theme==="system"?"Sustavska":light?"Svijetla":"Tamna","Stil sučelja":profile.look,
        "Pozadina":(light?paleNames[presets.findIndex(row=>row[0]===id)]:presets.find(row=>row[0]===id)?.[1])??"",
        "Boje i akcenti":current.palette.tint?"Vlastita":accent[1],"Tipografija":type.face||"Zadano",
        "Ikone":Object.keys(desk.snapshot.icons??{}).length?"Prilagođene":"Zadane",
        "Stakleni prozori":current.solid?"Isključeni":(current.transparency??(light?12:18))+" %",
        "Animacije":profile.motion==="normal"?"Uključene":profile.motion==="less"?"Smanjene":"Isključene",
        "Raspored":desk.available?desk.boardTitle:universal.hint,"Razmaci i oblik":current.shape?"Prilagođeno":"Zadano",
        "Veličina sučelja":zoom.level+" %","Pristupačnost":current.reading?"Prilagođeno":"Zadano","Sadržaj kartica":fields.hint,
        "Spremljeni izgledi":pair.items.length+" / 10","Radni prostori":current.name,"Izgled prema uređaju":sync.hint,"Izgled po zaslonu":screens.hint,
        "Pametne teme":schedule.enabled?"Uključene":"Isključene","Povijest izgleda":history.entries.length+" / 12",
      },
      pins:shortcuts.prefs.pins,
      pin:title=>shortcuts.save({...shortcuts.prefs,pins:shortcuts.prefs.pins.includes(title)?shortcuts.prefs.pins.filter(one=>one!==title):[...shortcuts.prefs.pins,title]}),
      compare:tools.compare,undo:tools.undo,redo:tools.redo});
  });
  useEffect(()=>()=>publishLook(null),[]);
  const saved = <SavedLooks key={String(light)} light={light} syncLabel={sync.label} storage={storage}
    preview={raw=>compare(raw?version(JSON.stringify({...JSON.parse(raw).look,snapshot:undefined})):undefined)}
    previews={pair.items.map(row=>{
      const i=Math.max(0,presets.findIndex(p=>p[0]===row.background.id));
      return {tone:paletteSample(row.palette)[light?3:2],detail:[light?paleNames[i]:presets[i]?.[1],row.type.face||"Zadani font",row.type.size+" %"].join(" – ")};
    })} names={pair.items.map(row => row.name)} active={pair.selected}
    importLook={raw=>{
      const invalid="Datoteka ne sadrži valjan Ducturin izgled.";
      try{
        const data=JSON.parse(raw);
        if(data?.format!=="Ductura Look" || data.version!==1 || !["light","dark"].includes(data.theme) ||
          typeof data.look?.name!=="string" || !data.look.name.trim() || typeof data.look?.background?.id!=="string" ||
          !presets.some(([id])=>id===data.look.background.id))return invalid;
        if(data.theme!==(light?"light":"dark"))return "Prije uvoza prebaci se na "+(light?"tamnu":"svijetlu")+" temu.";
        if(pair.items.length>=10)return "Prvo oslobodi mjesto u Mojim izgledima.";
        const imported=read(storage,light,JSON.stringify({items:[data.look]})).items[0]!;
        if(!imported.snapshot || imported.name!==data.look.name.trim().slice(0,28))return invalid;
        let name=imported.name;
        for(let i=2;pair.items.some(row=>row.name.toLowerCase()===name.toLowerCase());i++)
          name=imported.name.slice(0,24)+" ("+i+")";
        save({...pair,items:[...pair.items,{...imported,name}]});
        return "Dodan je izgled „"+name+"”. Odaberi ga za primjenu.";
      }catch{return invalid;}
    }}
    exportLook={()=>JSON.stringify({format:"Ductura Look",version:1,theme:light?"light":"dark",look:{...current,snapshot}},null,2)}
    choose={activate} rename={name => patch({ name })}
    copy={name => {
      if (pair.items.length < 10) save({ items: [...pair.items.map((v,i)=>i===pair.selected?{...v,snapshot}:v), { ...current, name, snapshot }], selected: pair.items.length });
    }}
    remove={indices=>{
      const items=pair.items.filter((_,i)=>!indices.includes(i));
      if(items.length===pair.items.length)return;
      const kept=items.indexOf(current);
      const next=items.length?{items,selected:Math.max(0,kept)}:fresh(light);
      if(kept<0){
        const row=next.items[next.selected]!;
        restoreSnapshot(row.snapshot?row:{...row,snapshot:{profile:defaults,desk:deskSettings(null),zoom:100}});
      }
      save(next);
    }} />;
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === storage || e.key === null) setDark(read(storage, false));
      if (e.key === storage + ".light" || e.key === null) setPale(read(storage + ".light", true));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storage]);
  useEffect(() => {
    const reset = () => {
      setDark(fresh(false));
      setPale(fresh(true));
      try {
        localStorage.removeItem(storage);
        localStorage.removeItem(storage + ".light");
        warn(false);
      } catch { warn(true); }
    };
    slot?.addEventListener("reset", reset);
    return () => slot?.removeEventListener("reset", reset);
  }, [slot, storage]);

  const slider = (field: keyof Tune, label: string) => (
    <label>{label}
      <PreviewRange readout={!slot} min={0} max={100} value={tune[field]} unit=" %"
        preview={n=>stage({background:{...choice,settings:{...choice.settings,[id]:{...tune,[field]:n}}}})}
        commit={n=>update({...choice,settings:{...choice.settings,[id]:{...tune,[field]:n}}})}/>
    </label>
  );
  const backgroundTools = <>
    <button type="button" className="extraToggle" disabled={!tune.depth} aria-pressed={!!choice.mirror} onClick={()=>update({...choice,mirror:!choice.mirror})}>Zrcali smjer prijelaza</button>
    <div>
      <button type="button" onClick={() => update({ ...choice, id: "black", settings: { ...choice.settings, black: { depth: 0, texture: 0 } } })}>{light ? "Čista bijela" : "Čista crna"}</button>
      <button type="button" onClick={() => update({ ...choice, mirror:false, color: id === "custom" ? (light ? white : initial).color : choice.color, settings: { ...choice.settings, [id]: { depth, texture } } })}>Vrati podlogu</button>
    </div>
  </>;
  const background = <>
    <small className="contrastNote">Pojačani kontrast ima prednost pred pozadinom.</small>
    <fieldset className="studentBackground">
    <legend>Pozadina</legend>
    <LiveSelect title="Podloga" value={current.background.id} preview={testBackground}
      options={presets.map(([value,name],i)=>[value,light ? paleNames[i]! : name] as const)}
      choose={id=>update({...current.background,id})} />
    {!slot && <div className="quickSwatches" role="group" aria-label="Brzi odabir podloge">
      {[0,1,5,2,4,3].map(i=>{
        const [key,name,gradient]=presets[i]!;
        const label=light?paleNames[i]!:name;
        const sample=key==="black"?(light?"#fff":"#000"):light?gradient.replace(/#[0-9a-f]{6}/g,paleStop):gradient;
        return <button type="button" key={key} aria-label={label} title={label} aria-pressed={id===key}
          onPointerEnter={e=>{if(e.pointerType==="mouse")testBackground(key);}} onPointerLeave={()=>testBackground()}
          onClick={()=>update({...choice,id:key})}>
          <span style={{background:sample}}>{id===key && <svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m3 8 3 3 7-7"/></svg>}</span>
        </button>;
      })}
    </div>}
    {id === "custom" && <>
      <label>Boja<input type="color" value={choice.color} onChange={e => update({ ...choice, color: e.target.value })} /></label>
      <small>Boja se prilagođava temi radi čitljivosti.</small>
    </>}
    {slider("depth", "Prijelaz")}
    {slider("texture", "Tekstura")}
    {slot ? backgroundTools : <details className="quickMore">
      <summary>Dodatne opcije</summary>{backgroundTools}
    </details>}
    {temporary && <span role="status">Promjena vrijedi samo dok je stranica otvorena.</span>}
  </fieldset></>;
  const typography = <PageTypePicker compact={!slot} previewType={type=>stage({type})} value={current.type} preview={face=>stage(face===undefined ? {} : {type:{...current.type,face}})} change={next => patch({ type: next })} />;
  return <>{focus.indicator}{elements.layers}{universal.layer}{tools.comparison}<LiveSurface current={comparison??current} light={light} handle={surface}/>
    {request && <ResetLook names={pair.items.map(v=>v.name)} close={()=>ask(undefined)} apply={reset}/>}
    <FloatingDesk storage={storage} windows/>
    <PersonalMedia key={storage+String(light)} storage={storage+(light?".light":"")} runtime/>
    <SmartActions key={storage} storage={storage} route={route} runtime/>
    <AppearanceLock storage={storage} runtime/>
    {slot ? createPortal(<>{saved}{tools.node}
    <AppearanceSections shortcuts={shortcuts} storage={storage} sections={[
      ["Vlastiti stil","Lokalno","M3 5h18v14H3zM3 16l5-6 4 4 3-3 6 6",<PersonalMedia key={storage+String(light)} storage={storage+(light?".light":"")}/>],
      ["Widgeti i prozori","Na zaslonu","M3 3h12v12H3zM10 15v6h11V9h-6",<FloatingDesk storage={storage}/>],
      ["Pametne radnje","Pravila","M13 2 4 14h7l-1 8 10-13h-8z",<SmartActions storage={storage} route={route}/>],
      ["Zaključavanje izgleda","Zaštita","M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",<AppearanceLock storage={storage}/>],
      ["Raspored", desk.available?desk.boardTitle:universal.hint, "M3 4h18v16H3zM3 10h18M12 10v10", desk.available?<LayoutSettings />:universal.control],
      ["Ikone", glyphs.length+" oblika", "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z", <IconSelection />],
      ["Pozadina", (light ? paleNames[presets.findIndex(row => row[0] === id)] : presets.find(row => row[0] === id)?.[1]) ?? "", "M4 4h16v16H4zM4 17l5-6 4 4 3-3 4 5M15 8h.1", background],
      ["Tipografija", type.face || "Zadano", "M4 19 10 5l6 14M6 14h8m3-4h5m-2.5 0v9", typography],
      ["Boje i akcenti", "", "M12 3a9 9 0 1 0 0 18c4 0-1-6 4-6h2c6 0 3-12-6-12ZM7 11h.2M10 7h.2M15 8h.2", <PagePalette previewTint={tint=>stage({palette:{...current.palette,tint}})} key={String(light) + pair.selected} value={current.palette} preview={id=>stage(id ? {palette:{...current.palette,id}} : {})} light={light} change={palette => patch({ palette })} />],
      ["Stakleni prozori", current.solid ? "Isključeno" : (current.transparency ?? (light ? 12 : 18)) + "%", "M4 4h12v12H4zM9 19v1h11V9h-1M7 11l4-4", <WindowGlass trial={stage} key={String(light) + pair.selected} value={current} light={light} change={patch} />],
      ["Uvećanje prikaza", zoom.level + "%", "M16 16l5 5M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M7 10h6m-3-3v6", zoom.control],
      ["Obavijesti", current.notice ?? "Usklađene", "M6 9a6 6 0 0 1 12 0v5l2 3H4l2-3zM10 20h4", <NoticeSettings value={current} change={patch} preview={notice=>stage(notice ? {notice} : {})} />],
      ["Razmaci i oblik", current.shape ? "Prilagođeno" : "Zadano", "M4 10V7q0-3 3-3h10q3 0 3 3v3M4 14v3q0 3 3 3h10q3 0 3-3v-3M8 12h8", <ShapeSettings key={String(light)+pair.selected} value={current.shape}
        preview={shape=>stage(shape ? {shape} : {})} change={shape=>patch({shape})} />],
      ["Pristupačnost",current.reading?"Prilagođeno":"Čitljivost","M12 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4M4 8l8 2 8-2M12 10v4m-5 7 5-7 5 7",
        <ReadingSettings value={current.reading} change={reading=>patch({reading})} preview={reading=>stage(reading?{reading}:{})} />],
      ["Moj račun",account?"Prijenos":"Na uređaju","M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2",
        account ? <AccountDisplay focus={!!current.reading?.focus} links={!!current.reading?.links}
          applyReading={(changes,theme)=>{
            const targetLight=theme==="system"?!window.matchMedia?.("(prefers-color-scheme: dark)").matches:theme==="light";
            const target=targetLight?pale:dark;
            save({...target,items:target.items.map((row,i)=>i===target.selected?
              {...row,reading:parseReading({...row.reading,...changes})}:row)},targetLight);
          }}/> : <div className="accountLocal"><strong>Na ovom uređaju</strong><p>Aktivan izgled – {current.name}</p><p>Spremljeni izgledi – {pair.items.length} / 10</p><p>Prijenos putem računa dostupan je u prijavljenoj aplikaciji. Za prijenos datotekom otvori Moje izglede.</p></div>],
      ["Radni prostori",current.name,"M3 5h18v14H3zM3 10h18M10 10v9",
        <Workspaces names={pair.items.map(row=>row.name)} active={pair.selected} choose={activate} storage={storage+(light?".light":"")}
          preview={kind=>compare(kind?workspace(kind,current.name):undefined)}
          create={(name,kind)=>{
            if(pair.items.length>=10)return;
            const row=workspace(kind,name);
            save({items:[...pair.items.map((v,i)=>i===pair.selected?{...v,snapshot}:v),row],selected:pair.items.length});
            restoreSnapshot(row);
          }}/>],
      ["Pametne teme",schedule.enabled?"Uključeno":"Po vremenu","M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7v5l4 2",schedule.control],
      ["Povijest izgleda",history.entries.length+" / 12","M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2",
        <LookHistory history={history} names={history.entries.map(entry=>version(entry.raw).name)}
          details={raw=>{
            const row=version(raw);
            const i=Math.max(0,presets.findIndex(p=>p[0]===row.background.id));
            return [row.snapshot?.profile.look,light?paleNames[i]:presets[i]?.[1],row.type.face||"Zadani font",row.type.size+" %"].filter(Boolean).join(", ");
          }}
          compare={raw=>compare(raw?version(raw):undefined)}
          restore={raw=>{
            const row=version(raw);
            if(!row.snapshot)return;
            patch({...row,name:current.name,reading:row.reading,shape:row.shape,noticeSize:row.noticeSize});
            restoreSnapshot(row);
          }}/>],
      ["Izgled po zaslonu",screens.hint,"M3 4h18v13H3zM12 17v4M8 21h8M7 8h4v5H7z",screens.control],
      ["Sinkronizacija",sync.hint,"M3 10a9 9 0 0 1 16-4l2 3m0-6v6h-6M21 14a9 9 0 0 1-16 4l-2-3m0 6v-6h6",sync.control],
      ["Uredi element",elements.hint,"M4 3l15 9-7 1-3 7zM13 14l6 7",elements.control],
      ["Sadržaj kartica",fields.hint,"M3 5h18v14H3zM7 10h10M7 14h6",fields.control],

    ]} motion={<MotionPicker key={String(light) + pair.selected} value={current.motion} change={motion => patch({ motion })} />} />
  </>, slot) :
    <QuickAppearance background={background} type={typography} saved={saved} />}</>;
}

// Isolate transient changes from the catalogue, all section controls and saved looks.
type PreviewHandle={queue:(patch:Partial<Variant>)=>void;clear:()=>void};
function LiveSurface({current,light,handle}:{current:Variant;light:boolean;handle:Ref<PreviewHandle>}){
  const [trial,setTrial]=useState<Partial<Variant>>();
  const frame=useRef(0);
  const pending=useRef<Partial<Variant>|undefined>(undefined);
  useImperativeHandle(handle,()=>({
    queue(next){
      pending.current=Object.keys(next).length?next:undefined;
      if(!frame.current)frame.current=requestAnimationFrame(()=>{
        frame.current=0;
        setTrial(pending.current);
      });
    },
    clear(){
      if(frame.current)cancelAnimationFrame(frame.current);
      frame.current=0;
      pending.current=undefined;
      setTrial(undefined);
    },
  }),[]);
  useEffect(()=>()=>{if(frame.current)cancelAnimationFrame(frame.current);},[]);
  const live=trial?{...current,...trial}:current;
  useWindowGlass(live,light);
  usePageType(live.type);
  usePalette(live.palette,light);
  usePageShape(live.shape);
  useReading(live.reading);
  const choice=live.background;
  const [id,,gradient,depth,texture]=presets.find(([name])=>name===choice.id)??presets[0];
  const tune=choice.settings[id]??{depth,texture};
  useEffect(() => {
    const root = document.documentElement;
    const base = id === "custom" ? (light ? paleColor : darkColor)(choice.color) : light ? "#ffffff" : "#000000";
    const direction=choice.mirror ? gradient.replace(/(\d+)deg/,(_,v)=>360-Number(v)+"deg").replace(/at (\d+)%/,(_,v)=>"at "+(100-Number(v))+"%") : gradient;
    const wash = light ? direction.replace(/#[0-9a-f]{6}/g, paleStop) : direction;
    root.dataset.pageAppearance = "true";
    const strength = id === "black" || id === "custom" ? tune.depth / 100 : Math.min(tune.depth / 50, 1);
    const veil = base + Math.round(255 * (1 - strength)).toString(16).padStart(2, "0");
    const grain = tune.texture / 1100;
    const noise = !grain ? "" : [
      `radial-gradient(circle at 1px 1px, rgb(145 145 145 / ${grain}) .55px, transparent .95px) 0 0/3px 4px`,
      `radial-gradient(circle at 2px 2px, rgb(120 120 120 / ${grain}) .6px, transparent 1px) 0 0/5px 3px`,
    ].join(",") + ",";
    root.style.setProperty("--student-background", `${noise}linear-gradient(${veil},${veil}),${wash},${base}`);
    root.style.setProperty("--student-light", String(id === "black" || id === "custom" ? 1 : 1 + Math.max(0, tune.depth - 50) * (light ? -0.0015 : 0.01)));
    return () => {
      delete root.dataset.pageAppearance;
      root.style.removeProperty("--student-background");
      root.style.removeProperty("--student-light");
    };
  }, [choice.color, choice.mirror, light, id, gradient, tune.depth, tune.texture]);


  return null;
}
