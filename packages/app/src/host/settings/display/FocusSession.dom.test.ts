// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {beforeEach,afterEach,expect,it,vi} from "vitest";
import {useFocusSession} from "./FocusSession";
import {reduced} from "./motion-catalogue";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
const host=document.createElement("div");
let root:ReturnType<typeof createRoot>;
function Fixture({owner,role,route}:{owner:string;role:string;route:string}){
  const session=useFocusSession({storage:owner,role,route});
  return h("div",{},session.indicator,session.control,h("output",{},session.hint));
}
const render=(owner="a",role="student",route="/student/moji-zadaci")=>act(()=>root.render(h(Fixture,{owner,role,route})));
const click=(selector:string)=>act(()=>host.querySelector<HTMLButtonElement>(selector)!.click());
const advance=(minutes:number)=>act(()=>{vi.advanceTimersByTime(minutes*60000);});
const html=document.documentElement;
const text=()=>host.querySelector("[role=timer]")?.textContent;
beforeEach(()=>{
  vi.useFakeTimers();
  sessionStorage.clear();
  root=createRoot(host);
});
afterEach(()=>{
  act(()=>root.unmount());
  sessionStorage.clear();
  vi.useRealTimers();
});
it("pauses and extends focus without changing the saved look or animation settings",()=>{
  render();
  click(".focusChoices button:nth-child(2)");
  click("[role=switch]");
  const look=html.dataset.look,animation=html.dataset.animation;
  click(".focusBegin");
  expect(html.dataset.focusSession).toBe("writing");
  expect(html.dataset.focusQuiet).toBe("true");
  expect(reduced()).toBe(true);
  advance(10);
  expect(text()).toBe("35:00");
  click(".focusActions button:first-child");
  advance(5);
  expect(text()).toBe("35:00");
  expect(html.dataset.focusSession).toBeUndefined();
  expect(html.dataset.focusQuiet).toBeUndefined();
  click(".focusActions button:nth-child(2)");
  click(".focusActions button:first-child");
  expect(text()).toBe("40:00");
  advance(40);
  expect(html.dataset.focusSession).toBeUndefined();
  expect(html.dataset.look).toBe(look);
  expect(html.dataset.animation).toBe(animation);
  expect(sessionStorage.getItem("a.focus")).toBeNull();
  expect(host.querySelector("[role=status]")?.textContent).toContain("isteklo");
});
it("keeps the session across navigation, isolates accounts and expires after sleep",()=>{
  render("a","admin");
  click(".focusBegin");
  expect(html.dataset.focusSession).toBe("review");
  advance(2);
  render("a","admin","/ustanova/korisnici?test=1");
  expect(text()).toBe("18:00");
  expect(sessionStorage.getItem("a.focus")).not.toContain("korisnici");
  render("b","teacher");
  expect(html.dataset.focusSession).toBeUndefined();
  render("a","admin");
  expect(text()).toBe("18:00");
  vi.setSystemTime(Date.now()+60*60000);
  act(()=>{window.dispatchEvent(new Event("focus"));});
  expect(html.dataset.focusSession).toBeUndefined();
});
it("ignores an invalid saved mode, restores on remount and stops on demand",()=>{
  sessionStorage.setItem("a.focus",JSON.stringify({mode:"bad",quiet:true,total:1500000,end:Date.now()+10000,paused:0}));
  render();
  expect(html.dataset.focusSession).toBeUndefined();
  click(".focusBegin");
  expect(html.dataset.focusSession).toBe("reading");
  act(()=>root.render(null));
  expect(html.dataset.focusSession).toBeUndefined();
  advance(3);
  render();
  expect(text()).toBe("22:00");
  click(".focusActions button:last-child");
  expect(html.dataset.focusSession).toBeUndefined();
  expect(sessionStorage.getItem("a.focus")).toBeNull();
});
it("keeps the session clock and stop controls available after leaving the editor",()=>{
  render("a","student","/student/radni-prostor/work");
  click(".focusBegin");
  expect(html.dataset.focusSession).toBe("writing");
  render();
  expect(host.querySelector(".focusIndicator [role=timer]")?.textContent).toBe("45:00");
  click(".focusIndicator button");
  expect(host.querySelector(".focusIndicator strong")?.textContent).toBe("Pauza");
  click(".focusIndicator button:last-child");
  expect(host.querySelector(".focusIndicator")).toBeNull();
});
it("restores secondary information on pause and on expiry",()=>{
  render("a","institution_admin");
  click(".focusSession button[role=switch]+button[role=switch]");
  click(".focusBegin");
  expect(html.dataset.focusMinimal).toBe("true");
  click(".focusActions button:first-child");
  expect(html.dataset.focusMinimal).toBeUndefined();
  click(".focusActions button:first-child");
  expect(html.dataset.focusMinimal).toBe("true");
  advance(21);
  expect(html.dataset.focusMinimal).toBeUndefined();
});
