// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {it,expect,vi} from "vitest";
import {WindowGlass,readGlass,useWindowGlass} from "./WindowGlass";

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

it("validates the optical settings, restores them per look and removes them on unmount",()=>{
  expect(readGlass({reflection:201,angle:-1,saturation:2.5})).toMatchObject({
    reflection:undefined,angle:undefined,saturation:undefined,
  });
  const style=document.documentElement.style;
  const root=createRoot(document.createElement("div"));
  const env=globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean};
  const previous=env.IS_REACT_ACT_ENVIRONMENT;
  env.IS_REACT_ACT_ENVIRONMENT=true;
  function Surface({custom}:{custom:boolean}){
    const settings=readGlass(custom?{reflection:200,angle:360,saturation:0}:{});
    useWindowGlass({...settings,palette:{id:"original",tint:0}},false);
    return null;
  }
  try{
    act(()=>root.render(h(Surface,{custom:true})));
    expect(style.getPropertyValue("--window-shine")).toBe("2");
    expect(style.getPropertyValue("--window-angle")).toBe("360deg");
    expect(style.getPropertyValue("--window-saturation")).toBe("0%");
    act(()=>root.render(h(Surface,{custom:false})));
    expect(style.getPropertyValue("--window-shine")).toBe("1");
    expect(style.getPropertyValue("--window-angle")).toBe("165deg");
    expect(style.getPropertyValue("--window-saturation")).toBe("165%");
  }finally{
    act(()=>root.unmount());
    env.IS_REACT_ACT_ENVIRONMENT=previous;
  }
  expect(style.getPropertyValue("--window-angle")).toBe("");
  expect(style.getPropertyValue("--window-saturation")).toBe("");
});

it("previews a preset without saving until click and restores the theme defaults",()=>{
  const host=document.createElement("div");
  const root=createRoot(host);
  const trial=vi.fn(),change=vi.fn();
  const env=globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean};
  const previous=env.IS_REACT_ACT_ENVIRONMENT;
  env.IS_REACT_ACT_ENVIRONMENT=true;
  try{
    act(()=>root.render(h(WindowGlass,{value:{},light:true,trial,change})));
    const buttons=host.querySelectorAll<HTMLButtonElement>("section button");
    expect(buttons.length).toBe(6);
    const crystal=buttons[4]!;
    const event=Object.assign(new Event("pointerover",{bubbles:true}),{pointerType:"mouse"});
    act(()=>{crystal.dispatchEvent(event);});
    expect(trial).toHaveBeenLastCalledWith({transparency:56,blur:8,reflection:180,saturation:220,angle:125});
    expect(change).not.toHaveBeenCalled();
    act(()=>{crystal.dispatchEvent(new Event("pointerout",{bubbles:true}));});
    expect(trial).toHaveBeenLastCalledWith({});
    act(()=>{crystal.click();});
    expect(change).toHaveBeenCalledWith(trial.mock.calls[0]![0]);
    act(()=>{host.querySelector<HTMLButtonElement>(".glassSettings > div button:last-child")!.click();});
    expect(change).toHaveBeenLastCalledWith({transparency:undefined,blur:undefined,reflection:undefined,saturation:undefined,angle:undefined});
  }finally{
    act(()=>root.unmount());
    env.IS_REACT_ACT_ENVIRONMENT=previous;
  }
});

it("round-trips the extra notice presets and rejects unsupported scales",async()=>{
  const {readGlass}=await import("./WindowGlass");
  for(const notice of ["Obrubljene","Tonirane","Matirane"] as const){
    expect(readGlass({notice,noticeSize:125})).toMatchObject({notice,noticeSize:125});
  }
  expect(readGlass({noticeSize:900}).noticeSize).toBeUndefined();
});
