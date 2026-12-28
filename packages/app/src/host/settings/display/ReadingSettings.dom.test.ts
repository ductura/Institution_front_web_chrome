// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { parseReading, ReadingSettings, useReading, type Reading } from "./ReadingSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("accepts only explicitly enabled reading options", () => {
  expect(parseReading({focus:"false",links:false,contrast:1})).toBeUndefined();
  expect(parseReading({focus:true,links:true,other:true})).toEqual({focus:true,links:true});
});

it("previews and commits independent reading aids without overriding profile contrast", () => {
  const html=document.documentElement;
  const previous=html.dataset.displayContrast;
  html.dataset.displayContrast="more";
  const host=document.createElement("div");
  const root=createRoot(host);
  const preview=vi.fn(), change=vi.fn();
  function View({value}:{value?:Reading}) {
    useReading(value);
    return h(ReadingSettings,{value,preview,change});
  }
  try {
    act(()=>root.render(h(View,{value:{links:true}})));
    expect(html.dataset.reading).toBe("links");
    const focus=host.querySelector<HTMLButtonElement>("[data-reading-option=focus]")!;
    act(()=>{focus.dispatchEvent(Object.assign(new Event("pointerover",{bubbles:true}),{pointerType:"mouse"}));});
    expect(preview).toHaveBeenCalledWith({links:true,focus:true});
    expect(change).not.toHaveBeenCalled();
    act(()=>focus.click());
    expect(change).toHaveBeenCalledWith({links:true,focus:true});
    act(()=>root.render(h(View,{value:change.mock.lastCall![0]})));
    expect(html.dataset.reading).toBe("focus links");
    expect(focus.getAttribute("aria-checked")).toBe("true");
    act(()=>host.querySelector<HTMLButtonElement>(".extraToggle")!.click());
    expect(change.mock.lastCall![0]).toBeUndefined();
    act(()=>root.render(h(View,{})));
    expect(html.dataset.reading).toBeUndefined();
    expect(html.dataset.displayContrast).toBe("more");
  } finally {
    act(()=>root.unmount());
    if (previous===undefined) delete html.dataset.displayContrast;
    else html.dataset.displayContrast=previous;
  }
});

it("detects actionable accessibility suggestions only for visible, eligible controls",async()=>{
  const {inspect}=await import("./ReadingAudit");
  const main=document.body.appendChild(document.createElement("main"));
  main.style.backgroundColor="white";
  main.innerHTML='<a href="#page" style="color:rgb(120,120,120);text-decoration-line:none">Otvori</a><button aria-labelledby="unknown"></button><label for="field">Ime</label><input id="field"><nav><button></button></nav><div contenteditable="true"><button></button></div>';
  const rect=vi.spyOn(HTMLElement.prototype,"getBoundingClientRect").mockImplementation(()=>new DOMRect(8,12,16,16));
  try{
    const report=inspect();
    expect(report.checked).toBe(4);
    expect(report.issues.low).toHaveLength(1);
    expect(report.issues.small).toHaveLength(3);
    expect(report.issues.links).toHaveLength(1);
    expect(report.issues.unnamed).toHaveLength(1);
  }finally{main.remove();rect.mockRestore();}
});
