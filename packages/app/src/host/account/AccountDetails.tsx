"use client";
import {useEffect, useState} from "react";
import {Button} from "@ductura/ui";
import {appHref} from "@/components/shell/nav";
import {useHost} from "../context";
import {secondFactorPort, type StateRead} from "../auth/second-factor";
import {myRightsMessages as rights} from "../public/my-rights/messages.hr";
import {Pane} from "../settings/pane/Pane";
import pane from "../settings/pane/settings.module.css";
import {FEW_CODES} from "./SecondFactorSettings";
import {PersonalTools} from "./PersonalTools";

export const accountDetails = {
  podaci:"Moji podaci", prava:"Moja prava", pohrana:"Podaci na uređaju",
  zahtjevi:"Povijest zahtjeva", upravljanje:"Upravljanje podacima",
  sigurnost:"Pregled sigurnosti", prijava:"Načini prijave", povjerenje:"Pouzdani uređaji",
  povijest:"Povijest prijava", upozorenja:"Sigurnosna upozorenja", odjava:"Zaključavanje i odjava"
};
export type Detail = keyof typeof accountDetails;

function StorageUsage(){
  const [usage, setUsage]=useState<number|null>();
  useEffect(()=>{
    let live=true;
    async function estimate(){
      try {
        const value=await navigator.storage?.estimate?.();
        if(live)setUsage(value?.usage??null);
      } catch { if(live)setUsage(null); }
    }
    void estimate();
    return ()=>{live=false;};
  },[]);
  return <>
    <p role="status">{usage===undefined?"Provjeravam pohranu…":usage===null?"Preglednik ne prikazuje zauzeće pohrane.":
      new Intl.NumberFormat("hr-HR",{maximumFractionDigits:2}).format(usage/1048576)+" MB u ovom pregledniku"}</p>
    <p>Procjena obuhvaća cijelo web-mjesto i sve račune u ovom pregledniku. Prije uklanjanja podataka provjeri jesu li promjene u radovima spremljene.</p>
  </>;
}

function Protection({alerts}:{alerts:boolean}){
  const [read,setRead]=useState<StateRead>();
  const [revision,retry]=useState(0);
  useEffect(()=>{
    let live=true;
    void secondFactorPort().read().then(value=>{if(live)setRead(value);});
    return ()=>{live=false;};
  },[revision]);
  if(!read)return <p role="status">Provjeravam stanje računa…</p>;
  if(read.kind!=="ready")return <><p role="status">Stanje zaštite trenutačno nije dostupno.</p>
    <Button onClick={()=>{setRead(undefined);retry(n=>n+1);}}>Pokušaj ponovno</Button></>;
  const state=read.state;
  const warnings=[
    state.locked && "Dodatna potvrda je zaključana.",
    state.totp==="pending" && "Postavljanje aplikacije za potvrdu nije dovršeno.",
    state.required && !state.confirmed && "Ova sesija čeka obveznu dodatnu potvrdu.",
    state.totp==="active" && state.recoveryCodesLeft<=FEW_CODES && "Preostalo je malo rezervnih kodova. U dodatnoj potvrdi možeš izraditi nove."
  ].filter(Boolean);
  return <>
    {!alerts&&<dl>
      <dt>Aplikacija za potvrdu</dt><dd>{{active:"Uključena",pending:"Postavljanje u tijeku",none:"Nije uključena"}[state.totp]}</dd>
      <dt>Sigurnosni ključ</dt><dd>{state.webauthn?"Registriran":"Nije registriran"}</dd>
      {state.totp==="active"&&<><dt>Preostali rezervni kodovi</dt><dd>{state.recoveryCodesLeft}</dd></>}
    </dl>}
    {warnings.length ? warnings.map(item=><p key={String(item)}>{item}</p>) : <p>Nema upozorenja za dodatnu potvrdu.</p>}
    {alerts&&<p>Ovdje se prikazuje trenutačno stanje dodatne potvrde. Zapisi o neuspješnim prijavama nisu dostupni.</p>}
  </>;
}

