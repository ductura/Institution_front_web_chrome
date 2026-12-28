"use client";
import {useState} from "react";
import {Button} from "@ductura/ui";
import {createApi} from "@/client/api";
import type {MigrationOperations} from "@/client/migration-contract-types.generated";

type Entry=MigrationOperations["student.work-source-records.get"]["success"]["body"]["sources"][number];
const fields={authors:"autori",year:"godina",editors:"urednici",bookTitle:"naslov knjige",place:"mjesto",publisher:"izdavač",journal:"časopis",url:"poveznica",accessed:"datum pristupa"};
const kinds={book:"Knjiga",article:"Članak",chapter:"Poglavlje",web:"Mrežni izvor"};
export function SourceRecords({assignmentId,editable}:{assignmentId:string;editable:boolean}){
 const [rows,set]=useState<Entry[]>(),[active,edit]=useState<Entry|null>(),[busy,wait]=useState(false),[message,say]=useState("");
 const [title,name]=useState(""),[kind,type]=useState<keyof typeof kinds>("book"),[year,date]=useState("");
 function choose(row:Entry|null){
   edit(row);name(row?.record.title??"");type(row?.record.type??"book");date(String(row?.record.year??""));say("");
 }
 async function load(){
   wait(true);say("");
   try{
     const r=await createApi()("student.work-source-records.get",{params:{assignmentId},query:undefined,body:undefined});
     if(!r.ok)throw new Error(r.code);
     set(r.body.sources);edit(undefined);
   }catch{set(undefined);say("Popis zasad nije dostupan.");}finally{wait(false);}
 }
 async function save(){
   if(!editable||busy||active===undefined||!title.trim())return;
   const sourceId=active?.id??crypto.randomUUID();
   const record:Record<string,unknown>={...active?.record,id:sourceId,type:kind,title:title.trim()};
   if(year)record.year=Number(year);else delete record.year;
   wait(true);
   try{
     const r=await createApi()("student.work-source-records.put",{params:{assignmentId,sourceId},query:undefined,body:{record}});
     if(!r.ok)throw new Error(r.code);
     set(old=>[r.body,...(old??[]).filter(s=>s.id!==sourceId)]);edit(undefined);say("Izvor je spremljen u popis na računu.");
   }catch{say("Spremanje nije potvrđeno. Provjerite popis prije ponovnog unosa.");}finally{wait(false);}
 }
 return <div><Button tone="quiet" disabled={busy||active!==undefined} onClick={()=>void load()}>{rows?"Osvježi izvore na računu":"Izvori na računu"}</Button>
 {rows && <><p>Izvori za ovaj zadatak ({rows.length})</p>{rows.map(s=><div key={s.id}>
 <strong>{s.record.title}</strong> · {kinds[s.record.type]} {s.record.year}
 {!!s.missing.length && <p>Nedostaje {s.missing.map(f=>fields[f]).join(", ")}</p>}
 {editable && !s.requirement && active===undefined && <Button tone="quiet" disabled={busy} onClick={()=>choose(s)}>Uredi zapis</Button>}</div>)}
 {editable && (active===undefined?<Button disabled={busy} onClick={()=>choose(null)}>Dodaj izvor</Button>:<fieldset disabled={busy}>
 <legend>{active?"Uredi zapis":"Novi izvor"}</legend>
 <label>Vrsta <select disabled={!!active} value={kind} onChange={e=>type(e.target.value as keyof typeof kinds)}>{Object.entries(kinds).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 <label>Naslov <input value={title} onChange={e=>name(e.target.value)}/></label>
 <label>Godina <input inputMode="numeric" value={year} onChange={e=>date(e.target.value)}/></label>
 <Button disabled={!title.trim()||!!year&&!/^\d{1,4}$/.test(year)} onClick={()=>void save()}>Spremi izvor</Button>
 <Button tone="quiet" onClick={()=>edit(undefined)}>Odustani</Button></fieldset>)}</>}
 <p role="status">{message}</p></div>;
}
