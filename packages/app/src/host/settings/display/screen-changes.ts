// One subscription to structural changes, shared by the open tools and active rules.
// Features schedule their measurements in the next frame, never in the observer.
type Listener={refresh:(records:MutationRecord[])=>void;attributes:Set<string>;text:boolean};
const subscriptions=new Set<Listener>();
const common=["hidden","inert","aria-hidden","role","disabled","aria-disabled","data-page","data-editor-chrome","data-student-tools","contenteditable","data-work-scroll","data-sidebar","data-side-shell-nav","data-submitted-text","data-submitted-editor","data-node-view-wrapper"];
const excluded=".appearancePanel,.quickAppearance,[data-element-editor],.iconSpotlight,.iconPrompt,.iconStudio,aside,nav,[data-sidebar],[data-side-shell-nav],[role=navigation]";
export const authored="[contenteditable]:not([contenteditable=false]),.ProseMirror,[data-node-view-wrapper],[data-submitted-text],[data-submitted-editor],[data-work-scroll]";
let observer:MutationObserver|undefined;
let options="";
const settledEvents=["animationend","animationcancel","transitionend","transitioncancel"];
function settled(event:Event){
  const el=event.target;
  if(!(el instanceof Element)||el.closest(excluded+","+authored))return;
  if(typeof TransitionEvent!=="undefined"&&event instanceof TransitionEvent&&!["opacity","visibility","display","transform","height","width"].includes(event.propertyName))return;
  for(const entry of subscriptions)if(entry.text)entry.refresh([]);
}
function dispatch(records:MutationRecord[]){
  const relevant=records.filter(record=>{
    const el=record.target instanceof Element?record.target:record.target.parentElement;
    if(!el)return false;
    const owner=record.type==="attributes"&&common.includes(record.attributeName??"")?el.parentElement:el;
    return !owner?.closest(excluded+","+authored);
  });
  if(!relevant.length)return;
  for(const entry of subscriptions){
    const changed=relevant.filter(record=>record.type==="childList"||
      (record.type==="characterData"?entry.text:entry.attributes.has(record.attributeName??"")));
    if(changed.length)entry.refresh(changed);
  }
}
function connect(){
  if(!subscriptions.size){
    for(const event of settledEvents)document.removeEventListener(event,settled,true);
    observer?.disconnect();observer=undefined;options="";
    return;
  }
  const attributes=new Set<string>();
  let characterData=false;
  for(const sub of subscriptions){
    for(const name of sub.attributes)attributes.add(name);
    characterData ||= sub.text;
  }
  const attributeFilter=Array.from(attributes).sort();
  const next=String(characterData)+attributeFilter.join(",");
  if(next===options)return;
  if(!observer)for(const event of settledEvents)document.addEventListener(event,settled,true);
  observer??=new MutationObserver(dispatch);
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter,characterData});
  options=next;
}
export function watchScreen(refresh:Listener["refresh"],attributes:string[]=[],text=false){
  const entry={refresh,attributes:new Set([...common,...attributes]),text};
  subscriptions.add(entry);connect();
  return {disconnect(){subscriptions.delete(entry);connect();}};
}
