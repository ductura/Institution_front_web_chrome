"use client";
import {ShareLook} from "./ShareLook";
import { useId, useRef, useState } from "react";

type Props = {
  exportLook:()=>string;
  importLook:(raw:string)=>string;
  names: string[];
  active: number;
  choose: (index: number) => void;
  rename: (name: string) => void;
  copy: (name: string) => void;
  remove: () => void;
};

export function SavedLooks({ exportLook, importLook, names, active, choose, rename, copy, remove }: Props) {
  const [shown, show] = useState(false);
  const [mode, set] = useState<"list" | "rename" | "copy" | "remove">("list");
  const [name, edit] = useState("");
  const id = useId();
  const panel = useRef<HTMLDialogElement>(null);
  const picker=useRef<HTMLInputElement>(null);
  const [notice,report]=useState("");
  const [file,select]=useState<string>();
  const title = names[active];
  const duplicate = names.some((n, i) => (mode !== "rename" || i !== active) &&
    n.toLocaleLowerCase("hr") === name.trim().toLocaleLowerCase("hr"));
  const close = () => panel.current?.close();
  return <div className="savedLooks">
    <button className="lookName" type="button" aria-haspopup="dialog" aria-label={"Moji izgledi, aktivan " + title}
      onClick={() => { set("list"); report("");select(undefined);show(true); panel.current?.showModal(); }}>
      <span>{title}</span>
      <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>
    </button>
    <dialog onClose={() => show(false)} ref={panel} aria-labelledby={id} onKeyDown={e => e.stopPropagation()}
      onClick={e => { if (e.target === panel.current) close(); }}>
      {shown && <div className="savedInner">
        <header><h3 id={id}>{mode === "list" ? "Moji izgledi" : mode === "rename" ? "Preimenuj izgled" :
          mode === "copy" ? "Novi izgled" : "Obrisati izgled?"}</h3>
          <button type="button" onClick={close} aria-label="Zatvori izglede">×</button></header>
        {mode === "list" ? <>
          <small>{names.length} od 10. Do odjave u ovom pregledniku</small>
          <div className="lookList">
            {names.map((n, i) => <button key={i} type="button" aria-pressed={i === active}
              onClick={() => { choose(i); close(); }}>{n}</button>)}
          </div>
          {names.length < 10 && <button className="saveLook" type="button" onClick={() => {
            edit(Array.from("ABCDEFGHIJ").find(letter => !names.some(n => n.toUpperCase() === letter)) ?? "");
            set("copy");
          }}>+ Novi izgled</button>}
          <footer>
            <button type="button" onClick={() => { edit(title ?? ""); set("rename"); }}>Preimenuj</button>
            {names.length > 1 && <button type="button" onClick={() => set("remove")}>Obriši</button>}
          </footer>
          <ShareLook exportLook={exportLook} importLook={importLook} full={names.length>=10}/>
          <button type="button" className="exportLook" onClick={async ()=>{
            const {downloadBlob}=await import("../../../../../../src/components/editor/EarlierDraft");
            downloadBlob(new Blob([exportLook()],{type:"application/json"}),"Ductura-izgled-"+(active+1)+".json");
          }}>Izvezi aktivni izgled (.json)</button>
          <input ref={picker} type="file" accept=".json,application/json" hidden onChange={async event=>{
            const item=event.target.files?.[0];
            event.target.value="";
            if(!item)return;
            report("");select(undefined);
            if(item.size>512*1024){report("Datoteka je prevelika. Odaberi izvezeni izgled do 512 KB.");return;}
            try{select(await item.text());}catch{report("Datoteku nije moguće pročitati.");}
          }}/>
          <button type="button" className="exportLook" disabled={names.length>=10} onClick={()=>picker.current?.click()}>Uvezi iz datoteke</button>
          {file!==undefined && <button className="saveLook" type="button" onClick={()=>{report(importLook(file));select(undefined);}}>Dodaj kao novi izgled</button>}
          {notice && <small role="status">{notice}</small>}
        </> : <>
          {mode === "remove" ? <p>Izgled „{title}” bit će trajno obrisan.</p> : <>
            {mode === "copy" && <p>Počni s kopijom izgleda „{title}”.</p>}
            <label>Naziv<input autoFocus maxLength={28} value={name} onFocus={e => e.target.select()} onChange={e => edit(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                panel.current?.querySelector<HTMLButtonElement>(".saveLook")?.click();
              } }} /></label>
            {duplicate && <small role="alert">Taj naziv već postoji.</small>}
          </>}
          <button className="saveLook" type="button" disabled={mode !== "remove" && (!name.trim() || duplicate)}
            onClick={() => {
              if (mode === "remove") remove();
              else if (mode === "rename") rename(name.trim());
              else copy(name.trim());
              close();
            }}>{mode === "remove" ? "Obriši izgled" : mode === "copy" ? "Stvori izgled" : "Spremi"}</button>
          <button type="button" onClick={() => set("list")}>Odustani</button>
        </>}
      </div>}
    </dialog>
  </div>;
}
