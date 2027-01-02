import {rules} from './rules4.js';
import {appearanceState} from './personal.js';
import {chooser} from './choose.js';
import {focusPreview,targets} from './focus.js';
import {isHex,match,extend,renderRules,gestures} from './extended.js';
import {studio,inspectScreen,contrast} from './studio.js';
// Standalone copy used by the chooser. Draft rendering must not persist to B.
let previewing=false;
const trialFrame=window!==top&&new URLSearchParams(location.search).get('trial')==='1';
// Phase 2.1. The accepted version never mounts this module's controls.
export const styles = [
 ['Moji zadaci', [0,0,0,0,0]],
 ['Mirni fokus', [1,1,1,1,1]],
 ['Akademski', [2,2,0,2,2]],
 ['Radni pregled', [3,3,2,3,3]],
 ['Prozračno', [4,4,0,2,2]]
];
const fields=[
 ['Boja',['Ductura · plava','Tirkizna','Ljubičasta','Jantarna','Koraljna']],
 ['Font',['Ductura','Geist','Literata','IBM Plex Sans','Manrope']],
 ['Ikone',['Dvobojne','Jednobojne','U boji naglaska']],
 ['Razmak',['Zadani','4 px','10 px','0 px','2 px','6 px','8 px','12 px','16 px']],
 ['Gustoća',['Zadana','Ugodno · 56 px','Prozračno · 68 px','Zbijeno · 44 px','Kompaktno · 48 px','Srednje · 52 px','Opušteno · 60 px','Široko · 64 px','Vrlo prozračno · 76 px']]
];
fields[0][1].push(...["Srebro","Safir","Žad","Ametist","Ruža","Bakar","Led","Biser","Kamen","Pijesak","Med","Šafran","Marelica","Terakota","Koralj","Višnja","Malina","Orhideja","Šljiva","Iris","Indigo","Traper","Ocean","Laguna","Menta","Kadulja","List","Maslina","Limeta"]);
fields[1][1].push(...["DM Sans","Source Serif 4","Inter","Outfit","Sora","Montserrat","Space Grotesk","Work Sans","Bitter","Lora","Fraunces","Newsreader","OpenDyslexic","JetBrains Mono","Instrument Sans","Nunito","Raleway","Rubik","Sustav","Helvetica"]);
fields[2][1].push('Linijske','Ispunjene','Zaobljene','Geometrijske','Pastelne','Minimalističke');
const keys=['dsColor','dsFont','dsIcon','dsGap','dsDensity'];
const equal=(a,b)=>a.every((v,i)=>v===b[i]);
// Pointer reordering uses the same navigation actions as the accessible arrow controls.
// It is confined to the open settings dialog, never the navigation rail.
function installActions40(d){
 const panel='dialog[open][aria-label="Uredi navigaciju"]';
 const source='[data-nav-source40]';
 const favorite='button[aria-label^="Favorit · "]';
 const css=d.createElement('style');
 css.textContent=panel+' '+source+'>div{touch-action:pan-x;user-select:none}'+panel+' [data-nav-moving40]{position:relative;z-index:1;opacity:.82}'+panel+' [data-nav-over40]{outline:1px dashed currentColor;outline-offset:-2px}';
 d.head.append(css);
 let drag=null,frame=0;
 const name=row=>row.querySelector(favorite)?.getAttribute('aria-label');
 const rows=box=>[...box.querySelectorAll(source)];
 function install(){
  const box=d.querySelector(panel);if(!box)return;
  const done=box.querySelector(':scope>header>button:only-of-type');
  if(done&&!done.hasAttribute('title')){
   done.title='Dovrši uređivanje navigacije i zatvori';done.dataset.finish40='';
  }
  for(const fav of box.querySelectorAll(favorite)){
   const row=fav.parentElement;
   if(row.querySelector('button[aria-label^="Pomakni gore · "]')&&row.querySelector('button[aria-label^="Pomakni dolje · "]'))row.setAttribute('data-nav-source40','');
  }
 }
 const observer=new MutationObserver(install);
 observer.observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
 install();
 function down(e){
  if(e.button!==0||!e.isPrimary||drag||frame||e.target.closest('button,a,input,select'))return;
  const row=e.target.closest(source),box=row?.closest(panel);
  if(!box||!row.firstElementChild||!name(row))return;
  if(row.draggable&&e.pointerType==='mouse')return;
  drag={id:e.pointerId,row,box,y:e.clientY,key:name(row)};
  row.setPointerCapture?.(e.pointerId);
 }
 function move(e){
  if(!drag||drag.id!==e.pointerId||Math.abs(e.clientY-drag.y)<5&&!drag.started)return;
  const {row,box}=drag;
  drag.started=true;row.setAttribute('data-nav-moving40','');
  const target=d.elementFromPoint(e.clientX,e.clientY)?.closest(source);
  if(drag.over===target)return;
  drag.over?.removeAttribute('data-nav-over40');drag.over=null;
  if(target&&target!==row&&target.closest(panel)===box){
   drag.over=target;target.setAttribute('data-nav-over40','');
  }
 }
 function finish(e){
  if(!drag||e?.pointerId!=null&&drag.id!==e.pointerId)return;
  const {row,box,key,over,id}=drag;drag=null;
  over?.removeAttribute('data-nav-over40');row.removeAttribute('data-nav-moving40');
  if(row.hasPointerCapture?.(id))row.releasePointerCapture(id);
  if(e?.type!=='pointerup'||!over||!box.matches(panel))return;
  const list=rows(box),dest=list.indexOf(over),start=list.indexOf(row);
  if(dest<0||start<0||dest===start)return;
  const step=Math.sign(dest-start);
  let expected=start;
  function reorder(){
   frame=0;
   if(!box.isConnected||!box.matches(panel)||expected===dest)return;
   const sourceRow=rows(box)[expected];
   if(!sourceRow||name(sourceRow)!==key)return;
   const arrow=sourceRow.querySelector(step>0?'button[aria-label^="Pomakni dolje · "]':'button[aria-label^="Pomakni gore · "]');
   if(!arrow||arrow.disabled)return;
   arrow.click();expected+=step;
   frame=d.defaultView.requestAnimationFrame(reorder);
  }
  reorder();
 }
 function key(e){if(e.key==='Escape')finish()}
 // The current WEB build already reorders draggable rows. Let it own the
 // operation and only mirror its drag state for the focus and style controls.
 let nativeRow=null,nativeOver=null;
 function clearNative(){
  nativeRow?.removeAttribute('data-nav-moving40');nativeOver?.removeAttribute('data-nav-over40');
  nativeRow=nativeOver=null;
 }
 function nativeStart(e){
  const row=e.target.closest(source);
  if(!row?.draggable||!row.closest(panel))return;
  finish();clearNative();nativeRow=row;row.setAttribute('data-nav-moving40','');
 }
 function nativeMove(e){
  if(!nativeRow)return;
  const row=e.target.closest(source);
  if(row===nativeOver)return;
  nativeOver?.removeAttribute('data-nav-over40');nativeOver=null;
  if(row&&row!==nativeRow&&row.closest(panel)===nativeRow.closest(panel)){
   nativeOver=row;row.setAttribute('data-nav-over40','');
  }
 }
 const events={dragstart:nativeStart,dragover:nativeMove,dragend:clearNative,drop:clearNative,pointerdown:down,pointermove:move,pointerup:finish,pointercancel:finish,lostpointercapture:finish,keydown:key};
 for(const [event,fn] of Object.entries(events))d.addEventListener(event,fn,true);
 return ()=>{
  observer.disconnect();clearNative();finish();if(frame)d.defaultView?.cancelAnimationFrame(frame);
  for(const [event,fn] of Object.entries(events))d.removeEventListener(event,fn,true);
  for(const b of d.querySelectorAll('button[data-finish40]')){b.removeAttribute('title');delete b.dataset.finish40}
  css.remove();for(const el of d.querySelectorAll(source))el.removeAttribute('data-nav-source40');
 };
}

