// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, beforeAll } from "vitest";
import { AppearanceProvider, AppearanceButton } from "./Appearance";
import { StudentBackground } from "./StudentBackground";
import { preloadLazyParts } from "../../lazy-part";

beforeAll(preloadLazyParts);

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function shortcuts() {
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
  const pinBackground=()=>{
    click('.sectionShortcuts div:has([aria-label="Prečac za Pozadina"]) button');
    expect(host.querySelector(".pinnedSections button")!.textContent).toBe("Pozadina");
    const select=host.querySelector<HTMLSelectElement>('[aria-label="Prečac za Pozadina"]')!;
    act(()=>{select.value="3";select.dispatchEvent(new Event("change",{bubbles:true}));});
  };
  const close=()=>{act(()=>root.unmount());host.remove();localStorage.clear();};
  return {host,render,click,key,pinBackground,close};
}

it("restores the scroll position after closing a settings section", () => {
  const {host,render,click,close}=shortcuts();
  try {
    render("one");
    click(".appearanceButton");
    const scroll=host.querySelector<HTMLElement>(".appearancePanel > .inner")!;
    scroll.scrollTop=742;
    click('[data-section="Pametne teme"]');
    expect(scroll.scrollTop).toBe(0);
    scroll.scrollTop=41;
    click('[data-section="Pametne teme"]');
    expect(scroll.scrollTop).toBe(742);
  } finally { close(); }
});

it("pins and opens sections across panel visits without intercepting text entry, dialogs or another owner", () => {
  const {host,render,click,key,pinBackground,close}=shortcuts();
  try {
    render("one");
    click(".appearanceButton");
    pinBackground();
    expect(host.querySelector<HTMLOptionElement>('[aria-label="Prečac za Ikone"] option[value="3"]')!.disabled).toBe(true);
    click(".pinnedSections button");
    expect(host.querySelector(".settingsPart[data-current] .studentBackground")).toBeTruthy();
    key(document,"Escape",false);
    expect(host.querySelector(".appearancePanel")).not.toBeNull();
    expect(host.querySelector(".settingsPart[data-current]")).toBeNull();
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
    key(document,"Escape",false);
    render("two");
    expect(key(document)).toBe(false);
    render("one");
    expect(key(document)).toBe(true);
    expect(host.querySelector(".pinnedSections button")!.textContent).toContain("Pozadina");
  } finally { close(); }
});

it("restores four section shortcuts together after switching owners", () => {
  const {host,render,click,key,pinBackground,close}=shortcuts();
  try {
    render("one");
    click(".appearanceButton");
    pinBackground();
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
    expect(key(document)).toBe(true);
    expect(host.querySelector(".settingsPart[data-current] .studentBackground")).toBeTruthy();
  } finally { close(); }
});

it("keeps category order in the expanded view and reserves session controls for editors",()=>{
  const host=document.createElement("div");
  const root=createRoot(host);
  const click=(q:string)=>act(()=>host.querySelector<HTMLButtonElement>(q)!.click());
  try {
    act(()=>root.render(h(AppearanceProvider,{children:h("div",{},h(AppearanceButton,{}),h(StudentBackground,{owner:"groups"}))})));
    click(".appearanceButton");
    const names=()=>Array.from(host.querySelectorAll<HTMLElement>(".sectionLink,.motionCatalogue,.appearanceCategory"),el=>
      el.dataset.section??(el.matches(".motionCatalogue")?"Animacije":el.textContent));
    const first=names();
    expect(first).not.toContain("Fokus");
    expect(first.slice(0,7)).toEqual(["Vizualni stil","Pozadina","Boje i akcenti","Tipografija","Ikone","Stakleni prozori","Animacije"]);
    expect(first.slice(-3)).toEqual(["Račun i podaci","Moj račun","Sinkronizacija"]);
    click(".settingsLayout button:last-child");
    expect(names()).toEqual(first);
    expect(host.querySelector("details.motionCatalogue")?.hasAttribute("open")).toBe(true);
  } finally {act(()=>root.unmount());localStorage.clear();}
});

it("maps letters to available app actions, reports active keys and skips conflicts, edits and dialogs",()=>{
  const host=document.body.appendChild(document.createElement("div"));
  const root=createRoot(host);
  const surface=document.body.appendChild(document.createElement("div"));
  surface.innerHTML='<div data-shell><button data-rail-art="search">Traži</button><input><dialog></dialog></div>';
  const search=surface.querySelector("button")!;
  let count=0;
  search.onclick=()=>{count++;};
  function press(target:EventTarget,extra:KeyboardEventInit={}){
    const event=new KeyboardEvent("keydown",{key:"P",altKey:true,shiftKey:true,cancelable:true,bubbles:true,...extra});
    act(()=>{target.dispatchEvent(event);});
    return event.defaultPrevented;
  }
  try{
    act(()=>root.render(h(AppearanceProvider,{children:h("div",{},h(AppearanceButton,{}),h(StudentBackground,{owner:"shortcuts"}))})));
    act(()=>host.querySelector<HTMLButtonElement>(".appearanceButton")!.click());
    const select=host.querySelector<HTMLSelectElement>('[aria-label="Prečac za Pretraga"]')!;
    act(()=>{select.value="P";select.dispatchEvent(new Event("change",{bubbles:true}));});
    expect(host.querySelector<HTMLOptionElement>('[aria-label="Prečac za Pozadina"] option[value="P"]')!.disabled).toBe(true);
    const detail:unknown[]=[];
    window.dispatchEvent(new CustomEvent("ductura:list-shortcuts",{detail}));
    expect(detail).toMatchObject([{items:[{label:"Pretraga",keys:"Alt+Shift+P"}]}]);
    expect(press(document,{shiftKey:false})).toBe(false);
    expect(press(document,{repeat:true})).toBe(false);
    expect(press(document,{isComposing:true})).toBe(false);
    expect(press(surface.querySelector("input")!)).toBe(false);
    surface.querySelector("dialog")!.open=true;
    expect(press(document)).toBe(false);
    surface.querySelector("dialog")!.open=false;
    expect(press(document)).toBe(true);
    search.remove();
    expect(press(document)).toBe(false);
    expect(count).toBe(1);
  }finally{act(()=>root.unmount());host.remove();surface.remove();localStorage.clear();}
});

