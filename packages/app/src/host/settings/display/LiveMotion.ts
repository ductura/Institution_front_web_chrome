import {authored} from "./screen-changes";
import { durationMs, play, standard, type Part } from "./motion-catalogue";

export const toggles = '[role=checkbox],[role=switch],[data-motion-toggle]';
const choices: Record<Part, string[]> = {
  focus: ['input:not([type=hidden],[type=checkbox],[type=radio]),textarea,select'],
  expand: ['button[aria-expanded],summary'],
  check: [toggles, 'input[type=checkbox],input[type=radio]'],
  page: ["h1"],
  tabs: ['[role=group] button[aria-pressed], [role=tab]', 'button[aria-pressed],button[aria-selected]'],
  hover: ["a[href],button:not(:disabled),[role=button]:not([aria-disabled=true])"],
  press: ["button[aria-expanded],button:not([aria-pressed]),a[href]", "button:not(:disabled)"],
  content: ["section,article,[role=tabpanel],[data-appearance-card],[data-appearance-element],[data-appearance-block]", "li[data-kind]"],
  dialog: ['dialog[open],[role=dialog]', '[aria-haspopup=dialog]'],
  menu: ['[role=menu],[role=listbox],details[open]','[aria-haspopup=menu],summary,button[aria-expanded]'],
  status: ['[role=status],[role=alert]', '[data-task-status],time'],
  loading: ['progress,[role=progressbar],[aria-busy=true]', '[data-slot] [aria-hidden=true] > i'],
  drop: ["[data-arrange],[draggable=true],[data-drop-target]", "li[data-kind] > button, [role=listitem]"],
};

export function targets(part: Part) {
  const page = document.querySelector<HTMLElement>('[data-shell] > [data-page="true"]');
  if (!page) return [];
  const heading = page.querySelector("h1")?.textContent?.trim() || "Stranica";
  if (part === "page") return [{ el: page, name: heading }];
  const results: { el: HTMLElement; name: string }[] = [];
  for (const selector of choices[part]) {
    const scope = selector.startsWith("dialog") ? document : page;
    for (const el of scope.querySelectorAll<HTMLElement>(selector)) {
      if (results.length >= 250) break;
      if (el.closest(authored+',.appearancePanel,.quickAppearance,[inert],[hidden],[disabled],[aria-hidden=true],[aria-disabled=true],.editor-surface,[data-sidebar],[data-side-shell-nav],[role=navigation],aside,nav,[data-element-editor]') ||
          results.some(item => item.el === el) || el.offsetWidth < 4 || el.offsetHeight < 2 || getComputedStyle(el).visibility !== "visible") continue;
      const labelled = document.getElementById(el.getAttribute("aria-labelledby") || "");
      const name = (el.getAttribute("aria-label") || labelled?.textContent || el.getAttribute("title") || el.getAttribute("placeholder") ||
        (el instanceof HTMLInputElement && el.labels?.[0]?.textContent?.trim()) ||
        el.querySelector("h2,h3")?.textContent || el.firstChild?.nodeValue?.trim() || el.innerText || el.textContent ||
        (part === "loading" ? "Traka napretka" : "")).trim().replace(/\s+/g," ").slice(0,58);
      if (name) results.push({ el, name });
    }
  }
  return results;
}

function spotlight(el:HTMLElement,ms:number){
  const veil=document.createElement("div");
  veil.className="motionVeil";
  veil.setAttribute("aria-hidden","true");
  const ring=document.createElement("i");
  veil.append(ring);
  document.body.append(veil);
  function fit(){
    const b=el.getBoundingClientRect();
    const sheet=document.querySelector(".appearancePanel")?.getBoundingClientRect();
    const right=sheet&&sheet.left>innerWidth/3?sheet.left:innerWidth;
    const bottom=sheet&&sheet.left<=innerWidth/3?sheet.top:innerHeight;
    const x=Math.max(2,b.left-12),y=Math.max(2,b.top-10),r=Math.min(right-2,b.right+12),d=Math.min(bottom-2,b.bottom+10);
    veil.hidden=!el.isConnected||r<=x||d<=y;
    if(veil.hidden)return;
    veil.style.width=right+"px";
    veil.style.height=bottom+"px";
    veil.style.clipPath="polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,"+
      [x+"px "+y+"px",x+"px "+d+"px",r+"px "+d+"px",r+"px "+y+"px",x+"px "+y+"px"].join(",")+")";
    Object.assign(ring.style,{left:x-2+"px",insetBlockStart:y-2+"px",width:r-x+4+"px",height:d-y+4+"px"});
  }
  fit();
  window.addEventListener("resize",fit);
  const timer=window.setTimeout(clear,ms);
  function clear(){
    window.clearTimeout(timer);
    window.removeEventListener("resize",fit);
    veil.remove();
  }
  return clear;
}

export function previewOnPage(el: HTMLElement, part: Part, index: number, tuning = standard, requested=false) {
  const panel = document.querySelector(".appearancePanel")?.getBoundingClientRect();
  // Only a bottom sheet limits vertical space. The desktop panel has a small top inset.
  const limit = panel && panel.left < window.innerWidth/3 && panel.top > 1 ? panel.top : window.innerHeight;
  const rect = el.getBoundingClientRect();
  const top = window.innerWidth <= 640 ? 64 : 14;
  const height = limit - top - 8;
  if (part!=="page" && (rect.top < top || (rect.bottom > limit - 8 && rect.height<=height) || rect.top>=limit-8)) {
    const delta = rect.top - top - Math.max(0, (height - rect.height) / 2);
    const main = el.closest<HTMLElement>("[data-page]");
    if (main && main.scrollHeight > main.clientHeight && /auto|scroll/.test(getComputedStyle(main).overflowY)) {
      main.scrollBy({top:delta,behavior:"instant"});
    } else window.scrollBy({top:delta,behavior:"instant"});
  }
  const clear=part==="page"?undefined:spotlight(el,durationMs(part,index,tuning)+(tuning.delay??0)+850);
  const motion = play(el, part, index, tuning,requested);

  const highlight = part !== "page" && el.animate ? el.animate([
    { boxShadow:"0 0 0 2px var(--page-accent,var(--accent,currentColor))", backgroundColor:"color-mix(in srgb, var(--page-accent,var(--accent,currentColor)) 12%, transparent)" },
    { boxShadow:"0 0 0 5px transparent" }
  ], { duration:1000, easing:"ease-out" }) : null;
  // If the user opens a dialog or a menu while trying an effect, show it on the newly mounted surface, too.
  let observer: MutationObserver | undefined;
  let actual: Animation | undefined;
  if (part === "dialog" || part === "menu") {
    const selector = choices[part][0]!;
    const seen = new Set(document.querySelectorAll(selector));
    observer = new MutationObserver(() => {
      for (const opened of document.querySelectorAll(selector)) {
        if (seen.has(opened) || opened.closest("aside,.appearancePanel,.quickAppearance,[hidden]")) continue;
        seen.add(opened);
        actual = play(opened, part, index, tuning);
      }
    });
    observer.observe(document.body, { childList:true, subtree:true, attributes:true, attributeFilter:["open","hidden"] });
  }
  return () => { clear?.(); observer?.disconnect(); actual?.cancel(); motion?.cancel(); highlight?.cancel(); };
}
