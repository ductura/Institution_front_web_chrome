// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {expect,it} from "vitest";
import {elementCss,useElementStudio} from "./ElementStudio";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it("only accepts bounded presentation values from saved styles",()=>{
  expect(elementCss({size:900,pad:-40,ink:"red;display:none",paper:"#112233",opacity:0,face:2})).toBe(
    "background-color:#11223300 !important;font-size:32px !important;padding:0px !important;font-family:Geist, sans-serif !important");
});
it("keeps the sidebar, protected notices, writing and other themes outside style changes",()=>{
  document.body.innerHTML='<aside><button>Izbornik</button></aside><main><button>Rad</button><div role="alert"><button>Važno</button></div><div contenteditable="true"><button>Tekst</button></div></main><footer></footer>';
  const root=createRoot(document.querySelector("footer")!);
  function Probe({light}:{light:boolean}){
    return useElementStudio({storage:"studio-test",route:"/student/moji-zadaci",role:"student",light}).layers;
  }
  localStorage.setItem("studio-test.elements",JSON.stringify({button:{radius:7}}));
  try{
    act(()=>root.render(h(Probe,{light:false})));
    expect([...document.querySelectorAll("[data-personal-element]")].map(e=>e.textContent)).toEqual(["Rad"]);
    act(()=>root.render(h(Probe,{light:true})));
    expect(document.querySelector("[data-personal-element]")).toBeNull();
  }finally{act(()=>root.unmount());localStorage.removeItem("studio-test.elements");document.body.innerHTML="";}
});
