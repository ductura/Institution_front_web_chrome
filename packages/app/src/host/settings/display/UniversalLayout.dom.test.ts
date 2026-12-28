// @vitest-environment jsdom
import { act,createElement as h } from "react";
import {createRoot} from "react-dom/client";
import {expect,it} from "vitest";
import {DeskProvider} from "./DeskSettings";
import {useUniversalLayout} from "./UniversalLayout";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;

it("arranges safe blocks without changing the DOM, editor, navigation, keys or other screen sizes",()=>{
  const shell=document.createElement("div");
  shell.innerHTML='<aside><section>Nav</section></aside><main data-page="true"><div><header><h1>Title</h1></header><section><h2>One</h2></section><section><h2>Two</h2></section><section><h2>Three</h2></section></div><div class="editor-surface"><section>Editor</section></div><form><section>Required</section></form></main>';
  document.body.append(shell);
  const host=document.createElement("div");
  const root=createRoot(host);
  const storage="ductura.student.background.v1.universal";
  const first=shell.querySelector("main section")!;
  const width=window.innerWidth;
  let enabled=true,role="student",route="/student/zadatak/private-id?secret=1";
  function View(){
    return useUniversalLayout({storage,enabled,role,route}).control;
  }
  function render(){act(()=>root.render(h(DeskProvider,{children:h(View)})));}
  function click(selector:string){act(()=>host.querySelector<HTMLButtonElement>(selector)!.click());}
  function resize(w:number){
    Object.defineProperty(window,"innerWidth",{value:w,writable:true,configurable:true});
    act(()=>{window.dispatchEvent(new Event("resize"));});
  }
  try{
    render();
    expect(host.querySelectorAll(".regionRow")).toHaveLength(3);
    click('.regionRow:nth-child(2) [aria-pressed]');
    expect(host.querySelector<HTMLSelectElement>(".regionRow:nth-child(2) select")!.disabled).toBe(true);
    click('[aria-label="Pomakni dolje, One"]');
    expect(host.querySelector(".regionRow strong")!.textContent).toBe("Three");
    expect(shell.querySelector("main section")).toBe(first);
    expect(first.hasAttribute("data-arranged-position")).toBe(true);
    expect(shell.querySelector("aside [data-arranged-position],.editor-surface [data-arranged-position],form [data-arranged-position]")).toBeNull();
    const select=host.querySelector<HTMLSelectElement>('[aria-label="Širina, One"]')!;
    act(()=>{select.value="70";select.dispatchEvent(new Event("change",{bubbles:true}));});
    expect(first.getAttribute("data-arranged-width")).toBe("70");
    expect(localStorage.getItem(storage+".regions")).not.toMatch(/private|secret|One/);
    click(".regionLayout > .regionControls button");
    expect(first.hasAttribute("data-arranged-width")).toBe(false);
    click(".regionLayout > .regionControls button:nth-child(2)");
    expect(first.getAttribute("data-arranged-width")).toBe("70");
    click(".regionLayout > .regionControls button");
    resize(390);
    expect(first.hasAttribute("data-arranged-position")).toBe(false);
    resize(1220);
    expect(first.hasAttribute("data-arranged-position")).toBe(true);
    role="teacher";route="/profil";render();
    expect(first.hasAttribute("data-arranged-position")).toBe(false);
    role="student";route="/student/zadatak/another";render();
    expect(first.hasAttribute("data-arranged-position")).toBe(true);
    enabled=false;render();
    expect(first.hasAttribute("data-arranged-position")).toBe(false);
    enabled=true;render();
    click(".regionLayout > .regionControls button:last-child");
    expect(localStorage.getItem(storage+".regions")).toBeNull();
  }finally{
    act(()=>root.unmount());
    shell.remove();
    localStorage.removeItem(storage+".regions");
    Object.defineProperty(window,"innerWidth",{value:width,writable:true,configurable:true});
  }
});

