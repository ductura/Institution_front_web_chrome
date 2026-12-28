// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {beforeEach,afterEach,expect,it} from "vitest";
import {useEditorLayout,useToolbarGroupOrder} from "./EditorLayout";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
const host=document.createElement("div");
let root:ReturnType<typeof createRoot>;
function Probe({storage,route}:{storage:string;route:string}){
  const settings=useEditorLayout({storage,route});
  const student=useToolbarGroupOrder("student");
  const mentor=useToolbarGroupOrder("mentor");
  const rows=route.includes("/nastavnik/")?mentor([{id:"scale"},{id:"voice"}])
    :student([{id:"history"},{id:"block"},{id:"text"},{id:"blocks"},{id:"more"}]);
  return h("div",{},settings.control,h("output",{},settings.hint),h("section",{},rows.map(({id})=>h("button",{key:id,id},id))));
}
const render=(storage="a",route="/student/radni-prostor/private")=>act(()=>root.render(h(Probe,{storage,route})));
const click=(selector:string)=>act(()=>host.querySelector<HTMLButtonElement>(selector)!.click());
const order=()=>Array.from(host.querySelectorAll("section button"),el=>el.id);
beforeEach(()=>{localStorage.clear();root=createRoot(host);});
afterEach(()=>{act(()=>root.unmount());localStorage.clear();});
it("moves available groups in keyboard order without replacing tools or moving fixed slots",()=>{
  render();
  const original=host.querySelector("#history");
  click(".editorGroup button:last-child");
  expect(order()).toEqual(["text","block","history","blocks","more"]);
  expect(host.querySelector("#history")).toBe(original);
  click(".editorChoices button:last-child");
  expect(document.documentElement.dataset.editorIconsStudent).toBe("large");
  expect(localStorage.getItem("a.editor-layout")).not.toContain("private");
  render("b");
  expect(order()[0]).toBe("history");
  expect(document.documentElement.dataset.editorIconsStudent).toBeUndefined();
  render("a","/fakultet/f/student/skica/x");
  expect(order()[0]).toBe("text");
  click(".editorLayout > button");
  expect(localStorage.getItem("a.editor-layout")).toBeNull();
  expect(order()[0]).toBe("history");
});
it("does not reintroduce unavailable mentor tools and ignores invalid preferences",()=>{
  localStorage.setItem("a.editor-layout", JSON.stringify({mentor:{order:["voice","voice","voice","voice"],size:"x"}}));
  render("a","/nastavnik/rad/abc");
  expect(order()).toEqual(["scale","voice"]);
  click(".editorGroup:nth-child(2) button:last-child");
  expect(order()).toEqual(["voice","scale"]);
  render("a","/student/radni-prostor/a/predaja");
  expect(host.querySelector("output")?.textContent).toBe("");
  expect(host.querySelector(".editorLayout")).toBeNull();
});
