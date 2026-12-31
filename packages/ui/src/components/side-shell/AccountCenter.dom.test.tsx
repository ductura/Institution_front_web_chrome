// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import {expect, it, vi} from "vitest";
import {AccountCenter} from "./AccountCenter";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it("offers ten categories, identifies preview-only links and switches between live settings",()=>{
  const host=document.createElement("div");
  document.body.append(host);
  const root=createRoot(host);
  const close=vi.fn();
  const modal=Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype,"showModal");
  const dismiss=Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype,"close");
  Object.defineProperty(HTMLDialogElement.prototype,"showModal",{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}});
  Object.defineProperty(HTMLDialogElement.prototype,"close",{configurable:true,value:vi.fn()});
  try {
    act(()=>root.render(<AccountCenter name="Ana Ivić" role="Student" profile={{href:"/profil",label:"Profil"}} links={[]} preview close={close}/>));
    const categories=host.querySelectorAll<HTMLButtonElement>("nav button[aria-current]");
    expect(categories).toHaveLength(10);
    const choices=host.querySelectorAll<HTMLButtonElement>("nav [aria-pressed]");
    expect(choices).toHaveLength(3);
    act(()=>choices[0]!.click());
    expect(host.querySelector("dialog")?.dataset.layout).toBe("grid");
    act(()=>choices[1]!.click());
    act(()=>{host.querySelector("section a")!.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true}));});
    expect(host.querySelector("[role=status]")?.textContent).toContain("ogledni račun");
    expect(close).not.toHaveBeenCalled();
    act(()=>categories[5]!.click());
    const clock=host.querySelector<HTMLButtonElement>("section button")!;
    act(()=>clock.click());
    expect(clock.getAttribute("aria-pressed")).toBe("true");
    act(()=>categories[1]!.click());
    expect(host.querySelector("section")?.textContent).toContain("Radni prostori");
    act(()=>root.render(<AccountCenter accountRole="student" key="account" name="Ana Ivić" role="Student" profile={{href:"/profil",label:"Profil"}}
      links={[]} preview={false} close={close} panel={id=><div data-panel={id??"ready"}/>}/>));
    const dialog=host.querySelector("dialog")!;
    const content=dialog.querySelector("[data-panel]")!;
    const region=dialog.querySelector<HTMLElement>("[role=region]")!;
    expect(region.hasAttribute("inert")).toBe(true);
    for(const [tab,id] of [[0,"ime"],[0,"prikazi"],[2,"obavijesti"],[3,"privatnost"],[4,"potvrda"],[5,"regija"],[7,"sesije"],[8,"precaci"]] as const){
      act(()=>dialog.querySelectorAll<HTMLButtonElement>("nav button[aria-current]")[tab]!.click());
      const trigger=dialog.querySelectorAll<HTMLButtonElement>("section button")[id==="prikazi"||id==="potvrda"||id==="privatnost"||id==="sesije"?1:id==="regija"?2:0]!;
      act(()=>trigger.click());
      expect(content.getAttribute("data-panel")).toBe("postavke-"+id);
      expect(document.activeElement).toBe(region);
      expect(region.hasAttribute("inert")).toBe(false);
      act(()=>{dialog.dispatchEvent(new Event("cancel",{cancelable:true}));});
      expect(document.activeElement).toBe(trigger);
      expect(region.hasAttribute("inert")).toBe(true);
      expect(host.querySelector("dialog")).toBe(dialog);
      expect(close).not.toHaveBeenCalled();
    }
  }finally{
    act(()=>root.unmount());host.remove();
    for(const [key,d] of [["showModal",modal],["close",dismiss]] as const) {
      if(d)Object.defineProperty(HTMLDialogElement.prototype,key,d);
      else Reflect.deleteProperty(HTMLDialogElement.prototype,key);
    }
  }
});
