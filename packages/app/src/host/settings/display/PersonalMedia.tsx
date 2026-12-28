"use client";
import {usePrivateStorage} from "./private-storage";
import {useEffect,useRef,useState} from "react";
import "./personal-media.css";

const slots=[
  ["text","Tekst","#eeeeee"],["muted","Pomoćni tekst","#aaaaaa"],["title","Naslovi","#ffffff"],
  ["accent","Naglasci","#94b7fc"],["link","Poveznice","#89c9fa"],["selection","Odabir teksta","#99b9eb"],
  ["focus","Fokus tipkovnice","#9ee2fa"],["border","Obrubi","#555555"],["card","Kartice","#202020"]
] as const;
type Slot=typeof slots[number][0];
type Picture={url:string;name:string};
type Tokens={colors:Partial<Record<Slot,string>>;shade:number};
const defaults:Tokens={colors:{},shade:55};
const changed="ductura:personal-media";
const maxFont=1024*1024;
type Kind="image"|"font";
const formats=["wOFF","wOF2","OTTO","\x00\x01\x00\x00"];
const bytes=(url:string)=>Uint8Array.from(atob(url),c=>c.charCodeAt(0));
export function readTokens(raw:string|null):Tokens{
  try{
    const obj=JSON.parse(raw??"null");
    const colors:Tokens["colors"]={};
    for(const [key] of slots){
      const hex=obj?.colors?.[key];
      if(typeof hex==="string"&&/^#[a-f0-9]{6}$/i.test(hex))colors[key]=hex;
    }
    const shade=obj?.shade;
    return {colors,shade:Number.isInteger(shade)&&shade>=0&&shade<=100?shade:55};
  }catch{return defaults;}
}
function asset(raw:string|null,kind:Kind):Picture|undefined{
  try{
    if(!raw||raw.length>1500000)return;
    const {url,name}=JSON.parse(raw);
    if(typeof name!=="string"||typeof url!=="string")return;
    const format=kind==="image"?/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+={0,2}$/:/^[a-zA-Z0-9+/]+={0,2}$/;
    if(!format.test(url))return;
    return {url,name:name.slice(0,90)};
  }catch{return;}
}
function read(key:string){
  try{
    return {tokens:readTokens(localStorage.getItem(key)),image:asset(localStorage.getItem(key+".image"),"image"),font:asset(localStorage.getItem(key+".font"),"font")};
  }catch{return {tokens:defaults,image:undefined,font:undefined};}
}
async function encode(file:File,kind:Kind){
  if(kind==="font"){
    if(file.size>maxFont)throw Error("Font može imati najviše 1 MB. Pokušaj s WOFF2 datotekom.");
    const buffer=await file.arrayBuffer();
    if(!formats.includes(String.fromCharCode(...new Uint8Array(buffer,0,4))))throw Error("Odaberi font WOFF2, WOFF, TrueType ili OpenType.");
    await new FontFace("DucturaCheck",buffer).load();
    const data=new Uint8Array(buffer);
    let s="";
    for(let i=0;i<data.length;i+=8192)s+=String.fromCharCode(...data.subarray(i,i+8192));
    return btoa(s);
  }
  if(file.size>12*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Odaberi JPG, PNG ili WebP do 12 MB.");
  const bitmap=await createImageBitmap(file);
  try{
    const ratio=Math.min(1,1920/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
    canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
    const ctx=canvas.getContext("2d");
    if(!ctx)throw Error("Slika se ne može prikazati.");
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    for(const quality of [.84,.66,.45]){
      const url=canvas.toDataURL("image/jpeg",quality);
      if(url.length<1200000)return url;
    }
    throw Error("Odaberi manju sliku.");
  }finally{bitmap.close();}
}
function ink(hex:string){
  const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(n=>n<.04045?n/12.92:((n+.055)/1.055)**2.4);
  return r!*.2126+g!*.7152+b!*.0722>.179?"#101010":"#ffffff";
}
function paint({colors:c,shade}:Tokens,image:boolean,font:boolean){
  const scope='html:root[data-page-appearance]:not([data-display-contrast="more"],[data-editor-look]) [data-shell][data-ready]';
  const base=scope+" > main[data-page]";
  const rules:string[]=[];
  if(image)rules.push(scope+':has(> main[data-page])::before{background:linear-gradient(rgb(0 0 0 / '+shade+'%),rgb(0 0 0 / '+shade+'%)),var(--personal-photo) center/cover no-repeat!important;filter:none!important;}');
  function add(value:string|undefined,style:string,suffix=""){
    if(value)rules.push(base+suffix+"{"+style+"}");
  }
  add(c.text,'--ink:'+c.text+';color:'+c.text);
  add(c.muted,'--ink-2:'+c.muted+';--ink-3:'+c.muted+';--muted:'+c.muted);
  add(c.title,'color:'+c.title+'!important',' :is(h1,h2,h3,h4,h5,h6)');
  if(c.accent){
    add(c.accent,'--accent:'+c.accent+';--page-accent:'+c.accent+';--cta-fill:'+c.accent+';--accent-ink:'+ink(c.accent)+';--cta-fill-ink:'+ink(c.accent)+';accent-color:'+c.accent);
  }
  add(c.link,'color:'+c.link+'!important',' a[href]:not([role=button])');
  if(c.selection)add(c.selection,'background:'+c.selection+';color:'+ink(c.selection),' ::selection');
  add(c.focus,'--focus-ring:'+c.focus);
  add(c.focus,'outline:2px solid '+c.focus+'!important;outline-offset:3px',' :focus-visible');
  add(c.border,'--line:'+c.border+';--line-2:'+c.border+';--rule-2:'+c.border);
  add(c.card,'--card:'+c.card+';--raised:'+c.card);
  if(font){
    add("yes",'--page-type-body:DucturaLocal,system-ui;--page-type-head:DucturaLocal,system-ui;--ff-ui:DucturaLocal,system-ui;--ff-display:DucturaLocal,system-ui;--serif:DucturaLocal,system-ui;font-family:DucturaLocal,system-ui!important');
    add("yes",'font-family:DucturaLocal,system-ui!important',' :is(button,input,textarea,select,h1,h2,h3,h4,h5,h6)');
  }
  return rules.length?"@media(forced-colors:none){"+rules.join("\n")+"}":"";
}

export function PersonalMedia({storage,runtime=false}:{storage:string;runtime?:boolean}){
  const key=usePrivateStorage(storage);
  if(!key)return runtime?null:<p>Prijavi se za korištenje osobnih datoteka.</p>;
  return <Media key={key} runtime={runtime} owner={key+".personalMedia"}/>;
}
function Media({owner,runtime}:{owner:string;runtime:boolean}){
  const [{tokens,image,font},set]=useState(()=>read(owner));
  const [message,tell]=useState("");
  const [busy,load]=useState(false);
  const valid=useRef(true);
  useEffect(()=>{
    valid.current=true;
    function refresh(e:Event){
      const key=e instanceof StorageEvent?e.key:(e as CustomEvent<string>).detail;
      if(key===owner){
        // A slider can emit sixty updates per second. Keep larger blobs intact.
        try{
          const colors=readTokens(localStorage.getItem(owner));
          set(old=>({...old,tokens:colors}));
        }catch{ /* Keep the last readable preferences. */ }
      }else if(!key||key===owner+".image"||key===owner+".font")set(read(owner));
    }
    set(read(owner));
    window.addEventListener("storage",refresh);
    window.addEventListener(changed,refresh);
    return ()=>{
      valid.current=false;
      window.removeEventListener("storage",refresh);
      window.removeEventListener(changed,refresh);
    };
  },[owner]);
  const photo=image?.url,face=font?.url;
  useEffect(()=>{
    if(!runtime||!photo)return;
    const root=document.documentElement;
    root.style.setProperty("--personal-photo",'url("'+photo+'")');
    return ()=>{root.style.removeProperty("--personal-photo");};
  },[runtime,photo]);
  useEffect(()=>{
    if(!runtime||!face||typeof FontFace==="undefined")return;
    let active=true;
    try{
      const item=new FontFace("DucturaLocal",bytes(face));
      void item.load().then(()=>{if(active)document.fonts.add(item);}).catch(()=>{});
      return ()=>{active=false;document.fonts.delete(item);};
    }catch{return;}
  },[runtime,face]);
  if(runtime){
    const rules=paint(tokens,!!image,!!font);
    return rules?<style data-personal-media="">{rules}</style>:null;
  }
  function save(key:string,data?:Picture|Tokens){
    try{
      if(data)localStorage.setItem(key,JSON.stringify(data));else localStorage.removeItem(key);
      window.dispatchEvent(new CustomEvent(changed,{detail:key}));
      tell("");
    }catch{tell("Nema dovoljno mjesta u pregledniku. Pokušaj s manjom datotekom.");}
  }
  async function upload(file:File,kind:Kind){
    tell("");load(true);
    try{
      const url=await encode(file,kind);
      if(valid.current)save(owner+"."+kind,{name:file.name.slice(0,90),url});
    }catch(error){if(valid.current)tell(error instanceof Error&&error.constructor===Error?error.message:"Datoteku nije moguće otvoriti. Provjeri format.");}
    finally{if(valid.current)load(false);}
  }
  return <fieldset className="personalMedia" disabled={busy}>
    <legend>Vlastiti stil</legend>
    <p>Datoteke ostaju u ovom pregledniku. Tvoje postavke imaju prednost pred temom.</p>
    {(["image","font"] as const).map(kind=>{
      const item=kind==="image"?image:font;
      const title=kind==="image"?"Fotografija pozadine":"Vlastiti font";
      return <div key={kind} className="mediaAsset">
        <strong className="assetTitle"><svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={kind==="image"?"M3 5h18v14H3zM3 16l5-5 4 4 4-5 5 6M16 8h.1":"M4 8V5h16v3M12 5v14m-4 0h8"}/></svg>{title}</strong>
        <label><span>{item?.name??(kind==="image"?"JPG, PNG ili WebP":"WOFF2, WOFF, TrueType ili OpenType")}</span>
          <b>{item?"Zamijeni":"Odaberi"}</b>
          <input type="file" aria-label={title} accept={kind==="image"?"image/jpeg,image/png,image/webp":".woff2,.woff,.ttf,.otf"} onChange={event=>{
            const file=event.target.files?.[0];event.target.value="";if(file)void upload(file,kind);
          }}/>
        </label>
        {kind==="image"&&image&&<label>Zatamnjenje <input type="range" min="0" max="100" value={tokens.shade} onChange={e=>save(owner,{...tokens,shade:Number(e.target.value)})}/><output>{tokens.shade}%</output></label>}
        {item&&<button type="button" onClick={()=>save(owner+"."+kind)}>Ukloni {kind==="image"?"sliku":"font"}</button>}
      </div>;
    })}
    <strong>Vlastita paleta</strong>
    {slots.map(([key,title,initial])=><div key={key} className="mediaColor">
      <label><input type="color" value={tokens.colors[key]??initial} onChange={e=>save(owner,{...tokens,colors:{...tokens.colors,[key]:e.target.value}})}/>{title}</label>
      <button type="button" aria-label={"Vrati – "+title} disabled={!tokens.colors[key]} onClick={()=>{
        const colors={...tokens.colors};delete colors[key];save(owner,{...tokens,colors});
      }}>{tokens.colors[key]?"Vrati":"Tema"}</button>
    </div>)}
    <button type="button" onClick={()=>{save(owner);save(owner+".image");save(owner+".font");}}>Vrati zadani stil ove skupine</button>
    <span role="status">{busy?"Pripremam datoteku…":message}</span>
  </fieldset>;
}
