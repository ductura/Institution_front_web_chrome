"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { selected, type Palette } from "./PagePalette";

const notices = ["Usklađene", "Istaknute", "Neutralne", "Obrubljene", "Tonirane", "Matirane"] as const;
type Notice = typeof notices[number];
type Optics = { transparency:number; blur:number; reflection:number; saturation:number; angle:number };
export type Glass = Partial<Optics> & { noticeSize?:number; notice?: Notice; solid?: boolean };
const presets: [string, Optics][] = [
  ["Bistro", {transparency:65, blur:6, reflection:100, saturation:165, angle:165}],
  ["Matirano", {transparency:30, blur:34, reflection:100, saturation:165, angle:165}],
  ["Gusto", {transparency:8, blur:18, reflection:100, saturation:165, angle:165}],
  ["Dimno", {transparency:48, blur:14, reflection:20, saturation:0, angle:180}],
  ["Kristal", {transparency:56, blur:8, reflection:180, saturation:220, angle:125}],
  ["Sedef", {transparency:24, blur:40, reflection:145, saturation:80, angle:315}],
];
function optics({transparency,blur=22,reflection=100,saturation=165,angle=165}:Glass,light:boolean):Optics {
  return {transparency:transparency ?? (light ? 12 : 18),blur,reflection,saturation,angle};
}
const valid = (n: unknown, max: number) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max ? n : undefined;
export const readGlass = (row: Glass): Glass => ({
  ...(row.noticeSize===90||row.noticeSize===105||row.noticeSize===115||row.noticeSize===125 ? {noticeSize:row.noticeSize} : {}),
  notice: row.notice && notices.includes(row.notice) ? row.notice : undefined,
  reflection: valid(row.reflection,200), saturation: valid(row.saturation,250), angle: valid(row.angle,360),
  solid: row.solid === true, transparency: valid(row.transparency, 100), blur: valid(row.blur, 48),
});

function paint({transparency,blur,reflection,saturation,angle}:Optics) {
  const style = document.documentElement.style;
  style.setProperty("--window-opacity", (100-transparency)+"%");
  style.setProperty("--window-radius", blur+"px");
  style.setProperty("--window-guard", Math.min(92,Math.max(0,(transparency-30)*1.32))+"%");
  style.setProperty("--window-shine", String(Math.min(1,(100-transparency)/50)*reflection/100));
  style.setProperty("--window-saturation", saturation+"%");
  style.setProperty("--window-angle", angle+"deg");
}
export function useWindowGlass(value: Glass & {palette:Palette}, light: boolean) {
  const {palette,notice,noticeSize} = value;
  const color = selected(palette)[light ? 3 : 2];
  useEffect(()=>{
    const root=document.documentElement;
    if(palette.id!=="original" || palette.tint) {
      root.style.setProperty("--window-color",color);
      root.style.setProperty("--window-tone",(5+palette.tint*.09)+"%");
    }
    if(noticeSize && noticeSize!==100)root.style.setProperty("--notice-scale",String(noticeSize/100));
    root.dataset.notice=notice ?? notices[0];
    return ()=>{
      root.style.removeProperty("--notice-scale");
      delete root.dataset.notice;
      root.style.removeProperty("--window-color");
      root.style.removeProperty("--window-tone");
    };
  },[palette.id,palette.tint,color,notice,noticeSize]);
  const {solid}=value;
  const {transparency,blur,reflection,saturation,angle}=optics(value,light);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.windowGlass = solid ? "solid" : "glass";
    paint({transparency:solid ? 0 : transparency,blur,reflection,saturation,angle});
  }, [solid,transparency,blur,reflection,saturation,angle]);
  useEffect(()=>()=> {
    const root=document.documentElement;
    delete root.dataset.windowGlass;
    for(const key of ["opacity","radius","guard","shine","saturation","angle"]) root.style.removeProperty("--window-"+key);
  },[]);
}

