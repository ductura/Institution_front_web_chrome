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
