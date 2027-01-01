// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, beforeAll } from "vitest";
import { AppearanceProvider, AppearanceButton } from "./Appearance";
import { darkColor, parseBackground, EditorGlass, StudentBackground } from "./StudentBackground";
import { preloadLazyParts } from "../../lazy-part";

beforeAll(preloadLazyParts);

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  const proto = HTMLDialogElement.prototype;
  const { showModal, close } = proto;
  proto.showModal = function () { this.open = true; };
  proto.close = function () { this.open = false; };
  return () => { Object.assign(proto, { showModal, close }); };
});

it("accepts only known presets, bounded integers and hex colours", () => {
  expect(parseBackground("broken").id).toBe("black");
  expect(parseBackground('{"id":"other"}').id).toBe("black");
  expect(parseBackground(JSON.stringify({ id: "coal", color: "red", settings: {
    coal: { depth: -1, texture: 2 }, onyx: { depth: 101, texture: 10 }, black: { depth: 0, texture: 100 },
  } }))).toEqual({ id: "coal", color: "#141310", settings: { black: { depth: 0, texture: 100 } } });
  expect(darkColor("#ffffff")).toBe("#282828");
  expect(darkColor("#101012")).toBe("#101012");
});

it("keeps the student's choices apart, restores per-preset tuning and clears the surface when leaving", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const render = (owner?: string) => act(() => root.render(h(AppearanceProvider, {
    children: h("div", {}, h(AppearanceButton, {}), owner ? h(StudentBackground, { key: owner, owner }) : null),
  })));
  const select = () => host.querySelector<HTMLSelectElement>(".studentBackground select")!;
  const choose = (v: string) => act(() => {
    select().value = v;
    select().dispatchEvent(new Event("change", { bubbles: true }));
  });
  const slider = () => host.querySelector<HTMLInputElement>('.studentBackground input[type="range"]')!;
  const background = () => document.documentElement.style.getPropertyValue("--student-background");
  try {
    render("one");
    act(() => host.querySelector<HTMLButtonElement>(".appearanceButton")!.click());
    expect(select().value).toBe("black");
    expect(slider().value).toBe("0");
    choose("onyx");
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(slider(), "76");
      slider().dispatchEvent(new Event("input", { bubbles: true }));
    });
    choose("coal");
    expect(slider().value).toBe("50");
    choose("onyx");
    expect(slider().value).toBe("76");
    render("two");
    expect(select().value).toBe("black");
    render("one");
    expect(slider().value).toBe("76");
    act(() => host.querySelector<HTMLButtonElement>(".reset")!.click());
    expect(select().value).toBe("onyx");
    act(() => host.querySelector<HTMLButtonElement>(".cancelReset")!.click());
    expect(slider().value).toBe("76");
    act(() => host.querySelector<HTMLButtonElement>(".reset")!.click());
    act(() => host.querySelector<HTMLButtonElement>(".confirmReset")!.click());
    expect(select().value).toBe("black");
    expect(background()).toContain("#000000ff");
    render();
    expect(background()).toBe("");
    expect(select()).toBeNull();
  } finally {
    act(() => root.unmount());
    host.remove();
    localStorage.clear();
  }
});

