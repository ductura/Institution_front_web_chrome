// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {it,expect,vi} from "vitest";
import {WindowGlass} from "./WindowGlass";

it("keeps the second glass slider live when the first loses focus and commits once",()=>{
  const host=document.createElement("div");
  document.body.append(host);
  const root=createRoot(host);
  const change=vi.fn();
  const env=globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean};
  const previous=env.IS_REACT_ACT_ENVIRONMENT;
  env.IS_REACT_ACT_ENVIRONMENT=true;
  vi.stubGlobal("requestAnimationFrame",vi.fn(()=>42));
  vi.stubGlobal("cancelAnimationFrame",vi.fn());
  try{
    act(()=>root.render(h(WindowGlass,{value:{transparency:100},light:false,change})));
    const [opacity,blur]=Array.from(host.querySelectorAll("input"));
    act(()=>{
      opacity!.focus();
      blur!.dispatchEvent(new Event("pointerdown",{bubbles:true}));
      blur!.focus();
    });
    for(const n of [0,12,24,36,48]){
      act(()=>{
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(blur!,String(n));
        blur!.dispatchEvent(new Event("input",{bubbles:true}));
      });
    }
    expect(change).not.toHaveBeenCalled();
    act(()=>{window.dispatchEvent(new Event("pointerup"));});
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith({transparency:100,blur:48});
  }finally{
    act(()=>root.unmount());
    vi.unstubAllGlobals();
    env.IS_REACT_ACT_ENVIRONMENT=previous;
    host.remove();
  }
});
