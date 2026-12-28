// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { groups, parts, parseMotion, play, motionStyles, resolveMotion } from "./motion-catalogue";
import { useMotion } from "./MotionPicker";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("offers 276 different animations and accepts only valid indices", () => {
  const effects = parts.flatMap(part => groups[part].effects.map(([, ...pose]) =>
    JSON.stringify([groups[part].duration, groups[part].enter, pose])));
  expect(effects).toHaveLength(276);
  expect(new Set(effects).size).toBe(276);
  expect(parseMotion({ page: 0, dialog: -1, loading: 20, press: "3", tabs: 2, other: 1 })).toEqual({ page: 0, tabs: 2 });
});

it("plays twelve distinct new trajectories for each part without relying on speed differences", () => {
  const button = document.createElement("button");
  const poses = new Set<string>();
  const animate = vi.fn((keys:Keyframe[]) => {
    poses.add(JSON.stringify(keys));
    return {cancel:vi.fn()};
  });
  Object.assign(button,{animate});
  for (const part of parts) {
    const count=groups[part].effects.length;
    expect(parseMotion({[part]:count-1})).toEqual({[part]:count-1});
    for(let i=count-12;i<count;i++) play(button,part,i);
  }
  expect(poses.size).toBe(156);
  expect(animate).toHaveBeenCalledTimes(156);
});

it("applies click feedback to the page only and respects reduced motion and cleanup", () => {
  const host = document.createElement("div");
  host.setAttribute("data-shell", "");
  document.body.append(host);
  const root = createRoot(host);
  const settings = { press: 2 };
  function Fixture() {
    useMotion(settings, "/tasks");
    return h("main", { "data-page": "true" }, h("button"));
  }
  const rail = document.createElement("button");
  const animate = vi.fn(() => ({ cancel: vi.fn() }));
  const html = document.documentElement;
  const previous = html.dataset.animation;
  try {
    act(() => root.render(h(Fixture)));
    host.append(rail);
    const button = host.querySelector<HTMLButtonElement>("main button")!;
    Object.assign(button, { animate });
    Object.assign(rail, { animate });
    rail.click();
    expect(animate).not.toHaveBeenCalled();
    button.click();
    expect(animate).toHaveBeenCalledTimes(1);
    html.dataset.animation = "less";
    play(button, "press", 1);
    html.dataset.animation = "off";
    button.click();
    expect(animate).toHaveBeenCalledTimes(1);
    delete html.dataset.animation;
    act(() => root.render(null));
    host.append(button);
    button.click();
    expect(animate).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
    if (previous) html.dataset.animation = previous;
    else delete html.dataset.animation;
    host.remove();
  }
});

it("validates tuning and zoom limits", async () => {
  const { zoomLevel } = await import("./PageZoom");
  expect([24,25,33,50,67,75,80,85,90,100,110,125,150,175,200,250,300,400,500,501].map(zoomLevel)).toEqual([100,25,33,50,67,75,80,100,90,100,110,125,150,175,200,250,300,400,500,100]);
  expect(parseMotion({ focus: 1, check: 2, tuning: {
    focus: { strength: 200, speed: 50 }, check: { strength: 1000, speed: 0 },
  } })).toEqual({ focus: 1, check: 2, tuning: { focus: { strength: 200, speed: 50 } } });
});

it("fills all groups from each global style without overwriting manual choices",()=>{
  for(const style of motionStyles){
    const raw=parseMotion({style,check:2,tuning:{check:{strength:50,speed:90,delay:125}}});
    const result=resolveMotion(raw);
    expect(result.check).toBe(2);
    expect(result.tuning?.check?.delay).toBe(125);
    expect(raw.page).toBeUndefined();
    for(const part of parts)expect(groups[part].effects[result[part]!]).toBeDefined();
    delete raw.style;
    expect(resolveMotion(raw)).toEqual({check:2,tuning:{check:{strength:50,speed:90,delay:125}}});
  }
});

it("validates and applies timing, direction and spring without moving the final layout",()=>{
  const base={strength:100,speed:100};
  expect(parseMotion({style:"fake",page:1,tuning:{page:{...base,duration:1,delay:-10,elasticity:999,direction:"bad",curve:"constructor"}}})).toEqual({page:1,tuning:{page:base}});
  const tuning={...base,duration:785,delay:90,elasticity:60,direction:"right",curve:"linear"};
  const value=parseMotion({page:0,tuning:{page:tuning}});
  expect(value.tuning?.page).toEqual(tuning);
  const el=document.createElement("div");
  const animate=vi.fn((_keys:Keyframe[],_options:KeyframeAnimationOptions)=>({cancel:vi.fn()}));
  Object.assign(el,{animate});
  play(el,"page",0,value.tuning?.page);
  const [keyPoses,options]=animate.mock.calls[0]!;
  expect(options).toMatchObject({duration:785,delay:90,easing:"linear"});
  expect(keyPoses[0]?.translate).toBe("-18px 0px");
  expect(keyPoses).toHaveLength(4);
  expect(keyPoses.at(-1)).toEqual({});
});

it("validates custom points, strips extra fields and returns to a neutral pose",()=>{
  const pose={x:14,y:-9,scale:95,turn:-4,opacity:65};
  const custom=(path:unknown)=>parseMotion({press:0,tuning:{press:{strength:100,speed:100,path}}}).tuning?.press;
  for(const path of [[],[{...pose,x:90}],Array(5).fill(pose),[null],["rotate(10deg)"]]){
    expect(custom(path)?.path).toBeUndefined();
  }
  const tuning=custom([{...pose,other:"ignored"}]);
  expect(tuning?.path).toEqual([pose]);
  const button=document.createElement("button");
  const animate=vi.fn(()=>({cancel:vi.fn()}));
  Object.assign(button,{animate});
  play(button,"press",0,tuning,true);
  expect(animate).toHaveBeenCalledWith([{}, {translate:"14px -9px",scale:"0.95",rotate:"-4deg",opacity:.65},{}],expect.anything());
});
