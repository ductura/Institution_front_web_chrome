// @vitest-environment jsdom
import { act,createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect,it,vi } from "vitest";
import { direction,useLookSync } from "./LookSync";

const call=vi.hoisted(()=>vi.fn());
vi.mock("@/client/api",()=>({createApi:()=>call}));
vi.mock("@/client/page-person",()=>({pagePerson:()=>"confirmed"}));
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;

it("requires consent, detects divergent copies and handles edits on either side",()=>{
  const base={revision:1,data:"first"},remote={revision:2,data:"new"};
  expect(direction(null,"first",base)).toBe("ask");
  expect(direction(base,"first",base)).toBe("equal");
  expect(direction(base,"first",remote)).toBe("receive");
  expect(direction(base,"mine",base)).toBe("send");
  expect(direction(base,"mine",remote)).toBe("ask");
});

it("checks the session and requests an explicit choice before writing a backup",async()=>{
  const host=document.createElement("div"),root=createRoot(host);
  let identity="different",remote={revision:0,data:""};
  const writes:string[]=[];
  call.mockImplementation(async (op:string,{body})=>{
    if(op==="profile.me.get")return {ok:true,body:{journalScope:identity}};
    if(op==="profile.appearance.put"){
      writes.push(body.data);
      remote={revision:body.revision+1,data:body.data};
    }
    return {ok:true,body:remote};
  });
  const rows={items:[{background:{id:"black"}}],selected:0};
  const capture=()=>({dark:rows,pale:rows,snapshot:{desk:{},profile:{},zoom:100}});
  function Probe(){
    return useLookSync({storage:"private-test-key",account:true,ready:true,capture,apply:vi.fn()}).control;
  }
  async function click(title:string){
    await act(async()=>{Array.from(host.querySelectorAll("button")).find(b=>b.textContent?.includes(title))!.click();});
  }
  try{
    await act(async()=>root.render(h(Probe)));
    expect(call).not.toHaveBeenCalled();
    await click("Provjeri račun");
    expect(call).toHaveBeenCalledTimes(1);
    identity="confirmed";
    await click("Provjeri račun");
    expect(writes).toEqual([]);
    await click("Zadrži izgled");
    expect(writes).toHaveLength(1);
    expect(writes[0]).not.toMatch(/confirmed|private-test-key/);
    await click("Isključi");
    expect(host.textContent).toContain("Provjeri račun");
  }finally{act(()=>root.unmount());localStorage.clear();}
});

it("shows why sync is unavailable while keeping local backups available when signed out",()=>{
  const host=document.createElement("div"),root=createRoot(host);
  const capture=vi.fn();
  function Probe(){
    return useLookSync({storage:"offline",account:false,ready:true,capture,apply:vi.fn()}).control;
  }
  try{
    call.mockClear();
    act(()=>root.render(h(Probe)));
    expect(host.textContent).toContain("Potrebna je prijava");
    expect(host.textContent).toContain("Preuzmi sve izglede");
    expect(host.textContent).not.toContain("Provjeri račun");
    expect(call).not.toHaveBeenCalled();
  }finally{act(()=>root.unmount());}
});

it("round-trips private notes for different screens and roles without sending another account's data",async()=>{
  const {bookKey}=await import("./element-notes");
  const host=document.createElement("div"),root=createRoot(host);
  const rows={items:[{background:{id:"black"}}],selected:0};
  const capture=()=>({dark:rows,pale:rows,snapshot:{desk:{},profile:{},zoom:100}});
  function Probe(){return useLookSync({storage:"device",account:true,ready:true,capture,apply:vi.fn()}).control;}
  const click=async (label:string)=>act(async()=>{
    Array.from(host.querySelectorAll("button")).find(b=>b.textContent?.includes(label))!.click();
  });
  const mine=bookKey("confirmed"),other=bookKey("other");
  const notes={a:[{ids:["h1"],text:"Prvo"}],b:[{ids:["a","b"],text:"Drugo"}]};
  let remote={revision:0,data:""};
  call.mockImplementation(async (op:string,{body})=>{
    if(op==="profile.me.get")return {ok:true,body:{journalScope:"confirmed"}};
    if(op==="profile.appearance.put")remote={revision:body.revision+1,data:body.data};
    return {ok:true,body:remote};
  });
  try{
    localStorage.setItem(mine,JSON.stringify(notes));
    localStorage.setItem(other,JSON.stringify({c:[{ids:["x"],text:"NE PRENOSI"}]}));
    await act(async()=>root.render(h(Probe)));
    await click("Provjeri račun");await click("Zadrži izgled");
    expect(JSON.parse(remote.data).notes).toEqual(notes);
    expect(remote.data).not.toContain("NE PRENOSI");
    await click("Isključi");localStorage.removeItem(mine);
    await click("Provjeri račun");await click("Zamijeni lokalne");
    expect(JSON.parse(localStorage.getItem(mine)!)).toEqual(notes);
    expect(localStorage.getItem(other)).toContain("NE PRENOSI");
    localStorage.setItem(mine,"{}");await click("Uskladi sada");
    expect(JSON.parse(remote.data).notes).toEqual({});
  }finally{act(()=>root.unmount());localStorage.clear();}
});

