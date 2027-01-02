"use client";
import { CloseButton } from "@ductura/ui";
import {LibraryIcon,LookSwatch} from "./LibraryIcon";
import {LookGallery} from "./LookGallery";
import {ShareLook} from "./ShareLook";
import { useId, useRef, useState } from "react";
import "./saved-looks.css";

type Props = {
  storage:string;
  preview:(raw?:string)=>void;
  exportLook:()=>string;
  importLook:(raw:string)=>string;
  names: string[];
  active: number;
  choose: (index: number) => void;
  rename: (name: string) => void;
  copy: (name: string) => void;
  remove: (indices:number[]) => void;
  previews: {tone:string;detail:string}[];
  syncLabel:string;
  light:boolean;
};

export function SavedLooks({ storage, preview, exportLook, importLook, names, active, choose, rename, copy, remove, previews, syncLabel, light }: Props) {
  const [shown, show] = useState(false);
  const [mode, set] = useState<"list" | "gallery" | "rename" | "copy" | "remove" | "multiple">("list");
  const [name, edit] = useState("");
  const id = useId();
  const panel = useRef<HTMLDialogElement>(null);
  const picker=useRef<HTMLInputElement>(null);
  const [notice,report]=useState("");
  const [file,select]=useState<string>();
  const title = names[active];
  const [picked,selectLooks]=useState<number[]>([]);
  const [batch,multi]=useState(false);
  const [before,remember]=useState("");
  const signature=JSON.stringify([active,names,previews]);
  const stale=mode!=="gallery" && mode!=="list" && before!==signature;
  const all=picked.length===names.length;
  const change=(i:number)=>selectLooks(old=>old.includes(i)?old.filter(n=>n!==i):[...old,i]);
  function begin(many:boolean){
    multi(many);
    selectLooks(many?[]:[active]);
    remember(signature);
    set(many?"multiple":"remove");
  }
  const duplicate = names.some((n, i) => (mode !== "rename" || i !== active) &&
    n.toLocaleLowerCase("hr") === name.trim().toLocaleLowerCase("hr"));
  const close = () => panel.current?.close();
  return <div className="savedLooks">
    <button className="lookName" type="button" aria-haspopup="dialog" aria-label={"Moji izgledi, aktivan " + title}
      onClick={() => { set("list"); remember(signature); report("");select(undefined);show(true); panel.current?.showModal(); }}>
      <span>{title}</span>
      <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>
    </button>
    <dialog className="lookLibrary" onClose={() => {preview();show(false);}} ref={panel} aria-labelledby={id} onKeyDown={e => e.stopPropagation()}
      onCancel={event=>{
        if(mode==="list")return;
        event.preventDefault();
        const dialog=event.currentTarget;
        const nested=dialog.querySelector<HTMLButtonElement>("[data-gallery-cancel]") ??
          dialog.querySelector<HTMLButtonElement>("[data-gallery-back]");
        let focus=".libraryChoose";
        if (nested) {
          if(nested.disabled)return;
          nested.click();
          focus=nested.dataset.galleryBack??"[data-gallery-back]";
        } else {
          preview();
          const multiple=mode==="remove"&&batch&&!stale;
          set(multiple?"multiple":"list");
          focus=multiple?".libraryAll":mode==="gallery"?".openGallery":".libraryChoose";
        }
        requestAnimationFrame(()=>{if(dialog.open)dialog.querySelector<HTMLElement>(focus)?.focus();});
      }}
      onClick={e => { if (e.target === panel.current) close(); }}>
      {shown && <div className="savedInner" data-mode={mode}>
        <header><h3 id={id}>{mode === "gallery" ? "Galerija izgleda" : mode === "list" ? "Moji izgledi" : mode === "rename" ? "Preimenuj izgled" :
          mode === "copy" ? "Novi izgled" : mode==="multiple"?"Odaberi izglede":picked.length===1?"Obrisati izgled?":"Obrisati odabrane izglede?"}</h3>
          <CloseButton type="button" onClick={close} aria-label="Zatvori izglede" /></header>
        {stale?<><p role="status">Popis izgleda se promijenio. Ponovno odaberi izglede.</p>
          <button type="button" className="saveLook" onClick={()=>set("list")}>Natrag na popis</button></>:
        mode==="gallery"?<LookGallery storage={storage} light={light} full={names.length>=10} exportLook={exportLook}
          importLook={importLook} preview={preview} back={()=>{preview();set("list");}}/>:
        mode==="list"||mode==="multiple"?<>
          <div className="libraryMeta"><small>{light?"Svijetla":"Tamna"} tema – {names.length} od 10</small>
            {mode==="list"?<button type="button" className="libraryChoose" onClick={()=>begin(true)}>Odaberi više</button>:
              <button type="button" className="libraryAll" onClick={()=>selectLooks(all?[]:names.map((_,i)=>i))}>{all?"Poništi odabir":"Označi sve"}</button>}
          </div>
          <div className="lookList" role="group" aria-label="Spremljeni izgledi">
            {names.map((n,i)=>{
              const content=<>
                <LookSwatch tone={previews[i]?.tone}/>
                <span className="lookInfo"><strong>{n}</strong><small>{previews[i]?.detail}</small></span>
                {i===active&&<small className="activeLook">Aktivan</small>}
              </>;
              return mode==="list"?<button key={i} type="button" aria-pressed={i===active} onClick={()=>{if(i!==active){choose(i);report("");select(undefined);}}}>{content}</button>:
                <label key={i}>{content}<input type="checkbox" checked={picked.includes(i)} aria-label={"Odaberi izgled "+n} onChange={()=>change(i)}/></label>;
            })}
          </div>
          {mode==="multiple"?<>
            <small role="status">Odabrano {picked.length} od {names.length}</small>
            <div className="libraryActions">
              <button type="button" onClick={()=>set("list")}>Odustani</button>
              <button type="button" className="libraryDelete" disabled={!picked.length} onClick={()=>set("remove")}>Obriši odabrane ({picked.length})</button>
            </div>
          </>:<>
          <small className="libraryStorage">{syncLabel}</small>
          <footer className="libraryActions">
            {names.length<10&&<button className="saveLook" type="button" onClick={()=>{
              edit(Array.from("ABCDEFGHIJ").find(letter=>!names.some(n=>n.toUpperCase()===letter))??"");
              remember(signature);set("copy");
            }}>+ Novi izgled</button>}
            <button type="button" onClick={()=>{edit(title??"");remember(signature);set("rename");}}>Preimenuj</button>
            {names.length>1&&<button className="libraryDelete" type="button" onClick={()=>begin(false)}>Obriši</button>}
          </footer>
          {names.length>=10&&<small>Za novi izgled prvo oslobodi mjesto.</small>}
          <button type="button" className="openGallery" onClick={()=>{preview();set("gallery");}}>
            <LibraryIcon name="gallery"/>Galerija izgleda<small>8 stilova</small></button>
          <ShareLook key={active} exportLook={exportLook} importLook={importLook} full={names.length>=10}/>
          <details className="lookFiles"><summary><LibraryIcon name="folder"/>Datoteke izgleda<LibraryIcon name="down"/></summary>
          <small>Spremi kopiju na uređaj ili dodaj izgled iz JSON datoteke.</small>
          <button type="button" className="exportLook" onClick={async ()=>{
            const {downloadBlob}=await import("../../../../../../src/components/editor/EarlierDraft");
            downloadBlob(new Blob([exportLook()],{type:"application/json"}),"Ductura-izgled-"+(active+1)+".json");
          }}><LibraryIcon name="import"/>Preuzmi izgled (.json)</button>
          <input ref={picker} type="file" accept=".json,application/json" hidden onChange={async event=>{
            const item=event.target.files?.[0];
            event.target.value="";
            if(!item)return;
            report("");select(undefined);
            if(item.size>512*1024){report("Datoteka je prevelika. Odaberi izvezeni izgled do 512 KB.");return;}
            try{select(await item.text());}catch{report("Datoteku nije moguće pročitati.");}
          }}/>
          <button type="button" className="exportLook" disabled={names.length>=10} onClick={()=>picker.current?.click()}><LibraryIcon name="export"/>Uvezi iz datoteke</button>
          {file!==undefined && <button className="saveLook" type="button" onClick={()=>{report(importLook(file));select(undefined);}}>Dodaj kao novi izgled</button>}
          {notice && <small role="status">{notice}</small>}
          </details>
          </>}
        </> : <>
          {mode==="remove"?<>
            <p>Trajno ćeš obrisati sljedeće izglede iz {light?"svijetle":"tamne"} teme.</p>
            <ul className="libraryRemoval">{names.map((n,i)=>picked.includes(i)&&<li key={i}>{n}</li>)}</ul>
            {all?<p>Ostat će jedan zadani izgled A.</p>:picked.includes(active)&&<p>Aktivan će biti izgled „{names.find((_,i)=>!picked.includes(i))}”.</p>}
            <p>{syncLabel}</p>
          </>:<>
            <div className="namePreview"><LookSwatch tone={previews[active]?.tone}/>
              <div><strong>{title}</strong><small>{previews[active]?.detail}</small></div>
            </div>
            <label className="libraryName"><span>{mode==="copy"?"Naziv kopije":"Novi naziv"}<small aria-hidden="true">{name.length} / 28</small></span><input aria-invalid={duplicate} placeholder="Naziv izgleda" autoFocus maxLength={28} value={name} onFocus={e => e.target.select()} onChange={e => edit(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                panel.current?.querySelector<HTMLButtonElement>(".saveLook")?.click();
              } }} /></label>
            {duplicate && <small role="alert">Taj naziv već postoji.</small>}
          </>}
          <div className="nameActions"><button className={mode==="remove"?"saveLook libraryDelete":"saveLook"} type="button" disabled={mode !== "remove" && (!name.trim() || duplicate)}
            onClick={() => {
              if (mode === "remove") remove(picked);
              else if (mode === "rename") rename(name.trim());
              else copy(name.trim());
              close();
            }}>{mode === "remove" ? "Potvrdi brisanje ("+picked.length+")" : mode === "copy" ? "Stvori izgled" : "Spremi"}</button>
          <button type="button" onClick={() => set(mode==="remove"&&batch?"multiple":"list")}>Odustani</button></div>
        </>}
      </div>}
    </dialog>
  </div>;
}
