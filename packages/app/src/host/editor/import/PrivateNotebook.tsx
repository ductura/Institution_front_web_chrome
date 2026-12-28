"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {Button} from "@ductura/ui";
import {createApi} from "@/client/api";
import {pagePerson} from "@/client/page-person";

type Snapshot={revision:number;state:string;scope:string};
type Context={studentId:string;documentId:string};
const field="privateImportNote";
const record=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==="object"&&!Array.isArray(x);
function parse(raw:string){
  const root:unknown=JSON.parse(raw);
  if(!record(root))throw 422;
  const live=root.live===undefined?{}:root.live;
  if(!record(live))throw 422;
  const note=live[field]===undefined?"":live[field];
  if(typeof note!=="string")throw 422;
  return {root,live,note};
}

export function updatedState(raw:string,note:string){
  const {root,live}=parse(raw);
  const state=JSON.stringify({...root,live:{...live,[field]:note}});
  if(new TextEncoder().encode(state).length>262144||/data:[\s\S]*;base64,/i.test(note))throw 422;
  return state;
}

export async function notebookRequest({studentId,documentId}:Context,change?:{head:Snapshot;note:string},call=createApi()){
  const current=()=>studentId===pagePerson()&&/^[a-f0-9]{64}$/.test(studentId);
  if(!current()||!documentId||change && change.head.scope!==studentId)throw 401;
  const input={params:{documentId},query:undefined};
  const state=change?updatedState(change.head.state,change.note):undefined;
  const result=change && state!==undefined
    ? await call("student.studio.put",{...input,body:{scope:studentId,revision:change.head.revision,state}})
    : await call("student.studio.get",{...input,body:undefined});
  if(!current())throw 401;
  if(!result.ok)throw result.status;
  if(result.body.scope!==studentId)throw 401;
  const note=parse(result.body.state).note;
  if(change && (result.body.revision!==change.head.revision+1||note!==change.note))throw 409;
  return {head:result.body,note};
}

export function PrivateNotebook(props:Context){
  const [head,setHead]=useState<Snapshot>();
  const [text,setText]=useState("");
  const [busy,setBusy]=useState(false);
  const [conflict,setConflict]=useState(false);
  const [message,setMessage]=useState("");
  const lock=useRef(false);
  const alive=useRef(false);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const saved=useMemo(()=>head && parse(head.state).note,[head]);
  const dirty=head && text!==saved;
  async function run(save:boolean){
    if(lock.current||save&&!head)return;
    lock.current=true;
    setBusy(true);
    setMessage("");
    try{
      const data=await notebookRequest(props,save&&head?{head,note:text}:undefined);
      if(!alive.current)return;
      setText(data.note);
      setHead(data.head);
      setConflict(false);
      if(save)setMessage("Bilješka je spremljena.");
    }catch(error){
      if(!alive.current)return;
      if(error===401||error===404){setHead(undefined);setText("");setMessage("Provjerite račun i pristup radu.");}
      else if(error===409){setConflict(true);setMessage("Zapis se promijenio. Kopirajte svoj tekst prije učitavanja druge verzije.");}
      else setMessage(error===422?"Provjerite oblik i veličinu bilješke. Medijske datoteke nisu podržane.":"Bilježnica nije dostupna. Pokušajte ponovno.");
    }finally{lock.current=false;if(alive.current)setBusy(false);}
  }
  return <details>
    <summary>Privatna bilježnica rada</summary>
    <p>Bilješka ostaje na vašem računu izvan predaje i uvoza. Spremite je prije zatvaranja prozora.</p>
    {head && <>
      <label>Bilješka uz rad<textarea value={text} rows={5} disabled={busy} onChange={event=>{setText(event.target.value);if(!conflict)setMessage("");}}/></label>
      <Button tone="ghost" disabled={busy||!dirty||conflict} onClick={()=>void run(true)}>Spremi bilješku</Button>
    </>}
    {(!head||conflict) && <Button tone="ghost" disabled={busy} onClick={()=>void run(false)}>
      {head?"Odbaci nacrt i učitaj spremljenu verziju":"Učitaj bilješku"}
    </Button>}
    <p role="status">{busy?"Pričekajte…":message}</p>
  </details>;
}