// Enhance the mounted WEB search. The native action, result order and keyboard handlers stay in React.
function installPanels40(d){
 const w=d.defaultView,root=d.getElementById('root');
 if(!root)return ()=>{};
 const style=d.createElement('style');
 style.textContent=`
 [data-design-variant=b] #root [data-live-search-key]{flex:none;font:500 11px/1.5 system-ui;align-self:center;border:1px solid color-mix(in srgb,currentColor 25%,transparent);padding-inline:5px;border-radius:4px;background:color-mix(in srgb,currentColor 7%,transparent)}
 [data-design-variant=b] #root div:has(>[data-live-search-help]){position:relative}
 [data-design-variant=b] #root [data-live-search-help]{position:absolute;z-index:5;inset:auto 0 auto auto;top:calc(100% + 6px);max-inline-size:min(260px,90%);padding:8px 12px;box-sizing:border-box;font:400 13px/1.4 system-ui;background:var(--card,Canvas);color:var(--ink,CanvasText);border:1px solid color-mix(in srgb,currentColor 20%,transparent);border-radius:8px;box-shadow:0 6px 24px #0003}
 [data-design-variant=b] #root [data-live-search-icon]{display:inline-block;width:16px;height:16px;margin-inline-end:6px;vertical-align:middle}
 [data-design-variant=b] #root mark[data-live-search-mark]{color:inherit;background:color-mix(in srgb,var(--accent,#55acff) 24%,transparent);border-radius:3px;font-weight:600}`;
 d.head.append(style);
 const marked=new WeakMap(),seeded=new WeakSet();
 let field,dialog,close,key,help,pinned=false,show=false,raf=0;
 function visible(){
  if(!help)return;
  const hide=!pinned&&!show;
  if(help.hidden!==hide)help.hidden=hide;
 }
 function on(){show=true;visible()}
 function off(){show=false;visible()}
 function unmark(el){
  if(el.querySelector(':scope>mark[data-live-search-mark]'))el.textContent=el.textContent;
  marked.delete(el);
 }
 function dispose(){
  if(!field)return;
  close.removeEventListener('pointerenter',on);close.removeEventListener('focus',on);
  close.removeEventListener('pointerleave',off);close.removeEventListener('blur',off);
  if(close.getAttribute('aria-describedby')===help.id)close.removeAttribute('aria-describedby');
  key.remove();help.remove();
  for(const node of dialog.querySelectorAll('[data-live-search-icon]'))node.remove();
  for(const el of dialog.querySelectorAll('[role=option]>:is(span,small)'))unmark(el);
  field=dialog=close=key=help=null;show=false;
 }
 function highlight(el,query){
  // Only modify a plain string leaf. Do not remove React-owned children, links or actions.
  if(el.children.length&&!el.querySelector(':scope>mark[data-live-search-mark]'))return;
  const text=el.textContent,old=marked.get(el);
  if(old?.query===query&&old.text===text&&el.querySelector('mark[data-live-search-mark]'))return;
  if(!query){unmark(el);return}
  const index=text.toLocaleLowerCase('hr').indexOf(query);
  if(index<0){unmark(el);return}
  const mark=d.createElement('mark');
  mark.dataset.searchMatch='';mark.dataset.liveSearchMark='';mark.textContent=text.slice(index,index+query.length);
  el.replaceChildren(text.slice(0,index),mark,text.slice(index+query.length));marked.set(el,{text,query});
 }
 function sync(){
  raf=0;
  const input=root.querySelector('dialog[open] input[type=search][role=combobox]');
  if(input!==field)dispose();
  if(!input)return;
  if(!field){
   const box=input.closest('dialog'),button=box.querySelector('button[aria-label="Zatvori pretragu"]');
   if(!button)return;
   field=input;dialog=box;close=button;
   key=d.createElement('kbd');key.dataset.liveSearchKey='';key.textContent='Esc';key.setAttribute('aria-hidden','true');
   close.before(key);
   help=d.createElement('div');help.dataset.liveSearchHelp='';help.id='design-search-help';help.setAttribute('role','tooltip');
   help.textContent='Zatvori pretragu i vrati se na prethodni ekran. Možeš pritisnuti i tipku Esc.';
   visible();close.parentElement.append(help);
   if(!close.hasAttribute('aria-describedby'))close.setAttribute('aria-describedby',help.id);
   close.addEventListener('pointerenter',on);close.addEventListener('focus',on);
   close.addEventListener('pointerleave',off);close.addEventListener('blur',off);
  }
  const list=dialog.querySelector('[role=listbox][aria-label="Pretraga"]');
  if(!list)return;
  for(const group of list.querySelectorAll(':scope>[role=group][aria-label]')){
   const heading=group.querySelector(':scope>div[aria-hidden=true]');
   if(!heading||heading.querySelector('svg'))continue;
   const name=({Zadaci:'tasks',Kolegiji:'courses',Stranice:'workspace',Obavijesti:'bell'})[group.getAttribute('aria-label')];
   if(!name)continue;
   const icon=root.querySelector('svg[data-art="'+name+'"]:not([data-live-search-icon])')?.cloneNode(true);
   if(!icon||icon.querySelector('defs,[id],use'))continue;
   icon.removeAttribute('id');icon.removeAttribute('class');icon.removeAttribute('data-rail-art');
   icon.dataset.liveSearchIcon='';icon.setAttribute('aria-hidden','true');heading.prepend(icon);
  }
  const query=input.value.trim().toLocaleLowerCase('hr');
  for(const el of list.querySelectorAll('[role=option]>:is(span,small)'))highlight(el,query);
 }
 function queue(){if(!raf)raf=w.requestAnimationFrame(sync)}
 const observer=new w.MutationObserver(queue);
 observer.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['open']});
 function preview(e){pinned=e.detail===true;visible()}
 function seed(){
  if(!trialFrame||!field||field.value||seeded.has(field))return;
  const result=dialog.querySelector('[role=listbox] [role=option]>span');
  const word=result?.textContent.match(/\p{L}{3,}/u)?.[0];
  if(!word)return;
  seeded.add(field);
  Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(field,word);
  field.dispatchEvent(new w.Event('input',{bubbles:true}));
 }
 d.addEventListener('input',queue,true);d.addEventListener('design-help-preview',preview);d.addEventListener('design-search-preview',seed);
 sync();
 return ()=>{observer.disconnect();w.cancelAnimationFrame(raf);d.removeEventListener('input',queue,true);d.removeEventListener('design-help-preview',preview);d.removeEventListener('design-search-preview',seed);dispose();style.remove()};
}

function installSpecial40(d){
 const root=d.getElementById('root'),svgNS='http://www.w3.org/2000/svg';
 if(!root||d.documentElement.dataset.designVariant!=='b')return ()=>{};
 const add=(parent,tag,style,svg=false)=>{
  const el=svg?d.createElementNS(svgNS,tag):d.createElement(tag);
  el.setAttribute('data-live-special','');el.style.cssText=style;parent.append(el);return el;
 };
 const fields=new Map();
 function refresh(){
  for(const [field,clear] of fields)if(!field.isConnected){clear();fields.delete(field)}
  for(const input of root.querySelectorAll('main form input[name=kod][maxlength]')){
   if(fields.has(input)||input.closest('aside,[contenteditable]')||input.maxLength<=0)continue;
   const form=input.form,card=form.parentElement;
   if(!card.matches('[class*="_card_"]'))continue;
   if(!card.querySelector('svg[data-live-special],img')){
    const icon=add(card,'svg','width:80px;height:auto;justify-self:center;display:block;color:var(--accent,currentColor)',true);
    icon.setAttribute('aria-hidden','true');icon.setAttribute('viewBox','0 0 80 46');
    const page=add(icon,'path','stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round',true);
    page.setAttribute('d','M40 11 Q27 2 6 6 V37 Q27 33 40 42 Q53 33 74 37 V6 Q53 2 40 11 V42 M14 16 Q21 14 31 17 M14 24 Q21 22 31 25 M49 17 Q59 14 66 16 M49 25 Q59 22 66 24');
    card.prepend(icon);
   }
   const note=add(card,'div','display:flex;align-items:baseline;gap:8px;width:min(100%,440px);font-size:12px;margin-top:-5px');
   form.after(note);
   const warning=add(note,'span','color:var(--danger,#f17878);text-align:start');
   warning.setAttribute('role','alert');warning.hidden=true;
   const count=add(note,'output','margin-inline-start:auto;white-space:nowrap;font-variant-numeric:tabular-nums');
   count.setAttribute('data-char-count','');count.setAttribute('aria-label','Znakovi u kodu kolegija');
   const reset=()=>{
    if(input.hasAttribute('data-live-invalid')){input.removeAttribute('aria-invalid');input.removeAttribute('data-live-invalid')}
    warning.hidden=true;warning.textContent='';
   };
   const update=()=>{reset();count.textContent=input.value.length+' / '+input.maxLength};
   const blur=()=>{
    if(input.value.trim()||input.disabled||input.hasAttribute('aria-invalid'))return;
    input.setAttribute('data-live-invalid','');input.setAttribute('aria-invalid','true');
    warning.hidden=false;warning.textContent='Unesite kod kolegija.';
   };
   update();input.addEventListener('input',update);input.addEventListener('blur',blur);
   fields.set(input,()=>{input.removeEventListener('input',update);input.removeEventListener('blur',blur);reset();note.remove()});
  }
  // Draw only boundaries between the existing non-empty segments, never invent a value.
  for(const chart of root.querySelectorAll('main [data-chart="aggregate"]')){
   const svg=chart.querySelector(':scope>svg');
   if(!svg)continue;
   const rects=[...svg.querySelectorAll('rect[data-stage]')].filter(r=>r.width.baseVal.value>0);
   const stages=rects.map(r=>r.getAttribute('data-stage')+'@'+r.getAttribute('x')).join(',');
   if(!stages||svg.getAttribute('data-live-boundaries')===stages)continue;
   svg.setAttribute('data-live-boundaries',stages);
   svg.querySelectorAll('path[data-live-special]').forEach(x=>x.remove());
   chart.querySelector('[data-legend][data-live-special]')?.remove();
   const labels=[];
   for(const [n,rect] of rects.entries()){
    const stage=rect.getAttribute('data-stage');
    const label=[...chart.querySelectorAll('[data-measure]')].find(x=>x.dataset.measure===stage)?.querySelector('[class*="_title_"]')?.textContent;
    if(label)labels.push(label);
    if(!n)continue;
    const x=rect.x.baseVal.value,dx=svg.viewBox.baseVal.width*.005;
    const line=add(svg,'path','',true);
    line.setAttribute('d','M'+(x-dx)+' 0 L'+(x+dx)+' 1');line.setAttribute('fill','none');
    line.setAttribute('stroke','var(--card,Canvas)');line.setAttribute('stroke-width','2');
    line.setAttribute('vector-effect','non-scaling-stroke');
   }
   if(labels.length>1){
    const legend=add(chart,'div','font-size:12px;line-height:1.55;text-align:center;inline-size:100%;margin-block:-12px 12px;color:var(--ink-2,currentColor)');
    legend.setAttribute('data-legend','');legend.textContent=labels.join('  ·  ');svg.after(legend);
   }
  }
  // Reuse the account's live presence, without touching the navigation.
  const heading=root.querySelector('main [data-student-layout]:has([aria-label="Prikaz rokova"]) header h1');
  const status=root.querySelector('[data-center="account"] [class*="_status_"][data-tone],[class*="_face_"] [class*="_status_"][data-tone]');
  if(heading){
   let dot=heading.querySelector('[data-live-activity]');
   const tone=status?.dataset.tone,label=({busy:'Zauzet(a)',online:'Dostupan(a)',away:'Odsutan(a)'})[tone];
   if(!label)dot?.remove();
   else if(!dot||dot.dataset.liveActivity!==tone){
    if(!dot)dot=add(heading,'span','display:inline-block;width:11px;height:11px;margin-inline-start:10px;border-radius:50%;vertical-align:middle');
    dot.dataset.liveActivity=tone;dot.title='Moj status · '+label;
    dot.setAttribute('role','img');dot.setAttribute('aria-label',dot.title);dot.style.backgroundColor=d.defaultView.getComputedStyle(status).backgroundColor;
   }
  }
 }
 const observer=new MutationObserver(records=>{if(records.some(r=>r.type==='attributes'||r.addedNodes.length||r.removedNodes.length))refresh()});
 observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-tone','data-stage','x','width']});
 refresh();
 return ()=>{observer.disconnect();for(const clear of fields.values())clear();fields.clear();root.querySelectorAll('[data-live-special]').forEach(x=>x.remove());root.querySelectorAll('[data-live-boundaries]').forEach(x=>x.removeAttribute('data-live-boundaries'))};
}

