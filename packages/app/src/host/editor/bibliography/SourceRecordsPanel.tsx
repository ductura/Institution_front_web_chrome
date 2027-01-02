"use client";
import {useEffect,useState} from "react";
import {Button} from "@ductura/ui";
import {oglStyles as o} from "@/components/editor/ogl-dialog/parts";
import type {Editor} from "@tiptap/core";
import {addRecordToWork,inWork,type Added} from "./record-to-work.ts";
import {createApi} from "@/client/api";
import type {MigrationOperations} from "@/client/migration-contract-types.generated";
import type {SourceTypeV5} from "../../../../../editor-core/src/document/document/schema.ts";
import {addedFieldNames,thesisKindNames} from "./added-type-names.hr.ts";
import {sourceKinds as kinds,thesisKindField,typeFields} from "./source-record-fields.ts";

type Entry=MigrationOperations["student.work-source-entries.get"]["success"]["body"]["sources"][number];
const fields={authors:"autori",year:"godina",editors:"urednici",bookTitle:"naslov knjige",place:"mjesto",publisher:"izdavač",journal:"časopis",url:"poveznica",accessed:"datum pristupa",...addedFieldNames} as Record<string,string>;
const outcomes:Record<Added,string>={added:"Izvor je dodan u rad. Navedite ga iz popisa literature.",there:"Izvor je već u radu.",
 limit:"Rad već ima najveći broj izvora.",invalid:"Zapis se ne može dodati u rad. Provjerite njegove podatke.",locked:"Rad se trenutačno ne može mijenjati."};

// TEH-18: the published contract cannot list the designation of a standard as missing, so it is read off the record.
const missingOf=(s:Entry):string[]=>s.record.type==="standard"&&!s.record.standardNumber?[...s.missing,"standardNumber"]:s.missing;

// The list and the form of "Izvori na računu", loaded when the student opens it.
export default function SourceRecordsPanel({assignmentId,editable,work}:{assignmentId:string;editable:boolean;work?:Editor|undefined}){
 const [rows,set]=useState<Entry[]>(),[active,edit]=useState<Entry|null>(),[busy,wait]=useState(false),[message,say]=useState("");
 const [title,name]=useState(""),[kind,type]=useState<SourceTypeV5>("book"),[year,date]=useState("");
 const [extra,more]=useState<Record<string,string>>({});
 function choose(row:Entry|null){
   edit(row);name(row?.record.title??"");type(row?.record.type??"book");date(String(row?.record.year??""));say("");
   const held=(row?.record??{}) as Record<string,unknown>;
   more(Object.fromEntries(Object.entries(held).filter((pair):pair is [string,string]=>typeof pair[1]==="string")));
 }
 async function load(){
   wait(true);say("");
   try{
     const r=await createApi()("student.work-source-entries.get",{params:{assignmentId},query:undefined,body:undefined});
     if(!r.ok)throw new Error(r.code);
     set(r.body.sources);edit(undefined);
   }catch{set(undefined);say("Popis zasad nije dostupan.");}finally{wait(false);}
 }
 // The student already asked for the list by opening it.
 useEffect(()=>{void load();},[]);
 async function save(){
   if(!editable||busy||active===undefined||!title.trim())return;
   const sourceId=active?.id??crypto.randomUUID();
   const record:Record<string,unknown>={...active?.record,id:sourceId,type:kind,title:title.trim()};
   if(year)record.year=Number(year);else delete record.year;
   // Only the fields of the chosen type are written; what the record holds beside them stays.
   for(const key of [...(typeFields[kind]??[]).map(f=>f.key),...(kind==="thesis"?[thesisKindField]:[])]){
     const value=extra[key]?.trim();if(value)record[key]=value;else delete record[key];
   }
   wait(true);
   try{
     const r=await createApi()("student.work-source-entries.put",{params:{assignmentId,sourceId},query:undefined,body:{record}});
     if(!r.ok)throw new Error(r.code);
     set(old=>[r.body,...(old??[]).filter(s=>s.id!==sourceId)]);edit(undefined);say("Izvor je spremljen u popis na računu.");
   }catch{say("Spremanje nije potvrđeno. Provjerite popis prije ponovnog unosa.");}finally{wait(false);}
 }
 return <div><Button tone="quiet" disabled={busy||active!==undefined} onClick={()=>void load()}>{rows?"Osvježi izvore na računu":"Izvori na računu"}</Button>
 {rows && <><p>Izvori za ovaj zadatak ({rows.length})</p>{rows.map(s=><div key={s.id} className={o.infoBox} tabIndex={-1}>
 <strong>{s.record.title}</strong>, {kinds[s.record.type]} {s.record.year}
 {!!missingOf(s).length && <p>Nedostaje {missingOf(s).map(f=>fields[f]).join(", ")}</p>}
 {!s.hasStyleRule && <p>Stil navođenja nema pravilo za ovu vrstu; u popisu je opći opis izvora.</p>}
 {editable && !s.requirement && active===undefined && <Button tone="quiet" disabled={busy} onClick={()=>choose(s)}>Uredi zapis</Button>}
 {work && editable && (inWork(work,s.record.id)?<p>U radu</p>:<Button tone="quiet" disabled={busy} aria-label={`Dodaj u rad: ${s.record.title}`} onClick={e=>{
   const done=addRecordToWork(work,s.record);say(outcomes[done]);
   // The button goes away once the source is in the work; focus stays on its record.
   if(done==="added")e.currentTarget.parentElement?.focus();
 }}>Dodaj u rad</Button>)}</div>)}
 {editable && (active===undefined?<Button disabled={busy} onClick={()=>choose(null)}>Dodaj izvor</Button>:<fieldset disabled={busy}>
 <legend>{active?"Uredi zapis":"Novi izvor"}</legend>
 <label>Vrsta <select disabled={!!active} value={kind} onChange={e=>type(e.target.value as SourceTypeV5)}>{Object.entries(kinds).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 <label>Naslov <input value={title} onChange={e=>name(e.target.value)}/></label>
 <label>Godina <input inputMode="numeric" value={year} onChange={e=>date(e.target.value)}/></label>
 {kind==="thesis"&&<label>Vrsta rada <select value={extra[thesisKindField]??""} onChange={e=>more(old=>({...old,[thesisKindField]:e.target.value}))}>
 <option value="">Nije odabrano</option>{Object.entries(thesisKindNames).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>}
 {(typeFields[kind]??[]).map(f=><label key={f.key}>{f.label} <input type={f.date?"date":"text"} maxLength={f.max} value={extra[f.key]??""} onChange={e=>more(old=>({...old,[f.key]:e.target.value}))}/></label>)}
 <Button disabled={!title.trim()||!!year&&!/^\d{1,4}$/.test(year)} onClick={()=>void save()}>Spremi izvor</Button>
 <Button tone="quiet" onClick={()=>edit(undefined)}>Odustani</Button></fieldset>)}</>}
 <p role="status">{message}</p></div>;
}
