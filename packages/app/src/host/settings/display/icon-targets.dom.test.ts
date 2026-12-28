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
