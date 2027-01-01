// @vitest-environment jsdom
import {createElement as h,act} from "react";
import {createRoot} from "react-dom/client";
import {it,expect} from "vitest";
import {WritingMenu} from "./WritingMenu";
import {studentPlaces} from "./writing-places";
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it("keeps resume and starting a new draft separate, without offering hidden mentoring",()=>{
 const host=document.createElement("div");
 const root=createRoot(host);
 const workspace="/aplikacija/student/nastavi-pisati";
 try{
   act(()=>root.render(h(WritingMenu,{workspace,base:"/aplikacija",owner:"test",preview:true})));
   const toggle=host.querySelector("button")!;
   expect(toggle.getAttribute("aria-expanded")).toBe("true");
   act(()=>toggle.click());
   expect(toggle.getAttribute("aria-expanded")).toBe("false");
   expect(Array.from(host.querySelectorAll("a"),a=>a.getAttribute("href"))).toEqual([workspace]);
   act(()=>toggle.click());
   expect(toggle.getAttribute("aria-expanded")).toBe("true");
   expect(Array.from(host.querySelectorAll("a"),a=>a.getAttribute("href"))).toEqual([workspace,"/aplikacija/student/skica/nova"]);
   const places=studentPlaces([{href:"/student/nastavi-pisati",label:"Pisanje"}],"Poruke");
   expect(places.map(item=>item.href)).toEqual(["/student/nastavi-pisati","/poruke"]);
 }finally{act(()=>root.unmount());sessionStorage.clear();}
});
