"use client";
import {memo,useEffect,useState} from "react";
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
      window.dispatchEvent(new CustomEvent("ductura:visual-change",{detail:key}));
      window.dispatchEvent(new StorageEvent("storage",{key}));
      warn(false);
    }catch{warn(true);}
  };
  return {styles:record.key===key?record.styles:{},save,failed};
}

// Catalogue tiles have an opaque white ground. Convert dark ink (or an
// original symbol's alpha) into a mask before applying local contour edits.
// These are visual approximations, never replacements for the source asset.
function StampFilter({id,art,tile}:{id:string;art:Art;tile:boolean}){
  const thickness=art.weight??1.5;
  const radius=Math.min(1.5,Math.abs(thickness-1.5)*.6+(art.fill==="solid"?.7:0));
  const mask=tile?"0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -.213 -.715 -.072 1 0":
    "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0";
  const tint=art.color??(tile?"#252b35":"currentColor");
  const sharp=art.edge==="square";
  return <filter id={id} colorInterpolationFilters="sRGB">
    <feColorMatrix in="SourceGraphic" type="matrix" values={mask} result="base"/>
    {radius>.05&&<feMorphology operator={thickness<1.5&&art.fill!=="solid"?"erode":"dilate"} radius={radius}/>}
    <feGaussianBlur stdDeviation={art.edge==="round"?.62:.22} result="soft"/>
    <feComponentTransfer result="ink">
      <feFuncA type="linear" slope={sharp?3:art.edge==="round"?2:1.15} intercept={sharp?-.65:art.edge==="round"?-.27:0}/>
    </feComponentTransfer>
    {art.fill==="line"&&<>
      <feMorphology in="ink" operator="dilate" radius="1" result="outer"/>
      <feMorphology in="ink" operator="erode" radius="1" result="inner"/>
      <feComposite in="outer" in2="inner" operator="out" result="outline"/>
    </>}
    <feFlood floodColor={tint} result="tint"/>
    <feComposite in="tint" in2={art.fill==="line"?"outline":"ink"} operator="in" result="stamp"/>
    {tile&&<>
      <feFlood floodColor="#ffffff" result="paper"/>
      <feComposite in="stamp" in2="paper" operator="over" result="tile"/>
      <feComposite in="tile" in2="SourceAlpha" operator="in"/>
    </>}
  </filter>;
}
export const IconArtLayer=memo(function IconArtLayer({styles}:{styles:Styles}){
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
      lines.push(target+"{color:"+art.color+" !important}");
      lines.push(shape+" :is(path,circle,rect,line,polyline,polygon,ellipse){color:"+art.color+" !important}");
      if(key.startsWith("tool-")||key.startsWith("next-")){
        lines.push("html body "+selector+":not([data-custom-icon])"+(key.startsWith("tool-")?"::before":"::after")+"{background-color:"+art.color+" !important}");
      }
    }
    if(stroke.length||art.color){
      const id="ductura-art-"+key;
      filters.push(<StampFilter key={id} id={id} art={art} tile/>);
      lines.push(selector+":is([data-custom-icon=svg],[data-custom-icon=symbol],.catalogueMark),"+selector+"[data-custom-icon=tool]::before,"+selector+"[data-custom-icon=next]::after{filter:url(#"+id+") !important}");
      if(stroke.length&&/^(tool|next|symbol)-/.test(key)){
        filters.push(<StampFilter key={id+"-mono"} id={id+"-mono"} art={art} tile={false}/>);
        const pseudo=key.startsWith("tool-")?"::before":key.startsWith("next-")?"::after":"";
        lines.push(selector+":not([data-custom-icon])"+pseudo+"{filter:url(#"+id+"-mono) !important}");
      }
    }
    if(art.motion){
      const rule="animation:icon-"+art.motion+" .36s ease both";
      lines.push("@media(prefers-reduced-motion:no-preference){html:not([data-focus-session],[data-display-motion=reduce],[data-animation=off],[data-animation=less]) :is(button,a,summary,label,[role=button]):is(:hover,:focus-visible,:focus-within) "+target+"{"+rule+"}}");
      if(key.startsWith("tool-")||key.startsWith("next-"))lines.push("@media(prefers-reduced-motion:no-preference){html:not([data-focus-session],[data-display-motion=reduce],[data-animation=off],[data-animation=less]) "+selector+":is(:hover,:focus-visible)"+(key.startsWith("tool-")?"::before":"::after")+"{"+rule+"}}");
    }
  }
  return <><style>{lines.join("\n")}</style>{filters.length>0&&<svg aria-hidden="true" width="0" height="0" style={{position:"absolute",pointerEvents:"none"}}><defs>{filters}</defs></svg>}</>;
});

