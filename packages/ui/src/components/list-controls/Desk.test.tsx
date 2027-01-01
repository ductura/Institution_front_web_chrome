// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { DeskToolbar, DeskChoices, DeskCategories, DeskSearch } from "./Desk";

it("keeps a mouse preview temporary and returns focus on Escape", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const preview = vi.fn(), change = vi.fn();
  const button = (label:string) => Array.from(host.querySelectorAll("button")).find(el=>el.textContent === label)!;
  try {
    act(() => root.render(<DeskToolbar classes={{}} active={{Filtri:false, Poredaj:false, Prikaz:false}} clear={()=>preview(null)}>
      {menu => <DeskChoices labels={[menu + " 1"]} selected="" preview={preview} change={change}/>}
    </DeskToolbar>));
    act(()=>button("Filtri").click());
    const option=button("Filtri 1");
    const move=(pointerType:string,movementX:number)=>act(()=>{
      option.dispatchEvent(Object.assign(new Event("pointermove",{bubbles:true}),{pointerType,movementX}));
    });
    move("touch",2); move("mouse",0);
    expect(preview).not.toHaveBeenCalled();
    move("mouse",1);
    expect(preview).toHaveBeenLastCalledWith("Filtri 1");
    expect(change).not.toHaveBeenCalled();
    act(()=>option.click());
    expect(change).toHaveBeenCalledWith("Filtri 1");
    act(()=>{option.dispatchEvent(new KeyboardEvent("keydown",{bubbles:true,key:"Escape"}));});
    expect(document.activeElement).toBe(button("Filtri"));
    expect(button("Filtri").getAttribute("aria-expanded")).toBe("false");
    expect(preview).toHaveBeenLastCalledWith(null);
  } finally { act(()=>root.unmount()); host.remove(); }
});

it("keeps category IDs separate from their counts and focuses search on clear", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root=createRoot(host), select=vi.fn(), change=vi.fn();
  try {
    act(()=>root.render(<>
      <DeskCategories label="Vrste" items={[{id:"pending",label:"Čeka",count:2}]} selected="pending" onSelect={select}/>
      <DeskSearch label="Traži" value="upit" clearLabel="Obriši" icon={null} clearIcon={null} onChange={change}/>
    </>));
    act(()=>host.querySelector("button")!.click());
    expect(select).toHaveBeenCalledWith("pending");
    act(()=>host.querySelector<HTMLButtonElement>("search button")!.click());
    expect(change).toHaveBeenCalledWith("");
    expect(document.activeElement).toBe(host.querySelector("input"));
  } finally { act(()=>root.unmount()); host.remove(); }
});
