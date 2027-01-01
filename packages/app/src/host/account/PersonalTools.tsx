"use client";
import { useState } from "react";
import { Button, Dialog } from "@ductura/ui";
import { createApi, downloadOwnData } from "@/client/api";
import { appHref } from "@/components/shell/nav";
import { usePins } from "../shell/pins/PinsContext";
import { Pane } from "../settings/pane/Pane";
import { useHost } from "../context";
import { useRegion } from "../settings/region/use-region";
import type { Pin } from "../shell/pins/pins";

const empty = { params: undefined, query: undefined, body: undefined };
type Device = {sessionId:string; issuedAt:string; current:boolean; browser:string; platform:string; lastSeenAt:string};
function deviceLabel(device:Device) {
  const title=(text:string)=>text[0]?.toLocaleUpperCase("hr")+text.slice(1);
  const known:Record<string,string>={ios:"iOS",macos:"macOS",chromeos:"ChromeOS",unknown:"Nepoznato",other:"Ostalo"};
  return [device.browser,device.platform].map(text=>known[text]??title(text)).join(", ");
}
export function PersonalTools({section}:{section?:"privacy"|"sessions"|"history"}={}) {
  const { base } = useHost();
  const { dateTime } = useRegion("hr");
  const pins = usePins();
  const [devices, setDevices] = useState<Device[]>();
  const [saved, setSaved] = useState<Pin[]>();
  const [confirm, ask] = useState<Device|"sessions"|"local"|"remote"|null>(null);
  const [busy, setBusy] = useState(false);
  const [message, say] = useState("");
  async function run(action: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    say("Pričekajte…");
    try { say(await action()); }
    catch { say("Radnja nije uspjela. Provjerite vezu i pokušajte ponovno."); }
    finally { setBusy(false); }
  }
  async function sessions() {
    setDevices(undefined);
    const r = await createApi()("profile.sessions.get", empty);
    if (!r.ok) throw new Error(r.code);
    setDevices(r.body.sessions);
    return "";
  }
  async function loadPins() {
    setSaved(undefined);
    const r = await createApi()("me.pins.get", empty);
    if (!r.ok || r.body.pins.some(p => !/^\/(?!\/)/.test(p.href) || p.href.includes("\\"))) throw new Error("pins");
    setSaved(r.body.pins);
    return "";
  }
  async function apply() {
    ask(null);
    if (confirm && typeof confirm==="object") {
      if(confirm.current || !devices?.includes(confirm))throw new Error("session");
      const r=await createApi()("profile.session-close.post",{...empty,params:{sessionId:confirm.sessionId}});
      if(!r.ok)throw new Error(r.code);
      setDevices(list=>list?.filter(item=>item.sessionId!==confirm.sessionId));
      return "Uređaj je odjavljen.";
    }
    if (confirm === "sessions") {
      const r = await createApi()("profile.sessions-close-others.post", empty);
      if (!r.ok) throw new Error(r.code);
      setDevices(undefined);
      return "Broj zatvorenih sesija: " + r.body.closed;
    }
    if (!pins?.replace || !saved) throw new Error("pins");
    if (confirm === "local") pins.replace(saved);
    else if (confirm === "remote") {
      const current = await createApi()("me.pins.get", empty);
      if (!current.ok) throw new Error(current.code);
      if (JSON.stringify(saved) !== JSON.stringify(current.body.pins)) {
        setSaved(undefined);
        return "Popis na računu se promijenio. Ponovno usporedite popise.";
      }
      const result = await createApi()("me.pins.put", {...empty, body:{pins:[...pins.pins]}});
      if (!result.ok) throw new Error(result.code);
      setSaved(result.body.pins);
    }
    return "Favoriti su spremljeni.";
  }
  return <Pane title={section==="privacy"?"Izvoz podataka":section==="history"?"Povijest prijava":section==="sessions"?"Prijavljeni uređaji":"Sigurnost i podaci"}>
    {section!=="privacy" && <>
    {!section && <h3>Aktivne sesije</h3>}
    <p><Button tone="secondary" disabled={busy} onClick={()=>void run(sessions)}>{devices?"Osvježi popis":"Prikaži uređaje"}</Button></p>
    {devices?.length===0&&<p>Nema aktivnih sesija.</p>}
    {devices?.slice().sort((a,b)=>Date.parse(b.issuedAt)-Date.parse(a.issuedAt)).map(d=>
      <details key={d.sessionId}>
        <summary>{deviceLabel(d)}{d.current?" (ovaj uređaj)":""}, {dateTime(d.issuedAt)}</summary>
        <p>Zadnja aktivnost {dateTime(d.lastSeenAt)}</p>
        {!d.current && section!=="history" && <Button tone="secondary" disabled={busy} onClick={()=>ask(d)}>Odjavi uređaj</Button>}
      </details>)}
    {section!=="history" && devices?.some(d=>!d.current) && <Button tone="secondary" disabled={busy} onClick={()=>ask("sessions")}>Odjavi ostale uređaje</Button>}
    </>}
    {!section && pins?.replace && <><h3>Favoriti</h3><p>Usporedite prikvačena mjesta na ovom uređaju s popisom na računu.</p>
    <Button disabled={busy} onClick={()=>void run(loadPins)}>Usporedi popise</Button>
    {saved && <><p>Uređaj, {pins.pins.map(p=>p.label).join(", ") || "Prazno"}</p>
    <p>Račun, {saved.map(p=>p.label).join(", ") || "Prazno"}</p>
    <div className="acts"><Button disabled={busy} onClick={()=>ask("local")}>Preuzmi s računa</Button>
    <Button disabled={busy} onClick={()=>ask("remote")}>Spremi na račun</Button></div></>}</>}
    {section!=="history" && section!=="sessions" && <>{!section && <h3>Privatnost</h3>}<p><a href={appHref(base,"/moja-prava")}>Moja prava</a></p>
    <Button disabled={busy} onClick={()=>void run(async()=>{
      const {downloadBlob}=await import("../../../../../src/components/editor/EarlierDraft");
      const archive = await downloadOwnData();
      downloadBlob(archive, "moji-podaci.zip");
      return "Preuzimanje je pokrenuto.";
    })}>Preuzmi svoje podatke</Button></>}
    <p role="status">{message}</p>
    <Dialog open={confirm!==null} title={confirm&&typeof confirm==="object"?"Odjaviti uređaj?":confirm==="sessions"?"Odjaviti ostale uređaje?":"Zamijeniti popis favorita?"} onClose={()=>ask(null)}
      actions={<><Button tone="secondary" onClick={()=>ask(null)}>Odustani</Button><Button disabled={busy} onClick={()=>void run(apply)}>Potvrdi</Button></>}>
      <p>{confirm&&typeof confirm==="object"?deviceLabel(confirm)+", "+dateTime(confirm.issuedAt):confirm==="sessions"?"Ova sesija ostaje aktivna.":confirm==="local"?"Popis s računa zamijenit će favorite ovog uređaja.":"Popis s ovog uređaja zamijenit će favorite na računu."}</p>
    </Dialog>
  </Pane>;
}
