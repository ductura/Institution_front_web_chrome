// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {it,expect,vi} from "vitest";
import {AppearanceLock} from "./AppearanceLock";
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it("locks manual appearance edits but keeps help, navigation and unlock available",()=>{
 const panel=document.createElement("aside");
 panel.className="appearancePanel";
 document.body.append(panel);
 const root=createRoot(panel);
 const change=vi.fn(),help=vi.fn();
 const click=(selector:string)=>act(()=>panel.querySelector<HTMLButtonElement>(selector)!.click());
 try{
  act(()=>root.render(h("div",{},h(AppearanceLock,{storage:"test",runtime:true}),h(AppearanceLock,{storage:"test"}),
    h("button",{className:"edit",onClick:change}),h("button",{className:"guideStart",onClick:help}))));
  click(".protectLook button");click(".edit");click(".guideStart");
  expect(change).not.toHaveBeenCalled();expect(help).toHaveBeenCalledOnce();
  click(".protectLook button");click(".edit");expect(change).toHaveBeenCalledOnce();
 }finally{act(()=>root.unmount());panel.remove();localStorage.clear();}
});
