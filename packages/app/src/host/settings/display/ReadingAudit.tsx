"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import type {Reading} from "./ReadingSettings";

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
function surface(node:HTMLElement,cache:Map<HTMLElement,string|undefined>):string|undefined{
  if(cache.has(node))return cache.get(node);
  const css=getComputedStyle(node);
  let result:string|undefined;
  if((!css.backgroundImage||css.backgroundImage==="none")&&(!css.opacity||Number(css.opacity)===1)){
    if(css.backgroundColor&&css.backgroundColor!=="rgba(0, 0, 0, 0)"&&css.backgroundColor!=="transparent")result=css.backgroundColor;
    else if(node.parentElement)result=surface(node.parentElement,cache);
  }
  cache.set(node,result);
  return result;
}
function unnamedControl(el:HTMLElement){
  if(el.getAttribute("aria-label")?.trim()||el.title.trim()||el.querySelector("img[alt]:not([alt='']),svg title")?.textContent?.trim())return false;
  if(el.querySelector("img[alt]:not([alt=''])")||el.getAttribute("aria-labelledby")?.split(/\s+/).some(id=>document.getElementById(id)?.textContent?.trim()))return false;
  if(Array.from((el as HTMLInputElement).labels??[]).some(label=>label.textContent?.trim()))return false;
  if(el instanceof HTMLInputElement&&["button","submit","reset"].includes(el.type))return el.type==="button"&&!el.value.trim();
  return el.matches("input,select,textarea")||!el.textContent?.trim();
}
type Issue="low"|"small"|"unnamed"|"links";
export function inspect(){
  const surfaces=new Map<HTMLElement,string|undefined>();
  const issues:Record<Issue,DOMRect[]>={low:[],small:[],unnamed:[],links:[]};
  let unknown=0,checked=0;
  const controls="button,a[href],input,select,textarea,[role=button]";
  for(const el of document.querySelectorAll<HTMLElement>(":is(main,[role=main]) :is("+controls+",p,small,span,strong,h1,h2,h3,label)")){
    if(checked===160)break;
    if(el.closest('aside,nav,[data-sidebar],[data-side-shell-nav],[inert],[hidden],.appearancePanel,[contenteditable],[aria-hidden=true],[data-work-scroll],[data-submitted-text],[data-editor-chrome]'))continue;
    const rect=el.getBoundingClientRect();
    if(!rect.width||!rect.height||rect.bottom<0||rect.y>innerHeight||rect.x>innerWidth||rect.right<0)continue;
    const css=getComputedStyle(el);
    if(css.visibility==="hidden"||css.opacity==="0")continue;
    checked++;
    if(el.matches(controls)){
      if(Math.min(rect.width,rect.height)<24)issues.small.push(rect);
      if(unnamedControl(el))issues.unnamed.push(rect);
      if(el.matches("a[href]")&&el.textContent?.trim()&&!css.textDecorationLine?.includes("underline"))issues.links.push(rect);
    }
    if(!Array.from(el.childNodes).some(child=>child.nodeType===3&&child.textContent?.trim()))continue;
    const ratio=contrastRatio(css.color,surface(el,surfaces)??"");
    const large=parseFloat(css.fontSize)>=(Number(css.fontWeight)>=700?18.67:24);
    if(ratio===undefined)unknown++;
    else if(ratio<(large?3:4.5))issues.low.push(rect);
  }
  return {checked,issues,unknown};
}
const advice={
  low:["Slab kontrast teksta","Pojačaj kontrast","contrast","Provjeri i boju teksta na označenom elementu."],
  small:["Dodirne površine ispod 24 px","Povećaj gumbe","targets","Povećaj i razmake između susjednih elemenata."],
  links:["Nepodcrtane poveznice","Podcrtaj poveznice","links","Provjeri razlikuju li se poveznice od teksta i bez boje."],
  unnamed:["Kontrole bez jasnog naziva",null,null,"Naziv kontrole treba dodati u aplikaciji. Prijavi problem uz naziv zaslona."],
} as const;
export function ReadingAudit({value,change}:{value?:Reading;change:(next:Reading)=>void}){
  const ref=useRef<HTMLDetailsElement>(null);
  const [report,set]=useState<ReturnType<typeof inspect>>();
  const [active,toggle]=useState(false);
  const [marked,mark]=useState<Issue>();
  const [visible,show]=useState(false);
  useEffect(()=>{
    if(!active)return;
    let timer=0;
    const schedule=()=>{
      clearTimeout(timer);
      timer=window.setTimeout(()=>{
        const shown=!!ref.current?.getClientRects().length;
        show(shown);
        if(shown)set(inspect());
        else mark(undefined);
      },220);
    };
    const observer=new MutationObserver(schedule);
    observer.observe(document.documentElement,{attributes:true});
    const main=document.querySelector("main,[role=main]");
    if(main)observer.observe(main,{subtree:true,childList:true,attributes:true,attributeFilter:["hidden","style","class"]});
    const section=ref.current?.closest(".sectionContents");
    const panel=ref.current?.closest(".appearancePanel");
    if(panel)observer.observe(panel,{attributes:true,attributeFilter:["hidden","open","aria-hidden"]});
    if(section)observer.observe(section,{attributes:true,attributeFilter:["hidden"]});
    window.addEventListener("resize",schedule);
    window.addEventListener("scroll",schedule,true);
    schedule();
    return ()=>{clearTimeout(timer);observer.disconnect();window.removeEventListener("resize",schedule);window.removeEventListener("scroll",schedule,true);};
  },[active]);
  return <details className="readingAudit" ref={ref} onToggle={e=>{toggle(e.currentTarget.open);mark(undefined);}}>
    <summary>Automatska provjera pristupačnosti</summary>
    {report?<div className="auditSummary">
      <strong role="status">Provjereno elemenata ({report.checked})</strong>
      {(Object.keys(advice) as Issue[]).map(issue=>{
        const boxes=report.issues[issue];
        const [title,action,key,tip]=advice[issue];
        return <div key={issue}>
          <span>{title} ({boxes.length})</span>
          {boxes.length>0&&<>
            <small>{tip}</small>
            <div className="auditActions">
              <button type="button" aria-pressed={marked===issue} onClick={()=>mark(marked===issue?undefined:issue)}>
                {marked===issue?"Ukloni oznake":"Označi"}
              </button>
              {key&&!value?.[key]&&<button type="button" onClick={()=>change({...value,[key]:true})}>{action}</button>}
            </div>
            {active&&visible&&marked===issue&&createPortal(<div aria-hidden="true" className="auditMarks">
              {boxes.map((r,i)=><i key={i} style={{width:r.width,height:r.height,left:r.left,insetBlockStart:r.top}}/>)}
            </div>,document.body)}
          </>}
        </div>;
      })}
      <small>Kontrast nije moguće procijeniti za {report.unknown} tekstova. Provjera obuhvaća do 160 vidljivih elemenata. Prijedlozi služe kao pomoć pri ručnoj provjeri.</small>
    </div>:<small role="status">Provjeravam vidljivi sadržaj…</small>}
  </details>;
}
