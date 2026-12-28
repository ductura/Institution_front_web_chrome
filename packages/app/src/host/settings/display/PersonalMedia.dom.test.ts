// @vitest-environment jsdom
import {notePagePerson} from "@/client/page-person";
import {beforeEach,afterEach,it,expect} from "vitest";
import {createRoot} from "react-dom/client";
import {act,createElement as h} from "react";
import {privateStorage} from "./private-storage";
import {PersonalMedia,readTokens} from "./PersonalMedia";
beforeEach(()=>notePagePerson("a".repeat(64)));
afterEach(()=>notePagePerson(null));
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it("ignores untrusted style input and accepts bounded colors",()=>{
 expect(readTokens(JSON.stringify({colors:{title:"#abcdef",text:"url(https://example.com)",random:"not a color"},shade:340}))).toEqual({colors:{title:"#abcdef"},shade:55});
});
it("applies personal colors only to page content and resets by account",()=>{
 const host=document.createElement("div");
 const root=createRoot(host);
 localStorage.setItem(privateStorage("a","a".repeat(64))+".personalMedia",JSON.stringify({colors:{title:"#aabbcc",selection:"#ffffff"}}));
 localStorage.setItem(privateStorage("a","a".repeat(64))+".personalMedia.image",JSON.stringify({name:"x",url:"https://example.com/a.png"}));
 const render=(storage:string)=>act(()=>root.render(h("div",{},h(PersonalMedia,{storage,runtime:true}),h(PersonalMedia,{storage}))));
 try{
   render("a");
   expect(host.querySelector("style")?.textContent).toContain("main[data-page]");
   expect(host.querySelector("style")?.textContent).toContain("#aabbcc");
   expect(document.documentElement.style.getPropertyValue("--personal-photo")).toBe("");
   render("b");expect(host.querySelector("style")).toBeNull();
   render("a");
   act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Vrati – Naslovi"]')!.click());
   expect(host.querySelector("style")?.textContent).not.toContain("#aabbcc");
   expect(host.querySelector("style")?.textContent).toContain("::selection");
 }finally{act(()=>root.unmount());localStorage.clear();}
});
