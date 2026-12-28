// @vitest-environment jsdom
import { act,createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect,it } from "vitest";
import { useScreenLooks } from "./ScreenLooks";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;

it("pins a screen pattern per role and theme, restores the general look and keeps addresses private",()=>{
  const host=document.createElement("div");
  const root=createRoot(host);
  const base="ductura.student.background.v1.screen-test";
  let storage=base,route="/fakultet/private-college/student/zadatak/private-id?private-token=123#private-note",role="student";
  let active=0, names=["Opći","Privatni rad","Dnevni"];
  const render=()=>root.render(h(Probe));
  function Probe(){
    return useScreenLooks({storage,route,role,active,names,choose:n=>{active=n;render();}}).control;
  }
  const go=(path:string)=>act(()=>{route=path;render();});
  const select=()=>host.querySelector("select")!;
  function bind(value:string){
    act(()=>{
      select().value=value;
      select().dispatchEvent(new Event("change",{bubbles:true}));
    });
  }
  try{
    act(()=>render());
    bind("1");
    expect(active).toBe(1);
    const raw=localStorage.getItem(base+".screens")!;
    expect(raw).toContain("/student/zadatak/[id]");
    expect(raw).not.toMatch(/private|Privatni/);
    go("/student/moji-zadaci");
    expect(active).toBe(0);
    go("/aplikacija/student/zadatak/other");
    expect(active).toBe(1);
    act(()=>{active=2;render();});
    expect(active).toBe(2);
    go("/profil");
    expect(active).toBe(0);
    bind("2");
    role="teacher";
    go("/profil");
    expect(active).toBe(0);
    role="student";
    go("/profil");
    expect(active).toBe(2);
    storage=base+".light";active=0;
    go("/profil");
    expect(select().value).toBe("");
    storage=base;
    go("/profil");
    expect(active).toBe(2);
    names=["Opći","Dnevni"];active=1;
    go("/profil");
    expect(select().value).toBe("1");
    go("/student/zadatak/a");
    expect(active).toBe(0);
    expect(select().value).toBe("");
    go("/profil");
    bind("");
    expect(active).toBe(0);
    expect(localStorage.getItem(base+".screens")).toBeNull();
    localStorage.setItem(base+".screens",JSON.stringify({base:0,links:{"student:/profil":1}}));
    act(()=>{window.dispatchEvent(new StorageEvent("storage",{key:base+".screens"}));});
    expect(select().value).toBe("1");
    go("/not-a-page/private-id");
    expect(select()).toBeNull();
  } finally{
    act(()=>root.unmount());
    localStorage.removeItem(base+".screens");
    localStorage.removeItem(base+".light.screens");
  }
});

it("prepares another screen without changing the one being viewed",()=>{
  const host=document.createElement("div");
  const root=createRoot(host);
  let active=0;
  function Probe({route}:{route:string}){
    return useScreenLooks({storage:"catalog",route,role:"student",active,names:["A","B"],choose:i=>{active=i;}}).control;
  }
  const go=(route:string)=>act(()=>root.render(h(Probe,{route})));
  try{
    go("/student/moji-zadaci");
    const pick=(selector:string,value:string)=>act(()=>{
      const input=host.querySelector<HTMLSelectElement>(selector)!;
      input.value=value;
      input.dispatchEvent(new Event("change",{bubbles:true}));
    });
    pick("select[aria-label=Zaslon]","student:/profil");
    pick("select:not([aria-label])","1");
    expect(active).toBe(0);
    go("/profil");
    expect(active).toBe(1);
  }finally{act(()=>root.unmount());localStorage.removeItem("catalog.screens");}
});
