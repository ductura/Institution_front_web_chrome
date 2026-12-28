// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {it,expect} from "vitest";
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
