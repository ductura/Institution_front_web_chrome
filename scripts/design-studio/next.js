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
const keys=['dsColor','dsFont','dsIcon','dsGap','dsDensity'];
const equal=(a,b)=>a.every((v,i)=>v===b[i]);
export function mountNext(d){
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
  if(write){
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
  const ms=duration(k);if(!ms||!node.isConnected)return;
  const first=reduced()?{opacity:.8}:starts[index()];
  const anim=node.animate([first,{opacity:1,translate:'0 0',scale:'1'}],{duration:ms,easing:curves[index()]});
  running.set(node,anim);
  anim.oncancel=anim.onfinish=()=>{if(running.get(node)===anim)running.delete(node)};
 }
 const names=new Set();
 function variable(k,v){names.add('--m22-'+k);root.style.setProperty('--m22-'+k,v)}
 function sync(write=false){
  stop();
  if(write)try{localStorage.setItem(key,JSON.stringify(state));saved=true}catch{saved=false}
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
  if(save)try{localStorage.setItem(key,JSON.stringify(values))}catch{ok=false}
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
const extra=[
 [3,'Kutovi gumba','button:not([role=switch])','border-radius',steps],
 [3,'Kutovi polja','input:not([type=checkbox],[type=radio],[type=range]),textarea,select','border-radius',steps],
 [3,'Visina unosa','input:is([type=text],[type=email],[type=number]),select','min-height',[44,46,48,50,52,54,56,60,64]],
 [3,'Naglasak kontrola','input:is([type=range],[type=checkbox],[type=radio])','accent-color',['var(--accent)','#55acff','#46d4bf','#bea4ff','#f2bb64','#ff998b','#69c48a','#e987cf','#aab8ca']],
 [4,'Kutovi tražilice','input[type=search],input[placeholder*="Pretraži"]','border-radius',steps],
 [4,'Visina tražilice','input[type=search],input[placeholder*="Pretraži"]','min-height',[44,46,48,50,52,54,56,60,64]],
 [4,'Kutovi filtara i izbornika','[popover]:not(dialog),[role=listbox],[role=menu]','border-radius',steps],
 [4,'Razmak opcija','[role=listbox],[role=menu],[role=radiogroup]','gap',space],
 [5,'Razmak u mreži','[role=grid],[data-view=grid] ul,[data-layout=grid]','gap',space],
 [5,'Kutovi stavki','li[data-kind]>button,.sectionLink,.pfSetting','border-radius',steps],
 [5,'Razmak u popisu','ul>li+li:not([data-kind]),[role=listitem]+[role=listitem]','margin-top',space],
 [6,'Kutovi kartica','[role=tab],nav button','border-radius',steps],
 [6,'Razmak kartica','[role=tablist],nav','gap',space],
 [6,'Debljina aktivnog ruba','[role=tab][aria-selected=true]','border-bottom-width',[0,1,2,3,4,5,6,7,8]],
 [7,'Kutovi obavijesti','[role=status],[role=alert]','border-radius',steps],
 [7,'Unutarnji razmak','[role=status]:not(:empty),[role=alert]:not(:empty)','padding',space],
 [7,'Visina napretka','progress,[role=progressbar]','min-height',[2,3,4,5,6,8,10,12,16]]
];
const copy=x=>JSON.parse(JSON.stringify(x));
const $=id=>document.getElementById(id);
const memory=new Map();
export function configure(d,panel,el){
 const role=$('role').value,screen=$('route').value,device=$('device').value;
 const root=d.documentElement,storeKey='ductura.configurator.v1',ui=$('configBody'),pop=$('configurator'),trigger=$('configOpen');
 const sources=['adjust21','box22','box23'].flatMap(id=>Array.from($(id).querySelectorAll('select')));
 const defs=sources.map((s,i)=>[i<5?0:i<16?1:2,s.getAttribute('aria-label'),Array.from(s.options,o=>[o.value,o.textContent])]);
 for(const [g,name,,,opts] of extra)defs.push([g,name,[['','Naslijedi'],...opts.map((v,i)=>[String(i),typeof v==='number'?v+' px':['Boja naglaska','Plava','Tirkizna','Ljubičasta','Jantarna','Koraljna','Zelena','Ružičasta','Siva'][i]])]]);
 const base=defs.map(([,name,opts],i)=>i===5?'Minimal':opts[0][0]);
 const deviceKey='device:'+device,routeKey='screen:'+role+':'+screen,roleKey='role:'+role;
 const cascade=['global',roleKey,deviceKey,routeKey];
 const valid=(v,i)=>defs[i]?.[2].some(([key])=>key===v);
 const accept=a=>Array.isArray(a)&&a.length===defs.length&&a.every(valid);
 let model={rules:{},saved:[]},unavailable=false;
 try{const x=JSON.parse(localStorage.getItem(storeKey));if(x?.rules&&Array.isArray(x.saved))model=x}catch{unavailable=true}
 let scope=roleKey,prev=[],next=[],busy=false;
 const read=()=>sources.map(s=>s.value);
 if(!model.rules[roleKey]){
  const original=read();model.rules[roleKey]={};
  if(!model.rules.global)original.forEach((v,i)=>{if(v!==base[i])model.rules[roleKey][i]=v});
 }
 const effective=(limit=4)=>{
  const result=base.slice();
  for(const key of cascade.slice(0,limit))for(const [i,v] of Object.entries(model.rules[key]||{}))if(valid(v,i))result[i]=v;
  return result
 };
 const sheet=d.createElement('style');d.head.append(sheet);
 const make=(host,tag,text='',cls='')=>{const x=host.ownerDocument.createElement(tag);x.textContent=text;if(cls)x.className=cls;host.append(x);return x};
 const btn=(h,t,fn)=>{const b=make(h,'button',t);b.type='button';b.onclick=fn;return b};
 const note=make(ui,'div','','configNote');note.setAttribute('role','status');
 const info=t=>note.textContent=unavailable?'Pohrana nije dostupna. Izvezi JSON.':t;
 const action=make(ui,'div','','configActions');
 const undo=btn(action,'Poništi',()=>move(prev,next)),redo=btn(action,'Ponovi',()=>move(next,prev));
 const target=make(ui,'select');target.setAttribute('aria-label','Opseg promjene');
 for(const [k,v] of [[roleKey,'2.9 · Uloga · '+$('role').selectedOptions[0].text],[deviceKey,'2.10 · Uređaj · '+$('device').selectedOptions[0].text],[routeKey,'2.12 · Ekran · '+$('route').selectedOptions[0].text]])make(target,'option',v).value=k;
 target.onchange=()=>{scope=target.value;refresh()};
 btn(action,'Ukloni iznimke',()=>change(()=>model.rules[scope]={},'Vraćene naslijeđene vrijednosti.'));
 const mirrors=[],resets=[];
 const embedded=el('details',null,'motion22');embedded.append(el('summary','Kontrole i raspored'));panel.querySelectorAll('.motion22')[1].after(embedded);
 function field(h,i){
  const [,name,opts]=defs[i],row=make(h,'div','','line22'),label=make(row,'label',name),s=make(label,'select');
  s.setAttribute('aria-label',name);
  for(const [v,t] of opts)make(s,'option',t).value=v;
  s.onchange=()=>set(i,s.value,h.ownerDocument===d?roleKey:scope);
  const reset=btn(row,'↺',()=>set(i,null,h.ownerDocument===d?roleKey:scope));
  reset.setAttribute('aria-label','Naslijedi · '+name);reset.title=reset.getAttribute('aria-label');
  mirrors.push([s,i]);resets.push([reset,i]);
 }
 for(const [g,name] of groups.entries()){
  const block=make(ui,'details');make(block,'summary',name);block.open=g===3;
  const sub=g>2?make(embedded,'details'):null;if(sub)make(sub,'summary',name.slice(4));
  defs.forEach(([n],i)=>{if(n===g){field(block,i);if(sub)field(sub,i)}});
 }
 function set(i,v,key){
  change(()=>{
   const row=model.rules[key]??={};
   if(v===null)delete row[i];else row[i]=v;
  },v!==null&&cascade.slice(cascade.indexOf(key)+1).some(k=>model.rules[k]?.[i]!=null)?'Uža iznimka ima prednost.':'Primijenjeno u B.');
 }
 function refresh(){
  busy=true;
  const vals=effective();
  sources.forEach((s,i)=>{if(s.value!==vals[i]){s.value=vals[i];s.onchange()}});
  sheet.textContent=extra.map(([,name,selector,prop,opts],i)=>{
   const v=vals[i+sources.length];if(v==='')return '';
   const x=opts[Number(v)];
   return 'html[data-design-variant=b] #root :is('+selector+'):not(.ds21 *,[contenteditable] *){'+prop+':'+x+(typeof x==='number'?'px':'')+'!important}'
  }).join('\n');
  for(const [s,i] of mirrors)s.value=vals[i];
  for(const [b,i] of resets)b.disabled=model.rules[b.ownerDocument===d?roleKey:scope]?.[i]==null;
  undo.disabled=!prev.length;redo.disabled=!next.length;
  saved.replaceChildren(new Option('Odaberi kombinaciju',''));
  model.saved.forEach(({name},i)=>saved.add(new Option(name,String(i))));
  busy=false;
 }
 function persist(t){try{localStorage.setItem(storeKey,JSON.stringify(model))}catch{unavailable=true}refresh();info(t)}
 function change(fn,t){prev.push(copy(model));if(prev.length>60)prev.shift();next=[];fn();persist(t)}
 function move(from,to){if(!from.length)return;to.push(copy(model));model=from.pop();persist('Promjena primijenjena.')}
 function external(e){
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
 const download=(file,obj)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
 btn(group,'Izvezi JSON',()=>download('Ductura-izgled.json',{version:1,values:effective(),labels:defs.map(([,name,opts],i)=>[name,opts.find(([v])=>v===effective()[i])[1]])}));
 const file=make(group,'input');file.type='file';file.accept='.json';file.hidden=true;
 btn(group,'Uvezi JSON',()=>file.click());file.onchange=async()=>{try{const f=file.files[0];if(!f||f.size>100000)throw Error();const v=JSON.parse(await f.text());if(v.version!==1)throw Error();use(v.values)}catch{info('Neispravan JSON.')}finally{file.value=''}};
 const audit=make(ui,'details');make(audit,'summary','2.11 · Provjera ekrana');
 const result=make(audit,'p'),records=memory;result.textContent='Pregledano '+new Set([...records.values()].map(x=>x.screen)).size+' / '+$('route').options.length+' ruta. Provjera mijenja ekrane i vraća početnu rutu. Pokreni u jednom WEB prikazu bez nespremljenih unosa.';
 function measure(){
  const visible=[...d.querySelectorAll('button,a[href],input,select,textarea,[role=switch]')].filter(e=>e.getClientRects().length);
  const report={screen,role,device,width:root.clientWidth,overflow:root.scrollWidth-root.clientWidth,controls:visible.length,small:visible.filter(e=>e.offsetWidth<44||e.offsetHeight<44).length,unnamed:visible.filter(e=>!(e.innerText?.trim()||e.ariaLabel||e.title||e.labels?.length||e.getAttribute('aria-labelledby')||e.querySelector('img[alt]'))).length};
  records.set(routeKey+':'+device,report);result.textContent='Širina '+report.width+' px · preljev '+report.overflow+' px · '+report.controls+' kontrola · '+report.small+' ispod 44 px · '+report.unnamed+' za provjeru naziva. Pregledano '+new Set([...records.values()].map(x=>x.screen)).size+' / '+$('route').options.length+' ruta u ovoj kartici.';
 }
 btn(audit,'Provjeri ovaj ekran',measure);
 btn(audit,'Provjeri sve rute',()=>window.dispatchEvent(new Event('config-audit')));
 document.addEventListener('config-measure',measure);
 btn(audit,'Izvezi provjere',()=>download('Ductura-provjere.json',{results:[...records.values()],unchecked:[...$('route').options].filter(o=>![...records.values()].some(x=>x.screen===o.value)).map(o=>o.value)}));
 const standard=make(ui,'details');make(standard,'summary','Globalni standard');
 make(standard,'p','Vrijedi za sve uloge u prijedlogu B u ovom pregledniku. Osobni odabiri i iznimke imaju prednost.');
 btn(standard,'Postavi kao globalni standard',()=>change(()=>{const a=effective();model.rules.global={...a};model.rules[roleKey]={}},'Standard je spremljen lokalno u B.'));
 for(const h of [document,d])for(const event of ['change','click'])h.addEventListener(event,external);
 trigger.hidden=false;refresh();info('B · '+$('route').selectedOptions[0].text);
 return ()=>{document.removeEventListener('config-measure',measure);for(const h of [document,d])for(const event of ['change','click'])h.removeEventListener(event,external);sheet.remove();pop.hidePopover();trigger.hidden=true;ui.replaceChildren()};
}
