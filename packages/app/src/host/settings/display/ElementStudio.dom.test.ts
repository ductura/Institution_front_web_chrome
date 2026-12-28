// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {elementCss,useElementStudio} from "./ElementStudio";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it("only accepts bounded presentation values from saved styles",()=>{
  expect(elementCss({size:900,pad:-40,ink:"red;display:none",paper:"#112233",opacity:0,face:2})).toBe(
    "background-color:#11223300 !important;font-size:32px !important;padding:0px !important;font-family:Geist, sans-serif !important");
});
it("keeps the sidebar, protected notices, writing and other themes outside style changes",()=>{
  document.body.innerHTML='<aside><button>Izbornik</button></aside><main><button>Rad</button><div role="alert"><button>Važno</button></div><div contenteditable="true"><button>Tekst</button></div></main><footer></footer>';
  const root=createRoot(document.querySelector("footer")!);
  function Probe({light}:{light:boolean}){
    return useElementStudio({storage:"studio-test",route:"/student/moji-zadaci",role:"student",light}).layers;
  }
  localStorage.setItem("studio-test.elements",JSON.stringify({button:{radius:7}}));
  try{
    act(()=>root.render(h(Probe,{light:false})));
    expect([...document.querySelectorAll("[data-personal-element]")].map(e=>e.textContent)).toEqual(["Rad"]);
    act(()=>root.render(h(Probe,{light:true})));
    expect(document.querySelector("[data-personal-element]")).toBeNull();
  }finally{act(()=>root.unmount());localStorage.removeItem("studio-test.elements");document.body.innerHTML="";}
});
it("applies styles across late-mounted regions and replacement pages, excluding the editor surface",async()=>{
  document.body.innerHTML='<footer></footer>';
  const root=createRoot(document.querySelector("footer")!);
  function Probe(){return useElementStudio({storage:"studio-test",route:"/teacher",role:"teacher",light:false}).layers;}
  localStorage.setItem("studio-test.elements",JSON.stringify({button:{radius:7},tool:{radius:3},tab:{size:18},card:{size:16}}));
  const names=()=>[...document.querySelectorAll("[data-personal-element]")].map(e=>e.textContent);
  try{
    act(()=>root.render(h(Probe)));
    document.body.insertAdjacentHTML("afterbegin",`
      <main><button>Glavni</button><div data-sidebar><button>Bočni</button><div data-appearance-element="privatno">Skriveno</div></div></main>
      <div role="main"><button role="tab">Drugi</button></div>
      <div data-page="true"><button>Treći</button><div data-appearance-element="course-progress">Napredak</div></div>
      <div data-page="true"><div data-editor-chrome><button data-tool="bold">Podebljaj</button></div>
        <main data-work-scroll><button>Ne diraj</button></main><button>Drugi alat</button></div>`);
    await vi.waitFor(()=>expect(names()).toEqual(["Glavni","Drugi","Treći","Napredak","Podebljaj"]));
    document.querySelector("main")!.outerHTML='<main><button>Nova stranica</button></main>';
    document.querySelector("[role=main]")!.setAttribute("hidden","");
    await vi.waitFor(()=>expect(names()).toEqual(["Nova stranica","Treći","Napredak","Podebljaj"]));
  }finally{act(()=>root.unmount());localStorage.removeItem("studio-test.elements");document.body.innerHTML="";}
});
it("can edit one of two same-label controls by keyboard and stores only an opaque identifier",()=>{
  document.body.innerHTML='<main><button>Privatni opis</button><button>Privatni opis</button></main><footer></footer>';
  const root=createRoot(document.querySelector("footer")!);
  function Probe(){
    const studio=useElementStudio({storage:"studio-test",route:"/student/moji-zadaci",role:"student",light:false});
    return h("div",{},studio.layers,studio.control);
  }
  const click=(selector:string)=>act(()=>document.querySelector<HTMLButtonElement>(selector)!.click());
  vi.spyOn(HTMLElement.prototype,"getBoundingClientRect").mockImplementation(()=>new DOMRect(30,40,120,40));
  const {showModal,close}=HTMLDialogElement.prototype;
  Object.assign(HTMLDialogElement.prototype,{showModal(this:HTMLDialogElement){this.open=true;},close(this:HTMLDialogElement){this.open=false;}});
  try{
    act(()=>root.render(h(Probe)));
    click(".elementEntry button");
    expect(document.activeElement).toBe(document.querySelector(".elementListToggle"));
    click(".elementListToggle");
    expect(document.querySelectorAll(".elementChoice")).toHaveLength(2);
    click(".elementChoice:last-child");
    expect(document.activeElement).toBe(document.querySelector(".elementSheet select"));
    const font=document.querySelectorAll("select")[1]!;
    act(()=>{font.value="1";font.dispatchEvent(new Event("change",{bubbles:true}));});
    click(".elementDone");
    expect(document.activeElement).toBe(document.querySelector(".elementListToggle"));
    expect(document.querySelectorAll("[data-personal-element]")).toHaveLength(1);
    expect(document.querySelector("main button:last-child")!.hasAttribute("data-personal-element")).toBe(true);
    expect(localStorage.getItem("studio-test.elements")).toMatch(/^\{"[a-z0-9]+\.button\.[a-z0-9]+":\{"face":1\}\}$/);
  }finally{act(()=>root.unmount());vi.restoreAllMocks();Object.assign(HTMLDialogElement.prototype,{showModal,close});localStorage.removeItem("studio-test.elements");document.body.innerHTML="";}
});
it("updates the open picker 30 → 31 → 30, discards a missing target and keeps following navigation",async()=>{
  document.body.innerHTML="<main>"+"<button>Rad</button>".repeat(30)+"</main><footer></footer>";
  const root=createRoot(document.querySelector("footer")!);
  function Probe({route}:{route:string}){
    const studio=useElementStudio({storage:"studio-test",route,role:"student",light:false});
    return h("div",{},studio.layers,studio.control);
  }
  localStorage.setItem("studio-test.elements",JSON.stringify({button:{radius:7}}));
  vi.spyOn(HTMLElement.prototype,"getBoundingClientRect").mockImplementation(()=>new DOMRect(30,40,120,40));
  const {showModal,close}=HTMLDialogElement.prototype;
  Object.assign(HTMLDialogElement.prototype,{showModal(this:HTMLDialogElement){this.open=true;},close(this:HTMLDialogElement){this.open=false;}});
  const click=(selector:string)=>act(()=>document.querySelector<HTMLButtonElement>(selector)!.click());
  const count=()=>document.querySelector(".elementListToggle")?.textContent;
  const refresh=async()=>act(async()=>{await new Promise(resolve=>setTimeout(resolve,70));});
  try{
    act(()=>root.render(h(Probe,{route:"/student/moji-zadaci"})));
    click(".elementEntry button");
    expect(count()).toContain("(30)");
    const extra=document.createElement("button");
    extra.textContent="Dodatni gumb";
    let entered=false;
    Object.assign(extra,{checkVisibility:()=>entered});
    document.querySelector("main")!.append(extra);
    await refresh();
    expect(count()).toContain("(30)");
    entered=true;
    extra.dispatchEvent(new Event("animationend",{bubbles:true}));
    await refresh();
    expect(count()).toContain("(31)");
    expect(extra.hasAttribute("data-personal-element")).toBe(true);
    extra.style.display="none";
    await refresh();
    expect(count()).toContain("(30)");
    extra.style.display="";
    await refresh();
    click('.elementSpot[aria-label*="Dodatni"]');
    expect(document.querySelector(".elementDone")).not.toBeNull();
    extra.remove();
    await refresh();
    expect(count()).toContain("(30)");
    expect(document.querySelector(".elementDone")).toBeNull();
    document.querySelector("main")!.outerHTML="<div role='main'><h1>Nova stranica</h1></div>";
    act(()=>root.render(h(Probe,{route:"/student/predmeti"})));
    expect(count()).toContain("(1)");
  }finally{act(()=>root.unmount());vi.restoreAllMocks();Object.assign(HTMLDialogElement.prototype,{showModal,close});localStorage.removeItem("studio-test.elements");document.body.innerHTML="";}
});
it("recognises student results, expandable instructions, course data and questionnaire controls but not submitted work",async()=>{
  document.body.innerHTML=`<main data-page="true">
    <p role="status" data-appearance-element="published-grade">Rezultat</p>
    <details><summary>Upute</summary></details>
    <dl><dt>Rok</dt><dd>Danas</dd></dl>
    <div role="group" aria-label="Prikaz"><input type="date"></div>
    <table><caption>Elementi provjere</caption></table>
    <textarea aria-label="Odgovor">Privatni odgovor</textarea>
    <progress max="10" value="4"></progress>
    <article data-submitted-text><h3>Tuđi rad</h3><dl></dl></article>
    <div role="alert"><table></table></div>
    <input type="password"><input type="file">
  </main><footer></footer>`;
  const root=createRoot(document.querySelector("footer")!);
  function Probe(){return useElementStudio({storage:"studio-test",route:"/student/moji-kolegiji/primjer",role:"student",light:false}).layers;}
  const prefs=Object.fromEntries(["card","summary","facts","group","field","table","progress","subtitle"].map(type=>[type,{size:17}]));
  localStorage.setItem("studio-test.elements",JSON.stringify(prefs));
  const tags=()=>[...document.querySelectorAll("[data-personal-element]")].map(e=>e.tagName);
  try{
    act(()=>root.render(h(Probe)));
    expect(tags()).toEqual(["P","SUMMARY","DL","DIV","INPUT","TABLE","TEXTAREA","PROGRESS"]);
    document.querySelector("input")!.type="hidden";
    await vi.waitFor(()=>expect(tags()).not.toContain("INPUT"));
    expect(localStorage.getItem("studio-test.elements")).toBe(JSON.stringify(prefs));
  }finally{act(()=>root.unmount());localStorage.removeItem("studio-test.elements");document.body.innerHTML="";}
});
it("filters by kind, highlights every matching element and compares edits without persisting",async()=>{
  document.body.innerHTML='<main><h1>Zadaci</h1><button>A</button><button>B</button></main><footer></footer>';
  const root=createRoot(document.querySelector("footer")!);
  function Probe(){
    const studio=useElementStudio({storage:"studio-test",route:"/student/moji-zadaci",role:"student",light:false});
    return h("div",{},studio.layers,studio.control);
  }
  const click=(selector:string)=>act(()=>document.querySelector<HTMLButtonElement>(selector)!.click());
  const select=(value:string)=>act(()=>{
    const input=document.querySelector<HTMLSelectElement>(".elementSheet select")!;
    input.value=value;
    input.dispatchEvent(new Event("change",{bubbles:true}));
  });
  const frame=()=>act(async()=>{await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));});
  vi.spyOn(HTMLElement.prototype,"getBoundingClientRect").mockImplementation(()=>new DOMRect(30,40,120,40));
  const {showModal,close}=HTMLDialogElement.prototype;
  Object.assign(HTMLDialogElement.prototype,{showModal(this:HTMLDialogElement){this.open=true;},close(this:HTMLDialogElement){this.open=false;}});
  try{
    act(()=>root.render(h(Probe)));
    click(".elementEntry button");
    click(".elementListToggle");
    select("button");
    expect(document.querySelectorAll(".elementChoice")).toHaveLength(2);
    click(".elementChoice");
    expect(document.querySelectorAll(".elementPointer")).toHaveLength(1);
    select("1");
    expect(document.querySelectorAll(".elementPointer")).toHaveLength(2);
    click(".elementPresets button");
    expect(document.querySelectorAll("[data-personal-element]")).toHaveLength(2);
    const sheet=document.head.querySelector("style:last-child");
    click(".elementPresets button:last-child");
    await frame();
    expect(document.head.querySelector("style:last-child")).toBe(sheet);
    expect(sheet?.textContent).toContain("blur(12px)");
    click(".elementSource button");
    expect(document.querySelectorAll("[data-personal-element]")).toHaveLength(0);
    click(".elementSource button");
    expect(document.querySelectorAll("[data-personal-element]")).toHaveLength(2);
    click(".elementFold");
    expect(document.querySelector(".elementSheet")?.getAttribute("data-mini")).toBe("true");
    expect(localStorage.getItem("studio-test.elements")).toBeNull();
  }finally{act(()=>root.unmount());vi.restoreAllMocks();Object.assign(HTMLDialogElement.prototype,{showModal,close});localStorage.removeItem("studio-test.elements");document.body.innerHTML="";}
});

