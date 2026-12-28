// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {activeRule,SmartActions} from "./SmartActions";
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it("matches overnight and all-day Zagreb time, screen and device",()=>{
  const night={from:"21:00",to:"07:00",effect:1,device:2,screen:"tasks"};
  const winter=Date.UTC(2026,0,1,20);
  expect(activeRule(night,winter,2,"tasks")).toBe(true);
  expect(activeRule(night,winter,1,"tasks")).toBe(false);
  expect(activeRule(night,winter,2,"other")).toBe(false);
  expect(activeRule(night,Date.UTC(2026,5,1,5),2,"tasks")).toBe(false);
  expect(activeRule({...night,from:"07:00"},Date.UTC(2026,5,1,8),2,"tasks")).toBe(true);
});
it("only records known appearance navigation and restores normal operation on unmount",()=>{
  const host=document.createElement("div");
  const root=createRoot(host);
  document.body.append(host);
  const props={storage:"demo",route:"/student/moji-zadaci"};
  const key="demo.smartActions";
  localStorage.setItem(key,JSON.stringify({rules:[{from:"00:00",to:"00:00",device:0,screen:"",effect:2}],context:true,menu:["Raspored","Obriši"]}));
  try{
    const hit=vi.fn();
    act(()=>root.render(h("div",{},h(SmartActions,{...props,runtime:true}),h("main",{},"Prostor"),
      h("aside",{className:"appearancePanel"},h(SmartActions,props),
      h("button",{className:"sectionLink","data-section":"Raspored","aria-expanded":false,onClick:hit},"Raspored"),
      h("button",{className:"sectionLink","data-section":"Obriši","aria-expanded":false},"Obriši")))));
    const click=(label:string)=>act(()=>Array.from(document.querySelectorAll("button")).find(el=>el.textContent===label)!.click());
    expect(document.documentElement.dataset.smartRules).toBe("2");
    const context=(shiftKey:boolean)=>{const event=new MouseEvent("contextmenu",{bubbles:true,cancelable:true,shiftKey});act(()=>{host.querySelector("main")!.dispatchEvent(event);});return event.defaultPrevented;};
    expect(context(true)).toBe(false);
    expect(context(false)).toBe(true);
    expect(document.querySelector(".smartContext")?.textContent).toBe("Raspored");
    act(()=>{document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}));});
    click("Snimi novi slijed");click("Raspored");click("Obriši");click("Spremi");
    expect(JSON.parse(localStorage.getItem(key)!).steps).toEqual(["Raspored"]);
    click("Pokreni slijed");expect(hit).toHaveBeenCalledTimes(2);
  }finally{act(()=>root.unmount());host.remove();localStorage.clear();}
  expect(document.documentElement.dataset.smartRules).toBeUndefined();
});
