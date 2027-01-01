"use client";
import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {RailArt} from "./rail-art";
import type {RailIconName} from "./rail-icons";
import s from "./AccountCenter.module.css";

const categories=[
 ["Moj profil","profile"],["Izgled i personalizacija","theme"],["Obavijesti","bell"],["Privatnost i podaci","rights"],
 ["Sigurnost i prijave","key"],["Jezik i regija","place"],["Pristupačnost","a11y"],["Povezani uređaji","link"],
 ["Prečaci i automatizacija","fast"],["Pomoć i podrška","help"]
] as const satisfies readonly (readonly [string,RailIconName])[];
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
 "Čitljivost, kontrast i fokus":"Lakše čitanje i praćenje teksta",
 "Tipografija":"Font, veličina i debljina teksta",
 "Pametne teme":"Automatska promjena izgleda tijekom dana",
 "Izvoz podataka":"Preuzmi arhivu svojih podataka",
 "Jezik, datum i vrijeme":"Regionalni format i vremenska zona",
 "Tipkovnički prečaci":"Naredbe za brži rad",
 "Aktivne sesije":"Provjeri prijave i povezane uređaje",
};
/** The art of a row, as in the prototype; a name that is not here takes the one of the look. */
const art:Record<string,RailIconName>={
 "Fotografija i status":"profile","Zadani prikazi":"layers","Poveži kalendar":"calendar","Veza za kalendar":"calendar","Postavke nastave":"courses",
 "Stil sučelja":"layers","Pozadina":"highlight","Tipografija":"journal","Ikone":"summary","Stakleni prozori":"layers","Animacije":"fast",
 "Raspored":"layers","Widgeti i prozori":"workspace","Razmaci i oblik":"works","Veličina sučelja":"search","Uvećanje prikaza":"search","Pristupačnost":"a11y",
 "Spremljeni izgledi":"archive","Radni prostori":"workspace","Izgled prema uređaju":"expand","Izgled po zaslonu":"layers","Povijest izgleda":"hourglass",
 "Uvoz i izvoz":"download","Vrati zadani izgled":"settings","Zaključavanje izgleda":"key","Sadržaj kartica":"works","Pametne radnje":"fast",
 "Primanje obavijesti":"bell","Tihi sati":"hourglass","Sažetak obavijesti":"summary",
 "Moji podaci":"profile","Vidljivost profila":"person","Moja prava":"rights","Izvoz podataka":"download","Sinkronizacija":"link","Postavke sinkronizacije":"link",
 "Podaci na uređaju":"workspace","Povijest zahtjeva":"hourglass","Upravljanje podacima":"layers","Prijenos postavki":"person",
 "Pregled sigurnosti":"rights","Načini prijave":"key","Dodatna potvrda":"link","Dodatna potvrda prijave":"link","Aktivne sesije":"workspace","Pregled aktivnih sesija":"rights",
 "Pouzdani uređaji":"layers","Povijest prijava":"hourglass","Sigurnosna upozorenja":"bell","Zaključavanje i odjava":"fast",
 "Jezik, datum i vrijeme":"place","Čitljivost, kontrast i fokus":"a11y","Izjava o pristupačnosti":"a11y","Tipkovnički prečaci":"fast",
 "Kako Ductura radi":"help","Ponovi vodič kroz Ducturu":"help","Pomoć i novosti":"help",
};
function rowTitle(label:string){
 return <><RailArt name={art[label]??"theme"} className={s.art}/><span>{label}{hints[label]&&<small>{hints[label]}</small>}</span></>;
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
const wide=()=>window.innerWidth>=760;
export type LookPanel = (launch: (button: HTMLButtonElement, section: string) => void) => ReactNode;
export type ProfilePanel = (section: string | null) => ReactNode;
export function AccountCenter({start=0,accountActions,profile,links,name,role,accountRole,preview,close,panel,looks,beside=false}:{/** The category it opens on. */start?:number;/** Opens with the look panel next to it. */beside?:boolean;accountActions?:ReactNode;accountRole?:string|null|undefined;panel?:ProfilePanel | undefined;looks?:LookPanel | undefined;profile:Link;links:readonly Link[];name:string;role:string;preview:boolean;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const stop=useRef<()=>void>(()=>{});
 const from=useRef<HTMLButtonElement|null>(null);
 const shown=useRef<string|undefined>(undefined);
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
 const [index,showIndex]=useState(start===0);
 const list=useRef<HTMLElement>(null);
 const nav=useRef<HTMLElement>(null);
 const input=useRef<HTMLInputElement>(null);
 const layoutKey="ductura.settings.layout."+role;
 const [layout,setLayout]=useState(()=>{
   try {const saved=localStorage.getItem(layoutKey);return layouts.find(([id])=>id===saved)?.[0]??"list";}
   catch{return "list";}
 });
 const [tab,select]=useState(start);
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
   // The look was open on the page: on a wide screen it moves next to the window, on the same part.
   if(wide()&&(beside||document.documentElement.dataset.appearanceOpen==="true")){
     const part=(shown.current??=document.querySelector<HTMLElement>(".appearancePanel .settingsPart[data-current] > [data-section]")?.dataset.section);
     launch(d.querySelector<HTMLButtonElement>("[data-look]")!,"");
     // The panel is built anew in its new place; the part is opened once it stands there.
     if(part)requestAnimationFrame(()=>{if(d.hasAttribute("data-pair"))window.dispatchEvent(new CustomEvent("ductura:appearance",{detail:part}));});
   }
   const sync=()=>setOnline(navigator.onLine);
   window.addEventListener("online",sync);
   window.addEventListener("offline",sync);
   return ()=>{
     if(d.hasAttribute("data-pair"))window.dispatchEvent(new Event("ductura:appearance-close"));
     stop.current();d.close();window.removeEventListener("online",sync);window.removeEventListener("offline",sync);};
 },[]);
 useEffect(()=>{
   if(tab!==5)return;
   setNow(new Date());
   const timer=setInterval(()=>setNow(new Date()),15000);
   return ()=>clearInterval(timer);
 },[tab]);
 function launch(button:HTMLButtonElement,section:string){
   const dialog=ref.current;
   if(!dialog?.open)return;
   from.current=button;
   if(dialog.hasAttribute("data-pair")){
     window.dispatchEvent(new CustomEvent("ductura:appearance",{detail:section}));
     return;
   }
   const pair=wide();
   if(pair&&button.closest("section"))showIndex(false);
   const page=list.current,scrollOffset=page?.scrollTop??0;
   const root=document.documentElement;
   let opened=false;
   const resume=()=>{
     stop.current();
     if(!dialog.isConnected)return;
     if(!dialog.open)dialog.showModal();
     if(page&&from.current===button)page.scrollTop=scrollOffset;
     const back=from.current;
     (back?.isConnected&&back.getClientRects().length?back:dialog.querySelector<HTMLButtonElement>("[data-look]"))?.focus({preventScroll:true});
   };
   const observer=new MutationObserver(()=>{
     if(root.dataset.appearanceOpen==="true")opened=true;
     else if(opened)resume();
   });
   observer.observe(root,{attributes:true,attributeFilter:["data-appearance-open"]});
   const timer=window.setTimeout(()=>{if(!opened)resume();},1500);
   stop.current=()=>{observer.disconnect();window.clearTimeout(timer);dialog.removeAttribute("data-pair");};
   // Next to the window the person sees both; on a narrow screen the look takes the place of the window until it is closed.
   if(pair)dialog.setAttribute("data-pair","");
   else dialog.close();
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
   }}>{rowTitle(label)}<span aria-hidden="true">›</span></a>;
 }
 // The ring above the rows, as in the prototype; it says what the page holds, never a number this window does not know.
 function summary(icon:RailIconName,title:string,text:string){
   return <div className={s.summary}><b aria-hidden="true"><RailArt name={icon} className={s.art}/></b><div><strong>{title}</strong><small>{text}</small></div></div>;
 }
 const contents=[
  <><div className={s.identity}><b aria-hidden="true">{initials}</b><div><strong>{name}</strong><small>{role}</small></div></div>{link("Fotografija i status","ime")}{link("Zadani prikazi","prikazi")}{accountRole==="student"&&link("Poveži kalendar","kalendar")}{accountRole==="teacher"&&link("Postavke nastave","nastava")}{look("Izgled na ovom uređaju","Moj račun")}</>,
  looks&&!preview?looks(launch):<>{look("Sve postavke izgleda")}
   <h3>Vizualni stil</h3>
   {["Tema","Stil sučelja","Pozadina","Boje i akcenti","Tipografija","Ikone","Stakleni prozori","Animacije"].map(title=><div key={title}>{look(title,title)}</div>)}
   <h3>Raspored i prikaz</h3>
   {look("Raspored","Raspored")}{look("Widgeti i prozori","Widgeti i prozori")}{look("Razmaci i oblik","Razmaci i oblik")}{look("Veličina sučelja","Uvećanje prikaza")}{look("Pristupačnost","Pristupačnost")}
   <h3>Moji izgledi</h3>
   {["Spremljeni izgledi","Radni prostori","Izgled prema uređaju","Izgled po zaslonu","Pametne teme","Povijest izgleda","Uvoz i izvoz","Vrati zadani izgled","Zaključavanje izgleda"].map(title=><div key={title}>{look(title,title)}</div>)}
   <h3>Dodatne postavke</h3>
   {look("Sadržaj kartica","Sadržaj kartica")}{look("Pametne radnje","Pametne radnje")}{look("Sinkronizacija","Sinkronizacija")}</>,
  <>{summary("bell","Obavijesti u Ducturi","Stižu samo dok je Ductura otvorena.")}{link("Primanje obavijesti","obavijesti")}{look("Prikaz obavijesti","Obavijesti")}{panel&&link("Tihi sati","tisina")}{panel&&link("Sažetak obavijesti","sazetak")}</>,
  <>{summary("rights",role+", osobni pregled","Podaci, vidljivost i zahtjevi")}{panel ? <div className={s.pairs}>
   {link("Moji podaci","podaci")}{link("Vidljivost profila","vidljivost")}{link("Moja prava","prava")}{link("Izvoz podataka","privatnost")}
   {look("Sinkronizacija","Sinkronizacija")}{link("Podaci na uređaju","pohrana")}{link("Povijest zahtjeva","zahtjevi")}{link("Upravljanje podacima","upravljanje")}
  </div> : <>{links.filter(l=>l.href.includes("moja-prava")).map(l=>link(l.label,"",l.href))}{look("Prijenos postavki","Moj račun")}{look("Postavke sinkronizacije","Sinkronizacija")}</>}</>,
  <>{summary("rights",role+", zaštita računa","Prijava, dodatna potvrda i aktivne sesije")}{panel ? <div className={s.pairs}>
   {link("Pregled sigurnosti","sigurnost")}{link("Načini prijave","prijava")}{link("Dodatna potvrda","potvrda")}{link("Aktivne sesije","sesije")}
   {link("Pouzdani uređaji","povjerenje")}{link("Povijest prijava","povijest")}{link("Sigurnosna upozorenja","upozorenja")}{link("Zaključavanje i odjava","odjava")}
  </div> : <>{link("Dodatna potvrda prijave","potvrda")}{look("Zaključavanje izgleda","Zaključavanje izgleda")}</>}</>,
  <><div className={s.preview}><div><small>Pregled vremena · {zone}</small><strong>{time}</strong></div><div>{(["12","24"] as const).map(f=><button type="button" key={f} aria-pressed={format===f} onClick={()=>setFormat(f)}>{f} h</button>)}</div></div>
    <p>Jezik preglednika · {navigator.language}</p>{link("Jezik, datum i vrijeme","regija")}{look("Pametne teme","Pametne teme")}</>,
  <><p>Prilagodi prikaz za ugodnije čitanje i lakše snalaženje.</p>{look("Čitljivost, kontrast i fokus","Pristupačnost")}{look("Uvećanje prikaza","Uvećanje prikaza")}{look("Animacije","Animacije")}{look("Tipografija","Tipografija")}{links.filter(l=>l.href.includes("pristupacnost")).map(l=>link(l.label,"",l.href))}</>,
  <><div className={s.identity}><div><strong>Ovaj preglednik</strong><small role="status">{online?"Dostupna mreža":"Izvan mreže"}</small></div></div><p>Postavke možeš prenijeti na drugi uređaj. Aktivne prijave možeš provjeriti u odjeljku Sigurnost i prijave.</p>{accountRole==="student"&&link("Veza za kalendar","kalendar")}{panel&&link("Pregled aktivnih sesija","sesije")}{look("Sinkronizacija","Sinkronizacija")}{look("Prijenos postavki","Moj račun")}</>,
  <><p>Prilagodi tipkovničke naredbe ili postavi pravila koja mijenjaju izgled tijekom dana.</p>{link("Tipkovnički prečaci","precaci")}{look("Pametne radnje","Pametne radnje")}{look("Pametne teme","Pametne teme")}</>,
  <><p>Pronađi upute ili saznaj kako prijaviti problem.</p>{links.filter(l=>!l.href.includes("moja-prava")&&!l.href.includes("pristupacnost")).map(l=>link(l.label,"",l.href))}{panel&&link("Pomoć i novosti","pomoc-novosti")}{look("Otvori izgled i vodič")}<details><summary>Kako prijaviti problem?</summary><p>Otvori izbornik računa i odaberi „Prijavi problem”. Opiši što se dogodilo i gdje si to primijetio.</p></details></>
 ];
 const matches=categories.map(([label,icon],i)=>({label,icon,i})).filter(c=>normalize(c.label+" "+topics[c.i]).includes(normalize(query.trim())));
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
   else if(!index&&(window.matchMedia?.("(max-width:760px)").matches||ref.current?.hasAttribute("data-pair")))home();
   else close();
 }
 return <dialog ref={ref} className={s.center} data-layout={layout} data-index={index} aria-label="Korisničke postavke"
   onKeyDown={event=>{
     if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"){
       event.preventDefault();event.stopPropagation();open(null);showIndex(true);
       requestAnimationFrame(()=>input.current?.focus());
     }
   }}
   onCancel={e=>{
     e.preventDefault();
     // One step at a time: the look first, then the window.
     if(ref.current?.hasAttribute("data-pair"))window.dispatchEvent(new Event("ductura:appearance-close"));
     else back();
   }}>
   <header>{!index&&<button type="button" className={s.previous} onClick={back} aria-label="Natrag">‹</button>}
    <strong>Sve postavke</strong>
    <button className={s.appearance} type="button" data-look="" title="Otvori Izgled uz postavke" onClick={e=>launch(e.currentTarget,"")}><RailArt name="theme" className={s.art}/>Izgled</button>
    <button type="button" className={s.close} onClick={close} aria-label="Zatvori postavke"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16" /></svg><span>Zatvori</span></button></header>
   <div className={s.body} data-detail={!!detail}>
    <nav ref={nav} aria-label="Kategorije postavki">
     <div className={s.layouts} role="group" aria-label="Prikaz postavki">
       {layouts.map(([id,label,d])=><button type="button" key={id} aria-label={label} title={label} aria-pressed={layout===id} onClick={()=>{
         setLayout(id);
         try{localStorage.setItem(layoutKey,id);}catch{/* Preference lasts until close. */}
       }}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d={d}/></svg></button>)}
     </div>
     <label className={s.find}><RailArt name="search" className={s.art}/><input ref={input} type="search" aria-label="Traži postavke" placeholder="Traži postavke" value={query} onChange={e=>search(e.target.value)}
       onKeyDown={e=>{if(e.key==="Enter"&&matches[0])visit(matches[0].i);}}/></label>
     <div className={s.categories}>{matches.map(({label,icon,i})=><button type="button" key={label} aria-label={label} aria-current={tab===i?"true":"false"} onClick={()=>visit(i)}>
       <RailArt name={icon} className={s.art}/>{label}
     </button>)}
     </div>
     {!matches.length&&<p role="status">Nema rezultata</p>}
    </nav>
    <section ref={list} hidden={!!detail} className={s.list} data-side={tab>0&&tab<5?"":undefined} key={tab}><h2 tabIndex={-1}>{categories[tab]![0]}</h2>{contents[tab]}
     {sample&&<p role="status">{sample} · Ova je opcija dostupna u prijavljenoj aplikaciji. Ovdje koristiš ogledni račun.</p>}
    </section>
    {panel&&<div className={s.detail} ref={region} role="region" aria-label={detail?.label} tabIndex={-1} inert={!detail}>
      <div className={s.heading} data-side={detail?.id==="postavke-ime"||detail?.id==="postavke-prikazi"?"":undefined}>
        <button type="button" onClick={()=>open(null)} aria-label={"Natrag na "+categories[tab]![0]}><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5 7 10l5 5"/></svg></button>
        <div><p aria-hidden="true">{categories[tab]![0]}</p><h2>{detail?.label}</h2></div>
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
