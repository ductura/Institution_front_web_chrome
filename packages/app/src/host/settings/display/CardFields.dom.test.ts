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
