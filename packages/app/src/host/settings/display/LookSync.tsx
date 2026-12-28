"use client";
import {useEffect,useRef,useState} from "react";
import {bookKey,checkBook,readBook} from "./element-notes";
import {pagePerson} from "@/client/page-person";
import {personKey} from "../../shell/pins/pins";
import {createApi} from "@/client/api";
import "./saved-looks.css";

const extras=[".spaces",".light.spaces",".screens",".light.screens",".shortcuts",".schedule",".cardFields",".regions",".editor-layout"];
const limit=524288;
type Bundle={dark:unknown;pale:unknown;snapshot:{desk:unknown;zoom:number;profile:unknown}};
type Props={storage:string;ready:boolean;account:boolean;capture:()=>Bundle;apply:(data:Bundle)=>void};
type Copy={revision:number;data:string};
type Choice=Copy & {local:string};

function check(data:string){
  if(new TextEncoder().encode(data).length>limit)throw Error();
  const doc=JSON.parse(data);
  if(doc?.version!==1||!doc.snapshot?.profile||!doc.snapshot.desk||!Number.isFinite(doc.snapshot.zoom)||!doc.options)throw Error();
  for(const rows of [doc.dark,doc.pale]){
    if(!Array.isArray(rows?.items)||rows.items.length>10||!Number.isInteger(rows.selected)||!rows.items[rows.selected]||
       rows.items.some((row:{background?:unknown})=>!row?.background))throw Error();
  }
  for(const suffix of extras){
    const value=doc.options[suffix];
    if(value===undefined&&(suffix===".cardFields"||suffix===".regions"||suffix===".editor-layout"))continue;
    if(value!==null&&(typeof value!=="string"||!JSON.parse(value)))throw Error();
  }
  if(doc.notes!==undefined)checkBook(doc.notes);
  return doc;
}

function pack(props:Props,scope?:string){
  const options=Object.fromEntries(extras.map(key=>[key,localStorage.getItem(props.storage+key)]));
  const data=JSON.stringify({version:1,...props.capture(),options,notes:scope?readBook(bookKey(scope)):undefined});
  check(data);
  return data;
}

function restore(props:Props,data:string,scope?:string){
  const doc=check(data);
  for(const suffix of extras){
    const key=props.storage+suffix,newValue=doc.options[suffix];
    if(newValue===undefined)continue;
    if(newValue===null)localStorage.removeItem(key);
    else localStorage.setItem(key,newValue);
    window.dispatchEvent(new StorageEvent("storage",{key,newValue}));
  }
  if(scope&&doc.notes!==undefined){
    const key=bookKey(scope),newValue=JSON.stringify(checkBook(doc.notes));
    localStorage.setItem(key,newValue);
    window.dispatchEvent(new StorageEvent("storage",{key,newValue}));
  }
  props.apply(doc);
}

export function direction(base:Copy|null,local:string,remote:Copy){
  if(base&&local===remote.data)return "equal";
  if(!base)return "ask";
  if(base.revision===remote.revision)return local===base.data?"equal":"send";
  return local===base.data&&remote.data?"receive":"ask";
}

function stored(key:string):Copy|null{
  try {
    const row=JSON.parse(localStorage.getItem(key)??"null");
    if(Number.isSafeInteger(row?.revision)&&row.revision>0&&check(row.data))return row;
  }catch{ /* First use or damaged marker. */ }
  return null;
}

