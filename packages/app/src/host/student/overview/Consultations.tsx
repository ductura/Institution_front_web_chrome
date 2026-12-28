"use client";
import { lazy, Suspense, useState } from "react";
import { createApi } from "@/client/api";
import { pageSlotsCall } from "@/client/consultation-slots";
import { appHref } from "@/components/index";
import type { Base } from "../../../bases";
import { rowRoute } from "../home/model";
import look from "../look/look.module.css";
import { Select, useRead } from "./Overview";
import styles from "./overview.module.css";

const Slots = lazy(()=>import("../../editor/work/consult/ConsultSlots").then(m=>({default:m.ConsultSlots})));
const Records = lazy(()=>import("../../editor/work/consult/ConsultRecords").then(m=>({default:m.ConsultRecords})));

function WorkPicker({base}:{base:Base}){
  const [id,pick] = useState("");
  const [records,change] = useState(false);
  const {value,notice} = useRead(async()=>{
    const result = await createApi()("student-work.works.get",{params:undefined,query:undefined,body:undefined});
    if(!result.ok)throw result.status;
    return result.body.works;
  });
  if(!value)return notice;
  if(!value.length)return <p role="status">Konzultacije su dostupne nakon početka rada.</p>;
  const work=value.find(w=>w.workId===id);
  return <>
    <div className={styles.tools}>
      <Select label="Odaberi rad" value={id} change={pick} options={new Map(value.map(w=>[w.workId,w.courseName+" · "+w.assignmentTitle]))}/>
      {work && <a className={look.link} href={appHref(base,rowRoute({id:work.assignmentId,kind:work.state==="submitted"?"predano":"rad"}))}>{work.state==="submitted"?"Otvori predaju":"Otvori rad"}</a>}
    </div>
    {work && <Suspense key={work.workId} fallback={<p role="status">Učitavanje…</p>}>
      <div className={styles.tools}>
        <button type="button" className={look.btn} aria-pressed={!records} onClick={()=>change(false)}>Termini</button>
        <button type="button" className={look.btn} aria-pressed={records} onClick={()=>change(true)}>Zapisnici i dogovori</button>
      </div>
      {records ? <Records documentId={work.workId} role="student" revision={work.revision}/> :
        <Slots documentId={work.workId} role="student" call={pageSlotsCall} readOnly={work.state==="submitted"}/>}
    </Suspense>}
  </>;
}

export function Consultations({base}:{base:Base}){
  const [open,toggle]=useState(false);
  return <section><button type="button" className={look.btn} aria-expanded={open} onClick={()=>toggle(!open)}>Moje konzultacije</button>
    {open && <WorkPicker base={base}/>}</section>;
}
