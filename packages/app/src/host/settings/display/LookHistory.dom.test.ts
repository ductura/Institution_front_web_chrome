// @vitest-environment jsdom
import {act,createElement as h} from "react";
import {createRoot} from "react-dom/client";
import {expect,it} from "vitest";
import {useLookHistory} from "./LookHistory";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it("keeps the previous twelve committed versions per owner and theme without recording hydration",()=>{
  function View({bucket,value,ready}:{bucket:string;value:string;ready:boolean}){
    const history=useLookHistory(bucket,value,ready);
    return h("div",{},history.entries.map(row=>row.raw).join(","));
  }
  const host=document.createElement("div");
  const root=createRoot(host);
  const render=(bucket:string,value:string,ready=true)=>act(()=>root.render(h(View,{bucket,value,ready})));
  try{
    render("dark","pending",false);
    render("dark","0");
    expect(host.textContent).toBe("");
    for(let i=1;i<=14;i++)render("dark",String(i));
    render("dark","14");
    expect(host.textContent).toBe("13,12,11,10,9,8,7,6,5,4,3,2");
    render("light","day");
    expect(host.textContent).toBe("");
    render("light","new");
    expect(host.textContent).toBe("day");
    render("dark","14");
    expect(host.textContent).toBe("13,12,11,10,9,8,7,6,5,4,3,2");
    render("other","A");
    expect(host.textContent).toBe("");
  }finally{
    act(()=>root.unmount());
    for(const key of ["light","dark","other"])localStorage.removeItem(key);
  }
});
