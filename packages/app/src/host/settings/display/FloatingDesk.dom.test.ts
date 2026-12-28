// @vitest-environment jsdom
import {notePagePerson} from "@/client/page-person";
import {beforeEach,afterEach,it,expect} from "vitest";
import {createRoot} from "react-dom/client";
import {createElement as h,act} from "react";
import {FloatingDesk,moveWidgets} from "./FloatingDesk";
beforeEach(()=>notePagePerson("a".repeat(64)));
afterEach(()=>notePagePerson(null));
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it("keeps a group together at the viewport edge without moving unrelated widgets",()=>{
  const board={clock:{x:30,y:100,linked:true},notes:{x:100,y:160,linked:true},timer:{x:60,y:200}};
  const next=moveWidgets(board,"notes",-200,20,{width:410,height:600});
  expect(next.clock).toMatchObject({x:8,y:120});
  expect(next.notes).toMatchObject({x:78,y:180});
  expect(next.timer).toBe(board.timer);
});
it("opens from settings, moves by keyboard, retains positions after closing settings and isolates owners",()=>{
  const host=document.createElement("div");
  document.body.append(host);
  const root=createRoot(host);
  const render=(storage:string,open=true)=>act(()=>root.render(h("div",{},open?h(FloatingDesk,{storage}):null,h(FloatingDesk,{storage,windows:true}))));
  try{
    render("alice");
    act(()=>host.querySelector<HTMLButtonElement>("button")!.click());
    const clock=document.querySelector<HTMLElement>(".floatBox")!;
    expect(clock.querySelector("time")).toBeTruthy();
    expect(document.querySelector(".widgetEdit")).toBeNull();
    const options=clock.querySelector<HTMLButtonElement>("[aria-expanded]")!;
    act(()=>options.click());
    expect(clock.querySelector("article")!.hidden).toBe(false);
    act(()=>document.querySelector<HTMLInputElement>(".widgetEdit input")!.click());
    act(()=>document.querySelector<HTMLButtonElement>(".widgetEdit fieldset button")!.click());
    expect(clock.style.width).toBe("240px");
    act(()=>document.querySelector<HTMLButtonElement>(".widgetEdit footer button:last-child")!.click());
    expect(document.querySelector(".widgetEdit")).toBeNull();
    expect(document.activeElement).toBe(options);
    expect(clock.dataset.large).toBe("true");
    const before=parseInt(clock.style.left);
    act(()=>{clock.querySelector("button")!.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowLeft",bubbles:true}));});
    expect(parseInt(clock.style.left)).toBe(before-8);
    render("alice",false);
    expect(document.querySelector(".floatBox")).toBeTruthy();
    render("bob");
    expect(document.querySelector(".floatBox")).toBeNull();
    render("alice");
    expect(document.querySelector<HTMLElement>(".floatBox")?.style.left).toBe(before-8+"px");
    expect(document.querySelector<HTMLElement>(".floatBox")?.dataset.large).toBe("true");
  }finally{act(()=>root.unmount());localStorage.clear();host.remove();}
});
