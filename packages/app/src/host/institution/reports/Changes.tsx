"use client";
import { Button, Dialog, Select } from "@ductura/ui";
import { createApi, type Input } from "@/client/api";
import { useRef, useState, type ReactNode } from "react";
import { Disclosure } from "./Report";

type Change = { title: string; detail: string; disabled: boolean; children: ReactNode;
  save: () => Promise<{ok:boolean; status?:number}>; reload: (message:string)=>void };

function Confirm({title, detail, disabled, children, save, reload}: Change) {
  const [open, ask] = useState(false);
  const [busy, wait] = useState(false);
  const safe = useRef<HTMLButtonElement>(null);
  const sending = useRef(false);
  async function send() {
    if (sending.current || disabled) return;
    sending.current = true;
    wait(true);
    try {
      const result = await save();
      reload(result.ok ? "Spremljeno." : result.status === 409
        ? "Izmjena nije dopuštena. Provjerite osvježene podatke."
        : "Spremanje nije potvrđeno. Provjerite podatke i ovlasti.");
    } catch { reload("Ishod nije poznat. Prije novog pokušaja provjerite podatke."); }
  }
  return <Disclosure label={title}>
    {children}
    <Button disabled={disabled || busy} onClick={()=>ask(true)}>Pregledaj promjenu</Button>
    <Dialog open={open} title={title} initialFocus={safe} dismissible={!busy} onClose={()=>ask(false)}
      actions={<><Button tone="secondary" ref={safe} disabled={busy} onClick={()=>ask(false)}>Odustani</Button>
        <Button busy={busy} disabled={disabled} onClick={()=>void send()}>Potvrdi</Button></>}>
      <p>{detail}</p>
    </Dialog>
  </Disclosure>;
}
type Option = {value:string; label:string};
export function AssignUnit({options, current, title, year, courseId, reload}: {
  options: Option[]; current:string; title:string; year:string; courseId:string; reload:Change["reload"];
}) {
  const [choice, choose] = useState(current);
  const option = options.find(o=>o.value===choice);
  const university = choice === "@university";
  return <Confirm title="Promijeni izvođača" detail={title + " (" + year + ") — " + option?.label}
    disabled={!option || choice===current} reload={reload}
    save={()=>createApi()("institution.admin-course-unit.put",{params:{courseId}, query:undefined,
      body:{unitId:university ? null : choice, runByUniversity:university}})}>
    <Select label="Izvođač kolegija" value={option ? choice : ""} options={[{value:"",label:"Odaberite izvođača"}, ...options]}
      onChange={event=>choose(event.target.value)} />
  </Confirm>;
}

type Study = Input<"institution.study-status.post">["body"];
const levels = { undergraduate: "Prijediplomski studij", graduate: "Diplomski studij", integrated: "Integrirani studij" };
const years = Array.from({length:8},(_,i)=>({label:String(i+1),value:String(i+1)}));
export function ConfirmStudy({userId, name, initial, reload}: { userId:string; name:string; initial:Study|null; reload:Change["reload"] }) {
  const [level,setLevel] = useState<Study["studyLevel"]|undefined>(initial?.studyLevel);
  const [year,setYear] = useState(initial?.yearOfStudy);
  const [duration,setDuration] = useState(initial?.programYears);
  return <Confirm title="Potvrda statusa studenta" reload={reload}
    disabled={!level || !year || !duration || year>duration || (level===initial?.studyLevel && year===initial?.yearOfStudy && duration===initial?.programYears)}
    detail={name + " — " + (level && levels[level]) + ", godina studija " + year + " od " + duration}
    save={()=>createApi()("institution.study-status.post",{params:{userId},query:undefined,
      body:{studyLevel:level!,yearOfStudy:year!,programYears:duration!}})}>
    <Select label="Razina studija" options={[{value:"",label:"Odaberite razinu"},...Object.entries(levels).map(([value,label])=>({value,label}))]}
      value={level ?? ""} onChange={e=>setLevel(e.target.value as Study["studyLevel"])} />
    <Select label="Trajanje studija" options={[{value:"",label:"Broj godina"},...years]} value={String(duration ?? "")} onChange={e=>setDuration(Number(e.target.value)||undefined)} />
    <Select label="Godina studija" options={[{value:"",label:"Odaberite godinu"},...years]} value={String(year ?? "")} onChange={e=>setYear(Number(e.target.value)||undefined)} />
    {year && duration && year>duration && <p role="alert">Godina studija ne može biti veća od trajanja studija.</p>}
  </Confirm>;
}