it("waits for saved layout before comparing and keeps help optional across visits",()=>{
  const host=document.createElement("div");
  document.body.append(host);
  const root=createRoot(host);
  const click=(q:string)=>act(()=>host.querySelector<HTMLElement>(q)!.click());
  const compare=()=>host.querySelector<HTMLButtonElement>(".changeTools button:last-child")!;
  try{
    localStorage.setItem("ductura.student.background.v1.compare.desk",JSON.stringify({icons:{search:42}}));
    act(()=>root.render(h(AppearanceProvider,{children:h("div",{},h(AppearanceButton,{}),h(StudentBackground,{owner:"compare"}))})));
    click(".appearanceButton");
    expect(compare().disabled).toBe(true);
    expect(host.querySelector(".explainSetting")).toBeNull();
    click(".hintSwitch input");
    expect(host.querySelector(".explainSetting")).toBeTruthy();
    click(".appearancePanel .close");
    click(".appearanceButton");
    expect(host.querySelector<HTMLInputElement>(".hintSwitch input")!.checked).toBe(true);
    click(".hintSwitch input");
    expect(compare().disabled).toBe(true);
    click(".modes button:nth-child(3)");
    expect(compare().disabled).toBe(false);
    expect(compare().title).toContain("→");
  }finally{act(()=>root.unmount());host.remove();localStorage.clear();}
});

it("goes back once with Escape and keeps category position, focus and expanded mode", () => {
  const { host, render, click, key, close } = shortcuts();
  try {
    render("one");
    click(".appearanceButton");
    const panel = host.querySelector<HTMLElement>(".appearancePanel > .inner")!;
    const category = host.querySelector<HTMLButtonElement>('[data-section="Pametne teme"]')!;
    panel.scrollTop = 482;
    act(() => category.click());
    expect(document.activeElement).toBe(category);
    const dialog = document.createElement("dialog");
    dialog.open = true;
    host.append(dialog);
    expect(key(document, "Escape", false)).toBe(false);
    expect(category.getAttribute("aria-expanded")).toBe("true");
    dialog.remove();
    expect(key(category, "Escape", false)).toBe(true);
    expect(panel.scrollTop).toBe(482);
    expect(document.activeElement).toBe(category);
    const motion = host.querySelector<HTMLDetailsElement>(".motionCatalogue")!;
    motion.open = true;
    key(document, "Escape", false);
    expect(motion.open).toBe(false);
    expect(document.activeElement).toBe(motion.querySelector("summary"));
    click(".settingsLayout button:last-child");
    key(document, "Escape", false);
    expect(host.querySelector(".appearancePanel")).toBeNull();
  } finally { close(); }
});

it("opens the selected tool from account settings and only focuses the reset control", async () => {
  const { host, render, click, close } = shortcuts();
  const visit = async (detail: string) => {
    act(() => { window.dispatchEvent(new CustomEvent("ductura:appearance", { detail })); });
    await act(async () => { await new Promise<void>(resolve => requestAnimationFrame(() => resolve())); });
  };
  try {
    render("one");
    await visit("Vlastiti stil");
    expect(host.querySelector<HTMLElement>(".settingsPart[data-current] .sectionLink")?.dataset.section).toBe("Vlastiti stil");
    await visit("Animacije");
    expect(host.querySelector<HTMLDetailsElement>(".motionCatalogue")?.open).toBe(true);
    await visit("Tema");
    expect(document.activeElement).toBe(host.querySelector(".themes button[aria-pressed=true]"));
    await visit("Stil sučelja");
    expect(document.activeElement).toBe(host.querySelector(".modes button[aria-pressed=true]"));
    await visit("Vrati zadani izgled");
    expect(document.activeElement).toBe(host.querySelector(".reset"));
    expect(host.querySelector(".confirmReset")).toBeNull();
    click(".appearanceViews button[aria-label=Mreža]");
    click(".appearancePanel > header .close");
    await visit("Izgled prema uređaju");
    expect(host.querySelector(".appearancePanel")?.getAttribute("data-view")).toBe("grid");
    expect(host.querySelector<HTMLElement>(".settingsPart[data-current] .sectionLink")?.dataset.section).toBe("Sinkronizacija");
  } finally { close(); }
});
