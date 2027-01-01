"use client";
import {useEffect,useState} from "react";
import {communityCode,decodeSharedLook} from "./ShareLook";
import {selected} from "./PagePalette";

declare global { interface Window { ducturaGallery?: GalleryApi } }

const designs=[
  ["Midnight","night","blue","Geist","Smooth",22,20],
  ["Obsidian","obsidian","pearl","Manrope","Minimal",10,28],
  ["Nordic","pine","sage","DM Sans","Elegant",20,18],
  ["Paper","amber","sand","Source Serif 4","Minimal",8,8],
  ["Titanium","graphite","silver","IBM Plex Sans","Smooth",30,34],
  ["Aurora","silk","mint","Outfit","Fluid",36,26],
  ["Monochrome","black","silver","Inter","Minimal",0,0],
  ["Crystal","onyx","sky","Sora","Elegant",56,8],
] as const;
type Design=typeof designs[number];
type Props={storage:string;light:boolean;full:boolean;exportLook:()=>string;preview:(raw?:string)=>void;importLook:(raw:string)=>string;back:()=>void};
function build(raw:string,[name,id,accent,face,style,transparency,blur]:Design){
  const copy=JSON.parse(raw);
  // Retain the person's layout, zoom and reading preferences. Only the visual recipe changes.
  copy.look={...copy.look,name,background:{id,color:"#141310",settings:{}},palette:{id:accent,tint:35},
    type:{...copy.look.type,face,heading:face},motion:{style},transparency,blur,solid:false};
  return JSON.stringify(copy);
}
function read(key:string){
  try {
    const ids=JSON.parse(localStorage.getItem(key)??"[]");
    if(Array.isArray(ids))return designs.map(d=>d[0]).filter(id=>ids.includes(id));
  }catch{ /* Private browsing. */ }
  return [];
}
export function LookGallery({storage,light,full,exportLook,importLook,preview,back}:Props){
  const key=storage+".gallery";
  const [favorites,set]=useState(()=>read(key));
  const [only,filter]=useState(false);
  const [receive,enter]=useState(false);
  const [community,browse]=useState(false);
  const adapter=document.documentElement.dataset.gallery==="true"?window.ducturaGallery:undefined;
  const [code,edit]=useState("");
  const [received,show]=useState<string>();
  const [active,pick]=useState<Design>();
  const [status,tell]=useState("");
  const tryLook=(row?:Design)=>{
    pick(row);tell("");
    preview(row?build(exportLook(),row):undefined);
  };
  if(community&&adapter)return <Community api={adapter} storage={storage} full={full} light={light} exportLook={exportLook}
    preview={preview} importLook={importLook} back={()=>{tryLook();browse(false);}}/>;
  if(receive)return <>
    <div className="libraryMeta"><button type="button" data-gallery-back=".galleryReceived" onClick={()=>{enter(false);show(undefined);tryLook();}}>Natrag u galeriju</button></div>
    <label className="galleryCode">Kod drugog korisnika
      <textarea rows={4} value={code} spellCheck={false} autoComplete="off" autoCapitalize="off" placeholder="DUCTURA1.…"
        onChange={event=>{edit(event.target.value);show(undefined);tryLook();}}/>
    </label>
    <small>Pregled prikazuje stil bez promjene uvećanja i rasporeda. Kopija uključuje i te postavke.</small>
    <div className="libraryActions">
      <button type="button" disabled={!code.trim()} onClick={()=>{
        if(received){show(undefined);tryLook();return;}
        const raw=decodeSharedLook(code);
        if(!raw)return tell("Kod nije valjan. Zalijepi cijeli kod koji počinje s DUCTURA1.");
        if(JSON.parse(raw).theme!==(light?"light":"dark"))return tell("Za ovaj izgled prvo odaberi "+(light?"tamnu":"svijetlu")+" temu.");
        tell("");show(raw);preview(raw);
      }}>{received?"Vrati prikaz":"Pregledaj izgled"}</button>
      {received&&<button type="button" className="saveLook" disabled={full} onClick={()=>{
        const result=importLook(received);
        preview();show(undefined);edit("");tell(result);
      }}>Dodaj kopiju</button>}
    </div>
    {full&&<small>Za novu kopiju oslobodi mjesto u Mojim izgledima.</small>}
    {status&&<small role="status">{status}</small>}
  </>;
  return <>
    <div className="libraryMeta"><button type="button" onClick={back}>Moji izgledi</button>
      <button type="button" aria-pressed={only} onClick={()=>{tryLook();filter(!only);}}>{only?"Prikaži sve":"Favoriti ("+favorites.length+")"}</button></div>
    {adapter&&<button className="galleryCommunity" type="button" onClick={()=>{tryLook();browse(true);}}>Galerija zajednice</button>}
    <button className="galleryReceived" type="button" onClick={()=>{tryLook();enter(true);}}>Pregledaj primljeni kod</button>
    <small>Odaberi izgled za pregled na stranici. Kopiju možeš uređivati u Postavkama izgleda.</small>
    <div className="galleryTiles">
      {only&&!favorites.length&&<p>Označi omiljene izglede srcem.</p>}
      {designs.filter(row=>!only||favorites.includes(row[0])).map(row=>{
        const [name,,id,face]=row;
        const tone=selected({id,tint:35})[light?3:2];
        const liked=favorites.includes(name);
        return <div key={name}>
          <button type="button" className="galleryDesign" aria-pressed={active===row} onClick={()=>tryLook(active===row?undefined:row)}>
            <svg viewBox="0 0 124 48" width="100%" aria-hidden="true" fill={tone}>
              <rect width="124" height="48" rx="8" opacity=".12"/>
              <rect x="10" y="10" width="48" height="5" rx="2.5"/>
              <rect x="10" y="23" width="104" height="5" rx="2.5" opacity=".45"/>
              <rect x="10" y="33" width="74" height="5" rx="2.5" opacity=".28"/>
            </svg>
            <strong>{name}</strong><small>{face}</small>
          </button>
          <button type="button" className="galleryHeart" aria-label={"Favorit "+name} aria-pressed={liked} onClick={()=>{
            const next=liked?favorites.filter(n=>n!==name):[...favorites,name];
            if(only&&active===row)tryLook();
            set(next);
            try{localStorage.setItem(key,JSON.stringify(next));}catch{tell("Favoriti vrijede do zatvaranja galerije.");}
          }}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill={liked?"currentColor":"none"} stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M12 21 3.8 12.6C-2 5.6 6 0 12 6.6 18 0 26 5.6 20.2 12.6Z"/></svg>
          </button>
        </div>;
      })}
    </div>
    {active&&<div className="libraryActions">
      <button type="button" onClick={()=>tryLook()}>Vrati prikaz</button>
      <button type="button" className="saveLook" disabled={full} onClick={()=>{
        const result=importLook(build(exportLook(),active));
        tryLook();tell(result);
      }}>Kopiraj {active[0]}</button>
    </div>}
    {full&&<small>Za novu kopiju oslobodi mjesto u Mojim izgledima.</small>}
    {status&&<small role="status">{status}</small>}
  </>;
}