export function mountNext(d){
 // Exclude the introductory tour from the disposable preview. Never dismiss a saved tour.
 const tourStyle=trialFrame?d.createElement('style'):null;
 if(tourStyle){
  tourStyle.textContent='body>[class*="_curtain_"]:has(>[role=dialog][aria-modal=true][data-placed] [class*="_dots_"]){display:none!important}';
  d.head.append(tourStyle);
 }
 const releaseSpecial40=installSpecial40(d);
 const releasePanels40=installPanels40(d);
 const releaseActions40=installActions40(d);
 const root=d.documentElement;
 const quick=document.getElementById('styles21');
 const storageKey='ductura.design.2.1.'+root.dataset.previewProfileRole;
 const encoded=document.documentElement.dataset.appearanceDefaults;
 const policy=encoded?JSON.parse(decodeURIComponent(encoded)):null;
 const defaults=policy?['color','font','icons','gap','density'].map((key,i)=>{
  const index=fields[i][1].indexOf(policy[key]);
  return index<0?0:index;
 }):styles[0][1];
 let values=defaults.slice(), custom=null, saved=true;
 const valid=v=>Array.isArray(v)&&v.length===fields.length&&v.every((x,i)=>Number.isInteger(x)&&x>=0&&x<fields[i][1].length);
 try{
  const v=JSON.parse(localStorage.getItem(storageKey));
  if(valid(v?.current))values=v.current;
  if(valid(v?.custom))custom=v.custom;
 }catch{saved=false}
 const el=(tag,txt,cls)=>{
  const node=d.createElement(tag);if(txt)node.textContent=txt;if(cls)node.className=cls;
  return node;
 };
 const panel=el('div',null,'ds21');
 const title=el('div','Prilagodi izgled','ds21title');
 const current=el('span');title.append(current);
 const list=el('div',null,'ds21list');
 const controls=fields.map(([name,items],i)=>{
  const row=el('label',name), select=el('select');
  select.setAttribute('aria-label',name);
  const order=i===4?[0,3,4,5,1,6,7,2,8]:i===3?[0,3,4,1,5,6,2,7,8]:items.map((_,n)=>n);
  order.forEach(n=>{const item=items[n];const opt=el('option',item);opt.value=n;select.append(opt)});
  select.onchange=()=>{values[i]=Number(select.value);custom=values.slice();update(true)};
  row.append(select);list.append(row);return select;
 });
 const note=el('small');note.setAttribute('role','status');
 const reset=el('button','Vrati zadani izgled');reset.type='button';
 reset.onclick=()=>choose(0);
 const samples=el('div',null,'ds21presets');
 const buttons=styles.map(([name],i)=>{
  const b=el('button',name);b.type='button';b.dataset.preset=i;
  b.onclick=()=>choose(i);samples.append(b);return b;
 });
 const own=el('button','Moja kombinacija');own.type='button';own.onclick=()=>choose(-1);samples.append(own);
 const ideas=el('details'),caption=el('summary','Gotove kombinacije');
 ideas.append(caption,samples);
 panel.append(title,list,ideas,reset,note);
 const box=document.getElementById('adjust21');
 const copies=controls.map((s,i)=>{
  const row=s.parentElement.cloneNode(true),copy=row.querySelector('select');
  box.append(row);
  copy.onchange=()=>{s.value=copy.value;s.onchange()};
  return copy;
 });
 const restore=reset.cloneNode(true);restore.onclick=reset.onclick;box.append(restore);
 function choose(index){
  values=(index===-1?custom:index===0?defaults:styles[index][1]).slice();
  update(true);
 }
 function update(write){
  if(write&&!trialFrame&&!previewing){
   try{localStorage.setItem(storageKey,JSON.stringify({current:values,custom}));saved=true}catch{saved=false}
  }
  const active=styles.findIndex(([,v])=>equal(v,values));
  keys.forEach((key,i)=>{
   if(values[i])root.dataset[key]=String(values[i]);else delete root.dataset[key];
   copies[i].value=controls[i].value=String(values[i]);
  });
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===active)));
  own.hidden=!custom;own.setAttribute('aria-pressed',String(active===-1));
  current.textContent=styles[active]?.[0]||'Moja kombinacija';
  note.textContent=saved?'Vrijedi u B za ovu ulogu u ovom pregledniku.':'Pohrana nije dostupna. Odabir vrijedi do osvježavanja.';
 }
 const releaseMotion=mountMotion(d,panel,el),releasePanels=mountPanels(d,panel,el);
 quick.hidden=false;
 update(false);
 const disposeConfig=configure(d,panel,el);
 function attach(){
  const target=d.querySelector('.appearancePanel .inner > .themes');
  if(!target||!target.getClientRects().length){
   if(panel.isConnected)panel.remove();
   return;
  }
  if(panel.previousElementSibling!==target)target.after(panel);
 }
 const observer=new MutationObserver(attach);
 observer.observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-study-target']});
 attach();
 return ()=>{
  releaseActions40();
  releasePanels40();
  tourStyle?.remove();releaseSpecial40();
  disposeConfig();releasePanels();releaseMotion();observer.disconnect();panel.remove();
  for(const key of keys)delete root.dataset[key];
  quick.hidden=true;box.parentElement.hidePopover();box.replaceChildren();
 };
}

