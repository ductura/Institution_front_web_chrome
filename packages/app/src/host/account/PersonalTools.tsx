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
type Device = {current:boolean; browser:string; platform:string; lastSeenAt:string};
export function PersonalTools({section}:{section?:"privacy"|"sessions"}={}) {
  const { base } = useHost();
  const { dateTime } = useRegion("hr");
  const pins = usePins();
  const [devices, setDevices] = useState<Device[]>();
  const [saved, setSaved] = useState<Pin[]>();
  const [confirm, ask] = useState<"sessions"|"local"|"remote"|null>(null);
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
    return r.body.sessions.length ? "" : "Nema aktivnih sesija.";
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
  return <Pane title={section==="privacy"?"Izvoz podataka":section==="sessions"?"Prijavljeni uređaji":"Sigurnost i podaci"}>
    {section!=="privacy" && <>
    <h3>Aktivne sesije</h3>
    <p><Button disabled={busy} onClick={()=>void run(sessions)}>Prikaži uređaje</Button></p>
    {devices?.map((d,i)=><p key={i}>{d.browser}, {d.platform}, {dateTime(d.lastSeenAt)} {d.current && " — Ovaj uređaj"}</p>)}
    {devices?.some(d=>!d.current) && <Button disabled={busy} onClick={()=>ask("sessions")}>Odjavi ostale uređaje</Button>}
    </>}
    {!section && pins?.replace && <><h3>Favoriti</h3><p>Usporedite prikvačena mjesta na ovom uređaju s popisom na računu.</p>
    <Button disabled={busy} onClick={()=>void run(loadPins)}>Usporedi popise</Button>
    {saved && <><p>Uređaj, {pins.pins.map(p=>p.label).join(", ") || "Prazno"}</p>
    <p>Račun, {saved.map(p=>p.label).join(", ") || "Prazno"}</p>
    <div className="acts"><Button disabled={busy} onClick={()=>ask("local")}>Preuzmi s računa</Button>
    <Button disabled={busy} onClick={()=>ask("remote")}>Spremi na račun</Button></div></>}</>}
    {section!=="sessions" && <><h3>Privatnost</h3><p><a href={appHref(base,"/moja-prava")}>Moja prava</a></p>
    <Button disabled={busy} onClick={()=>void run(async()=>{
      const {downloadBlob}=await import("../../../../../src/components/editor/EarlierDraft");
      const archive = await downloadOwnData();
      downloadBlob(archive, "moji-podaci.zip");
      return "Preuzimanje je pokrenuto.";
    })}>Preuzmi svoje podatke</Button></>}
    <p role="status">{message}</p>
    <Dialog open={confirm!==null} title={confirm==="sessions"?"Odjaviti ostale uređaje?":"Zamijeniti popis favorita?"} onClose={()=>ask(null)}
      actions={<><Button onClick={()=>ask(null)}>Odustani</Button><Button disabled={busy} onClick={()=>void run(apply)}>Potvrdi</Button></>}>
      <p>{confirm==="sessions"?"Ova sesija ostaje aktivna.":confirm==="local"?"Popis s računa zamijenit će favorite ovog uređaja.":"Popis s ovog uređaja zamijenit će favorite na računu."}</p>
    </Dialog>
  </Pane>;
}