type Entry={id:string;name:string;code:string;mine:boolean};
type GalleryApi={list:()=>Promise<{items:Entry[]}>;post:(entry:Pick<Entry,"name"|"code">)=>Promise<{id:string}>;remove:(id:string)=>Promise<unknown>};
const validId=(id:unknown):id is string=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
function published(items:Entry[]){
  if(!Array.isArray(items))throw Error();
  return items.slice(0,100).flatMap(item=>{
    if(!item||!validId(item.id)||typeof item.name!=="string"||!item.name.trim()||typeof item.code!=="string")return [];
    const raw=decodeSharedLook(item.code,true);
    if(!raw)return [];
    const data=JSON.parse(raw);
    const name=item.name.trim().slice(0,28);
    data.look.name=name;
    return [{id:item.id,name,mine:item.mine===true,raw:JSON.stringify(data),light:data.theme==="light",tone:selected(data.look.palette)[data.theme==="light"?3:2]}];
  });
}
function Community({storage,api,light,full,exportLook,preview,importLook,back}:Props&{api:GalleryApi}){
  const [items,set]=useState<ReturnType<typeof published>>([]);
  const [loading,wait]=useState(true);
  const [attempt,retry]=useState(0);
  const [name,edit]=useState("");
  const [code,prepare]=useState("");
  const [consent,agree]=useState(false);
  const [busy,work]=useState(false);
  const [status,tell]=useState("");
  const [target,pick]=useState("");
  const [removing,confirm]=useState("");
  const key=storage+".community-favorites";
  const [favorites,favorite]=useState<string[]>(()=>{
    try{
      const data=JSON.parse(localStorage.getItem(key)??"[]");
      if(Array.isArray(data))return data.filter(validId);
    }catch{ /* Storage unavailable. */ }
    return [];
  });
  const active=items.find(row=>row.id===target);
  function keep(raw:string){
    // Community posts never carry a layout or accessibility settings. Keep the receiver's own.
    const copy=JSON.parse(raw);
    const current=JSON.parse(exportLook()).look;
    copy.look.snapshot=current.snapshot;
    copy.look.reading=current.reading;
    return JSON.stringify(copy);
  }
  const sorted=[...items].sort((a,b)=>Number(favorites.includes(b.id))-Number(favorites.includes(a.id)));
  function endPreview(){preview();pick("");confirm("");}
  useEffect(()=>{
    let mounted=true;
    wait(true);
    api.list().then(data=>{if(mounted)set(published(data.items));})
      .catch(()=>{if(mounted)tell("Galeriju trenutačno nije moguće učitati.");})
      .finally(()=>{if(mounted)wait(false);});
    return ()=>{mounted=false;};
  },[api,attempt]);
  async function publish(){
    if(!consent||!name.trim()||!code||busy)return;
    work(true);
    try{
      if(communityCode(exportLook())!==code){prepare("");agree(false);tell("Izgled se promijenio. Ponovno provjeri objavu.");return;}
      const result=await api.post({name:name.trim(),code});
      if(!validId(result.id))throw Error();
      prepare("");edit("");agree(false);tell("Izgled je objavljen.");retry(n=>n+1);
    }catch{tell("Objava nije uspjela. Pokušaj ponovno.");}
    finally{work(false);}
  }
  async function remove(){
    if(!active?.mine||removing!==active.id||busy)return;
    work(true);
    try{
      await api.remove(active.id);
      set(rows=>rows.filter(row=>row.id!==active.id));
      endPreview();tell("Objava je uklonjena. Spremljene kopije ostaju na uređajima.");
    }catch{tell("Uklanjanje nije uspjelo. Osvježi popis i pokušaj ponovno.");}
    finally{work(false);}
  }
  return <div className="sharedGallery">
    <div className="libraryMeta"><button type="button" data-gallery-back=".galleryCommunity" disabled={busy} onClick={back}>Natrag u galeriju</button>
      {!code&&<button type="button" disabled={busy||loading} onClick={()=>{endPreview();tell("");retry(n=>n+1);}}>Osvježi</button>}
    </div>
    <strong>Galerija zajednice</strong>
    {code?<><label>Naziv za objavu<input value={name} disabled={busy} placeholder="Bez osobnih podataka" maxLength={28} onChange={e=>{edit(e.currentTarget.value);agree(false);}}/></label>
      <small>Objavljuješ stil aktivnog izgleda i uneseni naziv. Bilješke, nacrti, raspored i podaci računa ostaju privatni.</small>
      <label className="publishConsent"><input type="checkbox" disabled={busy} checked={consent} onChange={e=>agree(e.currentTarget.checked)}/>
        Dopuštam da svi koji imaju pristup ovoj galeriji pregledaju i preuzmu kopiju.</label>
      <div className="libraryActions">
        <button type="button" data-gallery-cancel="" disabled={busy} onClick={()=>{prepare("");agree(false);tell("");}}>Odustani</button>
        <button type="button" className="saveLook" disabled={busy||!name.trim()||!consent} onClick={publish}>Objavi</button>
      </div>
    </>:<>
      <button type="button" className="galleryReceived" disabled={busy||loading} onClick={()=>{
        endPreview();tell("");
        try{prepare(communityCode(exportLook()));}catch{tell("Izgled nije moguće pripremiti za objavu.");}
      }}>Objavi aktivni izgled</button>
      {loading?<small>Učitavanje izgleda…</small>:!items.length&&!status?<small>Još nema objavljenih izgleda.</small>:null}
      <div className="sharedTiles">
        {sorted.map(row=><div key={row.id}>
          <button type="button" disabled={busy||loading} aria-pressed={active===row} onClick={()=>{
            endPreview();tell("");
            if(active===row)return;
            if(light!==row.light)return tell("Za pregled odaberi "+(row.light?"svijetlu":"tamnu")+" temu.");
            pick(row.id);preview(keep(row.raw));
          }}>
            <span style={{backgroundColor:row.tone}} aria-hidden="true"/>
            <span>{row.name}<small>{row.light?"Svijetla":"Tamna"} tema{row.mine?" (moj izgled)":""}</small></span>
          </button>
          <button type="button" aria-label={"Favorit "+row.name} aria-pressed={favorites.includes(row.id)} onClick={()=>{
            const next=favorites.includes(row.id)?favorites.filter(id=>id!==row.id):[...favorites,row.id];
            favorite(next);
            try{localStorage.setItem(key,JSON.stringify(next));}catch{tell("Favoriti vrijede do zatvaranja galerije.");}
          }}>{favorites.includes(row.id)?"♥":"♡"}</button>
        </div>)}
      </div>
      {active&&<>
        {removing?<><p>Ukloniti „{active.name}” iz galerije?</p>
          <div className="libraryActions"><button type="button" data-gallery-cancel="" disabled={busy} onClick={()=>confirm("")}>Odustani</button>
            <button type="button" disabled={busy} className="libraryDelete" onClick={remove}>Potvrdi uklanjanje</button></div></>:
          <div className="libraryActions">
            <button type="button" onClick={endPreview}>Vrati prikaz</button>
            <button type="button" className="saveLook" disabled={full} onClick={()=>{tell(importLook(keep(active.raw)));endPreview();}}>Preuzmi u Moje izglede</button>
            {active.mine&&<button type="button" className="libraryDelete" onClick={()=>confirm(active.id)}>Ukloni objavu</button>}
          </div>}
        {full&&<small>Za kopiju oslobodi mjesto u Mojim izgledima.</small>}
      </>}
    </>}
    {status&&<small role="status">{status}</small>}
  </div>;
}
