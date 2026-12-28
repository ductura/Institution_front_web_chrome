// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {it,expect,vi} from "vitest";
import {useCardFields,useHiddenCardFields} from "./CardFields";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;

it("previews optional details, stores only role and field keys and follows cross-tab resets",()=>{
  const host=document.createElement("div");
  const root=createRoot(host);
  const storage="ductura.student.background.v1.test-cards";
  const key=storage+".cardFields";
  function Card(){
    const hidden=useHiddenCardFields();
    return h("output",{},hidden.join(" "));
  }
  function Probe({role,opened}:{role:string;opened:boolean}){
    const settings=useCardFields({storage,route:"/student/zadatak/private-id?private-token",role});
    return h("div",{},opened?settings.control:null,h(Card));
  }
  const render=(role:string,opened=true)=>act(()=>root.render(h(Probe,{role,opened})));
  const button=(id:string)=>host.querySelector<HTMLButtonElement>('[data-card-option="'+id+'"]')!;
  const hidden=()=>host.querySelector("output")!.textContent;
  try {
    render("student");
    const course=button("course");
    act(()=>{course.dispatchEvent(Object.assign(new Event("pointerover",{bubbles:true}),{pointerType:"mouse"}));});
    expect(hidden()).toBe("course");
    expect(localStorage.getItem(key)).toBeNull();
    render("student",false);
    expect(hidden()).toBe("");
    for(const [role,id] of [["student","course"],["admin","notes"],["operator","memory"],["teacher","revision"]] as const){
      render(role);
      expect(hidden()).toBe("");
      act(()=>button(id).click());
      expect(hidden()).toBe(id);
      expect(button(id).getAttribute("aria-checked")).toBe("false");
    }
    expect(localStorage.getItem(key)).not.toContain("private");
    render("student");
    expect(hidden()).toBe("course");
    localStorage.setItem(key,JSON.stringify({student:["weekday","actions","unknown"]}));
    act(()=>{window.dispatchEvent(new StorageEvent("storage",{key}));});
    expect(hidden()).toBe("weekday");
    localStorage.removeItem(key);
    act(()=>{window.dispatchEvent(new StorageEvent("storage",{key}));});
    expect(hidden()).toBe("");
  }finally{act(()=>root.unmount());localStorage.clear();}
});

it("discovers opted-in metadata, never titles, actions or alerts, and restores rerendered fields by role",async()=>{
  const host=document.body.appendChild(document.createElement("div"));
  const screen=document.body.appendChild(document.createElement("main"));
  screen.tabIndex=-1;
  const root=createRoot(host);
  const storage="ductura.student.background.v1.discovery";
  function Probe({role}:{role:string}){
    return useCardFields({storage,route:"/student/private-route",role}).control;
  }
  const render=(role:string)=>act(()=>root.render(h(Probe,{role})));
  const tag=(slug:string)=>'data-appearance-field="'+slug+'" data-appearance-label="Dodatni podatak"';
  const selector="[data-appearance-field-hidden]";
  const button=()=>host.querySelector<HTMLButtonElement>('[data-card-option="field:access-explanation"]')!;
  const settle=()=>act(async()=>{await Promise.resolve();await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));});
  try {
    screen.innerHTML=`<article><h2><span ${tag("work-caption")}>Naslov</span></h2>
      <span ${tag("item-123")}>Identifikator</span><span ${tag("title")}>Naslov</span>
      <div ${tag("work-info")}><button>Radnja</button></div><div role="alert"><small ${tag("note")}>Poruka</small></div>
      <small ${tag("access-explanation")}>Prvi podatak</small><small ${tag("access-explanation")}>Drugi podatak</small></article>`;
    render("student");
    expect(host.querySelectorAll("[data-card-option]")).toHaveLength(5);
    act(()=>button().click());
    expect(screen.querySelectorAll(selector)).toHaveLength(2);
    expect(JSON.parse(localStorage.getItem(storage+".cardFields")!)).toEqual({student:["field:access-explanation"]});
    render("teacher");
    expect(screen.querySelectorAll(selector)).toHaveLength(0);
    render("student");
    screen.innerHTML=`<small ${tag("access-explanation")}>Treći podatak</small>`;
    await settle();
    expect(screen.querySelector(selector)?.textContent).toBe("Treći podatak");
    screen.firstElementChild!.setAttribute("role","alert");
    await settle();
    expect(screen.querySelector(selector)).toBeNull();
    expect(button()).toBeNull();
  }finally{act(()=>root.unmount());host.remove();screen.remove();localStorage.clear();}
});

