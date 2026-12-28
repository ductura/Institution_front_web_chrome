// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {it,expect,vi} from "vitest";
import {AppearanceGuide,launchGuide,topics} from "./AppearanceGuide";
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
const titles=["Pozadina","Boje i akcenti","Tipografija","Ikone","Stakleni prozori","Animacije","Raspored","Uredi element","Sadržaj kartica","Razmaci i oblik","Uvećanje prikaza","Pristupačnost","Obavijesti","Fokus","Radni prostori","Izgled po zaslonu","Pametne teme","Povijest izgleda","Moj račun","Sinkronizacija"];
it.each([true,false])("walks through visible settings without applying changes, inline %s",all=>{
 const panel=document.createElement("aside");
 panel.className="appearancePanel";
 panel.innerHTML='<div class="inner"><div class="modes"></div><div class="studentBackgroundSlot"><div id="mount"></div><details class="motionCatalogue"></details><details class="sectionShortcuts"></details></div><details class="extraAppearance"></details></div>';
 document.body.append(panel);
 const root=createRoot(panel.querySelector("#mount")!);
 const pick=vi.fn();
 try{
  act(()=>root.render(h(AppearanceGuide,{titles,full:true,all,pick})));
  act(()=>launchGuide());
  const list=topics(titles,true);
  for(const name of list){
   const select=panel.querySelector("select")!;
   expect(select.selectedOptions[0]?.textContent).toBe(name);
   expect(panel.querySelector(".guideCard p")?.textContent).not.toContain("opcije ispod");
   if(name==="Vodilice i veličina")expect(pick).toHaveBeenLastCalledWith(all?"":"Raspored");
   if(name==="Animacije")expect(panel.querySelector("details")!.open).toBe(true);
   act(()=>panel.querySelector<HTMLButtonElement>(".guideCard div:last-child button:last-child")!.click());
  }
  expect(panel.querySelector(".guideHost")).toBeNull();
  expect(panel.querySelector("[data-guided]")).toBeNull();
  expect(topics(["Fokus"],false)).not.toContain("Moji izgledi");
 }finally{act(()=>root.unmount());panel.remove();}
});
it("opens the requested topic and resumes it after closing",()=>{
 const panel=document.createElement("aside");
 panel.className="appearancePanel";
 document.body.append(panel);
 const root=createRoot(panel);
 try{
   act(()=>root.render(h(AppearanceGuide,{titles,full:true,all:false,pick:vi.fn()})));
   act(()=>{panel.dispatchEvent(new CustomEvent("ductura:explain",{detail:"Tipografija"}));});
   expect(panel.querySelector(".guideCard p")?.textContent).toContain("font");
   act(()=>panel.querySelector<HTMLButtonElement>('[aria-label="Zatvori vodič"]')!.click());
   const resume=panel.querySelector<HTMLButtonElement>(".resumeGuide")!;
   expect(resume.textContent).toContain("Tipografija");
   act(()=>resume.click());
   expect(panel.querySelector("select")?.selectedOptions[0]?.textContent).toBe("Tipografija");
 }finally{act(()=>root.unmount());panel.remove();sessionStorage.clear();}
});
