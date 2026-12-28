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

it("arranges seven independent grid cells, resizes, restores, and never hides the task list",()=>{
  const host=document.createElement("div"),root=createRoot(host);
  let desk!:ReturnType<typeof useDesk>;
  function View(){
    useDeskOwner("interactive",null);
    desk=useDesk();
    return h(DeskParts,{header:"Title",timeline:"Dates",tasks:"Tasks",
      sections:{search:"Search",stats:"Stats",deadlines:"Due",filters:"Filter"}});
  }
  const cell=(key:string)=>host.querySelector<HTMLElement>('[data-grid-key="'+key+'"]');
  const press=(selector:string,key:string)=>act(()=>{host.querySelector(selector)!.dispatchEvent(
    new KeyboardEvent("keydown",{key,bubbles:true}));});
  const click=(button:string)=>act(()=>host.querySelector<HTMLButtonElement>(button)!.click());
  try{
    act(()=>root.render(h(DeskProvider,{children:h(View)})));
    act(()=>{desk.reflow({canvas:[{key:"tasks",span:12,hidden:true}]});desk.edit(true);});
    expect(host.querySelectorAll("[data-grid-key]")).toHaveLength(7);
    expect(cell("tasks")?.textContent).not.toContain("Sakrij");
    click('[data-grid-key="header"] .gridHead [aria-pressed]');
    press('[data-grid-key="tasks"] .grid-move',"ArrowDown");
    expect(desk.value.canvas?.slice(0,3).map(c=>c.key)).toEqual(["search","header","tasks"]);
    expect(cell("header")?.querySelector(".grid-width")).toBeNull();
    press('[data-grid-key="tasks"] .grid-width',"ArrowLeft");
    press('[data-grid-key="tasks"] .grid-height',"ArrowDown");
    expect(desk.value.canvas?.[2]).toMatchObject({span:11,height:130});
    act(()=>desk.undo());
    expect(desk.value.canvas?.[2]?.height).toBeUndefined();
    act(()=>desk.redo());
    expect(desk.value.canvas?.[2]?.height).toBe(130);
    const grip=cell("tasks")!.querySelector<HTMLButtonElement>(".grid-height")!;
    grip.setPointerCapture=()=>{};
    function pointer(type:string,y:number){
      const event=new MouseEvent(type,{bubbles:true,clientY:y});
      Object.assign(event,{isPrimary:true,pointerId:1});
      act(()=>{grip.dispatchEvent(event);});
    }
    pointer("pointerdown",0);
    pointer("pointermove",208);
    expect(desk.value.canvas?.[2]?.height).toBe(130);
    expect(cell("tasks")!.querySelector<HTMLElement>(".gridBody")!.style.height).toBe("208px");
    pointer("pointercancel",208);
    expect(cell("tasks")!.querySelector<HTMLElement>(".gridBody")!.style.height).toBe("130px");
    pointer("pointerdown",0);
    pointer("pointermove",240);
    pointer("pointerup",240);
    expect(desk.value.canvas?.[2]?.height).toBe(240);
    act(()=>desk.undo());
    expect(desk.value.canvas?.[2]?.height).toBe(130);
    expect(desk.forDevice("mobile").value.canvas).toBeUndefined();
    act(()=>Array.from(cell("stats")!.querySelectorAll("button")).find(b=>b.textContent==="Sakrij")!.click());
    expect(cell("stats")).toBeNull();
    click(".deskGridFrame > .gridRestore");
    expect(cell("stats")).toBeTruthy();
    expect(deskSettings(localStorage.getItem("interactive.desk")).canvas).toEqual(desk.value.canvas);
  }finally{act(()=>root.unmount());localStorage.removeItem("interactive.desk");}
});
