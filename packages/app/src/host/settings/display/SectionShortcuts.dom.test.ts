// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { AppearanceProvider, AppearanceButton } from "./Appearance";
import { StudentBackground } from "./StudentBackground";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("pins and opens sections across panel visits without intercepting text entry, dialogs or another owner", () => {
  const host=document.createElement("div");
  document.body.append(host);
  const root=createRoot(host);
  const render=(owner:string)=>act(()=>root.render(h(AppearanceProvider,{children:h("div",{},h(AppearanceButton,{}),h(StudentBackground,{owner}))})));
  const click=(q:string)=>act(()=>host.querySelector<HTMLButtonElement>(q)!.click());
  function key(target:EventTarget,key="3",altKey=true) {
    const event=new KeyboardEvent("keydown",{key,altKey,bubbles:true,cancelable:true});
    act(()=>{target.dispatchEvent(event);});
    return event.defaultPrevented;
  }
  try {
    render("one");
    click(".appearanceButton");
    click(".sectionShortcuts div:nth-of-type(3) button");
    expect(host.querySelector(".pinnedSections button")!.textContent).toBe("Pozadina");
    const select=host.querySelector<HTMLSelectElement>('[aria-label="Prečac za Pozadina"]')!;
    act(()=>{select.value="3";select.dispatchEvent(new Event("change",{bubbles:true}));});
    expect(host.querySelector<HTMLOptionElement>('[aria-label="Prečac za Ikone"] option[value="3"]')!.disabled).toBe(true);
    click(".pinnedSections button");
    expect(host.querySelector(".settingsPart[data-current] .studentBackground")).toBeTruthy();
    key(document,"Escape",false);
    expect(host.querySelector(".appearancePanel")).toBeNull();
    const input=document.createElement("input");
    host.append(input);
    expect(key(input)).toBe(false);
    const dialog=document.createElement("dialog");
    dialog.open=true;
    host.append(dialog);
    expect(key(document)).toBe(false);
    dialog.remove();
    const closed=document.createElement("div");
    closed.setAttribute("role","dialog");
    closed.setAttribute("inert","");
    host.append(closed);
    expect(key(document,"3",false)).toBe(false);
    expect(key(document)).toBe(true);
    expect(host.querySelector(".settingsPart[data-current] .studentBackground")).toBeTruthy();
    key(document,"Escape",false);
    render("two");
    expect(key(document)).toBe(false);
    render("one");
    expect(key(document)).toBe(true);
    expect(host.querySelector(".pinnedSections button")!.textContent).toContain("Pozadina");
    const names=["Radni prostori","Pametne teme","Povijest izgleda"];
    names.forEach((name,i)=>{
      const option=host.querySelector<HTMLSelectElement>('[aria-label="Prečac za '+name+'"]')!;
      act(()=>{option.value=String(i);option.dispatchEvent(new Event("change",{bubbles:true}));});
    });
    render("two");
    render("one");
    names.forEach((name,i)=>{
      expect(key(document,String(i))).toBe(true);
      expect(host.querySelector(".settingsPart[data-current] .sectionLink")!.textContent).toContain(name);
    });
  } finally { act(()=>root.unmount());host.remove();localStorage.clear(); }
});
