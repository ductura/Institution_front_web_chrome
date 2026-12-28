// @vitest-environment jsdom
import { expect, it } from "vitest";
import { deskSettings } from "./DeskSettings";
import { identify, paintIcon } from "./icon-targets";

const drawing = '<svg viewBox="0 0 24 24"><path d="M1 1L11 11"/></svg>';
it.each(["student","teacher","admin","operator"])("keeps the rail and user content unchanged for %s", role=>{
  const shell=document.createElement("div");
  shell.dataset.shell="";
  shell.dataset.shellRole=role;
  shell.innerHTML='<aside><button>'+drawing+'</button></aside><main><button aria-label="Uredi">'+drawing+'</button><div contenteditable="true">'+drawing+'</div></main>';
  const [rail,action,text]=Array.from(shell.querySelectorAll("svg"));
  expect(identify(rail!)).toBeUndefined();
  expect(identify(text!)).toBeUndefined();
  const key=identify(action!)!.key;
  expect(deskSettings(JSON.stringify({icons:{[key]:4670}})).icons[key]).toBe(4670);
  paintIcon(action!,4670);
  expect(action!.style.getPropertyValue("--chosen-glyph")).toContain("ikone-11.webp");
  expect(identify(action!)!.key).toBe(key);
  paintIcon(action!);
  expect(action!.hasAttribute("data-custom-icon")).toBe(false);
  expect(action!.parentElement!.getAttribute("aria-label")).toBe("Uredi");
});
it("distinguishes actions with matching symbols and keeps keys stable on remount",()=>{
  const node=document.createElement("div");
  node.innerHTML='<button>Dalje<i aria-hidden="true">→</i></button><button>Otvori<i aria-hidden="true">→</i></button>';
  const [a,b]=Array.from(node.querySelectorAll("i"));
  const key=identify(a!)!.key;
  expect(identify(b!)!.key).not.toBe(key);
  expect(identify((node.cloneNode(true) as Element).querySelector("i")!)!.key).toBe(key);
});

it("ranks related icon actions ahead of general shortcuts", async()=>{
  const {suggestions}=await import("./icon-suggestions");
  const {glyphs}=await import("./catalogue-icons");
  for(const [key,label,expected] of [["find","","Traži"],["svg-1-2","Izgled","Izgled"],["svg-1-3","Rok","Rok"],["svg-2-2","Obavijesti","Obavijesti"]] as const){
    const choices=suggestions(key,label);
    expect(glyphs[choices[0]!]![0]).toBe(expected);
    expect(new Set(choices).size).toBe(choices.length);
  }
});

it("allows only bounded icon styles and rejects unsafe selector and colour values",async()=>{
  const {readArt}=await import("./IconArt");
  const clean=readArt(JSON.stringify({
    find:{scale:135,edge:"round",weight:2,fill:"line",color:"#c1d0e7",motion:"pulse",name:"private"},
    clear:{scale:9000,weight:-4,color:"red;display:none",fill:"none",motion:"fast"},
    "svg-a-b":{motion:"lift"},
    "done]{}":{scale:100}
  }));
  expect(clean).toEqual({find:{scale:135,edge:"round",weight:2,fill:"line",color:"#c1d0e7",motion:"pulse"},"svg-a-b":{motion:"lift"}});
});

it("provides contours for catalogue images, symbols and editor tools while keeping source SVG styling separate",async()=>{
  const {createElement:h,act}=await import("react");
  const {createRoot}=await import("react-dom/client");
  const {readArt,IconArtLayer}=await import("./IconArt");
  const host=document.createElement("div");
  const root=createRoot(host);
  const styles=readArt(JSON.stringify({
    find:{fill:"line",edge:"square",weight:2.5},
    "symbol-abc":{fill:"solid",color:"#5a55ab",edge:"round"},
    "tool-def":{weight:2.5,motion:"lift"},
  }));
  try{
    act(()=>root.render(h(IconArtLayer,{styles})));
    expect(host.querySelectorAll("filter")).toHaveLength(5);
    expect(host.querySelector("filter#ductura-art-find feComposite[operator=out]")).not.toBeNull();
    expect(host.querySelector("filter#ductura-art-symbol-abc-mono feFlood")?.getAttribute("flood-color")).toBe("#5a55ab");
    expect(host.querySelector("style")?.textContent).toContain("stroke-linecap:square");
    expect(host.querySelector("style")?.textContent).toContain("prefers-reduced-motion:no-preference");
  }finally{act(()=>root.unmount());}
});