it("previews a hidden field on real cards, restores on cancel and commits only on explicit action",async()=>{
  document.body.innerHTML='<main><h1>Zadaci</h1></main><footer></footer>';
  const host=document.querySelector("footer")!;
  const root=createRoot(host);
  const storage="ductura.student.background.v1.preview";
  const key=storage+".cardFields";
  const {showModal,close}=HTMLDialogElement.prototype;
  Object.assign(HTMLDialogElement.prototype,{showModal(this:HTMLDialogElement){this.open=true;},close(this:HTMLDialogElement){this.open=false;}});
  const rect=vi.spyOn(HTMLElement.prototype,"getBoundingClientRect").mockImplementation(()=>new DOMRect(30,40,120,40));
  function Probe(){
    const settings=useCardFields({storage,route:"/student/moji-zadaci",role:"student"});
    const hidden=useHiddenCardFields();
    return h("div",{},settings.control,hidden.includes("course")?null:h("span",{"data-card-detail":"course"},"Kolegij"));
  }
  const click=(selector:string)=>act(()=>document.querySelector<HTMLButtonElement>(selector)!.click());
  const frame=()=>act(async()=>{await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));});
  try {
    localStorage.setItem(key,JSON.stringify({student:["course"]}));
    act(()=>root.render(h(Probe)));
    click('[data-card-option="course"] + button');
    await frame();
    expect(document.querySelectorAll(".cardPreviewOutline")).toHaveLength(1);
    expect(document.querySelector(".cardPreviewHaze")).not.toBeNull();
    expect(localStorage.getItem(key)).toBe(JSON.stringify({student:["course"]}));
    click(".cardPreviewBar button");
    expect(document.querySelector("[data-card-detail]")).toBeNull();
    click('[data-card-option="course"] + button');
    click(".cardPreviewBar button:last-child");
    expect(document.querySelector("[data-card-detail]")).not.toBeNull();
    expect(localStorage.getItem(key)).toBeNull();
    click(".cardFields > button:last-child");
    expect(JSON.parse(localStorage.getItem(key)!).student).toHaveLength(4);
  }finally{
    act(()=>root.unmount());rect.mockRestore();Object.assign(HTMLDialogElement.prototype,{showModal,close});
    document.body.innerHTML="";localStorage.clear();
  }
});

it("offers extra task facts on the task screen and only stores selected field keys",async()=>{
  const {useAdditionalTaskFields}=await import("./CardFields");
  const main=document.body.appendChild(document.createElement("main"));
  main.dataset.taskLayout="right";
  const host=document.body.appendChild(document.createElement("div")),root=createRoot(host);
  function Probe(){
    const settings=useCardFields({storage:"task-test",route:"/student/moji-zadaci",role:"student"});
    return h("div",{},settings.control,h("output",{},useAdditionalTaskFields().join(" ")));
  }
  try{
    act(()=>root.render(h(Probe)));
    expect(host.querySelector("output")?.textContent).toBe("");
    const button=host.querySelector<HTMLButtonElement>('[data-card-option="deadline"]')!;
    act(()=>button.click());
    expect(host.querySelector("output")?.textContent).toBe("deadline");
    expect(JSON.parse(localStorage.getItem("task-test.cardFields")!)).toEqual({added:["deadline"]});
    act(()=>button.click());
    expect(localStorage.getItem("task-test.cardFields")).toBeNull();
  }finally{act(()=>root.unmount());host.remove();main.remove();localStorage.clear();}
});