it("offers page controls on standalone pages without blocks, and respects explicit opt-in",()=>{
  const shell=document.createElement("div");
  shell.innerHTML='<aside>Nav</aside><div role="main"><h1>Profil</h1></div>';
  document.body.append(shell);
  const main=shell.querySelector<HTMLElement>('[role=main]')!;
  const host=document.createElement("div");
  const root=createRoot(host);
  const storage="ductura.student.background.v1.sample";
  let enabled=true;
  function View(){
    return useUniversalLayout({storage,enabled,role:"teacher",route:"/profil"}).control;
  }
  function render(){act(()=>root.render(h(DeskProvider,{children:h(View)})));}
  function choose(i:number,value:string){
    const select=host.querySelectorAll<HTMLSelectElement>(".regionFrame select")[i]!;
    act(()=>{select.value=value;select.dispatchEvent(new Event("change",{bubbles:true}));});
  }
  try{
    render();
    choose(0,"85");choose(1,"airy");
    expect(main.dataset.regionSize).toBe("85");
    expect(main.dataset.regionDensity).toBe("airy");
    expect(shell.querySelector("aside")!.attributes.length).toBe(0);
    enabled=false;render();
    expect(main.dataset.regionDensity).toBeUndefined();
    main.innerHTML='<div data-appearance-block>A</div><div data-appearance-block>B</div>';
    enabled=true;render();
    expect(host.querySelectorAll(".regionRow")).toHaveLength(2);
    act(()=>{window.dispatchEvent(new StorageEvent("storage",{key:storage+".regions"}));});
    expect(main.dataset.regionDensity).toBe("airy");
  }finally{
    act(()=>root.unmount());
    shell.remove();
    localStorage.removeItem(storage+".regions");
  }
});
it("retains a saved block on insertion, removal and replacement of main",async()=>{
  document.body.innerHTML='<main><section data-appearance-block="grades"><h2>Ocjene</h2></section><section data-appearance-block="courses"><h2>Kolegiji</h2></section></main>';
  const host=document.createElement("div");
  const root=createRoot(host);
  function Probe(){return useUniversalLayout({storage:"adapt",role:"student",route:"/student/moji-kolegiji",enabled:true}).control;}
  async function refresh(fn:()=>void){
    await act(async()=>{fn();await new Promise(resolve=>setTimeout(resolve,65));});
  }
  try{
    act(()=>root.render(h(Probe)));
    const main=document.querySelector("main")!;
    const select=host.querySelector<HTMLSelectElement>("select[aria-label*='Kolegiji']")!;
    act(()=>{select.value="85";select.dispatchEvent(new Event("change",{bubbles:true}));});
    await refresh(()=>main.insertAdjacentHTML("afterbegin",'<section data-appearance-block="news"><h2>Novosti</h2></section>'));
    expect(host.querySelectorAll(".regionRow")).toHaveLength(3);
    expect(main.querySelector("[data-arranged-width]")?.textContent).toBe("Kolegiji");
    await refresh(()=>main.firstElementChild!.remove());
    expect(host.querySelectorAll(".regionRow")).toHaveLength(2);
    await refresh(()=>{main.outerHTML='<main><section data-appearance-block="courses"><h2>Moji kolegiji</h2></section></main>';});
    expect(host.querySelectorAll(".regionRow")).toHaveLength(1);
    expect(document.querySelector("[data-arranged-width]")?.textContent).toBe("Moji kolegiji");
  }finally{act(()=>root.unmount());localStorage.removeItem("adapt.regions");document.body.innerHTML="";}
});

