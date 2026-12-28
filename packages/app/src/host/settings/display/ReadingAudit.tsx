"use client";
import {useEffect,useRef,useState} from "react";

// Ignore images and translucent backgrounds instead of inventing a contrast ratio.
function luminance(color:string){
  const rgb=color.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
  if(!rgb)return;
  const linear=(raw:string)=>{
    const value=Number(raw)/255;
    return value<=.04045?value/12.92:((value+.055)/1.055)**2.4;
  };
  return .2126*linear(rgb[1]!)+.7152*linear(rgb[2]!)+.0722*linear(rgb[3]!);
}
export function contrastRatio(a:string,b:string){
  const x=luminance(a),y=luminance(b);
  if(x===undefined||y===undefined)return;
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
function surface(node:HTMLElement){
  for(let el:HTMLElement|null=node;el;el=el.parentElement){
    const css=getComputedStyle(el);
    if(css.backgroundImage&&css.backgroundImage!=="none"||Number(css.opacity)<1)return;
    if(css.backgroundColor!=="rgba(0, 0, 0, 0)"&&css.backgroundColor!=="transparent")return css.backgroundColor;
  }
}
function inspect(){
  let low=0,small=0,unknown=0,checked=0,unnamed=0;
  const controls="button,a[href],input,select,textarea,[role=button]";
  for(const el of document.querySelectorAll<HTMLElement>(":is(main,[role=main]) :is("+controls+",p,small,span,strong,h1,h2,h3,label)")){
    if(el.closest('aside,nav,[data-sidebar],[inert],[hidden],.appearancePanel,[contenteditable],[aria-hidden=true]'))continue;
    const rect=el.getBoundingClientRect();
    if(!rect.width||!rect.height||rect.bottom<0||rect.y>innerHeight||rect.x>innerWidth||rect.right<0)continue;
    if(checked===160)break;
    const css=getComputedStyle(el);
    if(css.visibility==="hidden")continue;
    checked++;
    if(el.matches(controls)){
      if(Math.min(rect.width,rect.height)<24)small++;
      if(!el.textContent?.trim()&&!el.getAttribute("aria-label")&&!el.getAttribute("aria-labelledby")&&
        !el.title&&!el.querySelector("img[alt],svg title")&&!(el as HTMLInputElement).labels?.length)unnamed++;
    }
    if(!Array.from(el.childNodes).some(child=>child.nodeType===3&&child.textContent?.trim()))continue;
    const ratio=contrastRatio(css.color,surface(el)??"");
    const large=parseFloat(css.fontSize)>=(Number(css.fontWeight)>=700?18.67:24);
    if(ratio===undefined)unknown++;
    else if(ratio<(large?3:4.5))low++;
  }
  return {checked,low,small,unnamed,unknown};
}
export function ReadingAudit(){
  const ref=useRef<HTMLDetailsElement>(null);
  const [report,set]=useState<ReturnType<typeof inspect>>();
  const [active,toggle]=useState(false);
  useEffect(()=>{
    if(!active)return;
    let timer=0;
    const schedule=()=>{
      clearTimeout(timer);
      timer=window.setTimeout(()=>{if(ref.current?.getClientRects().length)set(inspect());},220);
    };
    const observer=new MutationObserver(schedule);
    observer.observe(document.documentElement,{attributes:true});
    const main=document.querySelector("main,[role=main]");
    if(main)observer.observe(main,{subtree:true,childList:true,attributes:true,attributeFilter:["hidden","style","class"]});
    const section=ref.current?.closest(".sectionContents");
    if(section)observer.observe(section,{attributes:true,attributeFilter:["hidden"]});
    window.addEventListener("resize",schedule);
    window.addEventListener("scroll",schedule);
    schedule();
    return ()=>{clearTimeout(timer);observer.disconnect();window.removeEventListener("resize",schedule);window.removeEventListener("scroll",schedule);};
  },[active]);
  return <details className="readingAudit" ref={ref} onToggle={e=>toggle(e.currentTarget.open)}>
    <summary>Automatska provjera pristupačnosti</summary>
    <div role="status">{report?<>
      <strong>Vidljivi elementi ({report.checked})</strong>
      <span>Slab kontrast teksta ({report.low})</span>
      <span>Male dodirne površine ispod 24 px ({report.small})</span>
      <span>Kontrole bez jasnog naziva ({report.unnamed})</span>
      <small>Kontrast nije moguće procijeniti za {report.unknown} tekstova. Provjera obuhvaća do 160 elemenata glavnog sadržaja.</small>
    </>:"Provjeravam vidljivi sadržaj…"}</div>
  </details>;
}
