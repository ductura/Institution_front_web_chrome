"use client";
import {LibraryIcon} from "./LibraryIcon";
import {useRef, useState} from "react";
import {deskSettings} from "./DeskSettings";
import {parseAppearance} from "./LookState";
import {parseMotion} from "./motion-catalogue";
import {parsePalette} from "./PagePalette";
import {parseShape} from "./PageShape";
import {parseType} from "./PageType";
import {zoomLevel} from "./PageZoom";
import {parseReading} from "./ReadingSettings";
import {parseBackground} from "./StudentBackground";
import {readGlass} from "./WindowGlass";
import "./share-look.css";

const prefix="DUCTURA1.";
const maxBytes=512*1024;
const maxCode=prefix.length+4*Math.ceil(maxBytes/3);

// Rebuild just the visual preferences on both sides. A saved name may contain personal data.
function portable(raw:string,community=false) {
  if (raw.length>maxBytes) throw new Error();
  const data=JSON.parse(raw);
  const look=data?.look;
  const snapshot=look?.snapshot;
  if (data?.format!=="Ductura Look" || data.version!==1 || !["light","dark"].includes(data.theme) ||
    !snapshot?.profile || !snapshot.desk || typeof look.background?.id!=="string") throw new Error();
  const background=parseBackground(JSON.stringify(look.background));
  if (background.id!==look.background.id) throw new Error();
  const safe=JSON.stringify({
    format:"Ductura Look",version:1,theme:data.theme,look:{
      name:"Podijeljeni izgled", background, type:parseType(look.type), palette:parsePalette(look.palette),
      shape:parseShape(look.shape), reading:community?undefined:parseReading(look.reading), motion:parseMotion(look.motion), ...readGlass(look),
      snapshot:community?{profile:{},desk:{},zoom:100}:{profile:parseAppearance(JSON.stringify(snapshot.profile)),desk:deskSettings(JSON.stringify(snapshot.desk)),zoom:zoomLevel(snapshot.zoom)},
    },
  }).replace(/[^\x00-\x7f]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
  if(safe.length>maxBytes)throw new Error();
  return safe;
}

export function communityCode(raw:string){
  return prefix+btoa(portable(raw,true));
}

export function decodeSharedLook(text:string,community=false){
  const code=text.trim();
  if(code.startsWith(prefix)&&code.length<=maxCode){
    try{
      const payload=code.slice(prefix.length),decoded=atob(payload);
      if(btoa(decoded)===payload)return portable(decoded,community);
    }catch{ /* Keep the input editable. */ }
  }
  return undefined;
}

type Props={exportLook:()=>string;importLook:(raw:string)=>string;full:boolean};
export function ShareLook({exportLook,importLook,full}:Props) {
  const [code,edit]=useState("");
  const [tab,choose]=useState<"share"|"receive">("share");
  const [manual,show]=useState("");
  const [message,report]=useState("");
  const output=useRef<HTMLTextAreaElement>(null);
  const native=typeof navigator!=="undefined" && typeof navigator.share==="function";
  async function send(method:"copy"|"native"|"file"|"create") {
    report("");show("");
    let raw:string;
    try {raw=portable(exportLook());}
    catch {report("Nije moguće pripremiti izgled za dijeljenje.");return;}
    const text=prefix+btoa(raw);
    try {
      if(method==="create"){
        show(text);report("Kod je spreman. Pošalji ga osobi koja koristi istu temu.");
        requestAnimationFrame(()=>output.current?.select());
      } else if(method==="file"){
        const {downloadBlob}=await import("../../../../../../src/components/editor/EarlierDraft");
        downloadBlob(new Blob([raw],{type:"application/json"}),"Ductura-dijeljeni-izgled.json");
        report("Datoteka za dijeljenje je pripremljena.");
      } else if (method==="native") {
        await navigator.share({text});
      } else {
        await navigator.clipboard.writeText(text);
        report("Kod je kopiran. Pošalji ga osobi s kojom želiš podijeliti izgled.");
      }
    } catch (error) {
      if(error instanceof Error && error.name==="AbortError")return;
      show(text);
      report("Kopiraj označeni kod ručno.");
      requestAnimationFrame(()=>output.current?.select());
    }
  }
  function receive(){
    const raw=decodeSharedLook(code);
    if(raw){
      const result=importLook(raw);
      report(result);
      if(result.startsWith("Dodan je izgled"))edit("");
      return;
    }
    report("Kod nije valjan. Zalijepi cijeli kod koji počinje s DUCTURA1.");
  }
  return <details className="shareLook">
    <summary><LibraryIcon name="share"/>Dijeljenje i kod<LibraryIcon name="down"/></summary>
    <div className="codeTabs" role="group" aria-label="Dijeljenje izgleda">
      <button type="button" aria-pressed={tab==="share"} onClick={()=>{choose("share");report("");}}>Podijeli</button>
      <button type="button" aria-pressed={tab==="receive"} onClick={()=>{choose("receive");report("");}}>Unesi kod</button>
    </div>
    <div className="codeActions" hidden={tab!=="share"}>
      <small>Dijeliš postavke aktivnog izgleda bez naziva i podataka o računu.</small>
      <button type="button" className="createCode" onClick={()=>send("create")}>Izradi kod</button>
      <button type="button" className="copyCode" onClick={()=>send("copy")}><LibraryIcon name="copy"/>Kopiraj kod</button>
      {manual && <textarea ref={output} readOnly aria-label="Kod za dijeljenje" value={manual} onFocus={e=>e.target.select()}/>}
      {native && <button type="button" className="nativeShare" onClick={()=>send("native")}>Podijeli putem uređaja</button>}
      <button type="button" className="shareFile" onClick={()=>send("file")}><LibraryIcon name="import"/>Preuzmi za dijeljenje (.json)</button>
    </div>
    <div className="codeActions" hidden={tab!=="receive"}>
      {full ? <small>Za uvoz oslobodi jedno mjesto u Mojim izgledima.</small> : <>
        <small>Uvoz stvara novi izgled. Aktivni izgled ostaje isti.</small>
        <label>Primljeni kod<textarea value={code} spellCheck={false} autoCapitalize="off" autoComplete="off" placeholder="DUCTURA1.…"
          onChange={e=>{edit(e.target.value);report("");}} /></label>
        <button className="acceptCode" type="button" disabled={!code.trim()} onClick={receive}>Dodaj kao novi izgled</button>
      </>}
    </div>
    {message && <small role="status">{message}</small>}
  </details>;
}
