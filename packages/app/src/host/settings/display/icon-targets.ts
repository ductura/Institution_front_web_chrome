import {authored} from "./screen-changes";
// Match the drawing and action, never a row number, URL or person's name.
export const pickIconEvent="ductura:pick-icon";
export const tool = '[data-editor-chrome] :is(button[data-tool],[data-tool] button[aria-haspopup])';
const symbols=':is(span,i,b)[aria-hidden="true"]';
export const targets = 'svg,[data-icon-slot],'+symbols+','+tool+',button[data-rail-lead],button[data-start-wizard]';
export const excluded = authored+',aside,nav,[data-sidebar],[data-side-shell-nav],[role=navigation],.iconChooser,.iconStudio,.iconSpotlight,.iconPrompt,svg svg,figure [role=img],math';
export const control = 'button,a,[role=button],[role=menuitem],summary,label';
export type Target = {key:string; label:string; el:Element};
function fingerprint(value:string) {
  let n=2166136261;
  for(let i=0;i<value.length;i++) n=Math.imul(n^value.charCodeAt(i),16777619);
  return (n>>>0).toString(36);
}
export function identify(el:Element):Target|undefined {
  if(el.closest(excluded))return;
  const action=el.closest(control);
  const label=action?.getAttribute("aria-label") || action?.getAttribute("title") || el.getAttribute("aria-label") || action?.textContent?.trim() || "";
  const slot=el.getAttribute("data-icon-slot");
  if(slot)return {el,key:slot,label};
  if(el.matches(symbols)){
    const symbol=el.textContent?.trim()||"";
    if(!el.childElementCount && /^[←→↑↓↗↘↙↖↩↪⧉⌄＋+−×›‹▾▴▸◂…✓✔✕✖⚙★☆⤢⤡✎]$/u.test(symbol))
      return {el,key:"symbol-"+fingerprint(symbol+label),label:label||symbol};
    return;
  }
  const name=el.closest("[data-tool]")?.getAttribute("data-tool");
  if(el.matches(tool) && document.documentElement.hasAttribute("data-editor-look") && getComputedStyle(el,"::before").maskImage?.includes("url("))
    return {el,key:"tool-"+fingerprint(name||label),label:label||name||"Alat"};
  if(el.matches("button[data-rail-lead],button[data-start-wizard]") && getComputedStyle(el,"::after").maskImage?.includes("url("))
    return {el,key:"next-"+fingerprint(label),label};
  if(el.localName!=="svg" || el.closest("defs,symbol") || el.querySelector("foreignObject,image,text,svg"))return;
  const [, ,w,h]=(el.getAttribute("viewBox")||"").split(/[ ,]+/).map(Number);
  if(!w||!h||w/h>2.5||h/w>2.5||Math.max(w,h)>256||(!action&&Math.max(w,h)>64&&w!==256))return;
  const parts=el.querySelectorAll("path,circle,rect,line,polyline,polygon,ellipse,use");
  if(!parts.length||parts.length>48)return;
  const drawing=Array.from(parts,p=>p.localName+Array.from(p.attributes).filter(a=>/^(d|points|x|y|cx|cy|r|rx|ry|x1|x2|y1|y2|height|width|href|transform)$/.test(a.name)).map(a=>a.value).join(",")).join("/");
  const context=name||action?.getAttribute("data-action")||action?.getAttribute("data-testid")||label.replace(/\d+/g,"").trim().slice(0,64);
  return {el,key:"svg-"+fingerprint(drawing)+"-"+fingerprint(context),label:label.slice(0,64)||"Ikona"};
}
export function sprite(n:number) {
  const row=Math.floor(n/27), sheet=Math.floor(row/15), rows=sheet===11?8:15;
  return 'url(/aplikacija/ikone-'+sheet+'.webp) '+(n%27)*100/26+'% '+(row%15)*100/(rows-1)+'% / 2700% '+rows*100+'% no-repeat';
}
export function paintIcon(el:Element,n?:number){
  const style=(el as SVGElement|HTMLElement).style;
  if(n===undefined){
    el.removeAttribute("data-custom-icon");
    style.removeProperty("--chosen-glyph");
  } else {
    el.setAttribute("data-custom-icon",el.localName==="svg"?"svg":el.matches(symbols)?"symbol":el.matches(tool)?"tool":"next");
    style.setProperty("--chosen-glyph",sprite(n));
  }
}
