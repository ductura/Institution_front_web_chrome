// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {it,expect,vi} from "vitest";
import type {PersonalSetting,PersonalSettingsPort} from "@/client/personal-settings";
import {AccountDisplay} from "./AccountDisplay";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;

it("compares without writing, respects locks, transfers only selected fields and checks the response",async()=>{
  const host=document.createElement("div");
  const root=createRoot(host);
  const values:PersonalSetting[]=[
    {key:"display.theme",value:"dark",source:"institution",bound:{locked:true},updatedAt:null},
    {key:"a11y.focus_strong",value:true,source:"personal",bound:null,updatedAt:null},
    {key:"display.text_size",value:"150",source:"personal",bound:null,updatedAt:null},
  ];
  const save=vi.fn<PersonalSettingsPort["save"]>()
    .mockResolvedValueOnce({kind:"refused"})
    .mockResolvedValueOnce({kind:"saved",values,changed:[]})
    .mockResolvedValueOnce({kind:"saved",values:[{...values[1]!,value:false}],changed:["a11y.focus_strong"]});
  const port:PersonalSettingsPort={read:async()=>({kind:"ready",values}),save};
  const applyReading=vi.fn();
  const button=(name:string)=>Array.from(host.querySelectorAll("button")).find(el=>el.textContent?.startsWith(name))!;
  const click=async(name:string)=>{await act(async()=>{button(name).click();});};
  try{
    act(()=>root.render(h(AccountDisplay,{focus:false,links:true,applyReading,port})));
    await click("Usporedi");
    expect(save).not.toHaveBeenCalled();
    expect(button("Tema").disabled).toBe(true);
    expect(button("Veličina")).toBeUndefined();
    await click("Istaknuti fokus");
    await click("Primijeni");
    expect(applyReading).toHaveBeenCalledWith({focus:true},"dark");
    expect(save).not.toHaveBeenCalled();
    await click("Istaknuti fokus");
    for(let i=0;i<2;i++){
      await click("Spremi");
      expect(host.textContent).toContain("nije potvrđeno");
    }
    await click("Spremi");
    expect(save).toHaveBeenLastCalledWith([{key:"a11y.focus_strong",value:false}]);
    expect(host.textContent).toContain("spremljene su na račun");
  }finally{act(()=>root.unmount());}
});