export function ArtTools({owner,slot,vector}:{owner:string;slot:string;vector:boolean}){
  const {styles,save,failed}=useIconArt(owner);
  const art=styles[slot]??{};
  function change(patch:Art){save(slot,{...art,...patch});}
  return <details className="artTools">
    <summary>Prilagodi ikonu</summary>
    <label>Veličina {art.scale??100} %<input type="range" min="65" max="145" step="5" value={art.scale??100} onChange={e=>change({scale:e.currentTarget.valueAsNumber})}/></label>
    <label>Debljina linije {art.weight??"izvorna"}<input type="range" min=".5" max="4" step=".25" value={art.weight??1.5} onChange={e=>change({weight:e.currentTarget.valueAsNumber})}/></label>
      <div>{(["round","square"] as const).map((edge,i)=><button type="button" key={edge} aria-pressed={art.edge===edge} onClick={()=>change({edge})}>{i?"Oštro":"Zaobljeno"}</button>)}</div>
      <div>{(["line","solid"] as const).map((fill,i)=><button type="button" key={fill} aria-pressed={art.fill===fill} onClick={()=>change({fill})}>{i?"Puno":"Obrub"}</button>)}</div>
    {!vector&&<small>Na slikovnim ikonama oblik i debljina približno se prilagođavaju prema obrisu.</small>}
    <label>Boja <input type="color" value={art.color??"#6688cc"} onChange={e=>change({color:e.currentTarget.value})}/></label>
    <div className="artColors">
      {["#202328","#F4F1E9","#987236","#5476D8","#167D6E","#9F428A"].map((color,index)=><button type="button" aria-label={["Grafit","Biser","Bronca","Plava","Zelena","Ljubičasta"][index]} key={color} aria-pressed={art.color?.toLowerCase()===color.toLowerCase()} onClick={()=>change({color})}><i style={{backgroundColor:color}}/></button>)}
    </div>
    <label>Animacija<select value={art.motion??""} onChange={e=>{
      const motion=e.currentTarget.value;
      if(motion==="pulse"||motion==="twist"||motion==="lift")change({motion});
      else {const next={...art};delete next.motion;save(slot,next);}
    }}><option value="">Bez efekta</option><option value="lift">Podizanje</option><option value="twist">Zakretanje</option><option value="pulse">Puls</option></select></label>
    {art.motion&&<button type="button" onClick={()=>{
      if(!valid.test(slot)||window.matchMedia?.("(prefers-reduced-motion: reduce)").matches||
        document.documentElement.matches("[data-focus-session],[data-display-motion=reduce],[data-animation=off],[data-animation=less]"))return;
      const pseudo=slot.startsWith("tool-")?"::before":slot.startsWith("next-")?"::after":null;
      for(const node of document.querySelectorAll('[data-icon-art="'+slot+'"]')){
        const keyframes=art.motion==="twist"?{rotate:["0deg","-18deg","10deg","0deg"]}:
          art.motion==="lift"?{translate:["0","0 -5px","0"]}:{opacity:[1,.32,1]};
        node.animate?.(keyframes,{duration:520,easing:"ease-in-out",pseudoElement:pseudo});
      }
    }}>Ponovi animaciju</button>}
    <button type="button" onClick={()=>save(slot)}>Vrati izvorni stil</button>
    {failed&&<small role="alert">Stil se nije spremio.</small>}
  </details>;
}
