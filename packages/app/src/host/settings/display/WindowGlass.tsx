"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { selected, type Palette } from "./PagePalette";

const notices = ["Usklađene", "Istaknute", "Neutralne"] as const;
type Notice = typeof notices[number];
export type Glass = { noticeSize?:number; notice?: Notice; solid?: boolean; transparency?: number; blur?: number };
const valid = (n: unknown, max: number) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max ? n : undefined;
export const readGlass = (row: Glass): Glass => ({
  ...(row.noticeSize===90||row.noticeSize===115 ? {noticeSize:row.noticeSize} : {}),
  notice: row.notice && notices.includes(row.notice) ? row.notice : undefined,
  solid: row.solid === true, transparency: valid(row.transparency, 100), blur: valid(row.blur, 48),
});

function paint(transparency:number,blur:number) {
  const style = document.documentElement.style;
  style.setProperty("--window-opacity", (100-transparency)+"%");
  style.setProperty("--window-radius", blur+"px");
  style.setProperty("--window-guard", Math.min(92,Math.max(0,(transparency-30)*1.32))+"%");
  style.setProperty("--window-shine", String(Math.min(1,(100-transparency)/50)));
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
  const { solid, transparency = light ? 12 : 18, blur = 22 } = value;
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.windowGlass = solid ? "solid" : "glass";
    paint(solid ? 0 : transparency,blur);
  }, [solid, transparency, blur]);
  useEffect(()=>()=> {
    const root=document.documentElement;
    delete root.dataset.windowGlass;
    for(const key of ["opacity","radius","guard","shine"]) root.style.removeProperty("--window-"+key);
  },[]);
}

export function WindowGlass({ value, light, change }: { value: Glass; light: boolean; change: (next: Glass) => void }) {
  const [preview, show] = useState(false);
  const saved = {transparency:value.transparency ?? (light ? 12 : 18),blur:value.blur ?? 22};
  const [draft,setDraft] = useState<typeof saved>();
  const {transparency,blur} = draft ?? saved;
  const pending = useRef<typeof saved | undefined>(undefined);
  const frame = useRef(0);
  const dragging = useRef<keyof typeof saved|null>(null);
  function finish() {
    dragging.current=null;
    const next=pending.current;
    if(!next)return;
    cancelAnimationFrame(frame.current);
    frame.current=0;
    pending.current=undefined;
    paint(next.transparency,next.blur);
    setDraft(undefined);
    change(next);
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
      if(dragging.current!==key){change(next);return;}
      pending.current=next;
      setDraft(next);
      if(!frame.current)frame.current=requestAnimationFrame(()=>{
        frame.current=0;
        const live=pending.current;
        if(live)paint(live.transparency,live.blur);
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
        {([["Bistro",65,6],["Matirano",30,34],["Gusto",8,18]] as const).map(([name,t,b])=>
          <button type="button" key={name} aria-pressed={transparency===t&&blur===b} onClick={()=>change({transparency:t,blur:b})}>{name}</button>)}
      </section>
      <label><span>Prozirnost <span aria-hidden="true">{transparency}%</span></span>
        {slider("transparency",100," %")}
      </label>
      <label><span>Zamućenje <span aria-hidden="true">{blur} px</span></span>
        {slider("blur",48," px")}
      </label>
      <div>
        <button type="button" aria-pressed={preview} onClick={() => show(!preview)}>{preview ? "Sakrij pregled" : "Prikaži dijalog"}</button>
        <button type="button" onClick={() => change({ transparency: light ? 12 : 18, blur: 22 })}>Vrati zadano</button>
      </div>
      {preview && createPortal(<div className="glassExample" aria-hidden="true">
        <strong>Pregled dijaloga</strong>
        <span>Prozirnost {transparency} %, zamućenje {blur} px</span>
      </div>, document.body)}
    </>}
  </div>;
}

export function NoticeSettings({value,change,preview}:{value:Glass;change:(v:Glass)=>void;preview:(v?:Notice)=>void}) {
  return <div className="noticeSettings">
    <div role="group" aria-label="Stil obavijesti">
      {notices.map(notice=><button type="button" key={notice}
        aria-pressed={(value.notice ?? notices[0])===notice}
        onPointerEnter={e=>{if(e.pointerType==="mouse")preview(notice);}}
        onPointerLeave={()=>preview()} onClick={()=>{preview();change({notice});}}>{notice}</button>)}
    </div>
    <small>Veličina teksta obavijesti</small>
    <div className="extraRow" role="group" aria-label="Veličina teksta obavijesti">
      {[90,100,115].map(n=><button type="button" key={n} aria-pressed={(value.noticeSize??100)===n} onClick={()=>change({noticeSize:n})}>{n}%</button>)}
    </div>
    <div className="noticeSample"><strong>Primjer obavijesti</strong><span>Rad je spremljen.</span></div>
  </div>;
}