export function WindowGlass({ value, light, change, trial }: { trial?:(next:Glass)=>void; value: Glass; light: boolean; change: (next: Glass) => void }) {
  const [preview, show] = useState(false);
  const saved = optics(value,light);
  const [draft,setDraft] = useState<typeof saved>();
  const {transparency,blur,reflection,saturation,angle} = draft ?? saved;
  const pending = useRef<typeof saved | undefined>(undefined);
  const frame = useRef(0);
  const dragging = useRef<keyof typeof saved|null>(null);
  function commit(next:Optics,key:keyof Optics) {
    // Update only the current control. Keep the existing transparency/blur pair for older profiles.
    change({transparency:next.transparency,blur:next.blur,[key]:next[key]});
  }
  function finish() {
    const key=dragging.current;
    dragging.current=null;
    const next=pending.current;
    if(!next||!key)return;
    cancelAnimationFrame(frame.current);
    frame.current=0;
    pending.current=undefined;
    paint(next);
    setDraft(undefined);
    commit(next,key);
  }
  const latest=useRef(finish);
  latest.current=finish;
  useEffect(()=>{
    const release=()=>{ if(dragging.current) latest.current(); };
    window.addEventListener("pointerup",release);
    window.addEventListener("pointercancel",release);
    window.addEventListener("blur",release);
    return ()=>{
      window.removeEventListener("pointerup",release);
      window.removeEventListener("pointercancel",release);
      window.removeEventListener("blur",release);
    };
  },[]);
  useEffect(()=>()=>{ if(frame.current)cancelAnimationFrame(frame.current); },[]);
  const slider=(key:keyof typeof saved,max:number,unit:string)=><input type="range" min="0" max={max}
    value={draft?.[key] ?? saved[key]} aria-valuetext={(draft?.[key] ?? saved[key])+unit}
    onPointerDown={()=>{dragging.current=key;}} onBlur={()=>{if(dragging.current===key)finish();}} onChange={event=>{
      const next={...saved,[key]:event.target.valueAsNumber};
      if(dragging.current!==key){commit(next,key);return;}
      pending.current=next;
      setDraft(next);
      if(!frame.current)frame.current=requestAnimationFrame(()=>{
        frame.current=0;
        const live=pending.current;
        if(live)paint(live);
      });
    }}/>;
  useEffect(() => {
    if (!preview) return;
    const dismiss = (e: KeyboardEvent) => { if (e.key === "Escape") show(false); };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [preview]);
  return <div className="glassSettings">
    <button className="windowGlass" type="button" role="switch" aria-checked={!value.solid}
      onClick={() => { show(false); change({ solid: !value.solid }); }}>
      Stakleni prozori<span aria-hidden="true" />
    </button>
    {!value.solid && <>
      <section className="extraRow" role="group" aria-label="Predlošci stakla">
        {presets.map(([name,model])=>
          <button type="button" key={name} aria-pressed={transparency===model.transparency && blur===model.blur &&
            reflection===model.reflection && saturation===model.saturation && angle===model.angle}
            onPointerEnter={e=>{if(e.pointerType==="mouse")trial?.(model);}}
            onPointerLeave={()=>trial?.({})} onClick={()=>change(model)}>{name}</button>)}
      </section>
      <label><span>Prozirnost <span aria-hidden="true">{transparency}%</span></span>
        {slider("transparency",100," %")}
      </label>
      <label><span>Zamućenje <span aria-hidden="true">{blur} px</span></span>
        {slider("blur",48," px")}
      </label>
      <details className="extraAppearance">
        <summary>Svjetlo i boja stakla</summary>
        <label><span>Odsjaj <span aria-hidden="true">{reflection}%</span></span>
          {slider("reflection",200," %")}
        </label>
        <label><span>Kut svjetla <span aria-hidden="true">{angle}°</span></span>
          {slider("angle",360,"°")}
        </label>
        <label><span>Zasićenost pozadine <span aria-hidden="true">{saturation}%</span></span>
          {slider("saturation",250," %")}
        </label>
      </details>
      <div>
        <button type="button" aria-pressed={preview} onClick={() => show(!preview)}>{preview ? "Sakrij pregled" : "Prikaži dijalog"}</button>
        <button type="button" onClick={() => change({transparency:undefined,blur:undefined,reflection:undefined,saturation:undefined,angle:undefined})}>Vrati zadano</button>
      </div>
      {preview && createPortal(<div className="glassExample" aria-hidden="true">
        <strong>Pregled dijaloga</strong>
        <span>Prozirnost {transparency} %, zamućenje {blur} px</span>
      </div>, document.body)}
    </>}
  </div>;
}

export function NoticeSettings({value,change,preview}:{value:Glass;change:(v:Glass)=>void;preview:(v?:Notice)=>void}) {
  const samples=[
    ["Spremljeno","Promjene u radu su spremljene."],
    ["Novi komentar","Mentor je ostavio komentar uz uvod."],
    ["Podsjetnik","Rok za predaju je sutra u 12 sati."],
  ] as const;
  const [sample,choose]=useState(0);
  return <div className="noticeSettings">
    <div className="noticeSample"><strong>{samples[sample]![0]}</strong><span>{samples[sample]![1]}</span></div>
    <div role="group" aria-label="Primjer obavijesti" className="noticeExamples">
      {["Potvrda","Komentar","Rok"].map((name,i)=><button type="button" key={name} onClick={()=>choose(i)} aria-pressed={i===sample}>{name}</button>)}
    </div>
    <small>Stil obavijesti</small>
    <div role="group" aria-label="Stil obavijesti">
      {notices.map(notice=><button type="button" key={notice}
        aria-pressed={(value.notice ?? notices[0])===notice}
        onPointerEnter={e=>{if(e.pointerType==="mouse")preview(notice);}}
        onPointerLeave={()=>preview()} onClick={()=>{preview();change({notice});}}>{notice}</button>)}
    </div>
    <small>Veličina teksta obavijesti</small>
    <div className="extraRow" role="group" aria-label="Veličina teksta obavijesti">
      {[90,100,105,115,125].map(n=><button type="button" key={n} aria-pressed={(value.noticeSize??100)===n} onClick={()=>change({noticeSize:n})}>{n}%</button>)}
    </div>
    <button className="extraToggle" type="button" onClick={()=>change({notice:"Usklađene",noticeSize:100})}>Vrati zadani stil obavijesti</button>
  </div>;
}
