"use client";
import {useState} from "react";
import {createApi} from "@/client/api";
import {kindLabel, percentHr} from "../../../shared/provenance/origin-model";
import {useRead} from "../../overview/Overview";
import look from "../../look/look.module.css";

export async function sharesOf(documentId:string, revision?:number, call=createApi()) {
  const result=await call("work.origin-shares.get",{
    params:{documentId},query:revision===undefined?{}:{revision:String(revision)},body:undefined,
  });
  if(!result.ok)throw result.status;
  const data=result.body;
  if(revision!==undefined && data.shownRevision!==revision)throw 409;
  const measurable=data.state==="complete"||data.state==="partial";
  if(measurable && (data.revision!==data.shownRevision||data.textCharacters===null||data.basisCharacters!==data.textCharacters))throw 409;
  return {data,measurable};
}

const messages={
  complete:"Udjeli su izračunani za tekst ove verzije.",
  partial:"Za dio teksta nema zapisa. Zbroj udjela zato može biti manji od 100 %.",
  older_revision:"Zapisi pripadaju ranijoj verziji. Udjeli za prikazanu verziju nisu poznati.",
  unknown_length:"Duljina teksta nije poznata pa udjele nije moguće prikazati.",
  mismatch:"Zapisi ne odgovaraju tekstu ove verzije.",
  shared_work:"Za zajednički rad nema pojedinačnih udjela.",
  none:"Za ovu verziju nema zapisa.",
};

type Props={documentId:string;revision:number|undefined};
function Result({documentId,revision}:Props){
  const {value,notice}=useRead(()=>sharesOf(documentId,revision));
  if(!value)return notice;
  const {data,measurable}=value;
  return <>
    <p>Verzija {data.shownRevision}. {messages[data.state]}</p>
    {measurable && <>
      <ul>{data.parts.filter(p=>p.characters>0).map(p=>
        <li key={p.kind}>{kindLabel(p.kind)}, {percentHr(p.percent,p.characters)}</li>)}</ul>
      <p className={look.quiet}>{data.countVersion===2?"Uključene su i bilješke.":"Bilješke nisu brojane."} Udjeli opisuju podrijetlo teksta. Ne određuju autorstvo ni ocjenu.</p>
    </>}
  </>;
}

export function RevisionShares(props:Props){
  const [open,setOpen]=useState(false);
  return <details onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Udjeli u tekstu verzije</summary>
    {open && <Result key={JSON.stringify([props.documentId,props.revision])} {...props}/>}
  </details>;
}
