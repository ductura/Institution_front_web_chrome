"use client";
import {useEffect,useRef,useState} from "react";

const sections=["Stil sučelja","Raspored","Ikone","Pozadina","Tipografija","Boje i akcenti","Stakleni prozori","Uvećanje","Obavijesti","Animacije"] as const;
export type Keep = (typeof sections)[number];
export type Request = {unchanged:()=>void;skip:boolean; disable:()=>void};
export function ResetLook({names,close,apply}:{names:string[];close:()=>void;apply:(keep:Keep[],copy:string,skip:boolean)=>boolean}) {
  const ref=useRef<HTMLDialogElement>(null);
  const [copy,setCopy]=useState(false);
  const [name,edit]=useState("");
  const [keep,choose]=useState<Keep[]>([]);
  const [skip,omit]=useState(false);
  const [failed,warn]=useState(false);
  useEffect(()=>{
    const dialog=ref.current!;
    if(dialog.showModal)dialog.showModal();else dialog.open=true;
    return ()=>dialog.close?.();
  },[]);
  const duplicate=names.some(n=>n.toLocaleLowerCase("hr")===name.trim().toLocaleLowerCase("hr"));
  return <div className="savedLooks resetWindow">
    <dialog aria-label="Vrati zadani izgled" ref={ref} onCancel={e=>{e.preventDefault();close();}} onKeyDown={e=>e.stopPropagation()}>
      <div className="savedInner">
        <header><h3>Vrati zadani izgled?</h3><button type="button" aria-label="Zatvori potvrdu" onClick={close}>×</button></header>
        <small>Mijenja se samo aktivni izgled. Ostali izgledi i odabrana tema ostaju sačuvani.</small>
        <label><input type="checkbox" checked={copy} disabled={names.length>=10} onChange={e=>setCopy(e.target.checked)}/>Spremi kao novi izgled</label>
        {names.length>=10 && <small>Već imaš 10 izgleda. Za novu kopiju prvo oslobodi mjesto u Mojim izgledima.</small>}
        {copy && <><input aria-label="Naziv novog izgleda" type="text" maxLength={28} value={name} placeholder="Naziv novog izgleda" onChange={e=>edit(e.target.value)}/>
          {duplicate && <small role="alert">Taj naziv već postoji.</small>}</>}
        <details><summary>Što želiš zadržati? {keep.length>0 && "("+keep.length+")"}</summary>
          <div className="keepOptions">{sections.map(section=><label key={section}><input type="checkbox" checked={keep.includes(section)}
            onChange={e=>choose(e.target.checked?[...keep,section]:keep.filter(k=>k!==section))}/>{section}</label>)}</div>
        </details>
        <label><input type="checkbox" checked={skip} onChange={e=>omit(e.target.checked)}/>Ubuduće vrati bez pitanja</label>
        {skip && <small>Sljedeći put aktivni izgled vratit će se bez kopije i bez zadržavanja izmjena.</small>}
        {failed && <p role="alert">Spremanje nije uspjelo. Izgled je ostao nepromijenjen.</p>}
        <button type="button" className="saveLook confirmReset" disabled={copy&&(!name.trim()||duplicate||names.length>=10)}
          onClick={()=>{if(!apply(keep,copy?name.trim():"",skip))warn(true);}}>
          {copy?"Spremi i vrati":keep.length?"Vrati ostalo":"Vrati na zadano"}
        </button>
        <button type="button" className="cancelReset" onClick={close}>Odustani</button>
      </div>
    </dialog>
  </div>;
}
