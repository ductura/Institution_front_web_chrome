"use client";
import { createApi } from "@/client/api";
import { useRegion } from "../settings/region/use-region";
import { Overview, none, useRead } from "../student/overview/Overview";

export async function readReports(call= createApi()) {
  const result=await call("support.my-problem-reports.get",{...none,query:{}});
  if(!result.ok)throw result.status;
  return result.body;
}
const category={technical:"Tehnička poteškoća",account:"Račun",course:"Kolegij"};
const states={open:"Otvoreno",in_progress:"U obradi",resolved:"Riješeno"};
export default function MyReports(){
  const {value,notice}=useRead(()=>readReports());
  const {dateTime}=useRegion("hr");
  const rows=(value?.reports??[]).map(r=>({
    id:r.reference,title:r.reference,kind:category[r.category],
    note:[dateTime(r.createdAt),r.status==="received"?"Ustanova je zaprimila prijavu":"Ustanova je riješila prijavu",
      r.statusChangedAt?dateTime(r.statusChangedAt):"",r.escalated?"Operater — "+(r.operatorState?states[r.operatorState]:"Proslijeđeno"):"",
      r.operatorStateChangedAt?dateTime(r.operatorStateChangedAt):""].filter(Boolean).join(" / "),
  }));
  return <Overview title="Moje prijave problema" sub="Pratite stanje prijava koje ste poslali." rows={rows}
    ready={!!value} empty="Još nemate prijava." notice={notice??(value?.truncated?<p>Prikazuje se samo 500 najnovijih prijava.</p>:null)}/>;
}