it("applies one edit to two selected controls and restores their note",()=>{
  document.body.innerHTML='<main><button>Privatni opis</button><button>Privatni opis</button></main><footer></footer>';
  const root=createRoot(document.querySelector("footer")!);
  function Probe(){
    const studio=useElementStudio({storage:"studio-test",route:"/student/moji-zadaci",role:"student",light:false});
    return h("div",{},studio.layers,studio.control);
  }
  const click=(selector:string)=>act(()=>document.querySelector<HTMLButtonElement>(selector)!.click());
  vi.spyOn(HTMLElement.prototype,"getBoundingClientRect").mockImplementation(()=>new DOMRect(30,40,120,40));
  const {showModal,close}=HTMLDialogElement.prototype;
  Object.assign(HTMLDialogElement.prototype,{showModal(this:HTMLDialogElement){this.open=true;},close(this:HTMLDialogElement){this.open=false;}});
  try{
    act(()=>root.render(h(Probe)));
    click(".elementEntry button");
    click(".studioMulti");
    click(".elementListToggle");
    click(".elementChoice");
    click(".elementChoice:last-child");
    click(".studioEdit");
    click(".elementPresets button");
    click(".studioNote");
    click(".elementFold");
    expect(document.querySelector("textarea")).toBeNull();
    click(".studioNote");
    expect(document.querySelector(".elementSheet")?.getAttribute("data-mini")).toBe("false");
    const area=document.querySelector("textarea")!;
    expect(document.activeElement).toBe(area);
    act(()=>{
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value")!.set!.call(area,"Uskladi gumbe");
      area.dispatchEvent(new Event("input",{bubbles:true}));
    });
    click(".elementFold");
    click(".studioNote");
    expect(document.querySelector("textarea")?.value).toBe("Uskladi gumbe");
    click(".elementDone");
    expect(Object.keys(JSON.parse(localStorage.getItem("studio-test.elements")!))).toHaveLength(2);
    expect(document.querySelectorAll("main [data-personal-element]")).toHaveLength(2);
    click(".studioNotes");
    expect(document.querySelector(".studioJournal p")?.textContent).toBe("Uskladi gumbe");
    click(".studioJournal article button");
    expect(document.querySelectorAll(".elementPointer")).toHaveLength(2);
    expect(document.querySelector("textarea")?.value).toBe("Uskladi gumbe");
  }finally{act(()=>root.unmount());vi.restoreAllMocks();Object.assign(HTMLDialogElement.prototype,{showModal,close});localStorage.clear();document.body.innerHTML="";}
});

