import {workspace} from './workspace.js';
import {mountNext} from './next.js';

const q=id=>document.getElementById(id), frame=document.querySelector('iframe'), route=q('route'),device=q('device'),phase=q('phase'),params=new URLSearchParams(location.search);
if(window!==top&&params.has('previewOnly'))document.documentElement.dataset.trio='';
const data=await fetch('/web124/version.json').then(r=>r.json());

setInterval(async()=>{if(document.hidden)return;try{const next=await fetch('/web124/version.json',{cache:'no-store'}).then(r=>r.json());if(next.sha!==data.sha){const button=q('latest');button.hidden=false;button.onclick=()=>location.reload()}}catch{}},30000);
let accountView=params.get('account')==='1';
let taskStudy=params.has('tasks')||!params.has('settings'),study=params.get(taskStudy?'tasks':'settings')||'b';
let syncBar=()=>{},legacy=false,look=params.get('look')==='1';
if(!['a','b'].includes(study))study='';
const home='/student/moji-zadaci';
const catalog=await fetch('/screens.json').then(r=>r.json());
const names={student:'Student',teacher:'Nastavnik',admin:'Administrator',operator:'Operater',engineer:'Mrežni inženjer',appadmin:'Admin aplikacije',public:'Javne stranice'};
const roles=q('role'),zoom=q('zoom'),area=frame.parentElement;
const choices=p=>catalog[p]?.[1]?.length?catalog[p][1]:p.startsWith('/nastavnik/')?['teacher']:p.startsWith('/student/')?['student']:Object.keys(names).filter(k=>k!=='public');
const label=p=>catalog[p]?.[0]||'Podudarnost teksta';
for(const [key,name] of Object.entries(names)) roles.add(new Option(name,key));
const paths=[...Object.keys(catalog).filter(p=>data.routes.includes(p)),...data.routes.filter(p=>!Object.hasOwn(catalog,p))];
for(const p of paths)route.add(new Option(label(p),p));
device.value=['1','2','3'].includes(params.get('device'))?params.get('device'):'0';
let dark=params.get('theme')!=='light',actual='',ref=null,selected=null;
const undo=[],stack=[];
zoom.value=localStorage.getItem('design-scale')||'0.9';
function fit(){
 const count=ref?2:1, outer=area.clientWidth, vertical=count===2&&outer<700;
 const space=outer/(vertical?1:count),height=area.clientHeight/(vertical?count:1);
 const factor=document.documentElement.hasAttribute("data-trio")?1:outer>=900&&+device.value<2?Number(zoom.value)||1:1;
 zoom.disabled=outer<900||+device.value>1;
 const [w,h]=[[Math.floor(outer/factor),Math.floor(height*outer/space/factor)],[1440,900],[820,1180],[390,844]][+device.value];
 const scale=Math.min(space/w,height/h,factor);
 for(const [index,el] of (ref?[ref,frame]:[frame]).entries()){
  Object.assign(el.style,{width:w+'px',height:h+'px',transform:'scale('+scale+')',left:((vertical?0:index)*space+(space-w*scale)/2)+'px',top:(vertical?index*height:0)+'px'});
 }
 zoom.title='Prikaz '+w+' × '+h+' px, mjerilo '+Math.round(scale*100)+' %';
}
new ResizeObserver(fit).observe(area);
zoom.onchange=()=>{localStorage.setItem('design-scale',zoom.value);fit()};
function clearSelection(){selected=null;undo.length=0;display()}
let original=false,bundle=null;
const archive=q('archive'),file=q('file'),statusText=archive.querySelector('output');
q('cancel').onclick=()=>archive.close();
q('source').onclick=()=>{
 if(!bundle){archive.showModal();return}
 original=!original;render();
};
file.onchange=async()=>{
 const input=file.files[0];if(!input)return;
 file.disabled=true;statusText.textContent='Provjeravam paket…';
 try{
  const {openPackage}=await import('./local.js');
  bundle=await openPackage(input);
  window.designSource=bundle.source;
  original=true;archive.close();render();
 }catch(error){statusText.textContent=error.message}
 finally{file.disabled=false;file.value=''}
};
function render(){
 const path=route.value,role=roles.value,pilot=path===home,state=phase.value;
 const qs=new URLSearchParams({screen:path,role,device:device.value,theme:dark?'dark':'light',state,path:actual||path.replace(/\[(\w+)\]/g,(_,k)=>({skicaId:'nova',grupa:'Grupa A',courseId:role==='teacher'?'2c1d0e9f-8a7b-4c6d-9e5f-4a3b2c1d0e01':'0b9f6c1e-1d2a-4c3b-8e4f-5a6b7c8d9e01',conversationId:'00000000-0000-4000-8000-0000003510c1',questionnaireId:'00000000-0000-4000-8000-0000000000b1'})[k]||'1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e01')});
 q('theme').textContent=dark?'Svijetlo':'Tamno';
 const companion=new URLSearchParams(qs);companion.delete('path');
 history.replaceState(null,'','?'+companion);studyUrl();
 if(state==='full')companion.set('state','ready');
 q('studio').href='https://ductura-zadaci-dizajn-a47d.totalcoyote65.chatgpt.site/?'+companion;
 companion.set('source','prototype');q('reference').href='https://ductura-zadaci-dizajn-a47d.totalcoyote65.chatgpt.site/?'+companion;
 if(!(window!==top&&params.has('trial')))localStorage.setItem('ductura.appearance.v1',JSON.stringify({...JSON.parse(localStorage.getItem('ductura.appearance.v1')||'{}'),theme:qs.get('theme')}));
 clearSelection();
 const local=new URLSearchParams(qs);
 local.set('source','prototype');local.set('release','d153');
 if(path==='/student/zadatak/[id]'&&actual)local.set('task132',actual.split(/[?#]/)[0].split('/').pop());
 if(state==='full')local.set('state','ready');
 const src='/local.html?'+local;
 const show=original&&!ref;
 q('source').textContent=bundle?(show?'v153 → WEB':'WEB → v153'):'Uvezi v153';
 q('source').disabled=!!ref;
 q('source').setAttribute('aria-pressed',String(show));
 if(ref&&!bundle)ref.src=referenceURL('/web124/'+(pilot?'index':'view')+'.html?'+qs);
 frame.title=show?'Privatni v153':'WEB';
 frame.src=show?src:'/web124/'+(pilot?'index':'view')+'.html?'+qs;
 if(ref&&bundle){ref.title='Privatni v153';ref.src=src}
 q('back').disabled=!stack.length;fit();syncBar();
}
let current;
function visit(p,role=roles.value,path='',state=phase.value,remember=true){
 if(!paths.includes(p))return;
 if(current&&remember){
  stack.push({...current,state:phase.value});
  taskStudy=true;accountView=false;look=false;
 }
 if(!choices(p).includes(role))role=choices(p)[0];
 roles.value=role;route.value=p;actual=path;current={p,role,path};
 for(const o of route.options)o.hidden=!choices(o.value).includes(role);
 phase.replaceChildren();
 for(const k of (p===home?data.states:data.fullStates))phase.add(new Option(({ready:'S podacima',full:'S podacima',empty:'Prazno',error:'Pogreška',loading:'Učitavanje',long:'Dugi tekst',noMentor:'Bez mentora',stopped:'Održavanje',prototip:'Prototip'})[k]||k,k));
 if([...phase.options].some(o=>o.value===state))phase.value=state;
 render();
}
q('back').onclick=()=>{const x=stack.pop();if(x)visit(x.p,x.role,x.path,x.state,false)};
roles.onchange=()=>visit(choices(route.value).includes(roles.value)?route.value:paths.find(p=>choices(p).includes(roles.value)),roles.value,'','ready');
route.onchange=()=>visit(route.value);
phase.onchange=render;device.onchange=render;
q('theme').onclick=()=>{dark=!dark;render()};
addEventListener('studio-action',({detail:d})=>{
 if(!d||d.source&&d.source!==frame.contentWindow&&d.source!==ref?.contentWindow)return;
 if(d.event==='retry'||d.event==='refresh116'){phase.selectedIndex=0;render();return}
 if(ref&&bundle&&d.source===ref.contentWindow&&d.event==='navigate'&&paths.includes(d.screen)){
  const url=new URL(ref.src);url.searchParams.set('screen',d.screen);url.searchParams.set('path',d.screen);ref.src=url.href;return;
 }
 if(d.event==='navigate')return visit(d.screen);
 if(d.event!=='route'||typeof d.path!=='string')return;
 const u=new URL(d.path,location.origin);if(u.origin!==location.origin)return;
 const path=u.pathname.replace(/^\/aplikacija(?=\/|$)/,'').replace(/^\/fakultet\/[^/]+\//,'/')||'/';
 const parts=path.split('/');
 const target=paths.includes(path)?path:path==='/'?paths.find(p=>choices(p).includes(roles.value)):paths.find(p=>p.split('/').length===parts.length&&p.split('/').every((s,i)=>s===parts[i]||s.startsWith('[')));
 if(!target)return;
 if(d.source===ref?.contentWindow&&ref){const url=new URL(ref.src);url.pathname=bundle?'/local.html':target===home?'/web124/index.html':'/web124/view.html';url.searchParams.set('screen',target);url.searchParams.set('path',path+u.search+u.hash);url.searchParams.set('state',bundle||target===home?'ready':'full');if(bundle&&target==='/student/zadatak/[id]')url.searchParams.set('task132',parts.at(-1));ref.src=url.href;return}
 visit(target,roles.value,path+u.search+u.hash);
});
const search=q('finder').querySelector('input');
const normalize=t=>t.toLocaleLowerCase('hr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d');
function results(){
 q('results').replaceChildren();
 for(const p of paths){
  const title=label(p)+' — '+(choices(p).includes(roles.value)?names[roles.value]:names[choices(p)[0]]);
  if(!normalize(title+' '+p).includes(normalize(search.value.trim())))continue;
  const item=document.createElement('button');item.textContent=title;item.title=p;item.onclick=()=>{q('finder').close();visit(p)};q('results').append(item);
 }
}
q('find').onclick=()=>{search.value='';results();q('finder').showModal();search.focus()};
search.oninput=()=>{results();if(!q('results').childElementCount)q('results').textContent='Nema ekrana s tim nazivom.'};q('close').onclick=()=>q('finder').close();
function referenceURL(src){
 if(legacy)return src;
 const a=new URL(src,location.href);
 const u=new URL('/',location.href);
 u.search=a.search;
 for(const [k,v] of Object.entries({previewOnly:'1',trial:'1',tasks:'b',device:'0'}))u.searchParams.set(k,v);
 return u.href;
}
q('compare').onclick=()=>toggleCompare(false);
function toggleCompare(old){
 if(!ref)legacy=old;
 if(ref){
  comparisonPane.dispose();ref.remove();ref=null;
 }else{
  ref=frame.cloneNode(false);ref.removeAttribute('src');
  if(!bundle){
   ref.title=legacy?'Prethodna verzija':'Postojeće';
   ref.onload=()=>{if(ref&&!bundle&&legacy)comparisonPane.apply(ref.contentDocument,'a')};
   ref.src=referenceURL(frame.src);
  }
  area.prepend(ref);
 }
 q('compare').setAttribute('aria-pressed',String(!!ref));q('compare').textContent=ref?'Završi usporedbu':'Usporedi';q('source').disabled=!!ref;if(bundle)render();else fit();syncBar();
};
const panel=q('inspectbar'),prop=q('property'),val=q('value');
function display(){
 panel.querySelector('output').textContent=selected?selected.localName+' · '+Math.round(selected.getBoundingClientRect().width)+' px':'Odaberi element u prikazu';
 val.value=selected?frame.contentWindow.getComputedStyle(selected).getPropertyValue(prop.value):'';
 q('apply').disabled=!selected;q('undo').disabled=!undo.length;
}
q('inspect').onclick=()=>{panel.hidden=!panel.hidden;q('inspect').setAttribute('aria-pressed',String(!panel.hidden));display()};
frame.onload=()=>{clearSelection();setStudy(study,true);frame.contentDocument?.addEventListener('click',e=>{
 if(panel.hidden)return;e.preventDefault();e.stopImmediatePropagation();selected=e.target;display()
},true)};
document.addEventListener('studio-inspect',e=>{
 if(e.detail?.ownerDocument!==frame.contentDocument||!e.detail.isConnected)return;
 selected=e.detail;panel.hidden=false;q('inspect').setAttribute('aria-pressed','true');display();prop.focus();
});
prop.onchange=display;
q('apply').onclick=()=>{
 if(!selected?.isConnected||!CSS.supports(prop.value,val.value)||/url|[;{}@]/i.test(val.value))return;
 undo.push([selected,prop.value,selected.style.getPropertyValue(prop.value),selected.style.getPropertyPriority(prop.value)]);
 selected.style.setProperty(prop.value,val.value,'important');display();
};
q('undo').onclick=()=>{const entry=undo.pop();if(!entry)return;const [el,key,v,priority]=entry;el.style.setProperty(key,v,priority);selected=el;display()};
const studyBar=q('study'),note=studyBar.querySelector('output');
let watching,studyTimer;
function studyUrl(){
 const url=new URL(location.href);
 url.searchParams.delete('tasks');url.searchParams.delete('settings');url.searchParams.delete('account');
 if(study&&!taskStudy&&accountView)url.searchParams.set('account','1');
 if(study==='b'&&!taskStudy&&!accountView&&look)url.searchParams.set('look','1');
 else url.searchParams.delete('look');
 if(study)url.searchParams.set(taskStudy?'tasks':'settings',study);
 history.replaceState(null,'',url);
}
function stopWatching(){watching?.disconnect();clearTimeout(studyTimer)}
function openSettings(account=false,appearance=false){
 stopWatching();
 const d=frame.contentDocument;if(!d)return;
 const attempt=()=>{
  const existing=d.querySelector('dialog[open][aria-label="Korisničke postavke"]');
  if(existing&&!account){
   if(appearance){
    const tab=existing.querySelector('nav [aria-label="Izgled i personalizacija"]');
    if(!tab)return false;
    tab.click();
   }
   return true;
  }
  if(existing&&account)existing.querySelector('[aria-label="Zatvori postavke"]')?.click();
  if(d.querySelector('dialog[open]'))return false;
  const group=d.querySelector('[data-center][role=group]');
  if(!group)return false;
  const action=[...group.querySelectorAll('button')].find(el=>el.textContent.trim()==='Sve postavke');
  if(!action)return false;
  if(account){
   const trigger=[...d.querySelectorAll('button[aria-controls]')].find(b=>b.getAttribute('aria-controls')===group.id&&b.getClientRects().length);
   if(!trigger)return false;
   if(group.dataset.open!=='true')trigger.click();
  }else{action.click();if(appearance)return false}
  return true;
 };
 if(attempt())return;
 watching=new MutationObserver(()=>{if(attempt())stopWatching()});
 watching.observe(d,{childList:true,subtree:true,attributes:true,attributeFilter:['open','data-open']});
 studyTimer=setTimeout(()=>{stopWatching();note.textContent='Zatvori otvoreni dijalog ili odaberi prijavljenu ulogu.';document.dispatchEvent(new CustomEvent('live-note',{detail:note.textContent}))},8500);
}
// Each WEB pane owns its observers. Changing A/B keeps the current dialog and edits.
function designPane(){
let stepsWatch, panelEvents;
function taskPreview(d,enabled){
 stepsWatch?.disconnect();
 panelEvents?.abort();
 if(!enabled)return;
 if(!d.getElementById('tasks-study')){
  const link=d.createElement('link');link.rel='stylesheet';link.href='/tasks-study.css';link.id='tasks-study';d.head.append(link);
 }
 // Proposal B keeps the result set stable until an explicit selection.
 // Only suppress idle mouse moves on option buttons. Drags, touch, clicks
 // and keyboard events still reach the original controls.
 panelEvents=new AbortController();
 d.addEventListener('pointermove',event=>{
  if(event.pointerType!=='mouse'||event.buttons||d.documentElement.dataset.taskStudy!=='b')return;
  if(event.target.closest?.('aside[aria-label="Postavke popisa"] > div:not([hidden]) button[aria-pressed], aside[aria-label="Postavke popisa"] details button'))event.stopPropagation();
 },{capture:true,signal:panelEvents.signal});
 const {signal}=panelEvents;
 const planSelector='#mz-zadatak [data-task-sections] > div > section:has(>h4[id^="po-plan-"])';
 // Scroll the panel body only, and only by the missing distance.
 const revealGroup=group=>{
  if(!group.matches?.('aside[aria-label="Postavke popisa"] details[open]'))return;
  const body=group.closest('aside[popover] > div:not([hidden])');
  if(!body)return;
  const reveal=()=>{
   if(signal.aborted||!group.open||!group.isConnected||!body.clientHeight)return;
   const box=body.getBoundingClientRect(), item=group.getBoundingClientRect();
   const scale=box.height/body.offsetHeight||1;
   const top=item.top-box.top-10*scale, bottom=item.bottom-box.bottom+10*scale;
   const delta=top<0||item.height+20*scale>box.height?top:Math.max(0,bottom);
   if(Math.abs(delta)>1)body.scrollBy({top:Math.ceil(delta/scale),behavior:'instant'});
  };
  const follow=new ResizeObserver(reveal);
  follow.observe(group);
  follow.observe(body);
  const stop=()=>follow.disconnect();
  body.addEventListener('wheel',stop,{once:true,passive:true,signal});
  body.addEventListener('touchstart',stop,{once:true,passive:true,signal});
  d.defaultView.setTimeout(()=>{
   stop();
   body.removeEventListener('wheel',stop);
   body.removeEventListener('touchstart',stop);
  },650);
  d.defaultView.requestAnimationFrame(reveal);
 };
 const opened=new MutationObserver(changes=>{
  for(const record of changes)revealGroup(record.target);
 });
 opened.observe(d.body,{subtree:true,attributes:true,attributeFilter:['open']});
 signal.addEventListener('abort',()=>opened.disconnect(),{once:true});
 function updatePlan(){
  const section=d.querySelector(planSelector);
  if(!section)return;
  const done=section.parentElement.querySelector(':scope > button:last-child');
  if(!done)return;
  let bar=section.querySelector('[data-demo-steps]');
  if(!bar){
   bar=d.createElement('div');bar.dataset.demoSteps='';
   const back=d.createElement('button');back.type='button';back.textContent='← Natrag';
   back.setAttribute('aria-label','Natrag na zadatak');
   const total=d.createElement('span');total.setAttribute('role','status');
   bar.append(back,total);section.prepend(bar);
   back.onclick=()=>done.click();
   d.defaultView.requestAnimationFrame(()=>{
    if(section.isConnected&&!signal.aborted&&section.contains(d.activeElement)){
     back.focus({preventScroll:true});bar.scrollIntoView({block:'nearest',behavior:'instant'});
    }
   });
  }
  const boxes=section.querySelectorAll('li input[type=checkbox]');
  const label='Dovršeno '+[...boxes].filter(x=>x.checked).length+' od '+boxes.length;
  if(bar.lastChild.textContent!==label)bar.lastChild.textContent=label;
 }
 d.addEventListener('change',e=>{if(e.target.matches('input[type=checkbox]'))queueMicrotask(updatePlan)},{signal});
 d.addEventListener('click',e=>{
  if(!e.target.closest('#mz-zadatak [data-task-sections]>div:has(>section>h4[id^="po-plan-"])>button:last-child'))return;
  d.defaultView.requestAnimationFrame(()=>{
   if(signal.aborted)return;
   const edit=d.querySelector('#mz-zadatak [data-task-sections]>div:first-child>button:last-child');
   if(edit){edit.focus({preventScroll:true});edit.closest('[data-task-sections]').scrollIntoView({block:'nearest'});}
  });
 },{capture:true,signal});
 signal.addEventListener('abort',()=>{d.querySelectorAll('[data-demo-steps]').forEach(x=>x.remove())},{once:true});
 const count=()=>{
  updatePlan();
  for(const heading of d.querySelectorAll('[data-task-desk] [data-task-sections] > div > h3')){
   const steps=heading.parentElement.querySelectorAll(':scope > button[role=checkbox]');
   if(steps.length)heading.dataset.completed=[...steps].filter(b=>b.getAttribute('aria-checked')==='true').length+' / '+steps.length;
   else delete heading.dataset.completed;
  }
 };
 count();stepsWatch=new MutationObserver(records=>{
  if(records.some(r=>!r.target.closest?.('aside[aria-label="Postavke popisa"]')))count();
 });
 stepsWatch.observe(d.body,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-checked']});
}

// Keep demo-only changes inside this preview. Never submit to the account API.
let releaseStudy;
function settingsDetails(d){
 const w=d.defaultView, root=d.documentElement;
 const center='dialog[aria-label="Korisničke postavke"]';
 let intent='',scheduled=0;
 const set=(el,text)=>{if(el&&el.textContent!==text)el.textContent=text};
 const hint=(parent,id,content)=>{
  let el=parent.querySelector(':scope > [data-study-hint="'+id+'"]');
  if(!el){el=d.createElement('span');el.dataset.studyHint=id;parent.append(el)}
  set(el,content);return el;
 };
 function region(dialog){
  const quick=dialog.querySelector('[class*="_preview_"]:has(button[aria-pressed])');
  if(!quick||!quick.querySelector('small')||!quick.textContent.includes('24 h'))return;
  const zone=root.dataset.previewZone||'Europe/Zagreb',format=root.dataset.previewClock||'24h';
  quick.dataset.studyTime='';
  for(const el of quick.querySelectorAll('button'))el.setAttribute('aria-pressed',String(el.textContent.replace(/\s/g,'')===format));
  const view=quick.firstElementChild;
  hint(view,'today',new Intl.DateTimeFormat('hr-HR',{timeZone:zone,weekday:'long',day:'numeric',month:'long'}).format(new Date()));
  hint(view,'zone',zone.replaceAll('_',' '));
  hint(view,'time',new Intl.DateTimeFormat(format==='12h'?'en-US':'hr-HR',{timeZone:zone,hour:'2-digit',minute:'2-digit',hour12:format==='12h'}).format(new Date()));
 }
function paintProfile(){
 const section=d.querySelector('dialog[open][aria-label="Korisničke postavke"] > div > section:not([hidden])');
 if(!section)return;
 const profile=section.querySelector('h2')?.textContent==='Moj profil';
 section.toggleAttribute('data-profile-home',profile);
 if(!profile)return;
 const initials=section.querySelector(':scope > div > b');
 if(!initials)return;
 const heading=initials.nextElementSibling?.querySelector('strong');
 const roleName=names[roles.value];
 if(heading&&roleName&&(heading.textContent==='Račun'||(roles.value==='admin'&&heading.textContent==='Nastavnik A'))){
  const title=roles.value==='admin'?'Administrator A':roleName;
  heading.dataset.originalProfileLabel=heading.textContent;
  set(heading,title);
  initials.dataset.profileLetters=title.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
 }
 if(!portrait)return;
 let image=initials.querySelector('img');
 if(portrait.src){
  if(!image){image=d.createElement('img');image.alt='';initials.append(image)}
  if(image.src!==portrait.src)image.src=portrait.src;
  image.style.transform='scale('+portrait.factor+')';
 }else image?.remove();
 const info=initials.nextElementSibling;
 if(!info)return;
 let badge=info.querySelector('[data-study-hint=presence]');
 if(!portrait.presence){badge?.remove();return}
 if(!badge){badge=d.createElement('span');badge.dataset.studyHint='presence';badge.append(d.createElement('i'),d.createElement('span'));info.append(badge)}
 badge.firstElementChild.dataset.presence=portrait.presence;
 set(badge.lastElementChild,portrait.label);
}
let portrait;
const receive=e=>{portrait=e.detail;paintProfile()};
d.addEventListener('ductura:profile-preview',receive);
 const categories=['Obavijesti','Privatnost i podaci','Sigurnost i prijave','Jezik i regija','Pristupačnost','Povezani uređaji','Prečaci i automatizacija','Pomoć i podrška']
 const descriptions={
 'Izvoz podataka':'Preuzimanje kopije podataka','Moja prava':'Uvid, ispravak i rokovi čuvanja','Podaci na uređaju':'Zauzeće u ovom pregledniku','Upravljanje podacima':'Pripremi tekst zahtjeva za ustanovu',
 'Pregled sigurnosti':'Zaštita računa i otvorene prijave','Aktivne sesije':'Pregled i završetak prijava','Pregled aktivnih sesija':'Ovaj preglednik i drugi uređaji','Prijenos postavki':'Uvoz i izvoz spremljenih izgleda',
 'Uvećanje prikaza':'Prilagodi veličinu cijelog sučelja','Animacije':'Kretanje i prijelazi između prikaza','Izjava o pristupačnosti':'Informacije o pristupačnosti Ducture',
 'Pametne radnje':'Pravila za automatsku prilagodbu sučelja','Kako Ductura radi':'Uvod u rad s aplikacijom','Ponovi vodič kroz Ducturu':'Prođi najvažnije korake još jednom','Pomoć i novosti':'Upute, novosti i prijave problema','Otvori izgled i vodič':'Postavke prikaza i njihov vodič'
 }
 function enrich(dialog,area){
  const title=area?.querySelector('h2')?.textContent?.trim()
  const detail=dialog.querySelector(':scope > div > [role=region]:not([inert])')
  const parent=detail?.querySelector('h2')?.parentElement?.querySelector('p')?.textContent?.trim()
  if(detail)detail.toggleAttribute('data-inner-study',categories.includes(parent)||categories.includes(title))
  if(area)area.toggleAttribute('data-index-study',categories.includes(title))
  if(area&&categories.includes(title)){
   for(const row of area.querySelectorAll('button:has(>svg + span),a:has(>svg + span)')){
    const label=row.querySelector(':scope > svg + span')
    const name=label?.firstChild?.textContent?.trim()
    if(!name||!descriptions[name]||label.querySelector('small'))continue
    hint(label,'meaning',descriptions[name])
   }

   if(title==='Pristupačnost'){
    const intro=area.querySelector(':scope > p')
    if(intro)hint(intro,'sample','Aa Žž · '+(root.dataset.face||'Zadani font')+' · '+(root.dataset.textSize||100)+' %')
   }
   if(title==='Pomoć i podrška'){
    const box=area.querySelector('details')
    if(box&&!box.querySelector('[data-study-hint=template]')){
     const wrap=hint(box,'template','')
     const button=d.createElement('button')
     button.type='button';button.textContent='Kopiraj predložak prijave'
     const status=d.createElement('span');status.setAttribute('role','status')
     button.onclick=async()=>{
      const msg='Zaslon: '+w.innerWidth+' × '+w.innerHeight+' px\nKoraci do problema: \nOčekivani rezultat: \nŠto se dogodilo: '
      try{await w.navigator.clipboard.writeText(msg);status.textContent='Predložak je kopiran. Prijava nije poslana.'}catch{status.textContent=msg}
     }
     wrap.append(button,status)
    }
   }
  }
  if(!detail)return
  const quiet=detail.querySelector('[data-pf="postavke-tisina"] form')
  if(quiet){
   const [start,end]=Array.from(quiet.querySelectorAll('input[type=text]'),el=>el.value)
   const [on,weekend]=quiet.querySelectorAll('input[type=checkbox]')
   const valid=[start,end].every(v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v||''))
   const message=!on?.checked?'Tihi sati su isključeni.':!valid?'Unesi oba vremena u obliku 22:00.':(start===end?'Početak i kraj su jednaki':start+' – '+end+(end<start?' sljedećeg dana':''))+(weekend?.checked?' · cijeli vikend':'')
   const line=hint(quiet,'schedule',message)
   line.setAttribute('role','status')
   const save=quiet.querySelector('button[type=submit]')
   if(save&&line.nextElementSibling!==save)save.before(line)
  }
  const shortcuts=detail.querySelector('[class*="_group_"] ul:has(kbd)')
  if(shortcuts&&shortcuts.children.length>3&&!detail.querySelector('[data-study-hint=find]')){
   const input=d.createElement('input');input.type='search';input.placeholder='Pretraži prečace';input.setAttribute('aria-label',input.placeholder);input.dataset.studyHint='find'
   input.oninput=()=>{for(const li of shortcuts.children)li.hidden=!li.textContent.toLowerCase().includes(input.value.trim().toLowerCase())}
   shortcuts.before(input)
  }
 }
 d.addEventListener('input',queue,true)

 function render(){
  paintProfile();
  scheduled=0;
  const dialog=d.querySelector(center+'[open]');
  if(dialog){
   const area=dialog.querySelector(':scope > div > section:not([hidden])');
   enrich(dialog,area);
   if(area&&area.querySelector('h2')?.textContent!=='Povezani uređaji')delete area.dataset.studyDevices;
   if(area?.querySelector('h2')?.textContent==='Povezani uređaji'){
    area.dataset.studyDevices='';
    const status=area.querySelector('[role=status]')?.parentElement;
    if(status)hint(status,'device',(['Prilagođeni prikaz','Računalo','Tablet','Mobitel'][Number(device.value)]||'Pregled')+' · '+w.innerWidth+' × '+w.innerHeight+' px');
   }
   for(const btn of dialog.querySelectorAll('[role=region]:not([inert]) button')){
    if(btn.textContent.trim()==='Prikaži uređaje'){
     const parent=btn.parentElement;
     const el=hint(parent,'sessions','Popis prijava dostupan je samo u prijavljenoj aplikaciji.');
     if(el.nextElementSibling!==btn)btn.before(el);
     btn.dataset.studyUnavailable='';
     let details=parent.nextElementSibling?.matches('[data-study-device-info]')?parent.nextElementSibling:null;
     if(!details){
      details=d.createElement('details');details.dataset.studyDeviceInfo='';
      const title=d.createElement('summary');title.textContent='O ovom pregledu';
      details.append(title,d.createElement('span'));parent.after(details);
      parent.dataset.studySessionHost='';
     }
     set(details.lastElementChild,w.innerWidth+' × '+w.innerHeight+' px · '+(w.navigator.onLine?'Dostupna mreža':'Izvan mreže')+' · Ogledni račun');
    }else if(btn.textContent.trim()==='Pokušaj ponovno'&&dialog.querySelector('[role=region]:not([inert])')?.textContent.includes('Stanje zaštite trenutačno nije dostupno.')){
     btn.dataset.studyUnavailable='';
     hint(btn.parentElement,'security','Za provjeru zaštite potrebna je prijava.');
    }
   }
  }
  const panel=d.querySelector('.appearancePanel');
  if(!panel)return;
  const target=intent==='Tema'?'themes':intent==='Stil sučelja'?'modes':'';
  if(target)panel.dataset.studyTarget=target;else delete panel.dataset.studyTarget;
  const library=panel.querySelector('.lookLibrary[open]');
  if(library)library.toggleAttribute('data-study-files',intent==='Uvoz i izvoz');
 }
 function queue(){
  const dialog=d.querySelector(center+'[open]');
  if(dialog)region(dialog);
  if(!scheduled)scheduled=w.requestAnimationFrame(render)
 }
 function click(e){
  const btn=e.target.closest('button');
  if(!btn)return;
  if(btn.closest('[data-study-time]')){
   d.dispatchEvent(new w.CustomEvent('ductura:preview-clock',{detail:btn.textContent.replace(/\s/g,'')}));queue()
  }
  if(btn.closest(center)&&!btn.closest('.appearancePanel')){
   intent=btn.querySelector(':scope > svg + span')?.firstChild?.textContent?.trim()||'';
   queue();
  }
 }
 const watcher=new MutationObserver(queue);
 watcher.observe(d.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','hidden','data-pair']});
 d.addEventListener('click',click,true);
 watcher.observe(root,{attributes:true,attributeFilter:['data-preview-zone','data-preview-clock']});
 w.addEventListener('resize',queue);
 const timer=w.setInterval(queue,30000);
 queue();
 return ()=>{
  d.querySelectorAll('[data-original-profile-label]').forEach(x=>{set(x,x.dataset.originalProfileLabel);delete x.dataset.originalProfileLabel});
  d.querySelectorAll('[data-profile-home] b img').forEach(x=>x.remove());
  d.querySelectorAll('[data-profile-letters]').forEach(x=>delete x.dataset.profileLetters);
  d.removeEventListener('input',queue,true);
  d.removeEventListener('ductura:profile-preview',receive);
  watcher.disconnect();w.cancelAnimationFrame(scheduled);w.clearInterval(timer);
  d.removeEventListener('click',click,true);w.removeEventListener('resize',queue);
  d.querySelectorAll('[data-study-device-info]').forEach(x=>x.remove());
  d.querySelectorAll('[data-study-unavailable]').forEach(x=>delete x.dataset.studyUnavailable);
  d.querySelectorAll('[data-study-hint]:not([data-study-hint=session])').forEach(x=>x.remove());
 };
}

let valuesWatch;
function settingValues(d,active){
 valuesWatch?.disconnect();releaseStudy?.();releaseStudy=null;
 if(!active)return;
 releaseStudy=settingsDetails(d);
 const root=d.documentElement;
 const render=()=>{
  const section=d.querySelector('dialog[open][aria-label="Korisničke postavke"] > div > section:not([hidden])');
  if(!section)return;
  section.toggleAttribute('data-study-appearance',section.querySelector('h2')?.textContent.trim()==='Izgled i personalizacija');
  const a=root.dataset;
  const style=d.defaultView.getComputedStyle(root);
  const bg=style.getPropertyValue('--student-background');
  const solid=bg.trim().match(/^linear-gradient\((#[0-9a-f]{6})ff,\s*\1ff\)/i)?.[1]?.toUpperCase();
  const backgroundName=solid?({'#000000':'Crna','#FFFFFF':'Bijela'}[solid]||solid):/url\(/i.test(bg)?'Slika':/gradient\(/i.test(bg)?'Gradijent':'';
  const scale=Number(style.getPropertyValue('--page-scale'));
  const accent=style.getPropertyValue('--accent').trim();
  for(const svg of section.querySelectorAll('[data-art=theme]')){
   const caption=svg.nextElementSibling?.textContent?.trim();
   if(caption==='Boje i akcenti')svg.dataset.summaryArt='palette';
   else if(svg.dataset.summaryArt==='palette')delete svg.dataset.summaryArt;
  }
  const values={
   'Tema':({dark:'Tamna',light:'Svijetla'})[a.theme],
   'Stil sučelja':a.look,
   'Tipografija':[a.face,a.textSize&&a.textSize+' %'].filter(Boolean).join(' · '),
   'Stakleni prozori':a.windowGlass==='glass'?'Uključeni':a.windowGlass==='off'?'Isključeni':'',
   'Animacije':({less:'Smanjene',off:'Isključene',normal:'Uključene'})[a.animation],
   'Primanje obavijesti':a.previewKinds,
   'Tihi sati':a.previewQuiet,
   'Sažetak obavijesti':a.previewDigest,
   'Prikaz obavijesti':a.notice,
   'Pozadina':backgroundName,
   'Veličina sučelja':scale>0?Math.round(scale*100)+' %':'',
   'Boje i akcenti':/^#[0-9a-f]{6}$/i.test(accent)?accent.toUpperCase():''
  };
  for(const row of section.querySelectorAll('button:has(>span[aria-hidden]:last-child)')){
   const name=row.querySelector(':scope > svg + span')?.firstChild?.textContent?.trim();
   const icon=row.querySelector(':scope > svg[data-art="theme"]');
   const mark={'Boje i akcenti':'palette','Prikaz obavijesti':'alerts'}[name];
   if(icon && mark)icon.dataset.summaryArt=mark;
   const value=values[name];
   if(value && row.dataset.currentValue!==value)row.dataset.currentValue=value;
   if(!value)delete row.dataset.currentValue;
  }
 };
 valuesWatch=new MutationObserver(render);
 valuesWatch.observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','open']});
 valuesWatch.observe(root,{attributes:true});
 render();
}
let currentDoc=null,releaseNext=null;
function dispose(){
 releaseNext?.();releaseNext=null;
 stepsWatch?.disconnect();panelEvents?.abort();
 valuesWatch?.disconnect();releaseStudy?.();releaseStudy=null;
 currentDoc=null;
}
function apply(d,variant){
 if(!d?.body)return;
 if(currentDoc!==d){
  dispose();currentDoc=d;
  const root=d.documentElement;
  root.dataset.previewProfileRole=roles.value;
  // These legacy switches are part of the accepted WEB renderer, independent of the next draft.
  root.dataset.settingsStudy='b';
  root.dataset.liveMotion='b';
  root.dataset.taskStudy=route.value===home?'b':'';
  const link=d.createElement('link');
  link.rel='stylesheet';link.href='/settings-study.css';link.id='settings-study';d.head.append(link);
  settingValues(d,true);
  taskPreview(d,route.value===home);
 }
 const root=d.documentElement;
 if(root.dataset.designVariant===variant)return;
 releaseNext?.();releaseNext=null;
 root.dataset.designVariant=variant;
 if(variant==='b'){
  const sheet=d.createElement('link');
  sheet.rel='stylesheet';sheet.href='/next.css';sheet.id='design-next';d.head.append(sheet);
  const cleanup=mountNext(d);
  releaseNext=()=>{sheet.remove();cleanup?.()};
 }
}
return {apply,dispose};
}
const primaryPane=designPane(),comparisonPane=designPane();
function setStudy(mode,launch=false){
 stopWatching();study=mode;studyBar.hidden=!mode;studyUrl();
 q('studyOpen').setAttribute('aria-expanded',String(!!mode));
 q('baseline').setAttribute('aria-pressed',String(mode==='a'));
 q('proposal').setAttribute('aria-pressed',String(mode==='b'));
 const d=frame.contentDocument;
 if(!d)return;
 const web=!(original&&!ref);
 if(web)primaryPane.apply(d,mode==='b'?'b':'a');
 else primaryPane.dispose();
 const activeTasks=taskStudy&&!!mode&&route.value===home&&web;
 q('tasks').setAttribute('aria-pressed',String(activeTasks));
 q('settings').setAttribute('aria-pressed',String(!taskStudy&&!accountView&&!!mode));
 q('account').setAttribute('aria-pressed',String(!taskStudy&&accountView&&!!mode));
 note.textContent=mode==='b'?'Postojeće':'Prethodna verzija';
 if(!web){note.textContent='Privatni v153 · izvornik';return;}
 if(mode&&launch&&!taskStudy)openSettings(accountView,look);
 syncBar();
}
q('studyOpen').onclick=()=>{
 if(!study)taskStudy=route.value===home&&!original;
 setStudy(study?'':'a',!study);
};
q('leaveStudy').onclick=()=>setStudy('');
q('baseline').onclick=()=>setStudy('a');
q('proposal').onclick=()=>setStudy('b');
function dismissTransient(){
 const d=frame.contentDocument;
 d?.querySelector('dialog[open] [aria-label="Zatvori pretragu"]')?.click();
 d?.querySelector('button[aria-label^="Obavijesti"][aria-expanded=true]')?.click();
}
q('tasks').onclick=()=>{
 dismissTransient();
 taskStudy=true;original=false;look=false;
 const d=frame.contentDocument;
 d?.querySelector('dialog[open][aria-label="Korisničke postavke"] [aria-label="Zatvori postavke"]')?.click();
 d?.querySelector('[data-center][data-open=true] [aria-label="Zatvori izbornik računa"]')?.click();
 if(route.value!==home||frame.src.includes('/local.html'))visit(home,'student','','ready');
 setStudy(study||'a');
};
function launch(account=false,appearance=false){
 dismissTransient();
 accountView=account;taskStudy=false;look=appearance;
 if(original&&!ref){original=false;study='b';render();return}
 setStudy('b');openSettings(account,appearance);
}
q('settings').onclick=()=>launch();
q('account').onclick=()=>launch(true);
function nativeTool(selector,title){
 dismissTransient();
 const d=frame.contentDocument;
 d.querySelector('dialog[open][aria-label="Korisničke postavke"] [aria-label="Zatvori postavke"]')?.click();
 d.querySelector('[data-center][data-open=true] [aria-label="Zatvori izbornik računa"]')?.click();
 requestAnimationFrame(()=>{
  const controls=[...d.querySelectorAll(selector)];
  const action=controls.find(b=>b.getClientRects().length)||controls[0];
  if(action)action.click();
  else document.dispatchEvent(new CustomEvent('live-note',{detail:'Na ovom ekranu nema opcije „'+title+'”.'}));
 });
}
syncBar=workspace({q,frame,route,roles,device,paths,label,compare:toggleCompare,
 study:()=>({active:!!ref,legacy,archive:!!bundle}),
 shortcuts:[
  ['tasks','Moji zadaci',()=>q('tasks').click()],
  ['account','Moj račun',()=>launch(true)],
  ['settings','Sve postavke',()=>launch()],
  ['look','Izgled',()=>launch(false,true)],
  ['alerts','Obavijesti',()=>nativeTool('button[aria-label^="Obavijesti"]','Obavijesti')],
  ['search','Pretraga',()=>nativeTool('button[aria-label="Pretraga"],button[aria-label="Pretraži"]','Pretraga')]
 ]});
visit(paths.includes(params.get('screen'))?params.get('screen'):home,params.get('role'),'',params.get('state'));

let scan=null;
q('stopAudit').onclick=()=>{if(scan)scan.cancel=true};
window.addEventListener('config-audit',async event=>{
 if(scan||study!=='b'||original||ref)return;
 const originalDevice=device.value,devices=event.detail==="all"?["1","2","3"]:[originalDevice];
 const initial=[route.value,roles.value,actual,phase.value,taskStudy,accountView];
 const run=scan={cancel:false},stop=q('stopAudit');
 stop.hidden=false;
 taskStudy=true;accountView=false;
 try{
  for(const size of devices)for(const [i,p] of paths.entries()){
   if(run.cancel||study!=='b'||original||ref)break;
   device.value=size;
   stop.textContent='Zaustavi · '+device.selectedOptions[0].text+' · '+(i+1)+' / '+paths.length;
   const loaded=await new Promise(resolve=>{
    const finish=()=>{clearTimeout(timer);resolve(true)};
    const timer=setTimeout(()=>{frame.removeEventListener('load',finish);resolve(false)},12000);
    frame.addEventListener('load',finish,{once:true});
    visit(p,initial[1],'','ready',false);
   });
   if(run.cancel)break;
   if(!loaded||route.value!==p)continue;
   for(let j=0;j<40&&!run.cancel&&route.value===p;j++){
    await new Promise(resolve=>setTimeout(resolve,250));
    const root=frame.contentDocument?.querySelector('#root');
    if(j>=4&&root?.innerText.trim()&&!root.querySelector('[aria-busy=true]')&&root.querySelector('button,a,input,main'))break;
   }
   if(!run.cancel&&study==='b'&&route.value===p&&frame.contentDocument?.querySelector('#root button,#root a,#root input,#root main'))document.dispatchEvent(new Event('config-measure'));
  }
 }finally{
  device.value=originalDevice;scan=null;stop.hidden=true;taskStudy=initial[4];accountView=initial[5];
  if(study==='b'&&!original&&!ref)visit(...initial.slice(0,4),false);
 }
});

if(!document.documentElement.hasAttribute('data-trio')){
 const {lab}=await import('./lab.js');
 lab({revision:data.sha,visit,frame,paths,label,rolesFor:choices,compare:()=>{if(!ref)toggleCompare(false)},
  docs:()=>[ref?.contentDocument?.querySelector('main>iframe')?.contentDocument||ref?.contentDocument,frame.contentDocument]});
 if(params.get('lab')==='1')q('labOpen').click();
}