it("shares quick controls with settings, isolates themes and restores legacy choices", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const html = document.documentElement;
  const theme = html.dataset.theme;
  const switchTo = async (value: string) => act(async () => { html.dataset.theme = value; });
  const click = (query: string) => act(() => host.querySelector<HTMLButtonElement>(query)!.click());
  const face = () => html.style.getPropertyValue("--page-type-body");
  const preset = () => host.querySelector<HTMLSelectElement>(".studentBackground select")!;
  try {
    localStorage.setItem("ductura.student.background.v1.user", '{"id":"onyx"}');
    await switchTo("dark");
    act(() => root.render(h(AppearanceProvider, {
      children: h("div", {}, h(AppearanceButton, {}), h(StudentBackground, { owner: "user" })),
    })));
    click(".lookToggle");
    expect(preset().value).toBe("onyx");
    expect(host.querySelectorAll(".quickSwatches button")).toHaveLength(6);
    click(".quickSwatches button:nth-child(2)");
    expect(preset().value).toBe("graphite");
    expect(host.querySelector(".quickSwatches [aria-pressed=true]")?.getAttribute("aria-label")).toBe("Grafit");
    act(()=>{preset().value="onyx";preset().dispatchEvent(new Event("change",{bubbles:true}));});
    click(".lookTabs button:last-child");
    click(".fontSamples button:nth-child(3)");
    expect(face()).toContain("Manrope");
    const modal = host.querySelector("dialog")!;
    modal.showModal = () => { modal.open = true; };
    modal.close = () => { modal.open = false; };
    click(".lookName");
    expect(host.querySelectorAll(".lookList button")).toHaveLength(1);
    click(".saveLook");
    click(".saveLook");
    click(".fontSamples button:nth-child(2)");
    expect(face()).toContain("Geist");
    click(".lookName");
    expect(host.querySelectorAll(".lookList button")).toHaveLength(2);
    click(".lookList button:first-child");
    expect(modal.open).toBe(true);
    click(".lookList button:last-child");
    expect(face()).toContain("Geist");
    expect(modal.open).toBe(true);
    click(".lookList button:first-child");
    expect(modal.open).toBe(true);
    expect(face()).toContain("Manrope");
    await switchTo("light");
    expect(face()).toBe("");
    click(".lookTabs button:first-child");
    expect(preset().selectedOptions[0]?.textContent).toBe("Bijela");
    act(() => {
      preset().value = "onyx";
      preset().dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(html.style.getPropertyValue("--student-background")).toContain("#ffffff 83%");
    await switchTo("dark");
    click(".appearanceButton");
    expect(host.querySelector<HTMLSelectElement>(".pageType select")!.value).toBe("Manrope");
    click(".appearancePanel .reset");
    expect(face()).toContain("Manrope");
    click(".confirmReset");
    expect(face()).toBe("");
    const pale=JSON.parse(localStorage.getItem("ductura.student.background.v1.user.light")!);
    expect(pale.items[pale.selected].background.id).toBe("onyx");
  } finally {
    act(() => root.unmount());
    if (theme) html.dataset.theme = theme;
    else delete html.dataset.theme;
    host.remove();
    localStorage.clear();
  }
});

it("carries only the selected window material into the editor and resets it per owner", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const html = document.documentElement;
  const key = "ductura.student.background.v1.glass-editor";
  const theme = html.dataset.theme;
  html.dataset.theme = "dark";
  localStorage.setItem(key, JSON.stringify({ selected:1, items:[
    { background:{id:"black"}, solid:true },
    { background:{id:"black"}, transparency:8, blur:35 },
  ] }));
  try {
    act(() => root.render(h(EditorGlass, {owner:"glass-editor"})));
    expect(html.dataset.windowGlass).toBe("glass");
    expect(html.style.getPropertyValue("--window-opacity")).toBe("92%");
    expect(html.style.getPropertyValue("--window-radius")).toBe("35px");
    expect(html.dataset.pageAppearance).toBeUndefined();
    expect(host.childElementCount).toBe(0);
    act(() => root.render(h(EditorGlass, {owner:"another"})));
    expect(html.style.getPropertyValue("--window-radius")).toBe("22px");
  } finally {
    act(() => root.unmount());
    localStorage.removeItem(key);
    if (theme === undefined) delete html.dataset.theme;
    else html.dataset.theme = theme;
  }
  expect(html.dataset.windowGlass).toBeUndefined();
});

