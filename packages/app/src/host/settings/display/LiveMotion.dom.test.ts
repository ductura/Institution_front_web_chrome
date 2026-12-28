// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { previewOnPage, targets } from "./LiveMotion";

it("previews only the chosen page filter without activating it or animating navigation", () => {
  const shell = document.createElement("div");
  shell.setAttribute("data-shell", "");
  shell.innerHTML = '<aside><button aria-pressed="false">Izbornik</button></aside><main data-page="true"><div role="group"><button aria-pressed="true">Za predaju<span>7</span></button><button aria-pressed="false">Predano</button></div></main>';
  document.body.append(shell);
  const buttons = Array.from(shell.querySelectorAll("button"));
  const cancel = vi.fn();
  const click = vi.fn();
  for (const button of buttons) {
    Object.defineProperties(button, { offsetWidth:{value:90},offsetHeight:{value:44} });
    Object.assign(button, { animate: vi.fn(() => ({ cancel })) });
    button.addEventListener("click", click);
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue(new DOMRect(80, 120, 90, 44));
  }
  try {
    const items = targets("tabs");
    expect(items.map(x => x.name)).toEqual(["Za predaju","Predano"]);
    const stop = previewOnPage(items[1]!.el, "tabs", 1);
    expect(buttons[0]!.animate).not.toHaveBeenCalled();
    expect(buttons[1]!.animate).not.toHaveBeenCalled();
    expect(buttons[2]!.animate).toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
    expect(buttons[2]!.getAttribute("aria-pressed")).toBe("false");
    stop();
    expect(cancel).toHaveBeenCalled();
  } finally { shell.remove(); }
});

it("finds labelled checkboxes, switches and the week toggle separately from ordinary tabs", () => {
  const shell = document.createElement("div");
  shell.setAttribute("data-shell", "");
  shell.innerHTML = '<main data-page="true"><button aria-pressed="true">Predano</button><button data-motion-toggle aria-pressed="false">Samo ovaj tjedan</button><span role="switch" aria-checked="false">Zvuk</span><label><input type="checkbox">Poruke</label></main>';
  document.body.append(shell);
  try {
    for (const el of shell.querySelectorAll("button,span,input")) {
      Object.defineProperties(el, { offsetWidth:{value:40},offsetHeight:{value:44} });
    }
    expect(targets("check").map(item => item.name)).toEqual(["Samo ovaj tjedan", "Zvuk", "Poruke"]);
  } finally { shell.remove(); }
});

it("allows a requested preview without enabling automatic motion and removes the veil",async()=>{
  const {play}=await import("./motion-catalogue");
  const button=document.createElement("button");
  document.body.append(button);
  const root=document.documentElement;
  const before=root.dataset.animation;
  root.dataset.animation="off";
  const animate=vi.fn(()=>({cancel:vi.fn()}));
  Object.assign(button,{animate});
  vi.spyOn(button,"getBoundingClientRect").mockReturnValue(new DOMRect(30,90,120,40));
  try{
    play(button,"press",0);
    expect(animate).not.toHaveBeenCalled();
    const stop=previewOnPage(button,"press",0,undefined,true);
    expect(animate).toHaveBeenCalledTimes(2);
    expect(document.querySelector(".motionVeil")).not.toBeNull();
    stop();
    expect(document.querySelector(".motionVeil")).toBeNull();
    expect(root.dataset.animation).toBe("off");
  }finally{
    if(before===undefined)delete root.dataset.animation;else root.dataset.animation=before;
    vi.restoreAllMocks();button.remove();
  }
});