// Phase 2.2 • shared motion preferences in the B preview only.
export const motionFields=[
 ['style','Stil animacije',['Ductura Original','Smooth','Minimal','Fluid','Spring','Fade','Slide','Scale','Instant']],
 ['level','Kretanje',['Prati sustav','Smanjeno','Isključeno']],
 ['tint','Isticanje retka',[10,4,6,8,12,14,16,18,20]],
 ['hover','Prelazak mišem',[180,0,80,100,120,150,210,240,300]],
 ['press','Klik i dodir',[120,0,50,70,90,100,140,160,200]],
 ['focus','Fokus tipkovnice',['Prsten 2 px','Prsten 3 px','Prsten 4 px','Dvostruki 2 px','Dvostruki 3 px','Dvostruki 4 px','Kontrast 2 px','Kontrast 3 px','Kontrast 4 px']],
 ['switch','Prekidači',[260,0,100,140,180,220,300,340,400]],
 ['menu','Izbornici',[220,0,100,140,180,200,260,300,360]],
 ['content','Sadržaj',[250,0,100,140,180,220,280,320,400]],
 ['dialog','Dijalozi i paneli',[280,0,120,160,200,240,320,360,420]],
 ['layout','Raspored',[320,0,120,160,200,260,360,400,480]]
];
const curves=['cubic-bezier(.22,.75,.22,1)','ease-in-out','linear','cubic-bezier(.16,1,.3,1)','cubic-bezier(.2,1.45,.42,1)','ease-out','ease-out','ease-out','linear'];
const starts=[{opacity:.55,translate:'0 4px'},{opacity:.4,translate:'0 7px'},{opacity:.8},{opacity:.5,translate:'0 10px',scale:'.99'},{scale:'.95'},{opacity:0},{translate:'14px 0'},{scale:'.94'},{}];
export function mountMotion(d,panel,el){
 const root=d.documentElement,key='ductura.design.2.2.'+root.dataset.previewProfileRole;
 const media=d.defaultView.matchMedia('(prefers-reduced-motion: reduce)');
 const defaults=Object.fromEntries(motionFields.map(([k,,opts])=>[k,opts[0]]));
 defaults.style='Minimal';
 const state={...defaults},forms=[],running=new Map();
 let saved=true;
 try{
  const data=JSON.parse(localStorage.getItem(key));
  for(const [k,,opts] of motionFields)if(opts.includes(data?.[k]))state[k]=data[k];
 }catch{saved=false}
 const quick=document.getElementById('quick22'), box=document.getElementById('box22');
 quick.hidden=false;
 const details=el('details',null,'motion22'), title=el('summary','Interakcije i kretanje');
 details.append(title);panel.querySelector('details').before(details);
 const index=()=>motionFields[0][2].indexOf(state.style);
 const off=()=>state.style==='Instant'||state.level==='Isključeno';
 const reduced=()=>media.matches||state.level==='Smanjeno';
 function duration(k){return off()?0:reduced()?(['hover','press','switch'].includes(k)?Math.min(90,state[k]):0):state[k]}
 function stop(){for(const anim of running.values())anim.cancel();running.clear()}
 function play(node,k){
  running.get(node)?.cancel();
  const ms=duration(k);
  if(trialFrame&&node.isConnected&&node.closest('#root')&&!node.closest('.ds21')){
   d.dispatchEvent(new CustomEvent('design-motion-preview',{detail:{node,key:k,ms}}));
  }
  if(!ms||!node.isConnected)return;
  const first=reduced()?{opacity:.8}:starts[index()];
  const anim=node.animate([first,{opacity:1,translate:'0 0',scale:'1'}],{duration:ms,easing:curves[index()]});
  running.set(node,anim);
  anim.oncancel=anim.onfinish=()=>{if(running.get(node)===anim)running.delete(node)};
 }
 const names=new Set();
 function variable(k,v){names.add('--m22-'+k);root.style.setProperty('--m22-'+k,v)}
 function sync(write=false){
  stop();
  if(write&&!trialFrame&&!previewing)try{localStorage.setItem(key,JSON.stringify(state));saved=true}catch{saved=false}
  const i=motionFields[5][2].indexOf(state.focus);
  variable('ring',(2+i%3)+'px');variable('line',i>=3&&i<6?'double':'solid');
  variable('focus',i>=6?'CanvasText':'var(--accent,#55acff)');
  variable('halo',i>=3?'0 0 0 3px Canvas':'none');
  variable('tint',state.tint+'%');variable('curve',reduced()?'linear':curves[index()]);
  for(const [k,,opts] of motionFields)if(typeof opts[0]==='number'&&k!=='tint')variable(k,duration(k)+'ms');
  root.dataset.motion22=off()?'off':reduced()?'reduced':'full';
  for(const {controls,note,sample} of forms){
   for(const [k,select] of controls)select.value=String(state[k]);
   sample.style.transition='background-color '+duration('switch')+'ms '+curves[index()];
   sample.firstElementChild.style.transition='transform '+(reduced()?0:duration('switch'))+'ms '+curves[index()];
   const status=!saved?'Promjene vrijede do osvježavanja.':off()?'Animacije su isključene.':reduced()?'Smanjeno kretanje ima prednost.':'Samo za ovu ulogu u ovom pregledniku.';
   if(note.textContent!==status)note.textContent=status;
  }
 }
 function form(host){
  const controls=[],note=el('small'), demo=el('div',null,'demo22');
  const button=(name,fn)=>{const b=el('button',name);b.type='button';b.onclick=fn;return b};
  const sample=button('',()=>sample.setAttribute('aria-checked',String(sample.getAttribute('aria-checked')!=='true')));
  sample.setAttribute('role','switch');sample.setAttribute('aria-label','Probni prekidač');sample.setAttribute('aria-checked','true');sample.append(el('i'));
  const replay=button('Isprobaj',()=>{sample.click();play(demo,chosen)});
  let chosen='dialog';
  demo.append(replay,sample,button('Zaustavi',()=>{stop();sample.getAnimations({subtree:true}).forEach(a=>a.cancel())}));
  note.setAttribute('role','status');host.append(demo);
  for(const [k,name,opts] of motionFields){
   const row=el('label',name),select=el('select');select.setAttribute('aria-label',name);
   for(const v of opts){
    const option=el('option',String(v)+(typeof v==='number'?(k==='tint'?' %':' ms'):''));
    option.value=String(v);select.append(option)
   }
   select.onchange=()=>{
    state[k]=opts[select.selectedIndex];sync(true);
    chosen=typeof state[k]==='number'&&k!=='tint'?k:'dialog';
    if(k==='switch')sample.click();else if(k==='focus')replay.focus({preventScroll:true});else play(demo,chosen);
   };
   controls.push([k,select]);row.append(select);
   const reset=button('↺',()=>{state[k]=defaults[k];sync(true)});
   reset.setAttribute('aria-label','Vrati zadano · '+name);reset.title=reset.getAttribute('aria-label');
   const line=el('div',null,'line22');line.append(row,reset);host.append(line);
  }
  host.append(button('Vrati zadano kretanje',()=>{Object.assign(state,defaults);sync(true)}),note);
  forms.push({controls,note,sample});
 }
 form(box);form(details);sync();
 const change=()=>sync();
 media.addEventListener('change',change);
 const selector='dialog[open],[role=dialog],.appearancePanel,[role=menu],[role=listbox],[role=tabpanel],[popover]:popover-open';
 function opening(node){
  if(node.closest('.ds21')||!node.getClientRects().length)return;
  play(node,node.matches('dialog,[role=dialog],.appearancePanel')?'dialog':node.matches('[role=tabpanel]')?'content':'menu');
 }
 const observer=new MutationObserver(records=>{
  for(const r of records){
   if(r.type==='attributes'){
    if(r.target.matches('dialog[open]'))opening(r.target);
    if(r.target.matches('[role=tabpanel]:not([hidden])'))opening(r.target);
    continue;
   }
   for(const node of r.addedNodes)if(node.nodeType===1){
    if(node.matches(selector))opening(node);else node.querySelectorAll(selector).forEach(opening)
   }
  }
 });
 observer.observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','hidden']});
 function toggle(e){
  if(e.newState!=='open')return;
  if(e.target.matches('[popover]'))opening(e.target);
  if(e.target.matches('details'))for(const item of e.target.children)if(!item.matches('summary'))play(item,'menu');
 }
 function select(e){
  const b=e.target.closest('button,[role=tab]');if(!b||b.closest('.ds21'))return;
  const group=b.closest('[aria-label*="Prikaz"],.appearanceViews,.settingsLayout');
  const target=group?.parentElement?.querySelector('[data-index-study],.settingsPart,[role=list],ul')||b.closest('dialog,[data-task-desk]')?.querySelector('[role=tabpanel]:not([hidden]),[data-index-study],ul');
  if(target&&(group||b.matches('[role=tab]')))play(target,group?'layout':'content');
 }
 d.addEventListener('toggle',toggle,true);d.addEventListener('click',select,true);
 return ()=>{
  stop();observer.disconnect();media.removeEventListener('change',change);
  d.removeEventListener('toggle',toggle,true);d.removeEventListener('click',select,true);
  for(const name of names)root.style.removeProperty(name);
  delete root.dataset.motion22;quick.hidden=true;box.parentElement.hidePopover();box.replaceChildren();
 };
}

export const panelFields=[
 ['blur','Zamućenje','px',[19,8,12,16,22,26,30,34,40]],
 ['glass','Neprozirnost','%',[71,60,65,75,80,85,90,95,100]],
 ['shade','Zatamnjenje','%',[20,0,5,10,15,25,30,40,50]],
 ['head','Zaglavlje','px',[62,52,54,56,58,60,64,68,72]],
 ['pad','Bočni odmak','px',[16,4,6,8,10,12,14,18,20]],
 ['round','Kutovi','px',[28,0,8,12,16,20,24,32,36]],
 ['close','Kutovi gumba X','px',[12,0,4,6,8,10,14,18,22]]
];
function mountPanels(d,panel,el){
 const root=d.documentElement,key='ductura.design.2.3.'+root.dataset.previewProfileRole;
 const defaults=panelFields.map(f=>f[3][0]),values=defaults.slice();
 try{const data=JSON.parse(localStorage.getItem(key));panelFields.forEach((f,i)=>{if(f[3].includes(data?.[i]))values[i]=data[i]})}catch{}
 const box=document.getElementById('box23'),quick=document.getElementById('quick23');
 const details=el('details',null,'motion22'),controls=[],notes=[];
 details.append(el('summary','Dijalozi i paneli'));panel.querySelector('.motion22').after(details);
 function apply(save){
  let ok=true;
  if(save&&!trialFrame&&!previewing)try{localStorage.setItem(key,JSON.stringify(values))}catch{ok=false}
  panelFields.forEach(([k,,unit],i)=>{
   root.style.setProperty('--p23-'+k,values[i]+unit);
   for(const selects of controls)selects[i].value=String(values[i]);
  });
  const msg=ok?'Promjene vrijede za ovu ulogu u ovom pregledniku.':'Odabir vrijedi do osvježavanja.';
  for(const n of notes)if(n.textContent!==msg)n.textContent=msg;
 }
 for(const host of [box,details]){
  const selects=[];controls.push(selects);
  panelFields.forEach(([,name,unit,opts],i)=>{
   const line=el('div',null,'line22'),label=el('label',name),select=el('select'),reset=el('button','↺');
   select.setAttribute('aria-label',name);
   for(const v of opts){const o=el('option',v+' '+unit);o.value=v;select.append(o)}
   select.onchange=()=>{values[i]=Number(select.value);apply(true)};
   reset.type='button';reset.setAttribute('aria-label','Vrati zadano · '+name);
   reset.onclick=()=>{values[i]=defaults[i];apply(true)};
   label.append(select);line.append(label,reset);host.append(line);selects.push(select)
  });
  const reset=el('button','Vrati zadane dijaloge'),note=el('small');notes.push(note);reset.type='button';
  reset.onclick=()=>{values.splice(0,values.length,...defaults);apply(true)};
  host.append(reset,note);
 }
 apply(false);quick.hidden=false;
 let opener=null,frame;
 const remember=e=>{
  const b=e.target.closest('button');
  if(b?.matches('[data-look]'))opener=b;
  if(b?.matches('.besideBack,.appearanceCenter,.appearancePanel>header .close')){
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>{
    const target=opener?.isConnected?opener:d.querySelector('dialog[open] [data-look]');
    if(target?.getClientRects().length&&!d.querySelector('.appearancePanel')&&
       (d.activeElement===d.body||d.activeElement===target.closest('dialog')))target.focus({preventScroll:true});
   });
  }
 };
 d.addEventListener('click',remember,true);
 return ()=>{cancelAnimationFrame(frame);d.removeEventListener('click',remember,true);quick.hidden=true;box.parentElement.hidePopover();box.replaceChildren();for(const [k] of panelFields)root.style.removeProperty('--p23-'+k)};
}

