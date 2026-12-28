import { useState } from "react";
import { RowAction, Select } from "@ductura/ui";
import { createApi } from "@/client/api";
import { appHref } from "@/components/shell/nav";
import type { CalendarCall } from "./port";

type Work = { documentId:string; title:string };

function Records({ call, work, base }: { call:CalendarCall; work:Work; base:string }) {
  const [lines, set] = useState<string[] | null>(null);
  const [busy, wait] = useState(false);
  const read = async () => {
    wait(true);
    const input = {params:{documentId:work.documentId},query:undefined,body:undefined};
    const [slots,records] = await Promise.all([
      call("work.consultation-slots.get",input).catch(()=>null),
      call("work.consultation-records.get",input).catch(()=>null),
    ]);
    const result:string[] = [];
    if (!slots?.ok) result.push("Termini nisu dostupni.");
    else for (const slot of slots.body.slots) {
      const state = {requested:"Zahtjev",countered:"Prijedlog",confirmed:"Potvrđeno"}[slot.state];
      result.push(state + " · " + new Date(slot.startsAt).toLocaleString("hr-HR",{timeZone:"Europe/Zagreb"}));
    }
    if (!records?.ok) result.push("Zapisnici nisu dostupni.");
    else for (const record of records.body.records) result.push(record.heldOn + " · " + record.topic + " · " + record.agreement);
    set(result); wait(false);
  };
  return <div>
    <RowAction disabled={busy} onClick={()=>void read()}>Termini i zapisnici rada</RowAction>
    <RowAction href={appHref(base, "/nastavnik/rad/"+encodeURIComponent(work.documentId))}>Otvori rad</RowAction>
    {busy ? <p role="status">Učitavam…</p> : lines && (lines.length
      ? <ul>{lines.map((line,i)=><li key={i}>{line}</li>)}</ul> : <p role="status">Nema termina ni zapisnika.</p>)}
  </div>;
}

export function Consultations({client,base}:{client:(()=>CalendarCall)|undefined;base:string}) {
  const [works,set] = useState<Work[]>([]);
  const [message,say] = useState("");
  const [id,choose] = useState("");
  const [call] = useState(()=>client?.() ?? createApi());
  const read = async () => {
    say("Učitavam…");
    const result = await call("teacher.mentorships.get",{params:undefined,query:undefined,body:undefined}).catch(()=>null);
    if (!result?.ok) { say("Radovi nisu dostupni."); return; }
    const choices = result.body.works.flatMap(w => w.documentId && w.student
      ? [{documentId:w.documentId,title:w.title+" · "+w.student.givenName+" "+w.student.familyName}] : []);
    set(choices); say(choices.length ? "" : "Nema dostupnih mentoriranih radova.");
  };
  const work = works.find(w=>w.documentId===id);
  return <section aria-label="Konzultacije po radu">
    {!works.length && <RowAction disabled={message==="Učitavam…"} onClick={()=>void read()}>Odaberi mentorirani rad</RowAction>}
    {message && <p role="status">{message}</p>}
    {works.length>0 && <Select label="Mentorirani rad" value={id} placeholder="Odaberite rad" onChange={e=>choose(e.target.value)}
      options={works.map(w=>({value:w.documentId,label:w.title}))} />}
    {work && <Records key={id} call={call} work={work} base={base}/>}
  </section>;
}
