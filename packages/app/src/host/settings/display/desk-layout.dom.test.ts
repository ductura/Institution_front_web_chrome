// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { DeskProvider, deskSettings, useDesk, useDeskOwner } from "./DeskSettings";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;

it("undoes one layout change at a time without reverting icons or crossing accounts", () => {
  let desk!: ReturnType<typeof useDesk>;
  function Probe({owner}:{owner:string}) {
    useDeskOwner(owner,null);
    desk=useDesk();
    return null;
  }
  const root=createRoot(document.createElement("div"));
  const render=(owner:string)=>act(()=>root.render(h(DeskProvider,{children:h(Probe,{owner})})));
  try {
    render("layout-one");
    act(()=>desk.reflow({width:"wide",height:"tall"}));
    act(()=>desk.reflow({grid:true}));
    act(()=>desk.update({icons:{sort:55}}));
    act(()=>desk.update({locked:true}));
    act(()=>desk.reflow({width:"slim"}));
    act(()=>desk.undo());
    expect(desk.value).toMatchObject({width:"wide",height:"tall",grid:true,locked:true});
    act(()=>desk.update({locked:false}));
    act(()=>desk.undo());
    expect(desk.value.grid).toBeUndefined();
    expect(desk.value.width).toBe("wide");
    expect(desk.value.icons.sort).toBe(55);
    render("layout-two");
    expect(desk.canUndo).toBe(false);
    expect(desk.value).toEqual(deskSettings(null));
    render("layout-one");
    expect(desk.value.height).toBe("tall");
    act(()=>desk.update(deskSettings(null)));
    expect(desk.value).toEqual(deskSettings(null));
  } finally {
    act(()=>root.unmount());
    localStorage.removeItem("layout-one.desk");
    localStorage.removeItem("layout-two.desk");
  }
});

it("rejects malformed custom sizes and flags",()=>{
  expect(deskSettings('{"grid":"yes","locked":1,"width":"0px","height":-1}')).toEqual(deskSettings(null));
});

it("migrates a common layout and keeps changes, lock and undo isolated at each breakpoint",()=>{
  let desk!: ReturnType<typeof useDesk>;
  function Probe() {
    useDeskOwner("responsive",null);
    desk=useDesk();
    return null;
  }
  const key="responsive.desk";
  const root=createRoot(document.createElement("div"));
  const previous=window.innerWidth;
  function resize(width:number){
    Object.defineProperty(window,"innerWidth",{value:width,configurable:true});
    act(()=>{window.dispatchEvent(new Event("resize"));});
  }
  try {
    localStorage.setItem(key,JSON.stringify({order:["tasks","timeline","header"],height:"tall",icons:{sort:20}}));
    resize(900);
    act(()=>root.render(h(DeskProvider,{children:h(Probe)})));
    expect(desk.device).toBe("desktop");
    act(()=>desk.reflow({height:"short"}));
    act(()=>desk.forDevice("mobile").reflow({order:["header","tasks","timeline"]}));
    act(()=>desk.forDevice("mobile").lock());
    resize(640);
    expect(desk.device).toBe("mobile");
    expect(desk.value).toMatchObject({height:"tall",locked:true,order:["header","tasks","timeline"]});
    act(()=>desk.undo());
    expect(desk.value.order[0]).toBe("header");
    resize(641);
    expect(desk.device).toBe("tablet");
    expect(desk.canUndo).toBe(false);
    expect(desk.value).toMatchObject({height:"tall",order:["tasks","timeline","header"]});
    act(()=>desk.update({icons:{sort:23}}));
    act(()=>desk.reflow({height:undefined}));
    const saved=deskSettings(JSON.stringify(desk.snapshot));
    expect(saved).toEqual(deskSettings(localStorage.getItem(key)));
    resize(1440);
    expect(desk.value).toMatchObject({height:"short",icons:{sort:23}});
    act(()=>desk.undo());
    expect(desk.value.height).toBe("tall");
    act(()=>desk.update(deskSettings(null)));
    expect(desk.snapshot.devices).toBeUndefined();
    act(()=>desk.update(saved));
    expect(desk.forDevice("mobile").value).toMatchObject({locked:true,icons:{sort:23}});
    expect(desk.forDevice("tablet").value.height).toBeUndefined();
    expect(desk.value.height).toBe("short");
    expect(desk.forDevice("tablet").canUndo).toBe(false);
  } finally {
    act(()=>root.unmount());
    Object.defineProperty(window,"innerWidth",{value:previous,configurable:true,writable:true});
    localStorage.removeItem(key);
  }
});
