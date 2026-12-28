"use client";
import {useEffect,useRef,useState} from "react";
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
export function AccountCenter({profile,links,name,role,preview,close}:{profile:Link;links:readonly Link[];name:string;role:string;preview:boolean;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [tab,select]=useState(0);
 const [query,search]=useState("");
 const [sample,show]=useState("");
 useEffect(()=>{const d=ref.current!;d.showModal();return ()=>d.close();},[]);
 function look(title:string,section=""){
   return <button type="button" onClick={()=>{close();requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent("ductura:appearance",{detail:section})));}}>{title}<span aria-hidden="true">→</span></button>;
 }
 function link(label:string,id:string,href=profile.href+"#postavke-"+id){
   return <a key={href} href={href} onClick={event=>{
     if(preview){event.preventDefault();event.stopPropagation();show(label);return;}
     close();
   }}>{label}<span aria-hidden="true">↗</span></a>;
 }
 const contents=[
  <><strong>{name}</strong><p>{role}</p>{link("Fotografija i status","ime")}{link("Zadani prikazi","prikazi")}{look("Izgled na ovom uređaju","Moj račun")}</>,
  <>{look("Sve postavke izgleda")}{look("Pozadina","Pozadina")}{look("Tipografija","Tipografija")}{look("Widgeti i prozori","Widgeti i prozori")}</>,
  <>{look("Prikaz obavijesti","Obavijesti")}{link("Postavke primanja","obavijesti")}</>,
  <><p>Pregledaj svoja prava i odaberi koje postavke prenosiš na račun.</p>{links.filter(l=>l.href.includes("moja-prava")).map(l=>link(l.label,"",l.href))}{look("Prijenos postavki","Moj račun")}</>,
  <><p>Dodatna potvrda prijave ovisi o dostupnosti za tvoj račun. Popis aktivnih prijava još nije dostupan.</p>{link("Dodatna potvrda prijave","potvrda")}</>,
  <><p>Jezik preglednika · {navigator.language}</p><p>Vremenska zona uređaja · {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>{link("Regionalne postavke","regija")}</>,
  <>{look("Čitljivost, kontrast i fokus","Pristupačnost")}{links.filter(l=>l.href.includes("pristupacnost")).map(l=>link(l.label,"",l.href))}</>,
  <><strong>Ovaj preglednik</strong><p>Ovdje možeš upravljati prijenosom izgleda. Popis drugih uređaja još nije dostupan.</p>{look("Sinkronizacija","Sinkronizacija")}</>,
  <>{link("Tipkovnički prečaci","precaci")}{look("Pametne radnje","Pametne radnje")}</>,
  <>{links.filter(l=>!l.href.includes("moja-prava")&&!l.href.includes("pristupacnost")).map(l=>link(l.label,"",l.href))}{look("Otvori izgled i vodič")}<p>Za prijavu problema odaberi „Prijavi problem” u izborniku računa.</p></>
 ];
 const matches=categories.map(([label,path],i)=>({label,path,i})).filter(c=>c.label.toLocaleLowerCase("hr").includes(query.trim().toLocaleLowerCase("hr")));
 return <dialog ref={ref} className={s.center} aria-label="Korisničke postavke" onCancel={e=>{e.preventDefault();close();}}>
   <header><strong>Postavke</strong><button type="button" onClick={close} aria-label="Zatvori postavke">×</button></header>
   <div className={s.body}>
    <nav aria-label="Kategorije postavki">
     <input type="search" aria-label="Traži postavke" placeholder="Traži postavke" value={query} onChange={e=>search(e.target.value)}/>
     {matches.map(({label,path,i})=><button type="button" key={label} aria-current={tab===i?"true":undefined} onClick={()=>{select(i);show("");}}>
       <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round"><path d={path}/></svg>{label}
     </button>)}
     {!matches.length&&<p>Nema rezultata</p>}
    </nav>
    <section key={tab}><h2>{categories[tab]![0]}</h2>{contents[tab]}
     {sample&&<p role="status">{sample} · Ova je opcija dostupna u prijavljenoj aplikaciji. Ovdje koristiš ogledni račun.</p>}
    </section>
   </div>
 </dialog>;
}
