// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect,it,vi } from "vitest";
import { PersonalTools } from "./PersonalTools";
const call=vi.hoisted(()=>vi.fn());
vi.mock("@/client/api",()=>({createApi:()=>call}));
vi.mock("../context",()=>({useHost:()=>({base:"/aplikacija"})}));
vi.mock("../settings/region/use-region",()=>({useRegion:()=>({dateTime:(value:string)=>value})}));
vi.mock("../shell/pins/PinsContext",()=>({usePins:()=>null}));
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it("keeps the active session and requires confirmation and a successful response for another device",async()=>{
  const host=document.createElement("div");
  document.body.append(host);
  const root=createRoot(host);
  const sessions=[true,false].map(current=>({current,sessionId:current?"self":"remote",browser:current?"firefox":"safari",platform:"ios",lastSeenAt:"2026-12-30",issuedAt:"2026-12-29"}));
  call.mockResolvedValueOnce({ok:true,body:{sessions}}).mockResolvedValueOnce({ok:false,code:"conflict"}).mockResolvedValueOnce({ok:true});
  async function press(word:string){
    const button=[...document.querySelectorAll("button")].find(b=>b.textContent===word);
    expect(button,word).toBeDefined();
    await act(async()=>button!.click());
  }
  const proto=HTMLDialogElement.prototype;
  const methods=["showModal","close"] as const;
  const saved=methods.map(key=>Object.getOwnPropertyDescriptor(proto,key));
  for(const key of methods)Object.defineProperty(proto,key,{configurable:true,value:function(this:HTMLDialogElement){this.open=key==="showModal";}});
  try{
    await act(async()=>root.render(<PersonalTools section="sessions"/>));
    await press("Prikaži uređaje");
    const rows=host.querySelectorAll("details");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.querySelector("button")).toBeNull();
    await press("Odjavi uređaj");
    await press("Odustani");
    expect(call).toHaveBeenCalledTimes(1);
    await press("Odjavi uređaj");
    await press("Potvrdi");
    expect(host.querySelectorAll("details")).toHaveLength(2);
    await press("Odjavi uređaj");
    await press("Potvrdi");
    expect(call).toHaveBeenLastCalledWith("profile.session-close.post",expect.objectContaining({params:{sessionId:"remote"}}));
    expect(host.querySelectorAll("details")).toHaveLength(1);
    expect(host.textContent).toContain("ovaj uređaj");
  }finally{act(()=>root.unmount());host.remove();
    methods.forEach((key,i)=>{
      const descriptor=saved[i];
      if(descriptor)Object.defineProperty(proto,key,descriptor);else Reflect.deleteProperty(proto,key);
    });
  }
});
