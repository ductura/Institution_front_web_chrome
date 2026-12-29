"use client";
import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import s from "./AccountCenter.module.css";

const categories=[
 ["Moj profil","M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0"],
 ["Izgled i personalizacija","M3 4h18v16H3zM9 4v16M13 9h4m-4 5h2"],
 ["Obavijesti","M5 10a7 7 0 0 1 14 0v5l2 3H3l2-3zM10 21h4"],
 ["Privatnost i podaci","M12 3 3 7l1 7q2 5 8 8 6-3 8-8l1-7zM9 12l2 2 4-5"],
 ["Sigurnost i prijave","M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3"],
 ["Jezik i regija","M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18"],
 ["Pristupačnost","M14 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0M3 8l9 2 9-2M12 10v4l-5 7m5-7 5 7"],
 ["Povezani uređaji","M12 17H2V4h17v4M6 20h5M15 10h7v11h-7z"],
 ["Prečaci i automatizacija","M3 5h18v14H3zM7 10h1m3 0h1m3 0h1M8 14h8"],
 ["Pomoć i podrška","M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9 9a3 3 0 1 1 4 3l-1 2m0 3h.1"]
] as const;
type Link={href:string;label:string};
const topics=[
 "fotografija status prikazi ime račun",
 "pozadina font tipografija boje akcenti widgeti prozori radni prostori",
 "primanje poruke prikaz",
 "prava prijenos izvoz podataka",
 "potvrda zaštita zaključavanje aktivne sesije uređaji",
 "vrijeme sat datum zona teme",
 "kontrast fokus tekst čitljivost uvećanje",
 "sinkronizacija preglednik",
 "tipkovnica pametne radnje",
 "kako vodič prijava problem upute",
];
const normalize=(text:string)=>text.toLocaleLowerCase("hr").normalize("NFD").replace(/\p{M}/gu,"").replace(/đ/g,"d");
export type ProfilePanel = (section: string | null) => ReactNode;
export function AccountCenter({profile,links,name,role,preview,close,panel}:{panel?:ProfilePanel | undefined;profile:Link;links:readonly Link[];name:string;role:string;preview:boolean;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [detail,open]=useState<{id:string;label:string}|null>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const region=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
   if(detail && region.current){
     region.current.scrollTop=0;
     region.current.focus({preventScroll:true});
   }else if(trigger.current){
     trigger.current.focus({preventScroll:true});
     trigger.current=null;
   }
 },[detail]);
 const [tab,select]=useState(0);
 const [query,search]=useState("");
 const [sample,show]=useState("");
 const [online,setOnline]=useState(navigator.onLine);
 const [format,setFormat]=useState<"12"|"24">("24");
 const [now,setNow]=useState(()=>new Date());
 const zone="Europe/Zagreb";
 const time=now.toLocaleTimeString("hr-HR",{hour:"2-digit",minute:"2-digit",timeZone:zone,hour12:format==="12"});
 const initials=name.trim().split(/\s+/).filter((_,i,a)=>!i||i===a.length-1).map(word=>word[0]).join("").toLocaleUpperCase("hr");
 useEffect(()=>{
   const d=ref.current!;
   d.showModal();
   const sync=()=>setOnline(navigator.onLine);
   window.addEventListener("online",sync);
   window.addEventListener("offline",sync);
   return ()=>{d.close();window.removeEventListener("online",sync);window.removeEventListener("offline",sync);};
 },[]);
 useEffect(()=>{
   if(tab!==5)return;
   setNow(new Date());
   const timer=setInterval(()=>setNow(new Date()),15000);
   return ()=>clearInterval(timer);
 },[tab]);
 function look(title:string,section=""){
   return <button type="button" onClick={()=>{close();requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent("ductura:appearance",{detail:section})));}}>{title}<span aria-hidden="true">→</span></button>;
 }
 function link(label:string,id:string,href=profile.href+"#postavke-"+id){
   if(panel&&!preview&&id){
     const section=id==="sigurnost-podaci"?id:"postavke-"+id;
     return <button key={section} type="button" onClick={event=>{
       trigger.current=event.currentTarget;
       open({id:section,label});
     }}>{label}<span aria-hidden="true">›</span></button>;
   }
   return <a key={href} href={href} onClick={event=>{
     if(preview){event.preventDefault();event.stopPropagation();show(label);return;}
     close();
   }}>{label}<span aria-hidden="true">↗</span></a>;
 }
 const contents=[
  <><div className={s.identity}><b aria-hidden="true">{initials}</b><div><strong>{name}</strong><small>{role}</small></div></div>{link("Fotografija i status","ime")}{link("Zadani prikazi","prikazi")}{look("Izgled na ovom uređaju","Moj račun")}</>,
  <>{look("Sve postavke izgleda")}{look("Radni prostori","Radni prostori")}{look("Pozadina","Pozadina")}{look("Boje i akcenti","Boje i akcenti")}{look("Tipografija","Tipografija")}{look("Widgeti i prozori","Widgeti i prozori")}</>,
  <><p>Odaberi koje obavijesti primaš i kako se prikazuju dok radiš.</p>{link("Postavke primanja","obavijesti")}{look("Prikaz obavijesti","Obavijesti")}</>,
  <><p>Provjeri svoja prava i odaberi koje postavke prenosiš na račun.</p>{links.filter(l=>l.href.includes("moja-prava")).map(l=>link(l.label,"",l.href))}{panel&&link("Privatnost i izvoz podataka","sigurnost-podaci")}{look("Prijenos postavki","Moj račun")}{look("Postavke sinkronizacije","Sinkronizacija")}</>,
  <><p>Dodatnu potvrdu prijave možeš postaviti ako je dostupna za tvoj račun.</p>{panel&&link("Aktivne sesije","sigurnost-podaci")}{link("Dodatna potvrda prijave","potvrda")}<p>Želiš spriječiti slučajne izmjene izgleda na ovom uređaju?</p>{look("Zaključavanje izgleda","Zaključavanje izgleda")}</>,
  <><div className={s.preview}><div><small>Pregled vremena · {zone}</small><strong>{time}</strong></div><div>{(["12","24"] as const).map(f=><button type="button" key={f} aria-pressed={format===f} onClick={()=>setFormat(f)}>{f} h</button>)}</div></div>
    <p>Jezik preglednika · {navigator.language}</p>{link("Regionalne postavke","regija")}{look("Pametne teme","Pametne teme")}</>,
  <>{look("Čitljivost, kontrast i fokus","Pristupačnost")}{look("Uvećanje prikaza","Uvećanje prikaza")}{look("Tipografija","Tipografija")}{links.filter(l=>l.href.includes("pristupacnost")).map(l=>link(l.label,"",l.href))}</>,
  <><div className={s.identity}><div><strong>Ovaj preglednik</strong><small role="status">{online?"Dostupna mreža":"Izvan mreže"}</small></div></div><p>Postavke možeš prenijeti na drugi uređaj.</p>{panel&&link("Pregled aktivnih sesija","sigurnost-podaci")}{look("Sinkronizacija","Sinkronizacija")}{look("Prijenos postavki","Moj račun")}</>,
  <><p>Prilagodi tipkovničke naredbe ili postavi pravila koja mijenjaju izgled tijekom dana.</p>{link("Tipkovnički prečaci","precaci")}{look("Pametne radnje","Pametne radnje")}{look("Pametne teme","Pametne teme")}</>,
  <>{links.filter(l=>!l.href.includes("moja-prava")&&!l.href.includes("pristupacnost")).map(l=>link(l.label,"",l.href))}{look("Otvori izgled i vodič")}<details><summary>Kako prijaviti problem?</summary><p>Otvori izbornik računa i odaberi „Prijavi problem”. Opiši što se dogodilo i gdje si to primijetio.</p></details></>
 ];
 const matches=categories.map(([label,path],i)=>({label,path,i})).filter(c=>normalize(c.label+" "+topics[c.i]).includes(normalize(query.trim())));
 const visit=(index:number)=>{trigger.current=null;open(null);select(index);show("");search("");};
 return <dialog ref={ref} className={s.center} aria-label="Korisničke postavke" onCancel={e=>{e.preventDefault();if(detail)open(null);else close();}}>
   <header><strong>Postavke</strong><button type="button" onClick={close} aria-label="Zatvori postavke">×</button></header>
   <div className={s.body} data-detail={!!detail}>
    <nav aria-label="Kategorije postavki">
     <input type="search" aria-label="Traži postavke" placeholder="Traži postavke" value={query} onChange={e=>search(e.target.value)}
       onKeyDown={e=>{if(e.key==="Enter"&&matches[0])visit(matches[0].i);}}/>
     <select aria-label="Odaberi kategoriju" value={tab} onChange={event=>visit(Number(event.target.value))}>
       {categories.map(([label],i)=><option value={i} key={label}>{label}</option>)}
     </select>
     {matches.map(({label,path,i})=><button type="button" key={label} aria-current={tab===i?"true":undefined} onClick={()=>visit(i)}>
       <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round"><path d={path}/></svg>{label}
     </button>)}
     {!matches.length&&<p role="status">Nema rezultata</p>}
    </nav>
    <section hidden={!!detail} className={s.list} key={tab}><h2>{categories[tab]![0]}</h2>{contents[tab]}
     {sample&&<p role="status">{sample} · Ova je opcija dostupna u prijavljenoj aplikaciji. Ovdje koristiš ogledni račun.</p>}
    </section>
    {panel&&<div className={s.detail} ref={region} role="region" aria-label={detail?.label} tabIndex={-1} inert={!detail}>
      <div className={s.heading}>
        <button type="button" onClick={()=>open(null)} aria-label={"Natrag na "+categories[tab]![0]}>←</button>
        <h2>{detail?.label}</h2>
      </div>
      {panel(detail?.id??null)}
    </div>}
   </div>
 </dialog>;
}
