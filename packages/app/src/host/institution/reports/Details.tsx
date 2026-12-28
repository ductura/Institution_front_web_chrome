"use client";
import { Button } from "@ductura/ui";
import { useState, useEffect } from "react";
import { readTeacherRoles } from "../reads";
import { TransferPanel, type TransferCandidate } from "../mentor-transfer/TransferPanel";
import { readTransferPreview, type PendingTransfer } from "../mentor-transfer/transfer";
import { PersonActionDialog } from "../users/PersonActions";
import { Disclosure } from "./Report";

function Preview({id,name}:{id:string;name:string}) {
  const [detail, set] = useState<{pending:PendingTransfer; candidates:readonly TransferCandidate[]}|null|false>(null);
  useEffect(()=>{
    let live=true;
    void Promise.all([readTransferPreview(id),readTeacherRoles()]).then(([preview,roles])=>{
      if(live) set(preview.kind==="ok" && roles.kind==="ok" ? {pending:preview.value,candidates:roles.value.confirmed} : false);
    }).catch(()=>{if(live) set(false);});
    return ()=>{live=false;};
  },[id]);
  if(detail===null) return <p role="status">Učitavanje obveza…</p>;
  if(!detail) return <p role="alert">Obveze nisu dostupne. Zatvorite pregled i pokušajte ponovno.</p>;
  return <TransferPanel fromId={id} fromName={name} initial={detail.pending} candidates={detail.candidates} />;
}
export function Details({id,name,role,refresh}:{id:string;name:string;role:unknown; refresh:(message:string)=>void}) {
  const [open,show]=useState(false);
  if(role===undefined) return <Disclosure label="Pregled i prijenos obveza"><Preview id={id} name={name}/></Disclosure>;
  if(role!=="teacher" && role!=="admin") return null;
  return <>
    <Button tone="secondary" onClick={()=>show(true)}>Pregledaj rok</Button>
    {open && <PersonActionDialog asked={{kind:"expiry",personId:id,name,role}} onClose={()=>show(false)} onDone={refresh}/>}
  </>;
}
