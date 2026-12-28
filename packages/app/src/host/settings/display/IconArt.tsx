"use client";
import {useEffect,useState} from "react";
import "./icon-art.css";

type Art={scale?:number;weight?:number;edge?:"round"|"square";fill?:"line"|"solid";color?:string;motion?:"lift"|"twist"|"pulse"};
type Styles=Record<string,Art>;
const valid=/^(find|create|sort|clear|done|svg-[a-z0-9]{1,7}-[a-z0-9]{1,7}|(?:tool|next|symbol)-[a-z0-9]{1,7})$/;
export function readArt(raw:string|null):Styles{
  const result:Styles={};
  try{
    const rows=JSON.parse(raw??"{}");
    for(const [key,item] of Object.entries(rows).slice(0,300)){
      if(!valid.test(key)||!item||typeof item!=="object")continue;
      const row=item as Art;
      const art:Art={};
      if(row.scale&&Number.isInteger(row.scale)&&row.scale>=65&&row.scale<=145)art.scale=row.scale;
      if(row.weight&&Number.isFinite(row.weight)&&row.weight>=.5&&row.weight<=4)art.weight=row.weight;
      if(row.edge==="round"||row.edge==="square")art.edge=row.edge;
      if(row.fill==="line"||row.fill==="solid")art.fill=row.fill;
      if(typeof row.color==="string"&&/^#[a-f0-9]{6}$/i.test(row.color))art.color=row.color;
      if(row.motion==="pulse"||row.motion==="twist"||row.motion==="lift")art.motion=row.motion;
      if(Object.keys(art).length)result[key]=art;
    }
  }catch{ /* Ignore corrupted local preferences. */ }
  return result;
}
function load(key:string){
  try{return key?readArt(localStorage.getItem(key)):{};}catch{return {};}
}
export function useIconArt(owner:string){
  const key=owner?owner+".art":"";
  const [record,set]=useState(()=>({key,styles:load(key)}));
  const [failed,warn]=useState(false);
  useEffect(()=>{
    const refresh=(event?:StorageEvent)=>{
      if(!event?.key||event.key===key)set({key,styles:load(key)});
    };
    refresh();
    window.addEventListener("storage",refresh);
    return ()=>window.removeEventListener("storage",refresh);
  },[key]);
  const save=(slot?:string,art?:Art)=>{
    if(!key)return;
    const styles=slot?load(key):{};
    if(slot){
      if(art)styles[slot]=art;
      else delete styles[slot];
    }
    try{
      const data=JSON.stringify(styles);
      const clean=readArt(data);
      if(art&&slot&&Object.keys(art).length&&!clean[slot])throw Error();
      localStorage.setItem(key,JSON.stringify(clean));
      window.dispatchEvent(new StorageEvent("storage",{key}));
      warn(false);
    }catch{warn(true);}
  };
  return {styles:record.key===key?record.styles:{},save,failed};
}

// The original SVG remains intact. Bitmap sheets have a white paper background;
// map their luminance to an ink colour without colouring the enclosing action.
export function IconArtLayer({styles}:{styles:Styles}){
  const lines:string[]=[];
  const filters=[];
  for(const [key,art] of Object.entries(styles)){
    const selector='[data-icon-art="'+key+'"]';
    const target=selector+(key.startsWith("tool-")?"::before":key.startsWith("next-")?"::after":"");
    const shape='svg'+selector+':not([data-custom-icon])';
    const stroke=[];
    if(art.weight)stroke.push("stroke-width:"+art.weight+" !important");
    if(art.edge)stroke.push("stroke-linecap:"+art.edge+" !important","stroke-linejoin:"+(art.edge==="round"?"round":"miter")+" !important");
    if(art.fill)stroke.push("fill:"+(art.fill==="solid"?"currentColor":"none")+" !important","stroke:currentColor !important");
    if(stroke.length)lines.push(shape+","+shape+" :is(path,rect,polyline,polygon,ellipse,circle,line){"+stroke.join(";")+"}");
    if(art.scale)lines.push(target+"{scale:"+art.scale/100+" !important;transform-origin:center}");
    if(art.color){
      const id="ductura-art-"+key;
      const matrix=[1,3,5].map(i=>{
        const tint=parseInt(art.color!.slice(i,i+2),16)/255;
        const range=1-tint;
        return [range*.213,range*.715,range*.072,0,tint].join(" ");
      }).join(" ")+" 0 0 0 1 0";
      filters.push(<filter key={id} id={id} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={matrix}/></filter>);
      lines.push(target+"{color:"+art.color+" !important}");
      lines.push(shape+" :is(path,circle,rect,line,polyline,polygon,ellipse){color:"+art.color+" !important}");
      if(key.startsWith("tool-")||key.startsWith("next-")){
        lines.push("html body "+selector+":not([data-custom-icon])"+(key.startsWith("tool-")?"::before":"::after")+"{background-color:"+art.color+" !important}");
      }
      lines.push(selector+":is([data-custom-icon=svg],[data-custom-icon=symbol],.catalogueMark),"+selector+"[data-custom-icon=tool]::before,"+selector+"[data-custom-icon=next]::after{filter:url(#"+id+") !important}");
    }
    if(art.motion){
      const rule="animation:icon-"+art.motion+" .36s ease both";
      lines.push("@media(prefers-reduced-motion:no-preference){html:not([data-focus-session],[data-display-motion=reduce],[data-animation=off],[data-animation=less]) :is(button,a,summary,label,[role=button]):is(:hover,:focus-visible,:focus-within) "+target+"{"+rule+"}}");
      if(key.startsWith("tool-")||key.startsWith("next-"))lines.push("@media(prefers-reduced-motion:no-preference){html:not([data-focus-session],[data-display-motion=reduce],[data-animation=off],[data-animation=less]) "+selector+":is(:hover,:focus-visible)"+(key.startsWith("tool-")?"::before":"::after")+"{"+rule+"}}");
    }
  }
  return <><style>{lines.join("\n")}</style>{filters.length>0&&<svg aria-hidden="true" width="0" height="0" style={{position:"absolute",pointerEvents:"none"}}><defs>{filters}</defs></svg>}</>;
}

export function ArtTools({owner,slot,vector}:{owner:string;slot:string;vector:boolean}){
  const {styles,save,failed}=useIconArt(owner);
  const art=styles[slot]??{};
  function change(patch:Art){save(slot,{...art,...patch});}
  return <details className="artTools">
    <summary>Prilagodi ikonu</summary>
    <label>Veličina {art.scale??100} %<input type="range" min="65" max="145" step="5" value={art.scale??100} onChange={e=>change({scale:e.currentTarget.valueAsNumber})}/></label>
    {vector?<><label>Debljina linije {art.weight??"izvorna"}<input type="range" min=".5" max="4" step=".25" value={art.weight??1.5} onChange={e=>change({weight:e.currentTarget.valueAsNumber})}/></label>
      <div>{(["round","square"] as const).map((edge,i)=><button type="button" key={edge} aria-pressed={art.edge===edge} onClick={()=>change({edge})}>{i?"Oštro":"Zaobljeno"}</button>)}</div>
      <div>{(["line","solid"] as const).map((fill,i)=><button type="button" key={fill} aria-pressed={art.fill===fill} onClick={()=>change({fill})}>{i?"Puno":"Obrub"}</button>)}</div>
    </>:<small>Za debljinu i završetke linija odaberi izvornu vektorsku ikonu.</small>}
    <label>Boja <input type="color" value={art.color??"#6688cc"} onChange={e=>change({color:e.currentTarget.value})}/></label>
    <label>Animacija<select value={art.motion??""} onChange={e=>{
      const motion=e.currentTarget.value;
      if(motion==="pulse"||motion==="twist"||motion==="lift")change({motion});
      else {const next={...art};delete next.motion;save(slot,next);}
    }}><option value="">Bez efekta</option><option value="lift">Podizanje</option><option value="twist">Zakretanje</option><option value="pulse">Puls</option></select></label>
    <button type="button" onClick={()=>save(slot)}>Vrati izvorni stil</button>
    {failed&&<small role="alert">Stil se nije spremio.</small>}
  </details>;
}
