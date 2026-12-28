// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {afterEach,expect,it,vi} from "vitest";
import {ShareLook} from "./ShareLook";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
afterEach(()=>{vi.unstubAllGlobals();});

const raw=JSON.stringify({
  format:"Ductura Look",version:1,theme:"dark",owner:"privatno",look:{
    name:"privatno",background:{id:"black"},notice:"Usklađene",palette:{id:"blue",tint:20},
    snapshot:{profile:{contact:"privatno"},desk:{icons:{find:5,privatno:24}},zoom:125},
  },
});

function setup(){
  const host=document.createElement("div");
  const root=createRoot(host);
  const add=vi.fn((_raw:string)=>"Dodan je izgled");
  act(()=>root.render(h(ShareLook,{exportLook:()=>raw,importLook:add,full:false})));
  const click=async(q:string)=>act(async()=>{host.querySelector<HTMLButtonElement>(q)!.click();});
  const paste=(value:string)=>act(()=>{
    const input=host.querySelector("label textarea")!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value")!.set!.call(input,value);
    input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  return {host,add,paste,click,close:()=>act(()=>root.unmount())};
}

it("shares only after a click and imports the portable code as a separate sanitized copy",async()=>{
  const share=vi.fn(),writeText=vi.fn();
  vi.stubGlobal("navigator",{share,clipboard:{writeText}});
  const {add,paste,click,close}=setup();
  try{
    expect(share).not.toHaveBeenCalled();
    await click(".copyCode");
    expect(share).not.toHaveBeenCalled();
    const code=writeText.mock.calls[0]![0];
    expect(code.startsWith("DUCTURA1.")).toBe(true);
    expect(atob(code.split(".")[1])).not.toContain("privatno");
    await click(".nativeShare");
    expect(share).toHaveBeenCalledWith({text:code});
    paste(code);
    expect(add).not.toHaveBeenCalled();
    await click(".acceptCode");
    expect(add).toHaveBeenCalledTimes(1);
    expect(JSON.parse(add.mock.calls[0]![0])).toMatchObject({look:{name:"Podijeljeni izgled",notice:"Usklađene",
      palette:{id:"blue",tint:20},snapshot:{zoom:125,desk:{icons:{find:5}}}}});
  }finally{close();}
});

it("falls back to manual copying and never imports truncated or foreign codes",async()=>{
  vi.stubGlobal("navigator",{});
  const {host,add,paste,click,close}=setup();
  try{
    expect(host.querySelector(".nativeShare")).toBeNull();
    await click(".copyCode");
    const text=host.querySelector<HTMLTextAreaElement>("textarea[readonly]")!.value;
    for(const bad of ["bad",text.slice(0,-5),"DUCTURA1."+btoa("{}"),"DUCTURA1."+btoa(raw.replace("black","unknown").replace("đ","d"))]){
      paste(bad);
      await click(".acceptCode");
      expect(host.querySelector("[role=status]")!.textContent).toContain("nije valjan");
    }
    expect(add).not.toHaveBeenCalled();
  }finally{close();}
});

it("generates a private share code without clipboard or network access and imports it only on confirmation",async()=>{
  const share=vi.fn(),writeText=vi.fn();
  vi.stubGlobal("navigator",{share,clipboard:{writeText}});
  const {host,add,paste,click,close}=setup();
  try{
    await click(".createCode");
    const text=host.querySelector<HTMLTextAreaElement>("textarea[readonly]")!.value;
    expect(text.startsWith("DUCTURA1.")).toBe(true);
    expect(share).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
    await click(".codeTabs button:last-child");
    expect(host.querySelector(".codeActions[hidden] .createCode")).not.toBeNull();
    paste(text);
    expect(add).not.toHaveBeenCalled();
    await click(".acceptCode");
    expect(add).toHaveBeenCalledTimes(1);
  }finally{close();}
});
