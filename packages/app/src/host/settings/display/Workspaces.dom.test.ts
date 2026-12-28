// @vitest-environment jsdom
import { act,createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect,it } from "vitest";
import { Workspaces } from "./Workspaces";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;

it("binds by name, follows renames and keeps themes and deleted looks apart",()=>{
  const host=document.createElement("div");
  const root=createRoot(host);
  const storage="ductura.student.background.v1.spaces-test";
  let active=0, names=["A","Pisanje"];
  const created:string[]=[];
  function render(key=storage) {
    root.render(h(Workspaces,{storage:key,names,active,
      choose:n=>{active=n;render(key);},
      create:(name,kind)=>{created.push(kind);names=[...names,name];active=names.length-1;render(key);}
    }));
  }
  const select=()=>host.querySelector("select")!;
  const click=(selector:string)=>act(()=>host.querySelector<HTMLButtonElement>(selector)!.click());
  try {
    act(()=>render());
    click(".spaceTemplate button");
    expect(created).toEqual(["write"]);
    expect(select().value).toBe("Pisanje 2");
    click(".spaceGrid button:nth-child(3)");
    act(()=>{
      select().value="A";
      select().dispatchEvent(new Event("change",{bubbles:true}));
    });
    expect(active).toBe(0);
    click(".spaceGrid button:first-child");
    expect(active).toBe(2);
    names=["A","Pisanje","Rad"];
    act(()=>render());
    expect(select().value).toBe("Rad");
    act(()=>render(storage+".light"));
    expect(select().value).toBe("");
    act(()=>render());
    expect(select().value).toBe("Rad");
    names=names.slice(0,2);active=0;
    act(()=>render());
    expect(select().value).toBe("");
    names=[...names,"Rad"];
    act(()=>render());
    expect(select().value).toBe("");
    click(".spaceGrid button:nth-child(3)");
    expect(select().value).toBe("A");
    names=Array.from("ABCDEFGHIJ");
    act(()=>render());
    expect(host.querySelector(".spaceTemplate button")).toBeNull();
  }finally{
    act(()=>root.unmount());
    localStorage.removeItem(storage+".spaces");
    localStorage.removeItem(storage+".light.spaces");
  }
});

it("previews a presentation without saving and creates the requested workspace on demand",()=>{
  const host=document.createElement("div");
  const root=createRoot(host);
  const calls:string[]=[];
  const storage="ductura.student.background.v1.template-test";
  try{
    act(()=>root.render(h(Workspaces,{storage,names:["A"],active:0,choose:()=>{},preview:id=>calls.push(id??"end"),
      create:(_,id)=>calls.push("save-"+id)})));
    const grid=host.querySelectorAll<HTMLButtonElement>(".spaceGrid button");
    expect(grid.length).toBe(10);
    for(const i of [4,5,4,5]){
      const enter=new MouseEvent("pointerover",{bubbles:true});
      Object.defineProperty(enter,"pointerType",{value:"mouse"});
      act(()=>{grid[i]!.dispatchEvent(enter);});
    }
    expect(calls).toEqual([]);
    act(()=>grid[5]!.click());
    expect(host.querySelector(".spaceSample")?.textContent).toContain("Sora");
    const trial=host.querySelector<HTMLButtonElement>(".spaceSample button")!;
    act(()=>{trial.dispatchEvent(new Event("pointerdown",{bubbles:true}));trial.dispatchEvent(new Event("pointerup",{bubbles:true}));});
    expect(calls.slice(-2)).toEqual(["present","end"]);
    expect(localStorage.getItem(storage+".spaces")).toBeNull();
    act(()=>host.querySelector<HTMLButtonElement>(".spaceTemplate button")!.click());
    expect(calls.at(-1)).toBe("save-present");
  }finally{act(()=>root.unmount());localStorage.removeItem(storage+".spaces");}
});
