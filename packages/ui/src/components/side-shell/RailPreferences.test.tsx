// @vitest-environment jsdom
import {act} from "react";
import {createRoot} from "react-dom/client";
import {expect,it} from "vitest";
import {useRailPreferences} from "./RailPreferences";
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it("keeps personalized destinations role-bound and never creates a link not offered by the shell",()=>{
  HTMLDialogElement.prototype.showModal??=function(){this.open=true;};
  HTMLDialogElement.prototype.close??=function(){this.open=false;};
  const shell=document.createElement("div");
  const root=createRoot(shell);
  const items=[{href:"/student/moji-zadaci",label:"Zadaci"},{href:"/student/moj-tjedan",label:"Tjedan"}];
  function Probe({role,restricted}:{role:string;restricted:boolean}){
    const prefs=useRailPreferences("demo",role,restricted?items.slice(0,1):items,items[0]!.href);
    return <><button onClick={()=>prefs.select("")}>Edit</button><output>{prefs.stars.map(i=>i.label).join()}</output>{prefs.modal}</>;
  }
  const render=(role:string,restricted=false)=>act(()=>root.render(<Probe role={role} restricted={restricted}/>));
  const click=(button:HTMLButtonElement)=>act(()=>button.click());
  const stars=()=>shell.querySelector("output")!.textContent;
  try{
    render("student");click(shell.querySelector("button")!);
    click(document.querySelector<HTMLButtonElement>('[aria-label="Favorit · Tjedan"]')!);
    expect(stars()).toBe("Tjedan");
    render("teacher");expect(stars()).toBe("");
    render("student",true);expect(stars()).toBe("");
    render("student");expect(stars()).toBe("Tjedan");
  }finally{act(()=>root.unmount());localStorage.clear();}
});
