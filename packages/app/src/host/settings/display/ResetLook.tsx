"use client";
import {useRef,useState} from "react";
import {Button, Dialog} from "@ductura/ui";

const sections=["Stil sučelja","Raspored","Ikone","Pozadina","Tipografija","Boje i akcenti","Stakleni prozori","Uvećanje","Obavijesti","Animacije","Razmaci i oblik","Pristupačnost"] as const;
const marks=[
  "M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4",
  "M3 4h18v16H3zM3 10h18M12 10v10",
  "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  "M4 4h16v16H4zM4 17l5-6 4 4 3-3 4 5M15 8h.1",
  "M4 19 10 5l6 14M6 14h8m3-4h5m-2.5 0v9",
  "M12 3a9 9 0 1 0 0 18c4 0-1-6 4-6h2c6 0 3-12-6-12ZM7 11h.2M10 7h.2M15 8h.2",
  "M4 4h12v12H4zM9 19v1h11V9h-1M7 11l4-4",
  "M16 16l5 5M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M7 10h6m-3-3v6",
  "M6 9a6 6 0 0 1 12 0v5l2 3H4l2-3zM10 20h4",
  "M4 5l8 7-8 7zM13 5l8 7-8 7",
  "M4 10V7q0-3 3-3h10q3 0 3 3v3M4 14v3q0 3 3 3h10q3 0 3-3v-3M8 12h8",
  "M12 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4M4 8l8 2 8-2M12 10v4m-5 7 5-7 5 7"
];
export type Keep = (typeof sections)[number];
export type Request = {unchanged:()=>void;skip:boolean; disable:()=>void};
export function ResetLook({names,close,apply}:{names:string[];close:()=>void;apply:(keep:Keep[],copy:string,skip:boolean)=>boolean}) {
  const cancel=useRef<HTMLButtonElement>(null);
  const [copy,setCopy]=useState(false);
  const [name,edit]=useState("");
  const [keep,choose]=useState<Keep[]>([]);
  const [skip,omit]=useState(false);
  const [failed,warn]=useState(false);
  const duplicate=names.some(n=>n.toLocaleLowerCase("hr")===name.trim().toLocaleLowerCase("hr"));
  const all=keep.length===sections.length;
  return <div className="resetWindow" onKeyDown={e=>e.stopPropagation()}>
    <Dialog open title="Vrati zadani izgled" initialFocus={cancel} onClose={close}
      error={failed?"Spremanje nije uspjelo. Izgled je ostao nepromijenjen.":undefined}
      actions={<>
        <Button ref={cancel} tone="secondary" className="cancelReset" onClick={close}>Odustani</Button>
        <Button className="confirmReset" disabled={copy&&(!name.trim()||duplicate||names.length>=10)}
          onClick={()=>{if(!apply(keep,copy?name.trim():"",skip))warn(true);}}>
          {all?(copy?"Spremi kopiju":"Zadrži sve"):copy?"Spremi i vrati":keep.length?"Vrati ostalo":"Vrati na zadano"}
        </Button>
      </>}>
      <div className="savedInner">
        <p>Odabrana tema i ostali spremljeni izgledi ostaju isti.</p>
        <div className="keepHeading"><strong>Što želiš zadržati?</strong>
          <button type="button" onClick={()=>choose(all?[]:[...sections])}>{all?"Poništi odabir":"Odaberi sve"}</button>
        </div>
        <div className="keepOptions" role="group" aria-label="Što želiš zadržati?">
          {sections.map((section,i)=><label key={section}>
            <input type="checkbox" checked={keep.includes(section)}
              onChange={e=>choose(e.target.checked?[...keep,section]:keep.filter(k=>k!==section))}/>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={marks[i]} /></svg>
            {section}
          </label>)}
        </div>
        <div className="keepNote" aria-live="polite">{all?"Zadržavaš sve postavke.":keep.length?"Zadržavaš "+keep.length+" od "+sections.length+". Ostalo se vraća na zadano.":"Bez odabira sve se postavke vraćaju na zadano."}</div>
        <label><input type="checkbox" checked={copy} disabled={names.length>=10} onChange={e=>setCopy(e.target.checked)}/>Spremi kao novi izgled</label>
        {names.length>=10 && <small>Već imaš 10 izgleda. Za novu kopiju prvo oslobodi mjesto u Mojim izgledima.</small>}
        {copy && <><input aria-label="Naziv novog izgleda" type="text" maxLength={28} value={name} placeholder="Naziv novog izgleda" onChange={e=>edit(e.target.value)}/>
          {duplicate && <small role="alert">Taj naziv već postoji.</small>}</>}
        <label><input type="checkbox" checked={skip} onChange={e=>omit(e.target.checked)}/>Ubuduće vrati bez pitanja</label>
        {skip && <small>Sljedeći put aktivni izgled vratit će se bez kopije i bez zadržavanja izmjena.</small>}
      </div>
    </Dialog>
  </div>;
}
