// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, beforeAll } from "vitest";
import { AppearanceProvider, AppearanceButton } from "./Appearance";
import { parseShape } from "./PageShape";
import { StudentBackground } from "./StudentBackground";
import { preloadLazyParts } from "../../lazy-part";

beforeAll(preloadLazyParts);

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("validates stored dimensions separately, including zero", () => {
  expect(parseShape({height:43,gap:21,radius:29,rim:101,shade:-1})).toBeUndefined();
  expect(parseShape({height:44,gap:0,radius:0,rim:100,shade:0,other:4})).toEqual({height:44,gap:0,radius:0,rim:100,shade:0});
  expect(parseShape({height:"56",gap:0.1,rim:4})).toEqual({rim:4});
});

it("persists spacing and shape per owner and restores inherited appearance", () => {
  const host=document.createElement("div");
  const root=createRoot(host);
  const html=document.documentElement;
  const render=(owner:string)=>act(()=>root.render(h(AppearanceProvider,{children:h("div",{},h(AppearanceButton,{}),h(StudentBackground,{owner}))})));
  const click=(q:string)=>act(()=>host.querySelector<HTMLButtonElement>(q)!.click());
  try {
    render("one");
    click(".appearanceButton");
    click(".shapeSettings .extraRow button:last-child");
    expect(html.style.getPropertyValue("--shape-height")).toBe("68px");
    const slider=host.querySelectorAll<HTMLInputElement>(".shapeSettings input")[2]!;
    act(()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(slider,"22");
      slider.dispatchEvent(new Event("input",{bubbles:true}));
    });
    expect(html.style.getPropertyValue("--shape-radius")).toBe("22px");
    render("two");
    expect(html.dataset.pageShape).toBeUndefined();
    render("one");
    expect(html.style.getPropertyValue("--shape-radius")).toBe("22px");
    expect(html.style.getPropertyValue("--shape-gap")).toBe("10px");
    click(".shapeSettings .extraToggle");
    expect(html.dataset.pageShape).toBeUndefined();
  } finally { act(()=>root.unmount());localStorage.clear(); }
});