// Private Design Live only. Preferences cascade from standard to the current screen.
const groups=['2.1 Izgled','2.2 Kretanje','2.3 Dijalozi','2.4 Kontrole','2.5 Pretraživanje i filtri','2.6 Raspored','2.7 Navigacija','2.8 Povratne informacije'];
const steps=[0,4,6,8,10,12,16,20,24],space=[0,2,4,6,8,10,12,14,16];
// A row, tab, date or disclosure has its own styling even when implemented as a button.
const actions48=':is(button,[role=button],a[class*="_btn_"],a[class*="_button_"],a[class*="_primary_"],a.btn):not([role=switch],[role=tab],[role=checkbox],[role=option],[role=menuitem],[role=gridcell],[aria-expanded],[aria-label^="Zatvori"],[data-day],[data-date],[data-slot],li[data-kind]>button,nav button,.pfSetting,.sectionLink,button:has(time),button:has([datetime]),button[aria-pressed]:not([class*="_btn_"]))';
// A search with its own frame paints the outline on the container.
const searchInput55=':is(input[type=search],input[placeholder*="Pretraži" i])';
const searchFrame55=':is(search,[class*="_search_"],[class*="_find_"],[class*="_field_"]):has(>'+searchInput55+')';
const searchSurface55=searchFrame55+','+searchInput55+':not('+searchFrame55+'>input)';
const extra=[
 [3,'Kutovi gumba',actions48,'border-radius',steps],
 [3,'Kutovi polja','input:not([type=checkbox],[type=radio],[type=range]),textarea,select','border-radius',steps],
 [3,'Visina unosa','input:is([type=text],[type=email],[type=number]),select','min-height',[44,46,48,50,52,54,56,60,64]],
 [3,'Naglasak kontrola','input:is([type=range],[type=checkbox],[type=radio])','accent-color',['var(--accent)','#55acff','#46d4bf','#bea4ff','#f2bb64','#ff998b','#69c48a','#e987cf','#aab8ca']],
 [4,'Kutovi tražilice',searchSurface55,'border-radius',steps],
 [4,'Visina tražilice','input[type=search],input[placeholder*="Pretraži"]','min-height',[44,46,48,50,52,54,56,60,64]],
 [4,'Kutovi filtara i izbornika','[popover]:not(dialog),[role=listbox],[role=menu]','border-radius',steps],
 [4,'Razmak opcija','[role=listbox],[role=menu],[role=radiogroup]','gap',space],
 [5,'Razmak u mreži','[role=grid],[data-view=grid] ul,[data-view="Mreža"] ul:has(>li[data-kind]),[data-layout=grid]','gap',space],
 [5,'Kutovi stavki','li[data-kind]>button,.sectionLink,.pfSetting','border-radius',steps],
 [5,'Razmak u popisu','ul>li+li:not([data-kind]),[role=listitem]+[role=listitem]','margin-top',space],
 [6,'Kutovi kartica','[role=tab],nav button','border-radius',steps],
 [6,'Razmak kartica','[role=tablist],nav','gap',space],
 [6,'Debljina aktivnog ruba','[role=tab][aria-selected=true]','border-bottom-width',[0,1,2,3,4,5,6,7,8]],
 [7,'Kutovi obavijesti','[role=status],[role=alert]','border-radius',steps],
 [7,'Unutarnji razmak','[role=status]:not(:empty),[role=alert]:not(:empty)','padding',space],
 [7,'Visina napretka','progress,[role=progressbar]','min-height',[2,3,4,5,6,8,10,12,16]]
];

// Append only. Existing v1 positional exports retain their indices.
groups.push('2.13 Površine','2.14 Razdjelnici','2.15 Ikone','2.16 Radni prostor','2.17 Tekst','2.18 Mikrointerakcije','2.19 Pristupačnost');
const px=a=>a.map(x=>x+'px'),time=[0,80,100,120,160,180,220,260,320].map(x=>x+'ms');
const weights=[300,350,400,450,500,550,600,650,700].map(String);
const heights=px([44,46,48,50,52,54,56,60,64]);
const shadows=[0,2,4,6,8,10,12,16,20].map(v=>v?'0 '+Math.ceil(v/3)+'px '+v+'px #0004':'none');
const tints=[0,3,5,8,10,12,15,20,25].map(x=>'color-mix(in srgb,var(--accent,#55acff) '+x+'%,transparent)');
const add=(g,title,sel,prop,opts,labels)=>extra.push([g,title,sel,prop,opts,labels||opts]);
const input='input:is([type=text],[type=email],[type=number]),textarea,select',row='.sectionLink,.pfSetting,li[data-kind]>button[id^=mz-]',tab='[role=tab],nav button',search='input[type=search],input[placeholder*="Pretraži"]';
const labels=['Bez','Vrlo blago','Blago','Meko','Umjereno','Srednje','Jače','Duboko','Izraženo'];
const intensity=['0 %','3 %','5 %','8 %','10 %','12 %','15 %','20 %','25 %'];
const widths=px([0,0.5,1,1.5,2,2.5,3,3.5,4]);
for(const [g,n,s] of [[3,'Gumb',actions48],[3,'Polje',input],[4,'Pretraga',search],[4,'Opcija','[role=option],[role=menuitem]'],[5,'Redak',row],[6,'Kartica',tab],[7,'Poruka','[role=alert],[role=status]:not(:empty)']]){
 add(g,n+' · tekst',s,'font-weight',weights);
 add(g,n+' · rub',s===search?searchSurface55:s,'border-width',widths);
 add(g,n+' · sjena',s===search?searchSurface55:s,'box-shadow',shadows,labels);
 add(g,n+' · odmak',s,'padding-inline',px(space));
 if(![input,search].includes(s))add(g,n+' · visina',s,'min-height',heights);
}
for(const [n,s] of [['Traka','[role=toolbar],dialog [role=group][aria-label="Prikaz stranica"]'],['Izbornik','[role=menu],[role=listbox]'],['Detalj','[data-sheet=text]'],['Obavijest','[role=alert]']]){
 add(8,n+' · odsjaj',s,'background-image',tints.map(x=>'linear-gradient(125deg,'+x+',transparent)'),intensity);
 add(8,n+' · dubina',s,'box-shadow',shadows,labels);
 add(8,n+' · staklo',s,'backdrop-filter',[0,4,8,12,16,19,22,26,30].map(x=>'blur('+x+'px)'),px([0,4,8,12,16,19,22,26,30]));
}
for(const [n,s] of [['Redci','li[data-kind]+li[data-kind],.pfSetting+.pfSetting'],['Zaglavlje','dialog[data-window] header:has(>button[aria-label^="Zatvori"]),dialog>header,.appearancePanel>header,[popover][aria-label="Postavke popisa"]>header'],['Odjeljci','.settingsPart+.settingsPart,[role=listbox][aria-label="Pretraga"]>[role=group]+[role=group]'],['Izbornici','[role=menuitem]+[role=menuitem],[role=listbox] [role=option]+[role=option]'],['Tablice','tbody td']]){
 const side=n==='Zaglavlje'?'bottom':'top';
 add(9,n+' · debljina',s,'border-'+side+'-width',widths);
 add(9,n+' · linija',s,'border-'+side+'-style',['none','solid','dotted','dashed','double'],['Bez crte','Puna','Točkasta','Isprekidana','Dvostruka']);
 add(9,n+' · kontrast',s,'border-'+side+'-color',[5,8,10,12,15,18,22,28,36].map(x=>'color-mix(in srgb,currentColor '+x+'%,transparent)'),[5,8,10,12,15,18,22,28,36].map(x=>x+' %'));
}
for(const [n,s] of [['Radnje','button>svg:not([data-art])'],['Kategorije','svg[data-art]:not([data-art=pin],[data-art=unpin])'],['Navigacija','nav svg'],['Naslovi','header button>svg']]){
 add(10,n+' · veličina',s,'scale',['0.85','0.9','0.95','1','1.05','1.1','1.15','1.2','1.25']);
 add(10,n+' · potez',(n==='Kategorije'?s+' [stroke]:not([stroke=none]),':'')+s+'[stroke]:not([stroke=none])','stroke-width',['1','1.25','1.5','1.65','1.75','2','2.25','2.5','3']);
}
for(const [n,s] of [['Sadržaj','main:not([contenteditable])'],['Alatna traka','[role=toolbar],dialog [role=group][aria-label="Prikaz stranica"]'],['Detalj','[data-sheet=text]'],['Grupa','[role=group]']]){
 add(11,n+' · bočni prostor',s,'padding-inline',px(space));
 add(11,n+' · okomiti prostor',s,'padding-block',px(space));
 add(11,n+' · razmak',n==='Detalj'?s+',dialog [role=listbox][aria-label="Pretraga"] [role=option]:has(>span+small)':s,'gap',px(space));
}
for(const [n,s,start] of [['Naslov','h1',22],['Podnaslov','h2',18],['Odjeljak','h3',16],['Opis','small',13],['Datum','time',13],['Oznaka','label',14],['Pomoć','[role=tooltip]',13]]){
 add(12,n+' · veličina',s,'font-size',px(space.map(v=>start+v/2)));
 add(12,n+' · debljina',s,'font-weight',weights);
 add(12,n+' · prored',s,'line-height',['1.2','1.25','1.3','1.35','1.4','1.5','1.6','1.7','1.8']);
 add(12,n+' · slova',s,'letter-spacing',['0em','.005em','.01em','.015em','.02em','.025em','.03em','.04em','.05em']);
}
for(const [n,s] of [['Prikvači','button:is([aria-label^="Prikvači:" i],[aria-label^="Prikvači " i],[aria-label="Prikvači" i],[aria-label^="Otkvači:" i],[title="Prikvači" i],[title="Otkvači" i])'],['Kopiraj','button:is([aria-label^="Kopiraj" i],[title^="Kopiraj" i],.lookLibrary .copyCode)'],['Spremi','button[aria-label*=sprem i]'],['Favoriti','button[aria-label^="Favorit " i][aria-pressed]'],['Brisanje','button[aria-label*=obri i]'],['Dovrši','button:is([aria-label^="Dovrši" i],dialog[aria-label="Uredi navigaciju"]>header>button:only-of-type)'],['Detalji','summary'],['Promijeni prikaz','[role=tab]']]){
 add(13,n+' · trajanje',s,'transition-duration',time);
 add(13,n+' · pritisak',s+':active','background-color',tints,intensity);
}
add(14,'Dodirna površina','button,[role=button],select','min-height',heights);
add(14,'Širina dodira','button,[role=button]','min-width',heights);
add(14,'Razmak riječi','p,li,label','word-spacing',px([0,1,2,3,4,5,6,7,8]));
add(14,'Čitljivost poveznica','a[href]','text-decoration-line',['underline','none'],['Podcrtano','Bez crte']);
add(14,'Odmak fokusa',':focus-visible','outline-offset',px([0,1,2,3,4,5,6,7,8]));
add(14,'Debljina podcrtavanja','a[href]','text-decoration-thickness',widths);

