"use client";
import { createApi } from "@/client/api";
import { useReturnState } from "../../shared/return-state";
import { materialFilePath } from "../courses/weekly-plan/model";
import { readPlan } from "../courses/weekly-plan/port";
import look from "../look/look.module.css";
import { none, Overview, Select, useRead } from "./Overview";

export async function readMaterials(call=createApi()){
  const [list,enrolments]=await Promise.all([call("student.materials.list.get",none),call("student.enrollments.get",none)]);
  if(!list.ok)throw list.status;
  if(!enrolments.ok)throw enrolments.status;
  const names=new Map(enrolments.body.enrollments.map(c=>[c.courseId,c.courseName+", "+c.academicYear]));
  return {courses:list.body.courses,names};
}

export function linkOf(courseId:string,materialId:string,url:string){
  if(url===materialFilePath(courseId,materialId))return url;
  if(!/^https:\/\//.test(url))return null;
  try {
    const link=new URL(url);
    return link.username||link.password?null:link.href;
  }catch{return null;}
}

export default function Materials(){
  const {value,notice}=useRead(()=>readMaterials());
  const [course,setCourse]=useReturnState("materials-course","");
  const [week,setWeek]=useReturnState("materials-week","");
  const chosen=value?.names.has(course)?course:"";
  const plan=useRead(async()=>{
    if(!chosen)return [];
    const result=await readPlan("student",chosen);
    if(result.kind!=="ready")throw result.kind;
    return result.plan.weeks;
  },chosen);
  const weeks=new Map(plan.value?.filter(w=>w.materials.length).map(w=>[String(w.weekNumber),w.weekNumber+". tjedan"]));
  const active=weeks.has(week)?week:"";
  const numbers=new Map(plan.value?.flatMap(w=>w.materials.map(m=>[m.materialId,String(w.weekNumber)] as const)));
  const rows=(value?.courses??[]).filter(c=>!chosen||chosen===c.courseId).flatMap(c=>c.materials
    .filter(m=>!active||numbers.get(m.materialId)===active).map(m=>{
      const href=linkOf(c.courseId,m.materialId,m.url);
      const n=numbers.get(m.materialId);
      return {id:c.courseId+m.materialId,title:m.title,kind:m.kind==="literature"?"Literatura":"Prezentacija",
        note:[value?.names.get(c.courseId)??"Kolegij",n?weeks.get(n):""].filter(Boolean).join(", "),
        action:href?<a className={look.link} href={href} target="_blank" rel="noopener noreferrer" aria-label={"Otvori u novoj kartici, "+m.title}>Otvori ↗</a>:<span>Nedostupno</span>};
    }));
  return <Overview title="Moji materijali" sub="Odaberite kolegij za pregled po tjednima." ready={!!value} rows={rows}
    empty="Nema materijala za ovaj odabir." notice={notice??(chosen?plan.notice:null)}
    tools={<><Select label="Svi kolegiji" value={chosen} options={value?.names??new Map()} change={id=>{setCourse(id);setWeek("");}}/>
      {weeks.size?<Select label="Svi tjedni" value={active} options={weeks} change={setWeek}/>:null}</>}/>;
}
