// @vitest-environment jsdom
import {act,createElement as h,useState} from "react";
import {createRoot} from "react-dom/client";
import {beforeEach,afterEach,expect,it,vi} from "vitest";
import {defaults,Appearance,SetAppearance} from "./LookState";
import {useSmartTheme} from "./SmartTheme";

const lock=vi.hoisted(()=>({value:null as string|null}));
vi.mock("./theme-lock",()=>({useLockedTheme:()=>lock.value}));
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
const host=document.createElement("div");
let root:ReturnType<typeof createRoot>;
function Controls({owner}:{owner:string}){ return useSmartTheme(owner).control; }
function Fixture({owner}:{owner:string}){
  const [prefs,set]=useState({...defaults,face:"Manrope"});
  return h(Appearance.Provider,{value:prefs},h(SetAppearance.Provider,{value:set},
    h(Controls,{owner}),h("output",{},prefs.theme+" "+prefs.face),
    h("button",{id:"manual",onClick:()=>set({...prefs,theme:"system"})})));
}
const advance=(ms=0)=>act(()=>{vi.advanceTimersByTime(ms);});
const render=(owner="a")=>{act(()=>root.render(h(Fixture,{owner})));advance();};
const click=(selector:string)=>{act(()=>host.querySelector<HTMLButtonElement>(selector)!.click());advance();};
const shown=()=>host.querySelector("output")!.textContent;
function time(index:number,value:string){
  const el=host.querySelectorAll("input")[index]!;
  act(()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(el,value);
    el.dispatchEvent(new Event("input",{bubbles:true}));
  });
  advance();
}
beforeEach(()=>{
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-02-01T18:59:59+01:00"));
  lock.value=null;
  localStorage.clear();
  root=createRoot(host);
});
afterEach(()=>{
  act(()=>root.unmount());
  vi.useRealTimers();
  localStorage.clear();
});
it("respects Zagreb start times and manual overrides across remounts until the next boundary",()=>{
  render();
  expect(shown()).toBe("dark Manrope");
  click("[role=switch]");
  expect(shown()).toBe("light Manrope");
  click("#manual");
  expect(shown()).toBe("system Manrope");
  act(()=>root.render(null));
  render();
  expect(shown()).toBe("system Manrope");
  advance(1000);
  expect(shown()).toBe("dark Manrope");
  expect(host.querySelector(".extraToggle")).toBeNull();
  click("[role=switch]");
  advance(13*3600000);
  expect(shown()).toBe("dark Manrope");
});
it("supports a period across midnight and rejects identical times",()=>{
  render();
  click("[role=switch]");
  time(0,"19:00");
  expect(host.querySelector("[role=alert]")).not.toBeNull();
  time(1,"05:00");
  expect(shown()).toBe("dark Manrope");
  advance(1000);
  expect(shown()).toBe("light Manrope");
  advance(10*3600000);
  expect(shown()).toBe("dark Manrope");
  expect(JSON.parse(localStorage.getItem("a.schedule")!)).toEqual({enabled:true,light:"19:00",dark:"05:00"});
});
it("keeps the schedule owner-specific and defers to the institution lock",()=>{
  localStorage.setItem("a.schedule",JSON.stringify({enabled:true,light:"07:00",dark:"19:00"}));
  lock.value="dark";
  render();
  expect(shown()).toBe("dark Manrope");
  expect(host.querySelector<HTMLButtonElement>("[role=switch]")!.disabled).toBe(true);
  lock.value=null;
  render("b");
  expect(shown()).toBe("dark Manrope");
  render("a");
  expect(shown()).toBe("light Manrope");
  click("#manual");
  click(".extraToggle");
  expect(shown()).toBe("light Manrope");
});

it("starts a skipped Zagreb minute at the spring clock change",()=>{
  vi.setSystemTime(new Date("2026-03-29T00:59:59Z"));
  localStorage.setItem("a.schedule",JSON.stringify({enabled:true,light:"02:30",dark:"19:00"}));
  render();
  expect(shown()).toBe("dark Manrope");
  advance(1000);
  expect(shown()).toBe("light Manrope");
});
it("does not undo a change during the repeated Zagreb hour",()=>{
  vi.setSystemTime(new Date("2026-10-25T00:59:59Z"));
  localStorage.setItem("a.schedule",JSON.stringify({enabled:true,light:"02:30",dark:"19:00"}));
  render();
  expect(shown()).toBe("light Manrope");
  advance(1000);
  expect(shown()).toBe("light Manrope");
});