it("confirms batch deletion, keeps a surviving active look and restores one default after selecting all",()=>{
  const host=document.body.appendChild(document.createElement("div"));
  const root=createRoot(host);
  const key="ductura.student.background.v1.library";
  const collection=()=>JSON.parse(localStorage.getItem(key)!);
  const click=(selector:string)=>act(()=>host.querySelector<HTMLElement>(selector)!.click());
  const reset=()=>{
    click(".lookName");click(".libraryChoose");
    expect(host.querySelector<HTMLButtonElement>(".libraryActions .libraryDelete")!.disabled).toBe(true);
  };
  const theme=document.documentElement.dataset.theme;
  try{
    document.documentElement.dataset.theme="dark";
    localStorage.setItem(key,JSON.stringify({selected:2,items:["A","B","C","D"].map(name=>({name,background:{id:"onyx"}}))}));
    const light=JSON.stringify({selected:0,items:[{name:"Svijetli",background:{id:"silk"}}]});
    localStorage.setItem(key+".light",light);
    act(()=>root.render(h(AppearanceProvider,{children:h(StudentBackground,{owner:"library"})})));
    click(".lookToggle");
    reset();
    click('[aria-label="Odaberi izgled A"]');
    click('[aria-label="Odaberi izgled D"]');
    click(".libraryActions .libraryDelete");
    expect(collection().items).toHaveLength(4);
    click(".savedInner .nameActions button:last-child");
    expect(host.querySelectorAll(".lookList :checked")).toHaveLength(2);
    click(".libraryActions .libraryDelete");
    click(".saveLook.libraryDelete");
    expect(collection()).toMatchObject({selected:1,items:[{name:"B"},{name:"C"}]});
    reset();
    click(".libraryAll");
    expect(host.querySelectorAll(".lookList :checked")).toHaveLength(2);
    click(".libraryAll");
    expect(host.querySelectorAll(".lookList :checked")).toHaveLength(0);
    click(".libraryAll");
    click(".libraryActions .libraryDelete");
    expect(host.textContent).toContain("zadani izgled A");
    click(".saveLook.libraryDelete");
    expect(collection()).toMatchObject({selected:0,items:[{name:"A",background:{id:"black"}}]});
    expect(localStorage.getItem(key+".light")).toBe(light);
  }finally{
    act(()=>root.unmount());host.remove();localStorage.clear();
    if(theme===undefined)delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=theme;
  }
});

it("previews eight styles and shared codes without overwriting the active look",()=>{
  const host=document.body.appendChild(document.createElement("div"));
  const root=createRoot(host);
  const key="ductura.student.background.v1.gallery-test";
  const click=(selector:string)=>act(()=>host.querySelector<HTMLElement>(selector)!.click());
  const html=document.documentElement;
  const theme=html.dataset.theme;
  try{
    html.dataset.theme="dark";
    act(()=>root.render(h(AppearanceProvider,{children:h(StudentBackground,{owner:"gallery-test"})})));
    click(".lookToggle");click(".lookName");click(".openGallery");
    expect(host.querySelectorAll(".galleryDesign")).toHaveLength(8);
    const original=localStorage.getItem(key);
    click(".galleryHeart");click(".galleryDesign");
    expect(localStorage.getItem(key+".gallery")).toEqual('["Midnight"]');
    expect(html.dataset.pageFace).toBe("Geist");
    expect(localStorage.getItem(key)).toBe(original);
    click(".libraryActions .saveLook");
    const updated=localStorage.getItem(key)!;
    expect(JSON.parse(updated)).toMatchObject({selected:0,items:[{name:"A"},{name:"Midnight",background:{id:"night"}}]});
    click(".galleryReceived");
    const code=host.querySelector(".galleryCode textarea")!;
    act(()=>{
      const sample={format:"Ductura Look",version:1,theme:"dark",look:{background:{id:"silk"},type:{face:"Manrope"},snapshot:{profile:{},desk:{},zoom:300}}};
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value")!.set!.call(code,"DUCTURA1."+btoa(JSON.stringify(sample)));
      code.dispatchEvent(new Event("input",{bubbles:true}));
    });
    click(".libraryActions button");
    expect(html.dataset.pageFace).toBe("Manrope");
    expect(localStorage.getItem(key)).toBe(updated);
    click(".libraryActions .saveLook");
    expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({selected:0,items:[{name:"A"},{name:"Midnight"},{name:"Podijeljeni izgled"}]});
  }finally{
    act(()=>root.unmount());host.remove();localStorage.clear();
    if(theme===undefined)delete html.dataset.theme;else html.dataset.theme=theme;
  }
});