it("keeps mentor collection settings while conditional sections disappear, and switches to the active teacher page",async()=>{
  document.body.innerHTML='<main hidden><section>Old</section></main><main><div data-appearance-group="mentor-collections">'+
    '<details data-appearance-block="dates"><summary>Rokovi</summary><section>Osoba</section></details>'+
    '<details data-appearance-block="plan"><summary>Etape</summary></details>'+
    '<details data-appearance-block="notes"><summary>Bilješke</summary></details></div>'+
    '<div data-sidebar><section>Bočno</section></div><article data-submitted-text><section>Rad</section></article></main>';
  const main=document.querySelector<HTMLElement>("main:not([hidden])")!;
  const host=document.createElement("div");
  const root=createRoot(host);
  const mentoring="/nastavnik/radovi-uz-mentora";
  let route=mentoring;
  function Probe(){return useUniversalLayout({storage:"mentor",role:"teacher",route,enabled:true}).control;}
  function render(){act(()=>root.render(h(Probe)));}
  function choose(name:string,value:string){
    const select=host.querySelector<HTMLSelectElement>('[aria-label="Širina, '+name+'"]')!;
    act(()=>{select.value=value;select.dispatchEvent(new Event("change",{bubbles:true}));});
  }
  async function refresh(fn:()=>void){
    await act(async()=>{fn();await new Promise(resolve=>setTimeout(resolve,65));});
  }
  try{
    render();
    expect(host.querySelectorAll(".regionRow")).toHaveLength(3);
    const plan=main.querySelector<HTMLElement>('[data-appearance-block=plan]')!;
    const notes=main.querySelector<HTMLElement>('[data-appearance-block=notes]')!;
    choose("Etape","70");
    await refresh(()=>plan.remove());
    choose("Bilješke","85");
    await refresh(()=>{main.prepend(document.createElement("header"));notes.before(plan);});
    expect(plan.dataset.arrangedWidth).toBe("70");
    expect(notes.dataset.arrangedWidth).toBe("85");
    const mentor=main.innerHTML;
    main.innerHTML='<div style="display:grid" data-appearance-group="teacher-dashboard" data-appearance-flow="stack">'+
      '<section data-appearance-block="priorities" aria-label="Na redu"><div><h2>Naslov</h2></div></section>'+
      '<section data-appearance-block="week" style="grid-column-start:2" aria-label="Ovaj tjedan"></section></div>';
    route="/nastavnik/moji-kolegiji";render();
    expect(host.querySelectorAll(".regionRow")).toHaveLength(2);
    act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Pomakni dolje, Na redu"]')!.click());
    expect(main.firstElementChild?.getAttribute("data-arranged-group")).toBe("stack");
    expect(main.querySelector("[data-arranged-width]")).toBeNull();
    main.innerHTML=mentor;
    route=mentoring;render();
    act(()=>{window.dispatchEvent(new StorageEvent("storage",{key:"mentor.regions"}));});
    expect(main.querySelectorAll("[data-arranged-width]")).toHaveLength(2);
    expect(localStorage.getItem("mentor.regions")).not.toMatch(/Osoba|Naslov|Etape|Bilješke/);
  }finally{act(()=>root.unmount());localStorage.removeItem("mentor.regions");document.body.innerHTML="";}
});

it("edits a secondary grid in place, snaps via the keyboard, preserves actions and restores on undo",()=>{
  document.body.innerHTML='<aside><section>Nav</section></aside><main><div><section data-appearance-block="week"><h2>Tjedan</h2></section><section data-appearance-block="actions"><button>Predaja</button></section></div></main>';
  const host=document.createElement("div"),root=createRoot(host);
  const first=document.querySelector<HTMLElement>("main section")!;
  const second=first.nextElementSibling as HTMLElement;
  first.getBoundingClientRect=()=>new DOMRect(30,40,360,120);
  second.getBoundingClientRect=()=>new DOMRect(30,180,360,120);
  function Probe(){
    const view=useUniversalLayout({storage:"grid",route:"/student/moji-kolegiji",role:"student",enabled:true});
    return h("div",{},view.control,view.layer);
  }
  const click=(selector:string)=>act(()=>host.querySelector<HTMLButtonElement>(selector)!.click());
  try{
    act(()=>root.render(h(Probe)));
    click(".regionPresets button:nth-child(2)");
    expect(first.style.getPropertyValue("--region-span")).toBe("6");
    expect(host.querySelectorAll(".regionRow button")).toHaveLength(7);
    click(".regionLaunch");
    const grip=document.querySelector<HTMLButtonElement>(".regionOverlay .regionGrip.width")!;
    act(()=>{grip.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}));});
    expect(first.style.getPropertyValue("--region-span")).toBe("7");
    expect(second.style.getPropertyValue("--region-span")).toBe("6");
    expect(document.querySelector("aside [data-region-tile]")).toBeNull();
    expect(localStorage.getItem("grid.regions")).not.toMatch(/Tjedan|Predaja/);
    click(".regionLayout > .regionControls button");
    expect(first.style.getPropertyValue("--region-span")).toBe("6");
    act(()=>document.querySelector<HTMLButtonElement>(".regionBar button:last-child")!.click());
    expect(document.querySelector(".regionOverlay")).toBeNull();
    click(".regionLayout > .regionControls button:last-child");
    expect(first.style.getPropertyValue("--region-span")).toBe("");
  }finally{act(()=>root.unmount());localStorage.removeItem("grid.regions");document.body.innerHTML="";}
});