export function useLookSync(props:Props){
  // Bind this mounted library to the first confirmed account. A different session must remount it.
  const confirmed=props.account?pagePerson():null;
  const [bound,bind]=useState(confirmed);
  useEffect(()=>{if(!bound&&confirmed)bind(confirmed);},[bound,confirmed]);
  const scope=confirmed===bound?confirmed:null;
  const key=props.storage+".sync."+ (scope?personKey({role:"sync",institutionSlug:null,displayName:scope}):"");
  const picker=useRef<HTMLInputElement>(null);
  const [enabled,toggle]=useState(()=>!!scope&&!!stored(key));
  const [pending,offer]=useState<Choice>();
  const [file,select]=useState<Pick<Choice,"local"|"data">>();
  const [status,tell]=useState("");
  const [busy,work]=useState(false);
  const latest=useRef(props),running=useRef(false),epoch=useRef(0);
  useEffect(()=>{latest.current=props;});
  useEffect(()=>{
    toggle(!!scope&&!!stored(key));
    offer(undefined);select(undefined);tell("");work(false);
    return ()=>{epoch.current++;running.current=false;};
  },[key,scope]);
  const signIn="Prijava nije potvrđena. Ponovno se prijavi za sinkronizaciju.";
  const failed="Prijenos nije uspio. Provjeri vezu i prostor na uređaju pa pokušaj ponovno.";

  async function sync(choice?:"send"|"receive"){
    if(!scope||!props.account||!latest.current.ready||running.current)return;
    const token=epoch.current;
    running.current=true;
    work(true);
    try{
      const api=createApi();
      const base=stored(key);
      const local=pack(latest.current,scope);
      const args={params:undefined,query:undefined};
      const identity=await api("profile.me.get",{...args,body:undefined});
      if(token!==epoch.current)return;
      if(!identity.ok||identity.body.journalScope!==scope||pagePerson()!==scope){
        tell(signIn);
        return;
      }
      const response=await api("profile.appearance.get",{...args,body:undefined});
      if(token!==epoch.current)return;
      if(pagePerson()!==scope||!response.ok)throw Error();
      const remote=response.body;
      if(remote.revision)check(remote.data);
      const action=choice&&pending?.revision===remote.revision&&pending.local===local
        ?choice:choice?"ask":direction(base,local,remote);
      if(local!==pack(latest.current,scope)||!latest.current.ready)return tell("Izgled se promijenio. Provjeri ponovno.");
      if(action==="ask"){
        offer({...remote,local});
        tell(remote.revision?"Odaberi koju kopiju želiš zadržati na oba uređaja.":"Na računu još nema spremljenog izgleda.");
        return;
      }
      let revision=remote.revision;
      if(action==="send"){
        const result=await api("profile.appearance.put",{...args,body:{revision,data:local}});
        if(token!==epoch.current||pagePerson()!==scope)return;
        if(!result.ok){
          if(result.status===409){
            offer(undefined);
            tell("Drugi uređaj spremio je izmjene. Ponovno provjeri račun.");
            return;
          }
          throw Error();
        }
        revision=result.body.revision;
      }
      if(action==="receive")restore(latest.current,remote.data,scope);
      localStorage.setItem(key,JSON.stringify({revision,data:action==="receive"?remote.data:local}));
      toggle(true);
      offer(undefined);
      tell("Usklađeno s računom. Verzija "+revision+".");
    }catch{if(token===epoch.current)tell(failed);}
    finally{if(token===epoch.current){running.current=false;work(false);}}
  }
  const run=useRef(sync);
  useEffect(()=>{run.current=sync;});
  const active=enabled&&!!scope&&props.account&&props.ready&&!pending&&!file;
  useEffect(()=>{
    if(!active)return;
    let last=0;
    const poll=()=>{
      if(document.hidden||running.current||document.querySelector("dialog[data-element-editor][open]"))return;
      try{
        const base=stored(key);
        if(!base){toggle(false);return;}
        if(Date.now()-last<45000&&pack(latest.current,scope)===base.data)return;
        last=Date.now();
        void run.current();
      }catch{tell(failed);}
    };
    const timer=setInterval(poll,4000);
    window.addEventListener("focus",poll);
    poll();
    return ()=>{clearInterval(timer);window.removeEventListener("focus",poll);};
  },[active,key]);

  async function download(){
    try{
      const data=pack(latest.current);
      const {downloadBlob}=await import("../../../../../../src/components/editor/EarlierDraft");
      downloadBlob(new Blob([data],{type:"application/json"}),"Ductura-izgledi.json");
    }catch{tell(failed);}
  }
  const hint=!scope||status===signIn?"Potrebna prijava":busy?"Provjera…":pending?"Odaberi kopiju":!props.ready?"Na čekanju":
    status===failed?"Prijenos nije uspio":enabled?"Uključena":"Isključena";
  const label=!scope||status===signIn?"Samo na uređaju – Za sinkronizaciju se prijavi":enabled?"Sinkronizacija – "+hint:"Na uređaju – Sinkronizacija je isključena";
  return {hint,label,control:
    <div className="accountDisplay lookSync">
      <div className="syncCard" data-enabled={active||undefined}>
        <strong>{scope&&status!==signIn?"Prijavljen račun":"Potrebna je prijava"}</strong>
        <small>{scope?"Sinkronizacija – "+hint:"Izgledi ostaju u ovom pregledniku. Prijavi se u Ducturu za prijenos između uređaja."}</small>
      </div>
      {scope?<><p>Sinkroniziraju se obje teme, izgledi, rasporedi, prečaci, pravila po zaslonu i privatne bilješke uz elemente. Povijest ostaje na uređaju.</p>{!pending?<button type="button" disabled={busy||!props.ready||!!file}
        onClick={()=>void sync()}>{enabled?"Uskladi sada":"Provjeri račun"}</button>:<>
        <button type="button" disabled={busy} onClick={()=>void sync("send")}>Zadrži izgled uređaja i uključi sinkronizaciju</button>
        {!!pending.revision&&<button type="button" disabled={busy} onClick={()=>void sync("receive")}>Zamijeni lokalne izglede i bilješke kopijom s računa</button>}
      </>}
      {(enabled||pending)&&<button type="button" disabled={busy} onClick={()=>{
        localStorage.removeItem(key);toggle(false);offer(undefined);tell("Automatska sinkronizacija je isključena.");
      }}>{enabled?"Isključi sinkronizaciju":"Odustani"}</button>}</>:null}
      {(busy||status)&&<p role="status">{busy?"Provjeravam račun…":status}</p>}
      <strong className="backupTitle">Sigurnosna kopija</strong>
      <small>Datoteka sadrži obje teme i nazive izgleda, bez privatnih bilješki. Čuvaj je za sebe.</small>
      <button type="button" disabled={!props.ready||busy} onClick={()=>void download()}>Preuzmi sve izglede</button>
      {!file?<>
        <button type="button" disabled={busy||!!pending||enabled||!props.ready} onClick={()=>picker.current?.click()}>Vrati iz datoteke</button>
        <input type="file" accept=".json,application/json" ref={picker} hidden style={{display:"none"}} disabled={busy||!!pending||enabled||!props.ready}
          onChange={async event=>{
            const item=event.target.files?.[0];event.target.value="";
            if(!item)return;
            try{
              if(item.size>limit)throw Error();
              const data=await item.text();check(data);
              select({data,local:pack(latest.current)});tell("Zamijeniti obje teme i sve lokalne izglede?");
            }catch{tell("Datoteka nije valjana kopija izgleda.");}
          }}/>
        {enabled&&<small>Prije vraćanja isključi sinkronizaciju.</small>}</>:<>
        <button type="button" onClick={()=>{
          try{
            if(pack(latest.current)!==file.local)return tell("Izgled se promijenio. Ponovno odaberi datoteku.");
            restore(latest.current,file.data);tell("Izgledi su vraćeni.");
          }catch{tell(failed);}finally{select(undefined);}
        }}>Zamijeni lokalne izglede</button>
        <button type="button" onClick={()=>{select(undefined);tell("");}}>Odustani</button></>}
    </div>};
}
