"use client";
import { createApi } from "@/client/api";
import { appHref } from "@/components/index";
import { useHost } from "../../context";
import { useReturnState } from "../../shared/return-state";
import { useRegion } from "../../settings/region/use-region";
import look from "../look/look.module.css";
import { none, Overview, Select, useRead } from "./Overview";

const states={requested:"Poslano",pending:"Čeka odluku",approved:"Odobreno",declined:"Odbijeno",rejected:"Odbijeno",withdrawn:"Povučeno",received:"Zaprimljeno",answered:"Odgovoreno",corrected:"Ispravljeno"};
type Entry={id:string;title:string;kind:string;at:string;path:string};
export async function readRequests(assignmentId:string,documentId:string,call=createApi()){
  const parts:Promise<Entry[]>[]=[];
  if(!assignmentId){
    parts.push(call("mentorship.student-requests.get",none).then(r=>{
      if(!r.ok)throw r.status;
      return r.body.requests.map(x=>({id:x.requestId,title:x.teacherName?[x.teacherName.givenName,x.teacherName.familyName].join(" "):"Mentorstvo",
        kind:states[x.state],at:x.requestedAt,path:"/student/zahtjev-za-mentorstvo"}));
    }));
    parts.push(call("student.deletion-requests.get",none).then(r=>{
      if(!r.ok)throw r.status;
      return r.body.requests.map(x=>({id:x.requestId,title:"Brisanje rada",kind:states[x.state],at:x.createdAt,path:"/student/moji-radovi/brisanje"}));
    }));
  }else{
    parts.push(call("student.extension-requests-second.get",{...none,params:{assignmentId}}).then(r=>{
      if(!r.ok)throw r.status;
      return r.body.requests.map(x=>({id:x.id,title:x.kind==="extension"?"Produljenje roka":"Naknadna predaja",kind:states[x.state],
        at:x.createdAt,path:"/student/zadatak/"+encodeURIComponent(assignmentId)}));
    }));
    if(documentId)parts.push(call("student.assessment-objections.get",{...none,params:{documentId}}).then(r=>{
      if(!r.ok)throw r.status;
      return r.body.objections.map(x=>({id:x.id,title:"Prigovor",kind:states[x.state],at:x.createdAt,
        path:"/student/radni-prostor/"+encodeURIComponent(assignmentId)+"/povratno"}));
    }));
  }
  const results=await Promise.allSettled(parts);
  for(const r of results)if(r.status==="rejected"&&r.reason===401)throw r.reason;
  const ok=results.flatMap(r=>r.status==="fulfilled"?[r.value]:[]);
  if(!ok.length)throw 503;
  return {partial:ok.length<parts.length,entries:ok.flat().sort((a,b)=>b.at.localeCompare(a.at))};
}

export default function Requests(){
  const {base}=useHost();
  const region=useRegion("hr");
  const [chosen,pick]=useReturnState("requests-task","");
  const targets=useRead(async()=>{
    const api=createApi();
    const [list,works]=await Promise.all([api("student.assignments.get",none),api("student-work.works.get",none)]);
    if(!list.ok)throw list.status;
    if(!works.ok)throw works.status;
    const assignments=new Map<string,string>();
    for(const c of list.body.courses)for(const a of c.assignments)assignments.set(a.id,c.name+" — "+a.title);
    return {assignments,docs:new Map(works.body.works.map(w=>[w.assignmentId,w.workId]))};
  });
  const task=chosen&&targets.value&&!targets.value.assignments.has(chosen)?"":chosen;
  const documentId=targets.value?.docs.get(task)??"";
  const {value,notice}=useRead(()=>readRequests(task,documentId),task+"-"+documentId);
  const rows=(value?.entries??[]).map(x=>({...x,note:region.dateTime(x.at),action:<a className={look.link} href={appHref(base,x.path)}>Otvori</a>}));
  return <Overview title="Moji zahtjevi" sub="Za produljenja roka i prigovore odaberite zadatak." ready={!!value&&!value.partial}
    rows={rows} empty="Nema zahtjeva za ovaj odabir." tools={<Select label="Mentorstvo i brisanje radova" options={targets.value?.assignments??new Map()} value={task} change={pick}/>}
    notice={<>{targets.notice}{notice}{value?.partial?<p role="status">Dio zahtjeva nije dostupan. Popis može biti nepotpun.</p>:null}</>}/>;
}
