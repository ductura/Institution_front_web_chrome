// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {it,expect,vi} from "vitest";
import {LookGallery} from "./LookGallery";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it("uses the demo adapter only when enabled, asks for consent and strips private fields from uploads",async()=>{
  let posts:{name:string;id:string;code:string;mine:boolean}[]=[];
  const api={list:vi.fn(async()=>({items:posts})),
    post:vi.fn(async(row:{code:string;name:string})=>{posts.push({...row,id:"post-1",mine:true});return {id:"post-1"};}),
    remove:vi.fn(async(id:string)=>{posts=posts.filter(row=>row.id!==id);})};
  const host=document.createElement("div"),root=createRoot(host);
  const preview=vi.fn(),importLook=vi.fn((_raw:string)=>"Dodano");
  const raw={format:"Ductura Look",version:1,theme:"dark",look:{background:{id:"night"},name:"privatno",
    notes:"privatno",draft:"privatno",palette:{id:"silver",tint:10},reading:{contrast:"high"},
    snapshot:{profile:{identity:"privatno"},desk:{icons:{find:5}},zoom:150}}};
  const render=()=>act(()=>root.render(h(LookGallery,{preview,importLook,storage:"demo",full:false,light:false,
    exportLook:()=>JSON.stringify(raw),back:vi.fn()})));
  const click=async(caption:string)=>{await act(async()=>{Array.from(host.querySelectorAll("button")).find(b=>b.textContent?.includes(caption))!.click();});};
  try{
    vi.stubGlobal("ducturaGallery",api);
    render();
    expect(host.querySelector(".galleryCommunity")).toBeNull();
    document.documentElement.dataset.gallery="true";
    render();await click("Galerija zajednice");await click("Objavi aktivni izgled");
    const input=host.querySelector("input")!;
    act(()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,"Srebrni");
      input.dispatchEvent(new Event("input",{bubbles:true}));
    });
    await click("Objavi");expect(api.post).not.toHaveBeenCalled();
    act(()=>host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    await click("Objavi");
    expect(posts).toHaveLength(1);
    const decoded=JSON.parse(atob(posts[0]!.code.slice("DUCTURA1.".length)));
    expect(JSON.stringify(decoded)).not.toContain("privatno");
    expect(decoded.look.snapshot).toEqual({profile:{},desk:{},zoom:100});
    expect(decoded.look.reading).toBeUndefined();
    expect(decoded.look.background.id).toBe("night");
    await click("Srebrni");
    expect(preview).toHaveBeenLastCalledWith(expect.stringContaining("Srebrni"));
    expect(importLook).not.toHaveBeenCalled();
    await click("Preuzmi u Moje izglede");expect(importLook).toHaveBeenCalledOnce();
    expect(JSON.parse(importLook.mock.calls[0]![0]).look.snapshot.zoom).toBe(150);
    await click("Srebrni");await click("Ukloni objavu");expect(api.remove).not.toHaveBeenCalled();
    await click("Potvrdi uklanjanje");expect(api.remove).toHaveBeenCalledWith("post-1");
    expect(host.textContent).not.toContain("Srebrni");
  }finally{act(()=>root.unmount());vi.unstubAllGlobals();delete document.documentElement.dataset.gallery;}
});
