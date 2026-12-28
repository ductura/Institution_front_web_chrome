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
