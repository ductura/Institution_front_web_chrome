import {useState,useEffect} from "react";
const updated="ductura:guide-hints";
function read(key:string){
  try{return localStorage.getItem(key)==="1";}catch{return false;}
}
export function useGuideHints(owner:string){
  const key=owner+".guideHints";
  const [shown,set]=useState(()=>read(key));
  useEffect(()=>{
    const sync=(e:Event)=>{
      if(e instanceof CustomEvent) {
        if(e.detail?.key===key)set(e.detail.enabled===true);
      }else if((e as StorageEvent).key===key||!(e as StorageEvent).key)set(read(key));
    };
    set(read(key));
    window.addEventListener(updated,sync);
    window.addEventListener("storage",sync);
    return ()=>{window.removeEventListener(updated,sync);window.removeEventListener("storage",sync);};
  },[key]);
  function change(enabled:boolean){
    try{if(enabled)localStorage.setItem(key,"1");else localStorage.removeItem(key);}catch{ /* Keep the open panel usable. */ }
    window.dispatchEvent(new CustomEvent(updated,{detail:{key,enabled}}));
  }
  return {shown,change};
}
