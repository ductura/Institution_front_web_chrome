// @vitest-environment jsdom
import { act,createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect,it } from "vitest";
import { DeskParts,DeskProvider,deskSettings,useDesk,useDeskOwner } from "./DeskSettings";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;

it("protects pinned blocks, undoes and redoes changes per device and keeps role dashboards independent",()=>{
  const host=document.createElement("div"),root=createRoot(host);
  let desk!:ReturnType<typeof useDesk>;
  type Board=Parameters<typeof DeskParts>[0]["board"];
  function View({board}:{board:Board}){
    useDeskOwner("boards",null);
    desk=useDesk();
    return h(DeskParts,{board,header:h("header",null,"Header"),timeline:"Timeline",tasks:"Tasks"});
  }
  const render=(board:Board)=>act(()=>root.render(h(DeskProvider,{children:h(View,{board})})));
  try {
    render("student");
    act(()=>desk.reflow({pinned:["header"]}));
    act(()=>desk.reflow({order:["tasks","timeline","header"]}));
    expect(desk.value.order[0]).toBe("header");
    act(()=>desk.reflow({sizes:{header:70}}));
    expect(desk.value.sizes).toBeUndefined();
    act(()=>desk.reflow({hideTimeline:true,sizes:{tasks:85}}));
    expect(host.textContent).not.toContain("Timeline");
    act(()=>desk.undo());
    expect(host.textContent).toContain("Timeline");
    expect(desk.forDevice("mobile").canRedo).toBe(false);
    act(()=>desk.redo());
    expect(desk.value.sizes?.tasks).toBe(85);
    render("teacher");
    expect(desk.canUndo).toBe(false);
    expect(host.textContent).toContain("Timeline");
    act(()=>desk.reflow({order:["tasks","header","timeline"]}));
    expect(host.textContent).toBe("TasksHeaderTimeline");
    for(const board of ["admin","operator"] as const){
      render(board);
      act(()=>desk.reflow({hideTimeline:true}));
      expect(host.textContent).toContain("Timeline");
    }
    const saved=deskSettings(localStorage.getItem("boards.desk"));
    expect(saved.boards?.teacher?.order[0]).toBe("tasks");
    render("student");
    expect(desk.value.pinned).toEqual(["header"]);
    act(()=>desk.undo());
    act(()=>desk.reflow({sizes:{timeline:70}}));
    expect(desk.canRedo).toBe(false);
  } finally{
    act(()=>root.unmount());
    localStorage.removeItem("boards.desk");
  }
});