it("syncs private notes between two independent devices and asks before a divergent edit is replaced",async()=>{
  const {bookKey}=await import("./element-notes");
  const devices=[new Map<string,string>(),new Map<string,string>()];
  const rows={items:[{background:{id:"black"}}],selected:0};
  const capture=()=>({dark:rows,pale:rows,snapshot:{desk:{},profile:{},zoom:100}});
  function Probe(){return useLookSync({storage:"library",account:true,ready:true,capture,apply:vi.fn()}).control;}
  let remote={revision:0,data:""};
  call.mockImplementation(async (op:string,{body})=>{
    if(op==="profile.me.get")return {ok:true,body:{journalScope:"confirmed"}};
    if(op==="profile.appearance.put"){
      if(body.revision!==remote.revision)return {ok:false,status:409};
      remote={revision:remote.revision+1,data:body.data};
    }
    return {ok:true,body:remote};
  });
  const switchTo=async(index:number,run:(device:{
    read:()=>string;write:(value:string)=>void;click:(caption:string)=>Promise<void>;host:HTMLElement;
  })=>Promise<void>)=>{
    const values=devices[index]!;
    vi.stubGlobal("localStorage",{
      getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value),
      removeItem:(key:string)=>values.delete(key),
    });
    const key=bookKey("confirmed");
    const host=document.createElement("div"),root=createRoot(host);
    try{
      await act(async()=>root.render(h(Probe)));
      await run({host,read:()=>JSON.parse(values.get(key)??"{}").tasks?.[0]?.text,
        write:text=>values.set(key,JSON.stringify({tasks:[{ids:["a"],text}]})),
        click:async caption=>{await act(async()=>{Array.from(host.querySelectorAll("button")).find(b=>b.textContent?.includes(caption))!.click();});}});
    }finally{act(()=>root.unmount());vi.unstubAllGlobals();}
  };
  await switchTo(0,async({write,click})=>{
    write("Prva");await click("Provjeri račun");await click("Zadrži izgled");
  });
  await switchTo(1,async({read,write,click})=>{
    expect(read()).toBeUndefined();
    await click("Provjeri račun");await click("Zamijeni lokalne");
    expect(read()).toBe("Prva");
    write("Druga");await click("Uskladi sada");
  });
  await switchTo(0,async({read,write,click})=>{
    if(read()==="Prva")await click("Uskladi sada");
    expect(read()).toBe("Druga");
    write("Treća");await click("Uskladi sada");
  });
  const notebook=Array.from(devices[1]!.keys()).find(k=>k.startsWith("ductura.elementNotes.v1."))!;
  devices[1]!.set(notebook,JSON.stringify({tasks:[{ids:["a"],text:"Lokalna"}]}));
  await switchTo(1,async({read,click,host})=>{
    if(!host.textContent?.includes("Zamijeni lokalne"))await click("Uskladi sada");
    expect(read()).toBe("Lokalna");
    expect(JSON.parse(remote.data).notes.tasks[0].text).toBe("Treća");
    expect(host.textContent).toContain("Odaberi koju kopiju");
    await click("Zamijeni lokalne");
    expect(read()).toBe("Treća");
  });
});