it("hides the editor appearance shortcut while an overlay is active and restores it afterwards", async () => {
  const host = document.createElement("div");
  const dialog = document.createElement("div");
  const root = createRoot(host);
  document.body.append(host);
  try {
    await act(async () => root.render(h(EditorGlass, { owner: "editing", role: "student", route: "/student/radni-prostor/a" })));
    const shortcut = host.querySelector<HTMLElement>(".standaloneAppearance")!;
    expect(shortcut.hidden).toBe(false);
    dialog.setAttribute("role", "dialog");
    await act(async () => { document.body.append(dialog); });
    expect(shortcut.hidden).toBe(true);
    await act(async () => { dialog.hidden = true; });
    expect(shortcut.hidden).toBe(false);
    await act(async () => { dialog.hidden = false; });
    expect(shortcut.hidden).toBe(true);
    await act(async () => { dialog.remove(); });
    expect(shortcut.hidden).toBe(false);
  } finally {
    act(() => root.unmount());
    dialog.remove();
    host.remove();
  }
});

it("opens the quick appearance panel from a task, with one return path and a full settings fallback", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const launch = document.body.appendChild(document.createElement("button"));
  launch.setAttribute("data-quick-launch", "");
  const open = () => launch.dispatchEvent(new CustomEvent("ductura:quick-appearance", { bubbles: true, cancelable: true }));
  try {
    expect(open()).toBe(true);
    act(() => root.render(h(AppearanceProvider, { children: h(StudentBackground, { owner: "quick" }) })));
    act(() => { expect(open()).toBe(false); });
    expect(launch.getAttribute("aria-expanded")).toBe("true");
    const dismiss = host.querySelector<HTMLButtonElement>(".quickDismiss")!;
    expect(document.activeElement).toBe(dismiss);
    act(() => dismiss.click());
    expect(document.activeElement).toBe(launch);
    expect(launch.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector(".lookPopover")).toBeNull();
    act(() => { open(); });
    act(() => { open(); });
    expect(host.querySelector(".lookPopover")).toBeNull();
  } finally {
    act(() => root.unmount());
    host.remove();
    launch.remove();
    localStorage.clear();
  }
});

it("returns from the received code to the gallery, then to the list of looks", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const frame = async () => { await act(async () => { await new Promise<void>(resolve => requestAnimationFrame(() => resolve())); }); };
  try {
    act(() => root.render(h(AppearanceProvider, { children: h(StudentBackground, { owner: "tools" }) })));
    act(() => { window.dispatchEvent(new CustomEvent("ductura:appearance", { detail: "Uvoz i izvoz" })); });
    await frame();
    await frame();
    const dialog = host.querySelector<HTMLDialogElement>(".lookLibrary")!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector<HTMLDetailsElement>(".lookFiles")?.open).toBe(true);
    const cancel = async () => {
      act(() => { dialog.dispatchEvent(new Event("cancel", { cancelable: true })); });
      await frame();
    };
    act(() => dialog.querySelector<HTMLButtonElement>(".openGallery")!.click());
    act(() => dialog.querySelector<HTMLButtonElement>(".galleryReceived")!.click());
    expect(dialog.querySelector("textarea")).not.toBeNull();
    await cancel();
    expect(document.activeElement).toBe(dialog.querySelector(".galleryReceived"));
    await cancel();
    expect(document.activeElement).toBe(dialog.querySelector(".openGallery"));
    expect(dialog.open).toBe(true);
  } finally {
    act(() => root.unmount());
    host.remove();
    localStorage.clear();
  }
});