it("copies style without private content, previews a paste and keeps it only after confirmation",()=>{
  document.body.innerHTML='<main><button style="color:rgb(17, 34, 51)">Privatno</button><button>Drugi</button></main><footer></footer>';
  const root=createRoot(document.querySelector("footer")!);
  function Probe(){
    const studio=useElementStudio({storage:"copy-test",route:"/student/moji-zadaci",role:"student",light:false});
    return h("div",{},studio.layers,studio.control);
  }
  const click=(selector:string)=>act(()=>document.querySelector<HTMLButtonElement>(selector)!.click());
  vi.spyOn(HTMLElement.prototype,"getBoundingClientRect").mockImplementation(()=>new DOMRect(30,40,120,40));
  const {showModal,close}=HTMLDialogElement.prototype;
  Object.assign(HTMLDialogElement.prototype,{showModal(this:HTMLDialogElement){this.open=true;},close(this:HTMLDialogElement){this.open=false;}});
  try{
    act(()=>root.render(h(Probe)));
    click(".elementEntry button");
    click(".elementSpot");
    click(".elementPresets button");
    click(".studioCopy");
    click(".elementDone");
    const original=localStorage.getItem("copy-test.elements");
    click(".elementSpot + .elementSpot");
    click(".studioPaste");
    expect(localStorage.getItem("copy-test.elements")).toBe(original);
    click(".elementDone");
    const stored=localStorage.getItem("copy-test.elements")!;
    expect(stored).not.toContain("Privatno");
    expect(Object.values(JSON.parse(stored))).toEqual(expect.arrayContaining([expect.objectContaining({radius:8,ink:"#112233"})]));
    expect(Object.keys(JSON.parse(stored))).toHaveLength(2);
  }finally{act(()=>root.unmount());vi.restoreAllMocks();Object.assign(HTMLDialogElement.prototype,{showModal,close});localStorage.removeItem("copy-test.elements");document.body.innerHTML="";}
});
