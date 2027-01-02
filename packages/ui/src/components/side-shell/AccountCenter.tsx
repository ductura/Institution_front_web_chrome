"use client";
import { CloseButton } from "../CloseButton";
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
const layouts=[
 ["grid","Mreža","M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"],
 ["list","Popis","M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12"],
 ["compact","Kompaktno","M3 5h18M3 10h18M3 15h18M3 20h18"]
] as const;
const hints:Record<string,string>={
 "Fotografija i status":"Profilna slika i dostupnost",
 "Zadani prikazi":"Početna stranica, redoslijed radova i kalendar",
 "Poveži kalendar":"Prati rokove u svojoj aplikaciji za kalendar",
 "Izgled na ovom uređaju":"Tema, pozadina i prijenos postavki",
 "Prikaz obavijesti":"Izgled obavijesti tijekom rada",
 "Primanje obavijesti":"Odaberi koje obavijesti primaš",
 "Tihi sati":"Vrijeme bez prekida",
 "Sažetak obavijesti":"Učestalost pregleda obavijesti",
 "Moji podaci":"Ime, uloga i ustanova",
 "Vidljivost profila":"Fotografija i status dostupnosti",
 "Moja prava":"Prava i kontakt",
 "Sinkronizacija":"Usporedi i prenesi",
 "Podaci na uređaju":"Pohrana u ovom pregledniku",
 "Povijest zahtjeva":"Provjera statusa zahtjeva",
 "Upravljanje podacima":"Ispravak i brisanje",
 "Pregled sigurnosti":"Zaštita računa i prijave",
 "Načini prijave":"AAI@EduHr",
 "Dodatna potvrda":"Postavke potvrde i rezervni kodovi",
 "Pouzdani uređaji":"Provjera uređaja",
 "Povijest prijava":"Vrijeme prijave i zadnja aktivnost",
 "Sigurnosna upozorenja":"Provjeri što traži tvoju pozornost",
 "Zaključavanje i odjava":"Opcije na ovom uređaju",
 "Izvoz podataka":"Preuzmi arhivu svojih podataka",
 "Regionalne postavke":"Jezik, datum i vrijeme",
 "Tipkovnički prečaci":"Naredbe za brži rad",
 "Aktivne sesije":"Provjeri prijave i povezane uređaje",
};
function rowTitle(label:string){
 const icon=/kalendar|sati|Sažetak/.test(label)?5:/obavijesti/.test(label)?2:/prijav|potvrd|Zaključ/.test(label)?4:/sesij|uređaj|Sinkron/.test(label)?7:/profil|Fotograf|status/.test(label)?0:/prava|podat/.test(label)?3:/Prečaci|Pametne/.test(label)?8:1;
 return <><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={categories[icon][1]}/></svg><span>{label}{hints[label]&&<small>{hints[label]}</small>}</span></>;
}
const topics=[
 "fotografija status prikazi ime račun kalendar",
 "pozadina font tipografija boje akcenti widgeti prozori radni prostori",
 "primanje poruke prikaz tihi sati podsjetnici sažetak",
 "prava prijenos izvoz podataka vidljivost profila sinkronizacija povijest zahtjeva upravljanje uređaju",
 "potvrda zaštita zaključavanje aktivne sesije pouzdani uređaji upozorenja odjava načini povijest prijava",
 "vrijeme sat datum zona teme",
 "kontrast fokus tekst čitljivost uvećanje",
 "sinkronizacija preglednik",
 "tipkovnica pametne radnje",
 "kako vodič prijava problem upute",
];
const normalize=(text:string)=>text.toLocaleLowerCase("hr").normalize("NFD").replace(/\p{M}/gu,"").replace(/đ/g,"d");
export type ProfilePanel = (section: string | null) => ReactNode;
export function AccountCenter({accountActions,profile,links,name,role,accountRole,preview,close,panel}:{accountActions?:ReactNode;accountRole?:string|null|undefined;panel?:ProfilePanel | undefined;profile:Link;links:readonly Link[];name:string;role:string;preview:boolean;close:()=>void}){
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
 const [index,showIndex]=useState(true);
 const list=useRef<HTMLElement>(null);
 const nav=useRef<HTMLElement>(null);
 const input=useRef<HTMLInputElement>(null);
 const layoutKey="ductura.settings.layout."+role;
 const [layout,setLayout]=useState(()=>{
   try {const saved=localStorage.getItem(layoutKey);return layouts.find(([id])=>id===saved)?.[0]??"list";}
   catch{return "list";}
 });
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
 const stop=useRef<()=>void>(()=>{});
 useEffect(()=>()=>stop.current(),[]);
 function launch(button:HTMLButtonElement,section:string){
   const dialog=ref.current;
   if(!dialog?.open)return;
   const page=list.current,scrollOffset=page?.scrollTop??0;
   const root=document.documentElement;
   let opened=false;
   const resume=()=>{
     stop.current();
     if(!dialog.isConnected)return;
     if(!dialog.open)dialog.showModal();
     if(page)page.scrollTop=scrollOffset;
     button.focus({preventScroll:true});
   };
   const observer=new MutationObserver(()=>{
     if(root.dataset.appearanceOpen==="true")opened=true;
     else if(opened)resume();
   });
   observer.observe(root,{attributes:true,attributeFilter:["data-appearance-open"]});
   const timer=window.setTimeout(()=>{if(!opened)resume();},1500);
   stop.current=()=>{observer.disconnect();window.clearTimeout(timer);};
   dialog.close();
   window.dispatchEvent(new CustomEvent("ductura:appearance",{detail:section}));
 }
 function look(title:string,section=""){
   return <button type="button" onClick={event=>launch(event.currentTarget,section)}>{rowTitle(title)}<span aria-hidden="true">›</span></button>;
 }
 function link(label:string,id:string,href=profile.href+"#postavke-"+id){
   if(panel&&!preview&&id){
     const section=id==="sigurnost-podaci"||id==="pomoc-novosti"?id:"postavke-"+id;
     return <button key={section} type="button" onClick={event=>{
       trigger.current=event.currentTarget;
       open({id:section,label});
     }}>{rowTitle(label)}<span aria-hidden="true">›</span></button>;
   }
   return <a key={href} href={href} onClick={event=>{
     if(preview){event.preventDefault();event.stopPropagation();show(label);return;}
     close();
   }}>{rowTitle(label)}<span aria-hidden="true">↗</span></a>;
 }
 const contents=[
  <><div className={s.identity}><b aria-hidden="true">{initials}</b><div><strong>{name}</strong><small>{role}</small></div></div>{link("Fotografija i status","ime")}{link("Zadani prikazi","prikazi")}{accountRole==="student"&&link("Poveži kalendar","kalendar")}{accountRole==="teacher"&&link("Postavke nastave","nastava")}{look("Izgled na ovom uređaju","Moj račun")}</>,
  <>{look("Sve postavke izgleda")}
   <h3>Vizualni stil</h3>
   {["Tema","Stil sučelja","Pozadina","Boje i akcenti","Tipografija","Ikone","Stakleni prozori","Animacije"].map(title=><div key={title}>{look(title,title)}</div>)}
   <h3>Raspored i prikaz</h3>
   {look("Raspored","Raspored")}{look("Widgeti i prozori","Widgeti i prozori")}{look("Razmaci i oblik","Razmaci i oblik")}{look("Veličina sučelja","Uvećanje prikaza")}{look("Pristupačnost","Pristupačnost")}
   <h3>Moji izgledi</h3>
   {["Spremljeni izgledi","Radni prostori","Izgled prema uređaju","Izgled po zaslonu","Pametne teme","Povijest izgleda","Uvoz i izvoz","Vrati zadani izgled","Zaključavanje izgleda"].map(title=><div key={title}>{look(title,title)}</div>)}
   <h3>Dodatne postavke</h3>
   {look("Sadržaj kartica","Sadržaj kartica")}{look("Pametne radnje","Pametne radnje")}{look("Sinkronizacija","Sinkronizacija")}</>,
  <>{link("Primanje obavijesti","obavijesti")}{look("Prikaz obavijesti","Obavijesti")}{panel&&link("Tihi sati","tisina")}{panel&&link("Sažetak obavijesti","sazetak")}</>,
  <>{panel ? <>
   {link("Moji podaci","podaci")}{link("Vidljivost profila","vidljivost")}{link("Moja prava","prava")}{link("Izvoz podataka","privatnost")}
   {look("Sinkronizacija","Sinkronizacija")}{link("Podaci na uređaju","pohrana")}{link("Povijest zahtjeva","zahtjevi")}{link("Upravljanje podacima","upravljanje")}
  </> : <>{links.filter(l=>l.href.includes("moja-prava")).map(l=>link(l.label,"",l.href))}{look("Prijenos postavki","Moj račun")}{look("Postavke sinkronizacije","Sinkronizacija")}</>}</>,
  <>{panel ? <>
   {link("Pregled sigurnosti","sigurnost")}{link("Načini prijave","prijava")}{link("Dodatna potvrda","potvrda")}{link("Aktivne sesije","sesije")}
   {link("Pouzdani uređaji","povjerenje")}{link("Povijest prijava","povijest")}{link("Sigurnosna upozorenja","upozorenja")}{link("Zaključavanje i odjava","odjava")}
  </> : <>{link("Dodatna potvrda prijave","potvrda")}{look("Zaključavanje izgleda","Zaključavanje izgleda")}</>}</>,
  <><div className={s.preview}><div><small>Pregled vremena · {zone}</small><strong>{time}</strong></div><div>{(["12","24"] as const).map(f=><button type="button" key={f} aria-pressed={format===f} onClick={()=>setFormat(f)}>{f} h</button>)}</div></div>
    <p>Jezik preglednika · {navigator.language}</p>{link("Regionalne postavke","regija")}{look("Pametne teme","Pametne teme")}</>,
  <>{look("Čitljivost, kontrast i fokus","Pristupačnost")}{look("Uvećanje prikaza","Uvećanje prikaza")}{look("Tipografija","Tipografija")}{links.filter(l=>l.href.includes("pristupacnost")).map(l=>link(l.label,"",l.href))}</>,
  <><div className={s.identity}><div><strong>Ovaj preglednik</strong><small role="status">{online?"Dostupna mreža":"Izvan mreže"}</small></div></div><p>Postavke možeš prenijeti na drugi uređaj.</p>{accountRole==="student"&&link("Veza za kalendar","kalendar")}{panel&&link("Pregled aktivnih sesija","sesije")}{look("Sinkronizacija","Sinkronizacija")}{look("Prijenos postavki","Moj račun")}</>,
  <><p>Prilagodi tipkovničke naredbe ili postavi pravila koja mijenjaju izgled tijekom dana.</p>{link("Tipkovnički prečaci","precaci")}{look("Pametne radnje","Pametne radnje")}{look("Pametne teme","Pametne teme")}</>,
  <>{links.filter(l=>!l.href.includes("moja-prava")&&!l.href.includes("pristupacnost")).map(l=>link(l.label,"",l.href))}{panel&&link("Pomoć i novosti","pomoc-novosti")}{look("Otvori izgled i vodič")}<details><summary>Kako prijaviti problem?</summary><p>Otvori izbornik računa i odaberi „Prijavi problem”. Opiši što se dogodilo i gdje si to primijetio.</p></details></>
 ];
 const matches=categories.map(([label,path],i)=>({label,path,i})).filter(c=>normalize(c.label+" "+topics[c.i]).includes(normalize(query.trim())));
 const visit=(i:number)=>{
   trigger.current=null;open(null);showIndex(false);select(i);show("");search("");
   requestAnimationFrame(()=>list.current?.querySelector("h2")?.focus({preventScroll:true}));
 };
 function home(){
   open(null);showIndex(true);search("");
   requestAnimationFrame(()=>nav.current?.querySelector<HTMLButtonElement>('[aria-current=true]')?.focus({preventScroll:true}));
 }
 function back(){
   if(detail)open(null);
   else if(query){search("");input.current?.focus();}
   else if(!index&&window.matchMedia?.("(max-width:760px)").matches)home();
   else close();
 }
 return <dialog ref={ref} className={s.center} data-layout={layout} data-index={index} aria-label="Korisničke postavke"
   onKeyDown={event=>{
     if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"){
       event.preventDefault();event.stopPropagation();open(null);showIndex(true);
       requestAnimationFrame(()=>input.current?.focus());
     }
   }}
   onCancel={e=>{e.preventDefault();back();}}>
   <header>{!index&&<button type="button" className={s.previous} onClick={back} aria-label="Natrag">‹</button>}
    <strong>Sve postavke</strong>
    <button className={s.appearance} type="button" onClick={e=>launch(e.currentTarget,"")}>Izgled</button>
    <CloseButton type="button" onClick={close} aria-label="Zatvori postavke" /></header>
   <div className={s.body} data-detail={!!detail}>
    <nav ref={nav} aria-label="Kategorije postavki">
     <div className={s.layouts} role="group" aria-label="Prikaz postavki">
       {layouts.map(([id,label,d])=><button type="button" key={id} aria-label={label} title={label} aria-pressed={layout===id} onClick={()=>{
         setLayout(id);
         try{localStorage.setItem(layoutKey,id);}catch{/* Preference lasts until close. */}
       }}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d={d}/></svg></button>)}
     </div>
     <input ref={input} type="search" aria-label="Traži postavke" placeholder="Traži postavke" value={query} onChange={e=>search(e.target.value)}
       onKeyDown={e=>{if(e.key==="Enter"&&matches[0])visit(matches[0].i);}}/>
     <div className={s.categories}>{matches.map(({label,path,i})=><button type="button" key={label} aria-label={label} aria-current={tab===i?"true":"false"} onClick={()=>visit(i)}>
       <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round"><path d={path}/></svg>{label}
     </button>)}
     </div>
     {!matches.length&&<p role="status">Nema rezultata</p>}
    </nav>
    <section ref={list} hidden={!!detail} className={s.list} key={tab}><h2 tabIndex={-1}>{categories[tab]![0]}</h2>{contents[tab]}
     {sample&&<p role="status">{sample} · Ova je opcija dostupna u prijavljenoj aplikaciji. Ovdje koristiš ogledni račun.</p>}
    </section>
    {panel&&<div className={s.detail} ref={region} role="region" aria-label={detail?.label} tabIndex={-1} inert={!detail}>
      <div className={s.heading}>
        <button type="button" onClick={()=>open(null)} aria-label={"Natrag na "+categories[tab]![0]}>←</button>
        <h2>{detail?.label}</h2>
      </div>
      {panel(detail?.id??null)}
      {detail?.id==="postavke-odjava"&&<>
       {look("Zaključavanje izgleda","Zaključavanje izgleda")}
       {accountActions}
      </>}
    </div>}
   </div>
 </dialog>;
}
