// @vitest-environment jsdom
import {expect,it} from "vitest";
import {PAGES,barFor,resolve,shellRole} from "../../../routes";
import {identify} from "./ScreenLooks";
import {identify as icon} from "./icon-targets";
import {targets} from "./LiveMotion";
import {watchScreen} from "./screen-changes";

const accounts=["student","teacher","institution_admin","operator","network_engineer","app_admin"] as const;

it("maps every signed-in route to the registered template for each permitted account",()=>{
  const seen=new Set<string>();
  for(const account of accounts){
    const role=shellRole(account);
    for(const page of PAGES){
      if(page.public)continue;
      const path=page.path.replace(/\[[^\]]+\]/g,"record-123");
      const resolved=resolve(path,role,[account]);
      if(resolved.kind!=="page")continue;
      const space=barFor(path,role,[account])??role??"operator";
      const result=identify(path+"?filter=private#item",space);
      expect(result.key,account+" "+path).toBe(space+":"+resolved.page.path);
      seen.add(resolved.page.path);
    }
  }
  expect(PAGES.filter(p=>!p.public&&!seen.has(p.path)).map(p=>p.path)).toEqual([]);
});

it.each(accounts)("updates dynamic actions without touching navigation or authored text for %s",async account=>{
  const shell=document.createElement("div");
  shell.dataset.shell="";
  shell.dataset.shellRole=shellRole(account)??"operator";
  const action='<button aria-label="Novo"><svg viewBox="0 0 24 24"><path d="M1 1L11 11"/></svg></button>';
  shell.innerHTML='<aside>'+action+'</aside><main data-page="true"><div data-submitted-text>'+action+'</div></main>';
  document.body.append(shell);
  const main=shell.querySelector("main")!;
  let updates=0;
  const observer=watchScreen(()=>{updates++;});
  try {
    main.insertAdjacentHTML("beforeend",action);
    await Promise.resolve();
    expect(updates).toBe(1);
    const buttons=shell.querySelectorAll("button");
    for(const b of buttons)Object.defineProperties(b,{offsetWidth:{value:40},offsetHeight:{value:40}});
    expect(Array.from(shell.querySelectorAll("svg"),el=>!!icon(el))).toEqual([false,false,true]);
    expect(targets("press").map(t=>t.el)).toEqual([buttons[2]]);
    buttons[2]!.remove();
    await Promise.resolve();
    expect(updates).toBe(2);
    expect(targets("press")).toEqual([]);
  } finally {observer.disconnect();shell.remove();}
});