function RequestText({history,contact}:{history:boolean;contact:string}){
  const [kind,choose]=useState("Ispravak podataka");
  const [area,limit]=useState("Ime i prezime");
  const [copied,result]=useState("");
  const message=history?"Molim informaciju o statusu mojeg ranije predanog zahtjeva za osobne podatke.":"Molim upute za sljedeći zahtjev vezan uz moj račun u Ducturi — "+kind.toLocaleLowerCase("hr")+". Područje: "+area.toLocaleLowerCase("hr")+".";
  return <>
    <p>{history?"U aplikaciji nema evidencije predanih zahtjeva. Za provjeru statusa obrati se nadležnoj službi.":"Zahtjev predaješ izravno nadležnoj službi ustanove."}</p>
    <p><strong>{contact}</strong></p>
    {!history&&<label className={pane.asked}>Vrsta zahtjeva <select value={kind} onChange={e=>{choose(e.target.value);result("");}}>
      {["Uvid u podatke","Ispravak podataka","Brisanje podataka","Izvoz podataka"].map(option=><option key={option}>{option}</option>)}
    </select></label>}
    {!history&&<label className={pane.asked}>Područje <select value={area} onChange={e=>{limit(e.target.value);result("");}}>
      {["Ime i prezime","Kontaktni podaci","Kolegiji","Aktivnost u aplikaciji","Sudjelovanje u recenzijama","Ostali osobni podaci"].map(option=><option key={option}>{option}</option>)}
    </select></label>}
    <p>{message}</p>
    <Button onClick={async()=>{try {await navigator.clipboard.writeText(message);result("Tekst je kopiran. Zahtjev još nije poslan.");}
      catch {result("Označi i kopiraj tekst iznad gumba.");}}}>Kopiraj tekst za službu</Button>
    <p role="status">{copied}</p>
  </>;
}

export function AccountDetails({id,name}:{id:Detail;name:string|null}){
  const {base,role,institution}=useHost();
  const contact=role==="student"?"Referada fakulteta":role==="teacher"?"Nadležna služba za nastavnike":"Nadležna služba ustanove";
  return <Pane title={accountDetails[id]}>
    {id==="podaci"&&<dl>
      {name&&<><dt>Ime i prezime</dt><dd>{name}</dd></>}
      {role&&<><dt>Uloga</dt><dd>{{student:"Student",teacher:"Nastavnik",admin:"Administrator"}[role]}</dd></>}
      {institution&&<><dt>Ustanova</dt><dd>{institution}</dd></>}
    </dl>}
    {id==="podaci"&&<p>Ime i ulogu vodi ustanova. Za ispravak otvori Upravljanje podacima.</p>}
    {id==="prava"&&<>
      {rights.sections.map(s=><details key={s.id}><summary>{s.heading}</summary><p>{s.text}</p></details>)}
      <p>{rights.pendingReview}</p><p>{contact}</p><a href={appHref(base,"/moja-prava")}>Otvori cijelu uputu</a>
    </>}
    {id==="pohrana"&&<StorageUsage/>}
    {(id==="zahtjevi"||id==="upravljanje")&&<RequestText history={id==="zahtjevi"} contact={contact}/>}
    {(id==="sigurnost"||id==="upozorenja")&&<Protection alerts={id==="upozorenja"}/>}
    {id==="prijava"&&<><h3>AAI@EduHr</h3><p>Za prijavu koristiš elektronički identitet svoje ustanove. Dodatnu potvrdu možeš provjeriti u postavkama sigurnosti.</p><h3>Problemi s pristupom</h3><p>Za povrat pristupa računu obrati se nadležnoj službi. {contact}.</p></>}
    {id==="povjerenje"&&<><p>Popis pouzdanih uređaja nije dostupan. Provjeri aktivne sesije i odjavi uređaje koje ne prepoznaješ.</p><PersonalTools section="sessions"/></>}
    {id==="povijest"&&<><p>Prikazane su samo još aktivne prijave. Završene i neuspješne prijave nisu dostupne.</p><PersonalTools section="history"/></>}
    {id==="odjava"&&<p>Zaključavanje izgleda čuva raspored sučelja. Prije odlaska s dijeljenog računala spremi rad i odjavi se.</p>}
  </Pane>;
}
