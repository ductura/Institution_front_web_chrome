import { useMemo, useState } from "react";
import { Button, Select, TextArea } from "@ductura/ui";
import type { Input } from "@/client/api";
import type { CriteriaCall } from "@/client/teacher-working-criteria";
import { ConsultCriteria } from "../../../editor/work/consult/ConsultCriteria";
import type { Call } from "./port";
import type { Bound } from "../shown-submission";

type Props = {call:Call; documentId:string; bound:Bound};
export function WorkingTools({call,documentId,bound}:Props) {
  const [open,set] = useState(false);
  const guarded = useMemo<CriteriaCall>(()=>async (id,input)=>{
    if (id==="teacher.working-criteria.get") return call(id,{params:{documentId},query:undefined,body:undefined});
    const criterionId=input.params.criterionId;
    if (!criterionId || !input.body) return {ok:false,status:422,code:"invalid"};
    return call("teacher.working-criterion-for-submission.put",{params:{documentId,criterionId},query:undefined,
      body:{...input.body,expectedSubmissionId:bound}});
  },[call,documentId,bound]);
  return <details onToggle={e=>set(e.currentTarget.open)}><summary>Radni kriteriji</summary>
    {open && <ConsultCriteria documentId={documentId} role="teacher" call={guarded} />}</details>;
}

type Examples = Input<"teacher.work-rubric-examples-for-submission.put">["body"]["examples"];
export function CriterionTools({call,documentId,bound,criterionId,version}:Props & {criterionId:string;version:number}) {
  const [items,set] = useState<Examples|null>(null);
  const [message,say]=useState("");
  const [busy,wait]=useState(false);
  const [kind,pick]=useState<"problem"|"good">("good");
  const [title,name]=useState(""), [text,edit]=useState(""), [why,explain]=useState("");
  async function run(add:boolean) {
    if (busy) return;
    wait(true); say("");
    try {
      const read=await call("teacher.work-rubric-aids.get",{params:{documentId},query:undefined,body:undefined});
      const held=read.ok && read.body.rubricVersion===version ? read.body.criteria.find(c=>c.criterionId===criterionId)?.examples : undefined;
      if (!held) {say("Primjeri nisu dostupni. Provjerite verziju rubrike.");return;}
      if (!add) {set(held);return;}
      if (!items || JSON.stringify(held)!==JSON.stringify(items)) {say("Primjeri su promijenjeni. Osvježite ih prije spremanja.");return;}
      const examples=[...items,{kind,title:title.trim(),text:text.trim(),why:why.trim()}];
      const saved=await call("teacher.work-rubric-examples-for-submission.put",{params:{documentId,criterionId},query:undefined,
        body:{examples,expectedSubmissionId:bound}});
      if (!saved.ok || saved.body.criterionId!==criterionId) {say(!saved.ok && saved.status===409 ? "Predaja se promijenila. Ponovno otvorite rad." : "Spremanje nije potvrđeno. Osvježite primjere.");return;}
      set(saved.body.examples);name("");edit("");explain("");say("Primjer je spremljen.");
    } catch {say("Osvježite primjere i provjerite sadržaj.");}
    finally {wait(false);}
  }
  return <details><summary>Primjeri uz kriterij</summary>
    <Button disabled={busy} onClick={()=>void run(false)}>{items?"Osvježi primjere":"Prikaži primjere"}</Button>
    {items?.map((e,i)=><p key={i}><strong>{e.title}</strong> · {e.text} · {e.why}</p>)}
    {items && items.length<8 && <fieldset disabled={busy}><legend>Novi primjer</legend>
      <Select label="Vrsta primjera" value={kind} onChange={e=>pick(e.target.value==="good"?"good":"problem")}
        options={[{value:"good",label:"Dobar primjer"},{value:"problem",label:"Za doradu"}]} />
      <TextArea rows={1} label="Naslov" maxLength={100} value={title} onChange={e=>name(e.target.value)} />
      <TextArea rows={2} label="Primjer" maxLength={1600} value={text} onChange={e=>edit(e.target.value)} />
      <TextArea rows={2} label="Obrazloženje" maxLength={1200} value={why} onChange={e=>explain(e.target.value)} />
      <Button disabled={busy||!title.trim()||!text.trim()||!why.trim()} onClick={()=>void run(true)}>Dodaj primjer</Button>
    </fieldset>}
    <p role="status">{message}</p>
  </details>;
}
