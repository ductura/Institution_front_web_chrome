"use client";
import { lazy, Suspense, useState } from "react";
import { appHref } from "@/components/index";
import { createApi } from "@/client/api";
import { pageSlotsCall } from "@/client/consultation-slots";
import { useHost } from "../../context";
import { readStudentHistory } from "../submission/history/contract";
import look from "../look/look.module.css";
import { useRead } from "./Overview";

const Consult = lazy(() => import("../../editor/work/consult/ConsultSlots").then(m=>({default:m.ConsultSlots})));
const History = lazy(() => import("../submission/history/MySubmissions"));
const Grade = lazy(() => import("../rubric/StudentGrade").then(m=>({default:m.StudentGrade})));
const Assessment = lazy(() => import("../rubric/PublishedAssessment").then(m=>({default:m.PublishedAssessment})));

function Receipts({id}:{id:string}){
  const {base}=useHost();
  const [attempt,retry]=useState(0);
  const {notice,value}=useRead(()=>readStudentHistory(createApi(),id),String(attempt));
  if(!value)return notice;
  if(value.kind==="session-expired")return <p role="alert">Prijava je istekla.</p>;
  return <History assignmentId={id} historyCall={createApi} read={value} receiptHref={appHref(base,"/student/radni-prostor/"+encodeURIComponent(id)+"/predaja/potvrda")} onRetry={()=>retry(n=>n+1)}/>;
}

export default function WorkActions({id,workId,submitted}:{id:string;workId?:string|undefined;submitted:boolean}){
  const {base}=useHost();
  const [active,pick]=useState("");
  const here=appHref(base,"/student/moji-radovi");
  const peer="/student/zadatak/"+encodeURIComponent(id)+"/recenzija-radova";
  function button(label:string){
    return <button type="button" className={look.btn} aria-expanded={active===label} onClick={()=>pick(active===label?"":label)}>{label}</button>;
  }
  return <div>
    <div className={look.under}>
      {workId?button("Objavljena ocjena"):null}
      {button("Moje predaje")}
      {workId?button("Konzultacije"):null}
      <a className={look.link} href={appHref(base,peer)}>Dodijeljene recenzije</a>
      <a className={look.link} href={appHref(base,peer+"/primljene")}>Primljene recenzije</a>
    </div>
    <Suspense fallback={<p role="status">Učitavanje…</p>}>
      {active==="Moje predaje"?<Receipts key={id} id={id}/>:null}
      {workId&&active==="Konzultacije"?<Consult documentId={workId} role="student" call={pageSlotsCall} readOnly={submitted}/>:null}
      {workId&&active==="Objavljena ocjena"?<><Grade documentId={workId} here={here}/><Assessment documentId={workId} assignmentId={id} here={here}/></>:null}
    </Suspense>
  </div>;
}