extend(add,groups,{px,space,steps,tints,intensity,labels,shadows,weights,heights,widths,time});
const copy=x=>JSON.parse(JSON.stringify(x));
const $=id=>document.getElementById(id);
const memory=new Map();
export function configure(d,panel,el){
 const role=$('role').value,screen=$('route').value,device=$('device').value;
 const root=d.documentElement,storeKey='ductura.configurator.v2',ui=$('configBody'),pop=$('configurator'),trigger=$('configOpen');
 const sources=['adjust21','box22','box23'].flatMap(id=>Array.from($(id).querySelectorAll('select')));
 const defs=sources.map((s,i)=>[i<5?0:i<16?1:2,s.getAttribute('aria-label'),Array.from(s.options,o=>[o.value,o.textContent])]);
 for(const [g,name,,,opts,labels] of extra)defs.push([g,name,[['','Naslijedi'],...opts.map((v,i)=>[String(i),labels?labels[i]:typeof v==='number'?v+' px':['Boja naglaska','Plava','Tirkizna','Ljubičasta','Jantarna','Koraljna','Zelena','Ružičasta','Siva'][i]])]]);
 const base=defs.map(([,name,opts],i)=>i===5?'Minimal':opts[0][0]);
 const deviceKey='device:'+role+':'+device,routeKey='screen:'+role+':'+screen,roleKey='role:'+role;
 const width=d.documentElement.clientWidth;
 const viewport=device==='0'?(width<600?3:width<1000?2:1):device;
 const cascade=['global',roleKey,'device:'+device,...(device==='0'?['device:'+role+':'+viewport]:[]),deviceKey,routeKey];
 const looks=appearanceState(d,role,screen);
 const custom=(v,i)=>extra[i-sources.length]?.[3]==='@hex'&&isHex(v);
 const valid=(v,i)=>custom(v,i)||defs[i]?.[2].some(([key])=>key===v);
 for(const row of [rules[0],rules[viewport]])for(const [i,v] of Object.entries(row))if(valid(v,+i))base[i]=v;
 const accept=a=>Array.isArray(a)&&a.length===defs.length&&a.every(valid);
 const upgrade=a=>{
  if(!Array.isArray(a)||a.length<40||a.length>base.length||!a.every(valid))throw Error();
  return [...a,...base.slice(a.length)];
 };
 function parse(x,legacy=false){
  if(!x||!x.rules||!Array.isArray(x.saved))throw Error();
  const rules={};
  for(const [key,row] of Object.entries(x.rules)){
   if(!/^(global|(?:device|role|screen):.{1,512})$/.test(key)||!row||typeof row!=='object')throw Error();
   rules[key]={};
   for(const [i,v] of Object.entries(row)){
    if(!/^\d+$/.test(i)||!valid(v,+i)){if(legacy)continue;throw Error();}
    if(v!==''||+i<sources.length)rules[key][+i]=v;
   }
  }
  const locks=x.locks??{};
  if(typeof locks!=='object'||Array.isArray(locks)||Object.entries(locks).some(([i,v])=>!/^\d+$/.test(i)||!valid(v,+i)))throw Error();
  return {rules,locks,saved:x.saved.map(({name,values})=>{
    if(typeof name!=='string'||!name.trim()||name.length>60)throw Error();
    return {name,values:upgrade(legacy?values.map((v,i)=>valid(v,i)?v:base[i]):values)}
  })};
 }
 let model={rules:{},saved:[]},unavailable=false;
 try{const raw=localStorage.getItem(storeKey);const x=JSON.parse(raw||localStorage.getItem("ductura.configurator.v1"));if(x)model=parse(x,!raw)}catch{unavailable=true}
 let scope=roleKey,prev=[],next=[],busy=false;
 const read=()=>sources.map(s=>s.value);
 if(!model.rules[roleKey]){
  const original=read();model.rules[roleKey]={};
  if(!model.rules.global)original.forEach((v,i)=>{if(v!==(i===5?'Minimal':defs[i][2][0][0]))model.rules[roleKey][i]=v});
 }
 const effective=(limit=cascade.length)=>{
  const result=base.slice();
  for(const key of cascade.slice(0,limit))for(const [i,v] of Object.entries(model.rules[key]||{}))if(valid(v,i)&&(v!==''||+i<sources.length))result[i]=v;
  const theme=root.dataset.theme==='light'?'light':'dark';
  for(const key of cascade.slice(0,limit))Object.assign(result,model.rules[key+':theme:'+theme]||{});
  return Object.assign(result,model.locks||{})
 };
 const sheet=d.createElement('style');d.head.append(sheet);
 const make=(host,tag,text='',cls='')=>{const x=host.ownerDocument.createElement(tag);x.textContent=text;if(cls)x.className=cls;host.append(x);return x};
 const btn=(h,t,fn)=>{const b=make(h,'button',t);b.type='button';b.onclick=fn;return b};
 const note=make(ui,'div','','configNote');note.setAttribute('role','status');
 const info=t=>note.textContent=unavailable?'Pohrana nije dostupna. Izvezi JSON.':t;
 const action=make(ui,'div','','configActions');
 const undo=btn(action,'Poništi',()=>move(prev,next)),redo=btn(action,'Ponovi',()=>move(next,prev));
 const target=make(ui,'select');target.setAttribute('aria-label','Opseg promjene');
 for(const [k,v] of [['global','Svi ekrani i uloge'],[roleKey,'2.9 · Uloga · '+$('role').selectedOptions[0].text],[deviceKey,'2.10 · Uređaj · '+$('device').selectedOptions[0].text],[routeKey,'2.12 · Ekran · '+$('route').selectedOptions[0].text]])make(target,'option',v).value=k;
 target.value=scope;
 target.onchange=()=>{scope=target.value;refresh()};
 btn(action,'Ukloni iznimke',()=>change(()=>model.rules[scope]={},'Vraćene naslijeđene vrijednosti.'));
 const mirrors=[],resets=[];
 const filter=make(ui,'input');filter.type='search';filter.placeholder='Pronađi postavku';filter.setAttribute('aria-label',filter.placeholder);
 const mode=make(ui,'select');mode.setAttribute('aria-label','Razina postavki');
 for(const t of ['Osnovno','Napredno','Design Studio'])mode.add(new Option(t,t));
 mode.selectedIndex=2;
 function filterRows(){
  const q=filter.value.trim().toLocaleLowerCase('hr');
  for(const block of ui.querySelectorAll('details')){
   const rows=[...block.querySelectorAll('.line22')];
   if(!rows.length){block.hidden=(mode.selectedIndex<2&&block!==group&&block!==presets)||!!q;continue}
   for(const row of rows)row.hidden=(mode.selectedIndex===0&&Number(row.dataset.index)>=23)||!!q&&!(block.firstChild.textContent+' '+row.querySelector('select').ariaLabel).toLocaleLowerCase('hr').includes(q);
   block.hidden=rows.every(r=>r.hidden);if(q)block.open=!block.hidden;
  }
 }
 mode.onchange=filterRows;filter.oninput=filterRows;
 const embedded=el('details',null,'motion22');embedded.append(el('summary','Napredne postavke'));panel.querySelectorAll('.motion22')[1].after(embedded);
 function field(h,i){
  const [,name,opts]=defs[i],row=make(h,'div','','line22'),label=make(row,'label',name),s=make(label,'select');
  row.dataset.index=i;s.setAttribute('aria-label',name);
  for(const [v,t] of opts)make(s,'option',t).value=v;
  s.onchange=()=>{
   const v=s.value;
   if(h.ownerDocument===d)return set(i,v,roleKey);
   if(comparison.open(i,v,scope))s.value=effective()[i];
   else set(i,v,scope);
  };
  const reset=btn(row,'↺',()=>set(i,null,h.ownerDocument===d?roleKey:scope));
  reset.setAttribute('aria-label','Naslijedi · '+name);reset.title=reset.getAttribute('aria-label');
  mirrors.push([s,i]);resets.push([reset,i]);
 }
 for(const [g,name] of groups.entries()){
  const block=make(ui,'details');make(block,'summary',name);block.open=g===3;
  const sub=g>2?make(embedded,'details'):null;if(sub)make(sub,'summary',name.split(' ').slice(1).join(' '));
  defs.forEach(([n],i)=>{if(n===g){field(block,i);if(sub)field(sub,i)}});
 }
 function set(i,v,key){
  change(()=>{
   const row=model.rules[key]??={};
   if(v===null||(v===''&&i>=sources.length))delete row[i];else row[i]=v;
  },v!==null&&cascade.slice(cascade.indexOf(key)+1).some(k=>model.rules[k]?.[i]!=null)?'Uža iznimka ima prednost.':'Primijenjeno u B.');
 }
 let specials={};
 const releaseGestures=gestures(d,()=>specials);
 let overlay={};
 function refresh(){
  busy=true;
  looks.theme();
  const vals=effective();
  for(const [i,v] of Object.entries(looks.active().values||{}))if(valid(v,+i))vals[i]=v;
  Object.assign(vals,model.locks||{});
  if(trialFrame){
   sheet.dataset.trialSheet='';
   sheet.previewBase=vals.slice();
  }
  Object.assign(vals,overlay);
  if(trialFrame)sheet.previewValues=vals.slice();
  looks.theme();
  const diff=vals.map((v,i)=>v!==(model.rules.global?.[i]??base[i])?defs[i][1]+' · '+(defs[i][2].find(x=>x[0]===v)?.[1]??v):null).filter(Boolean);
  review.textContent=diff.length?diff.join('  /  '):'Nema razlika prema standardu.';
  sources.forEach((s,i)=>{if(s.value!==vals[i]){s.value=vals[i];s.onchange()}});
  const reduced=vals[5]==='Instant'||vals[6]!=='Prati sustav'||d.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const output=renderRules(d,extra,vals.slice(sources.length),reduced);
  specials=output.special;
  if(sheet.textContent!==output.css)sheet.textContent=output.css;
  for(const [s,i] of mirrors){if(custom(vals[i],i)&&![...s.options].some(o=>o.value===vals[i]))make(s,"option",vals[i]).value=vals[i];if(s.value!==vals[i])s.value=vals[i];const locked=i in (model.locks||{});if(s.disabled!==locked)s.disabled=locked}
  for(const [b,i] of resets)b.disabled=i in (model.locks||{})||model.rules[b.ownerDocument===d?roleKey:scope]?.[i]==null;
  tools30.refresh();
  undo.disabled=!prev.length;redo.disabled=!next.length;
  saved.replaceChildren(new Option('Odaberi kombinaciju',''));
  model.saved.forEach(({name},i)=>saved.add(new Option(name,String(i))));
  busy=false;
 }
 function persist(t){if(!trialFrame)try{localStorage.setItem(storeKey,JSON.stringify(model))}catch{unavailable=true}refresh();info(t)}
 function change(fn,t){prev.push(copy(model));if(prev.length>60)prev.shift();next=[];fn();persist(t)}
 function move(from,to){if(!from.length)return;to.push(copy(model));model=from.pop();persist('Promjena primijenjena.')}
 function external(e){
  if(!busy&&e.type==='click'&&e.target.closest('.appearancePanel')&&!e.target.closest('.ds21')){
   const b=e.target.closest('button');
   if(b){
    const palette=b.closest('[aria-label="Paleta boja"]');
    const density=b.closest('[aria-label="Gustoća sučelja"]');
    const font=b.textContent.startsWith('Aa Žž');
    const map=density?{'Zbijeno':3,'Ugodno':1,'Prozračno':2}[b.textContent.trim()]:null;
    const i=palette?0:font?1:-1;
    const v=i<0?-1:palette?(b.title==='Ductura'?0:fields[0][1].indexOf(b.title)):fields[1][1].indexOf(b.textContent.replace('Aa Žž','').trim());
    if(v>=0||map)queueMicrotask(()=>{
     if(!sheet.isConnected)return;
     change(()=>{
      const layer=model.rules[roleKey]??={};
      if(map){layer[3]=String(map);layer[4]=String(map)}
      else layer[i]=String(v);
     },'Odabir iz Izgleda za ovu ulogu.');
    });
   }
  }
  if(busy||!e.target.closest('#adjust21,#box22,#box23,.ds21'))return;
  const raw=read(),now=effective(),diff=raw.map((v,i)=>v!==now[i]?i:-1).filter(i=>i>=0);
  if(diff.length)change(()=>{for(const i of diff)(model.rules[roleKey]??={})[i]=raw[i]},'Ažurirana uloga.');
 }
 const group=make(ui,'details');make(group,'summary','2.9 · Moje kombinacije');
 const name=make(group,'input');name.placeholder='Naziv kombinacije';name.maxLength=60;name.setAttribute('aria-label',name.placeholder);
 btn(group,'Spremi kombinaciju',()=>{const title=name.value.trim();if(!title)return info('Upiši naziv kombinacije.');change(()=>model.saved.push({name:title,values:effective()}),'Spremljeno u pregledniku.');name.value=''});
 const saved=make(group,'select');saved.setAttribute('aria-label','Spremljene kombinacije');
 function use(a){if(!accept(a))return info('Provjeri kombinaciju.');change(()=>model.rules[scope]={...a},'Učitano za odabrani opseg.')}
 btn(group,'Učitaj',()=>{if(saved.value!=='')use(model.saved[+saved.value].values)});
 function edit(mode){
  if(saved.value==='')return info('Odaberi kombinaciju.');
  const i=+saved.value,x=model.saved[i],title=name.value.trim();
  if(mode==='rename'&&!title)return info('Upiši novi naziv.');
  change(()=>{
   if(mode==='remove')model.saved.splice(i,1);
   if(mode==='copy')model.saved.push({name:(title||x.name.slice(0,49)+' · kopija'),values:x.values.slice()});
   if(mode==='rename')x.name=title;
  },'Promjena spremljena. Možeš je poništiti.');name.value='';
 }
 btn(group,'Preimenuj',()=>edit('rename'));btn(group,'Dupliciraj',()=>edit('copy'));btn(group,'Izbriši',()=>edit('remove'));
 const presets=make(ui,'details');make(presets,'summary','Gotovi stilovi');
 const presetNames=['Ductura Original','Minimal','Compact','Glass','Focus','Academic','Professional','Accessible','Touch'];
 const presetValues=[{}, {2:'1',5:'Minimal',17:'95',21:'8'}, {3:'3',4:'3',19:'52',20:'8'}, {16:'30',17:'65',18:'25',21:'32'}, {0:'1',1:'1',2:'1',6:'Smanjeno',17:'95'}, {1:'2',3:'2',4:'2',19:'64'}, {1:'3',2:'2',3:'1',4:'1',21:'12'}, {1:String(fields[1][1].indexOf('OpenDyslexic')),4:'2',6:'Smanjeno',10:'Kontrast 3 px',17:'100'}, {3:'2',4:'7',19:'72',20:'18'}];
 function preset(host){
  const grid=make(host,'div','','ds21presets');
  presetNames.forEach((n,i)=>btn(grid,n,()=>{
   const a=Object.assign(base.slice(),presetValues[i]);
   if(i===8)a[defs.findIndex(x=>x[1]==='Dodirna površina')]='3';
   if(!accept(a))return info('Provjeri stil.');
   const key=host===presets?scope:roleKey;
   change(()=>model.rules[key]={...a},'Primijenjeno · '+n);
  }));
 }
 preset(presets);const nativeStyles=el('details');nativeStyles.append(el('summary','Stilovi sučelja'));embedded.after(nativeStyles);preset(nativeStyles);
 const download=(file,obj)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
 btn(group,'Izvezi JSON',()=>download('Ductura-izgled.json',{version:2,model,values:effective(),labels:defs.map(([,name,opts],i)=>[name,opts.find(([v])=>v===effective()[i])?.[1]??effective()[i]])}));
 const file=make(group,'input');file.type='file';file.accept='.json';file.hidden=true;
 btn(group,'Uvezi cijeli profil',()=>file.click());file.onchange=async()=>{try{const f=file.files[0];if(!f||f.size>3000000)throw Error();const v=JSON.parse(await f.text());if(v.version===1)use(upgrade(v.values));else if(v.version===2){const nextModel=parse(v.model);change(()=>model=nextModel,'Uvezen cijeli profil. Poništi vraća prethodni.')}else throw Error()}catch{info('Neispravan JSON.')}finally{file.value=''}};
 const links=make(ui,'details');make(links,'summary','Postojeći alati Izgleda');
 make(links,'p','Izvorne postavke uređaja uređuju se u Izgledu. JSON sadrži samo postavke konfiguratora B.');
 const nativeGrid=make(links,'div','','ds21presets');
 let jump;
 for(const n of ['Pozadina','Boje i akcenti','Tipografija','Ikone','Stakleni prozori','Vlastiti stil','Raspored','Sadržaj kartica','Razmaci i oblik','Widgeti i prozori','Uvećanje prikaza','Pristupačnost','Obavijesti','Radni prostori','Izgled po zaslonu','Pametne teme','Pametne radnje','Povijest izgleda','Zaključavanje izgleda']){
  btn(nativeGrid,n,()=>{
   clearInterval(jump);
   let count=0,opened=false;
   if(!d.querySelector('.appearancePanel'))$('settings').click();
   jump=setInterval(()=>{
    if(++count>40){clearInterval(jump);info('Ovaj alat nije dostupan u trenutačnom prikazu.');return}
    const look=d.querySelector('dialog[open] [data-look]');
    if(!opened&&!d.querySelector('.appearancePanel')&&look){opened=true;look.click();return}
    const item=[...d.querySelectorAll('.appearancePanel .sectionLink')].find(x=>x.textContent.trim().startsWith(n));
    if(item?.getClientRects().length){clearInterval(jump);pop.hidePopover();item.scrollIntoView({block:'center'});item.focus({preventScroll:true});item.click()}
   },100);
  });
 }
 const audit=make(ui,'details');make(audit,'summary','2.11 · Provjera ekrana');
 const result=make(audit,'p'),records=memory;result.textContent='Pregledano '+new Set([...records.values()].map(x=>x.screen)).size+' / '+$('route').options.length+' ruta. Provjera mijenja ekrane i vraća početnu rutu. Pokreni u jednom WEB prikazu bez nespremljenih unosa.';
 function measure(){
  const visible=[...d.querySelectorAll('button,a[href],input,select,textarea,[role=switch]')].filter(e=>e.getClientRects().length);
  if(!root.clientWidth||d.querySelector('[aria-busy=true]')||!d.getElementById('root')?.innerText.trim()||/^Učitavanje[.…]*$/.test(d.getElementById('root').innerText.trim())){result.textContent='Sadržaj nije spreman za provjeru.';return}
  const report={screen,role,device,width:root.clientWidth,overflow:root.scrollWidth-root.clientWidth,controls:visible.length,small:visible.filter(e=>e.offsetWidth<44||e.offsetHeight<44).length,unnamed:visible.filter(e=>!(e.innerText?.trim()||e.ariaLabel||e.title||e.labels?.length||e.getAttribute('aria-labelledby')||e.querySelector('img[alt]'))).length};
  Object.assign(report,inspectScreen(d,extra,model.rules.global,sources.length));
  report.core=targets.flatMap((s,i)=>[...d.querySelectorAll(match(s.replace(/:(hover|active|focus-visible)\b/g,'')||'button,input,a'))].some(e=>e.getClientRects().length&&!e.closest('[data-examples]'))?[i]:[]);
  report.exceptions=effective().flatMap((v,i)=>v!==(model.rules.global?.[i]??base[i])?[defs[i][1]]:[]);
  records.set(routeKey+':'+device,report);tools30.report(report);result.textContent='Širina '+report.width+' px · preljev '+report.overflow+' px · '+report.controls+' kontrola · '+report.small+' ispod 44 px · '+report.unnamed+' za provjeru naziva. Pregledano '+new Set([...records.values()].map(x=>x.screen)).size+' / '+$('route').options.length+' ruta u ovoj kartici.';
 }
 btn(audit,'Provjeri ovaj ekran',measure);
 btn(audit,'Provjeri sve rute na tri uređaja',()=>window.dispatchEvent(new CustomEvent('config-audit',{detail:'all'})));
 btn(audit,'Provjeri sve rute',()=>window.dispatchEvent(new Event('config-audit')));
 document.addEventListener('config-measure',measure);
 btn(audit,'Izvezi provjere',()=>{
  const results=[...records.values()],paths=[...$('route').options].map(o=>o.value);
  const uncheckedByDevice=Object.fromEntries(['1','2','3'].map(id=>{
   const seen=new Set(results.filter(r=>r.device===id).map(r=>r.screen));
   return [id,paths.filter(p=>!seen.has(p))];
  }));
  download('Ductura-provjere.json',{results,uncheckedByDevice,unchecked:paths.filter(p=>!results.some(r=>r.screen===p))});
 });
 const standard=make(ui,'details');make(standard,'summary','Globalni standard');
 make(standard,'p','Vrijedi za sve uloge u prijedlogu B u ovom pregledniku. Osobni odabiri i iznimke imaju prednost.');
 const review=make(standard,'p');
 btn(standard,'Postavi kao globalni standard',()=>change(()=>{const a=effective();model.rules.global={...a}},'Standard je spremljen lokalno u B.'));
 for(const h of [document,d])for(const event of ['change','click'])h.addEventListener(event,external);
 // A hit identifies a component present in a measured state. Skip narrower overrides.
 function impact(i,key){
  const paths=new Set(),seen=new Set(),global=key==='global';
  const selector=(extra[i-sources.length]?.[2]||targets[i]).replace(/:(hover|active|focus-visible)\b/g,'')||'button,input,a';
  function include(r,hit){
   if(!global&&r.role!==role||key===routeKey&&r.screen!==screen||key===deviceKey&&device!==r.device)return;
   seen.add(r.screen);
   const layers=['global','role:'+r.role,'device:'+r.device,'device:'+r.role+':'+r.device,'screen:'+r.role+':'+r.screen];
   const shadow=layers.slice(layers.indexOf(key)+1).some(k=>model.rules[k]?.[i]!=null&&model.rules[k][i]!=='');
   if(hit&&!shadow&&!(i in (model.locks||{})))paths.add(r.screen);
  }
  for(const r of records.values()){
   if(r.screen===screen&&r.role===role&&r.device===device)continue;
   include(r,i<sources.length?r.core?.includes(i):r.hits.includes(i-sources.length));
  }
  include({screen,role,device},[...d.querySelectorAll(match(selector))].some(e=>e.getClientRects().length&&!e.closest('[data-examples]')));
  const total=key===routeKey?1:[...$('route').options].filter(o=>global||!o.hidden).length;
  return 'Mogući utjecaj · '+paths.size+' od '+seen.size+' pregledanih ekrana · nepregledano '+Math.max(0,total-seen.size)+' · samo vidljiva stanja';
 }
 const comparison=focusPreview({contrast,impact,d,make,btn,pop,action,defs,extra,offset:sources.length,sheet,keys,panelFields,curves,starts,scope:target,read:effective,set,
  preview(i,v,key){
   const values=effective();
   if(!cascade.slice(cascade.indexOf(key)+1).some(k=>model.rules[k]?.[i]!=null))values[i]=v===''&&i>=sources.length?effective(cascade.indexOf(key))[i]:v;
   return values;
  }
 });
 const tools30=studio({impact,comparison,ui,make,btn,d,pop,extra,defs,offset:sources.length,records,read:effective,change,set,scope:()=>target,model:()=>model,parse,replace:x=>model=x,info,route:{role,screen,device,key:routeKey},measure});
 let requestedTone;
 function receiveTrial(event){
  const next=event.detail;
  if(!next||typeof next!=='object')return;
  overlay={};
  if(next.theme){requestedTone=next.theme;looks.theme(requestedTone)}
  for(const [id,value] of Object.entries(next)){
   if(/^\d+$/.test(id)&&valid(value,+id))overlay[id]=value;
  }
  refresh();
 }
 if(trialFrame)document.addEventListener('appearance-trial',receiveTrial);
 const options={preview:detail=>{previewing=true;try{receiveTrial({detail})}finally{previewing=false}},d,defs,groups,extra,base,model:()=>model,download,curves,starts,keys,impact,targets,match,panelFields};
 const disposeChooser=trialFrame?()=>{}:chooser(options);
 const personal={
  role,screen,looks,valid,
  replace(rows){
   change(()=>{
    for(const [key,row] of Object.entries(rows)){
     if(key!==roleKey&&!key.startsWith(roleKey+':theme:')&&!key.startsWith('device:'+role+':')&&!key.startsWith('screen:'+role+':'))continue;
     model.rules[key]=Object.fromEntries(Object.entries(row).filter(([i,v])=>valid(v,+i)));
    }
   },'Spremljeno u ovom pregledniku.');
   return !unavailable;
  },
  device:+device|| (d.documentElement.clientWidth<600?3:d.documentElement.clientWidth<1000?2:1),
  key:(n,path=screen,theme='both')=>(n===4?'screen:'+role+':'+path:n?'device:'+role+':'+n:roleKey)+(theme==='both'?'':':theme:'+theme),
  value(i,n,theme='both',path=screen){
   const order=['global',roleKey,...(n&&n!==4?['device:'+n,this.key(n)]:[]),...(n===4?[this.key(4,path)]:[])];
   if(theme!=='both')order.push(...order.map(k=>k+':theme:'+theme));
   return model.locks?.[i]??order.reverse().map(k=>model.rules[k]?.[i]).find(v=>v!=null)??base[i];
  },
  save(n,row,path,theme){
   const k=this.key(n,path,theme);
   change(()=>{model.rules[k]={...row}},'Spremljeno za ovu ulogu.');
   return !unavailable;
  }
 };
 let activeTone=root.dataset.theme;
 const toneObserver=new MutationObserver(()=>{
  // WEB hydration can restore the page theme after the user changed a preview.
  // Limit the override to a trial with an explicit choice, never the main WEB.
  if(trialFrame){
   if(requestedTone&&root.dataset.theme!==requestedTone)looks.theme(requestedTone);
   return;
  }
  if(activeTone!==root.dataset.theme){activeTone=root.dataset.theme;refresh()}
 });
 toneObserver.observe(root,{attributes:true,attributeFilter:['data-theme']});
 const disposePersonal=trialFrame?()=>{}:chooser({...options,personal});
 trigger.hidden=false;refresh();
 if(trialFrame)window.frameElement?.dispatchEvent(new Event('trial-ready'));
 info('B · '+$('route').selectedOptions[0].text);
 return ()=>{toneObserver.disconnect();document.removeEventListener('appearance-trial',receiveTrial);disposeChooser();disposePersonal();looks.destroy();comparison.destroy();tools30.destroy();releaseGestures();clearInterval(jump);document.removeEventListener('config-measure',measure);for(const h of [document,d])for(const event of ['change','click'])h.removeEventListener(event,external);sheet.remove();pop.hidePopover();trigger.hidden=true;ui.replaceChildren()};
}
