"use client";
import {useEffect,useState} from "react";
import {Button} from "@ductura/ui";
import {browserPinsStore,NOTICES_PREFIX} from "@/client/device-pins";
import {personKey} from "../shell/pins/pins";
import {useHost} from "../context";
import {appHref} from "@/components/shell/nav";

export function ReleaseNotes(){
 const {role,displayName,institutionSlug,accounts=[],base}=useHost();
 const [last,show]=useState<string|null>(null);
 const [failed,fail]=useState(false);
 const key=role&&displayName?NOTICES_PREFIX+"novosti."+personKey({role,displayName,institutionSlug:institutionSlug??null}):null;
 useEffect(()=>{
   show(null);fail(false);
   if(key)try{show(browserPinsStore()?.getItem(key)??null);}catch{fail(true);}
 },[key]);
 function mark(){
   const stamp=new Date().toISOString();
   const store=browserPinsStore();
   if(key && store)try{store.setItem(key,stamp);show(stamp);fail(false);return;}catch{}
   fail(true);
 }
 const technical=accounts.some(a=>a==="network_engineer"||a==="institution_admin");
 return <section>
 <h3>Što je novo</h3>
 <p>Usporedite favorite na uređaju i računu, provjerite aktivne sesije i pratite svoje prijave problema.</p>
 {role==="student"&&<p><a href={appHref(base,"/student/moji-materijali")}>Moji materijali</a> i <a href={appHref(base,"/student/moji-zahtjevi")}>Moji zahtjevi</a> sada objedinjuju sve kolegije.</p>}
 {role==="teacher"&&<p>U kolegiju otvorite radne ocjene. U pregledu „Što danas” filtrirajte radove i prigovore.</p>}
 {role==="admin"&&<p>Pregledajte <a href={appHref(base,"/ustanova/pravila-ai")}>pravila umjetne inteligencije</a> te rokove ovlasti u Korisnicima.</p>}
 {technical&&<p><a href={appHref(base,"/operater/upute")}>Upute za operatere</a></p>}
 {key&&<Button tone="quiet" onClick={mark}>Označi kao pročitano</Button>}
 <p role="status">{failed?"Datum čitanja nije moguće spremiti na ovom uređaju.":last&&Number.isFinite(Date.parse(last))?"Zadnje čitanje na ovom uređaju "+new Date(last).toLocaleString("hr-HR",{timeZone:"Europe/Zagreb"}):""}</p>
 </section>;
}
