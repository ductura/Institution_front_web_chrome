import {targets} from './focus.js';
import {match} from './extended.js';

// Only report text on solid backgrounds. Translucent or photographic layers
// need a visual review and must not be counted as passing.
export function contrast(node){
 const rgb=s=>s.match(/^rgb\((\d+), (\d+), (\d+)\)$/)?.slice(1).map(Number);
 const luminance=c=>c.reduce((a,x,i)=>{
  const v=x/255;
  return a+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 },0);
 const view=node.ownerDocument.defaultView,style=view.getComputedStyle(node),fg=rgb(style.color);
 if(!fg)return null;
 let bg;
 for(let el=node;el;el=el.parentElement){
  const s=view.getComputedStyle(el);
  if(s.opacity!=='1'||s.filter!=='none'||s.mixBlendMode!=='normal')return null;
  if(bg)continue;
  if(s.backgroundImage!=='none')return null;
  if(s.backgroundColor!=='rgba(0, 0, 0, 0)'){
   bg=rgb(s.backgroundColor);if(!bg)return null;
  }
 }
 if(!bg)return null;
 const [a,b]=[luminance(fg),luminance(bg)].sort((x,y)=>x-y);
 const size=parseFloat(style.fontSize),limit=size>=24||(+style.fontWeight>=700&&size>=18.67)?3:4.5;
 return {ratio:(b+.05)/(a+.05),limit};
}

export function inspectScreen(d,extra,standard={},offset=23){
 const hits=[],issues=[];
 let unmeasured=0,checked=0;
 const real=e=>!e.closest('[data-examples]')&&e.getClientRects().length;
 const nodes=[...d.querySelectorAll(match('button,a,h1,h2,h3,p,label,li,span,small,td,th,div,[role=button]'))]
  .filter(e=>real(e)&&[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()));
 for(const el of nodes){
  const c=contrast(el);
  if(!c){unmeasured++;continue}
  checked++;
  if(c.ratio<c.limit)issues.push({element:el.localName,ratio:+c.ratio.toFixed(2),limit:c.limit});
 }
 const cache=new Map();
 extra.forEach(([,name,selector],i)=>{
  if(!cache.has(selector))cache.set(selector,[...d.querySelectorAll(match(selector))].filter(real));
  if(cache.get(selector).length)hits.push(i);
 });
 // Compare measurable CSS values with explicit global settings, separately from local variation.
 const deviations=[];
 extra.forEach(([,name,selector,prop,opts],i)=>{
  const index=standard[i+offset];
  if(index==null||index===''||prop.startsWith('@'))return;
  const raw=opts[+index],expected=typeof raw==='number'?raw+'px':raw;
  if(!/^[-.0-9]+(px|ms)?$/.test(expected))return;
  const number=v=>parseFloat(v)*(v.endsWith('s')&&!v.endsWith('ms')?1000:1);
  const bad=cache.get(selector).filter(el=>{
   const actual=d.defaultView.getComputedStyle(el).getPropertyValue(prop);
   return actual.split(/\s+/).some(x=>Math.abs(number(x)-number(expected))>.05);
  });
  if(bad.length)deviations.push({name,expected,count:bad.length});
 });
 const variations=[];
 for(const [selector,els] of cache){
  if(els.length<2)continue;
  const shapes=new Set(els.map(e=>{
   const style=d.defaultView.getComputedStyle(e);
   return [style.borderRadius,style.fontSize,style.padding].join('/');
  }));
  if(shapes.size>1)variations.push(extra.find(x=>x[2]===selector)[1].split(' · ')[0]+' ('+shapes.size+')');
 }
 return {hits,deviations,contrast:{checked,unmeasured,issues},variations};
}

function devices(make,btn,d){
 const dialog=make(document.body,'dialog');dialog.className='devices30';
 dialog.setAttribute('aria-label','Tri uređaja');
 const close=btn(dialog,'Zatvori',()=>dialog.close());
 const grid=make(dialog,'div');
 const observer=new ResizeObserver(()=>{
  for(const slot of grid.children){
   const f=slot.querySelector('iframe');
   f.style.transform='scale('+Math.min(slot.clientWidth/f.width,(slot.clientHeight-32)/f.height)+')';
  }
 });
 dialog.onclose=()=>{observer.disconnect();grid.replaceChildren()};
 return {
  open(){
   // Mirror only known, read-only view openers. Never replay arbitrary form events.
   const opener=['Filtri','Poredaj','Prikaz'].find(name=>
    d.querySelector('button[aria-label="'+name+'"][aria-expanded=true]')&&
    d.querySelector('[aria-label="Postavke popisa"]:popover-open'));
   const settings=d.querySelector('dialog[open][aria-label="Korisničke postavke"]');
   for(const [device,title,w,h] of [[1,'Računalo',1440,900],[2,'Tablet',820,1180],[3,'Mobitel',390,844]]){
    const slot=make(grid,'section');make(slot,'strong',title+' · '+w+' × '+h);
    const frame=make(slot,'iframe'),url=new URL(location.href);
    url.searchParams.set('device',device);url.searchParams.set('previewOnly','1');
    frame.title=title;frame.width=w;frame.height=h;frame.style.width=w+"px";frame.style.height=h+"px";frame.src=url.href;
    if(settings){url.searchParams.delete('tasks');url.searchParams.set('settings','b');frame.src=url.href}
    if(opener)frame.onload=()=>{
     let tries=0;
     function mirror(){
      if(!dialog.open||!frame.isConnected)return;
      const app=frame.contentDocument?.querySelector('main>iframe')?.contentDocument;
      const b=app?.querySelector('button[aria-label="'+opener+'"][aria-expanded=false]');
      if(b?.getClientRects().length){b.click();return}
      if(++tries<100)setTimeout(mirror,100);
      else slot.querySelector('strong').append(' · prikaz nedostupan');
     }
     mirror();
    };
    frame.inert=true;observer.observe(slot);
   }
   dialog.showModal();close.focus();
  },
  destroy(){observer.disconnect();dialog.remove()}
 };
}

export function studio({impact,comparison,ui,make,btn,d,pop,extra,defs,offset,records,read,change,set,scope,model,parse,replace,info,route,measure}){
 const wrap=make(ui,'details');wrap.className='tools30';make(wrap,'summary','3.0 · Vizualno uređivanje');
 ui.querySelector('.configActions').after(wrap);
 const display=devices(make,btn,d);
 const direct=btn(wrap,'Uredi samo odabrani element',()=>{
  if(!selected?.isConnected)return info('Prvo odaberi element.');
  pop.hidePopover();
  document.dispatchEvent(new CustomEvent('studio-inspect',{detail:selected}));
 });
 direct.hidden=true;direct.title='Privremena izmjena ovog elementa do ponovnog učitavanja.';
 const pick=btn(wrap,'Klikni i uredi',()=>{if(!document.getElementById('inspectbar').hidden)document.getElementById('inspect').click();pop.hidePopover();picking=true;d.body.classList.add('picking30')});
 btn(wrap,'Tri uređaja',display.open);
 let sample;
 btn(wrap,'Primjeri komponenti',()=>{
  pop.hidePopover();
  if(!sample?.isConnected)sample=specimens(d);
 });
 const hint=make(wrap,'p','Odaberi element u prikazu B. Esc prekida odabir.');
 const field=make(wrap,'select'),value=make(wrap,'select');
 field.setAttribute('aria-label','Svojstvo elementa');value.setAttribute('aria-label','Nova vrijednost');
 const scopeNote=make(wrap,'p');
 const apply=btn(wrap,'Primijeni na slične',()=>set(+field.value,value.value,scope().value));
 value.onchange=()=>{
  const i=+field.value;
  if(comparison.open(i,value.value,scope().value,selected))value.value=read()[i];
 };
 const lock=btn(wrap,'Zaključaj svojstvo',()=>{
  const i=+field.value;
  change(()=>{const m=model();m.locks??={};if(i in m.locks)delete m.locks[i];else m.locks[i]=read()[i]},'Ažurirano zaključavanje u B.');
 });
 make(wrap,'strong','3.2 · Kontrast i odstupanja');
 const summary=make(wrap,'p');
 const warning=make(ui,'p','','warning32');
 warning.hidden=true;warning.setAttribute('role','status');ui.prepend(warning);
 let timer;
 function schedule(){
  clearTimeout(timer);
  timer=setTimeout(()=>{if(pop.matches(':popover-open')&&d.defaultView)measure()},350);
 }
 const observe=new MutationObserver(schedule);
 function watch(){
  observe.disconnect();
  if(pop.matches(':popover-open')){
   observe.observe(d.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class','style','open','hidden']});
   schedule();
  }
 }
 pop.addEventListener('toggle',watch);watch();

 btn(wrap,'Provjeri kontrast i odstupanja',measure);
 const title=make(wrap,'input');title.placeholder='Naziv verzije';title.maxLength=60;title.setAttribute('aria-label',title.placeholder);
 const versions=make(wrap,'select');versions.setAttribute('aria-label','Verzije dizajna');
 const key='ductura.studio30.versions';
 const list=()=>JSON.parse(localStorage.getItem(key)||'[]');
 function reload(){
  versions.replaceChildren(new Option('Odaberi verziju',''));
  try{list().forEach((v,i)=>versions.add(new Option(v.title+' · '+v.date,i)))}catch{info('Verzije nisu dostupne.')}
 }
 btn(wrap,'Spremi verziju',()=>{
  if(!title.value.trim())return info('Upiši naziv verzije.');
  try{
   const items=list();items.push({title:title.value.trim(),date:new Date().toLocaleString('hr'),data:model()});
   localStorage.setItem(key,JSON.stringify(items));reload();versions.value=String(items.length-1);title.value='';info('Spremljen cijeli profil B u ovom pregledniku.');
  }catch{info('Verzija nije spremljena. Provjeri lokalnu pohranu.')}
 });
 btn(wrap,'Vrati verziju',()=>{
  if(!versions.value)return info('Odaberi verziju.');
  try{const data=parse(list()[+versions.value].data);change(()=>replace(data),'Verzija vraćena. Dostupno je poništavanje.')}catch{info('Neispravna verzija.')}
 });
 reload();
 let picking=false,selected=null;
 const stop=()=>{picking=false;d.body.classList.remove('picking30')};
 function cancel(e){if(picking&&e.key==='Escape'){stop();pop.showPopover();pick.focus()}}
 function choose(e){
  if(!picking)return;
  e.stopImmediatePropagation();e.preventDefault();stop();
  selected=e.target;populate();pop.showPopover();field.focus();
 }
 function populate(){
  direct.hidden=!selected;
  field.replaceChildren();
  defs.forEach(([,name],i)=>{
   const s=extra[i-offset]?.[2]||targets[i];
   const clean=s.replace(/:(hover|active|focus-visible)\b/g,'')||'button,input,a,textarea,select';
   if(!selected||selected.closest(match(clean)))field.add(new Option(name,i));
  });
  for(const control of [field,value,apply,lock,scopeNote])control.hidden=!field.length;
  if(!field.length){hint.textContent='Za ovaj element dostupno je privremeno uređivanje. Zaštićena područja ne nasljeđuju grupne promjene.';return}
  const first=[...field.options].find(o=>+o.value>=offset&&selected?.matches(match(extra[+o.value-offset][2])))||[...field.options].find(o=>+o.value>=offset);
  if(first)field.value=first.value;
  if(selected){
   const c=contrast(selected);
   hint.textContent=selected.localName+' · '+(c?'Kontrast '+c.ratio.toFixed(2)+' : 1 · cilj '+c.limit:'Kontrast provjeri vizualno')+' · uključena svojstva nadređenih elemenata.';
  }
  refresh();
 }
 btn(wrap,'Sva svojstva',()=>{selected=null;hint.textContent='Sve dostupne postavke';populate()});
 function refresh(){
  if(!field.length)return;
  const i=+field.value,locked=i in (model().locks||{});
  value.replaceChildren(...defs[i][2].map(([v,n])=>new Option(n,v)));value.value=read()[i];
  apply.disabled=value.disabled=locked;lock.textContent=locked?'Otključaj svojstvo':'Zaključaj svojstvo';
  if(!wrap.open)return;
  const selector=extra[i-offset]?.[2]||targets[i];
  const count=selector?[...d.querySelectorAll(match(selector))].filter(n=>n.getClientRects().length).length:null;
  scopeNote.textContent=scope().selectedOptions[0].text+' · '+(selector?count+' vidljivih podudaranja':'Zajednička postavka')+' · '+impact(i,scope().value);

 }
 wrap.ontoggle=()=>{if(wrap.open)refresh()};field.onchange=refresh;scope().addEventListener('change',refresh);populate();
 d.addEventListener('click',choose,true);d.addEventListener('keydown',cancel,true);document.addEventListener('keydown',cancel,true);
 return {refresh(){refresh();schedule()},report({contrast:c,variations:v,deviations,exceptions}){
  warning.hidden=!c.issues.length&&!deviations.length;
  warning.textContent='Slab kontrast · '+c.issues.length+'   /   Odstupanja od standarda · '+deviations.length;
  summary.textContent='Kontrast · '+c.issues.length+' ispod praga od '+c.checked+' provjerenih, '+c.unmeasured+' za ručni pregled. '+c.issues.slice(0,4).map(x=>x.element+' '+x.ratio+':1').join(', ')+' Različiti razmaci, fontovi ili kutovi · '+(v.slice(0,6).join(', ')||'nema')+'.';
  summary.textContent+=' Odstupanja od zadanih mjera · '+(deviations.map(x=>x.name+' ('+x.count+', cilj '+x.expected+')').join(', ')||'nema')+'. Iznimke · '+exceptions.length+'.';
 },destroy(){clearTimeout(timer);observe.disconnect();pop.removeEventListener('toggle',watch);stop();sample?.remove();display.destroy();d.removeEventListener('click',choose,true);d.removeEventListener('keydown',cancel,true);document.removeEventListener('keydown',cancel,true)}};
}

// Isolated examples keep conditional surfaces available even on empty routes.
function specimens(d){
 const box=d.createElement('dialog');
 box.setAttribute('aria-label','Primjeri komponenti');
 box.setAttribute('data-examples','');
 box.innerHTML=`<style>
 [data-examples]{color-scheme:dark;background:#15191f;color:#f2f6ff;width:min(93vw,640px);max-height:85dvh;border:1px solid #fff3;border-radius:20px;padding:20px;font:14px/1.5 system-ui}
 [data-examples]::backdrop{background:#0007;backdrop-filter:blur(8px)}
 [data-examples] :is(button,input){background:#292f39;color:inherit;padding:8px 12px;border:1px solid #fff2;border-radius:9px}
 [data-examples] :is(header,[role=toolbar]){display:flex;align-items:center;justify-content:space-between;gap:8px}
 [data-examples] :is(article,table,form,[data-empty],[data-chart],[role=menu]){margin:12px 0;padding:12px;border-radius:12px;background:#ffffff09}
 [data-examples] [data-auto-grid]{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
 [data-examples] [data-avatar]{display:inline-grid;place-items:center;width:40px;height:40px;border-radius:50%;background:#265892;position:relative}
 [data-examples] [data-presence]{position:absolute;right:0;bottom:0;background:#42bf8d;border-radius:50%;height:10px;width:10px}
 [data-examples] table{width:100%;text-align:left}
 [data-examples] [data-toaster]{display:flex;flex-direction:column;gap:6px;z-index:5;pointer-events:none}
 [data-examples] [data-toast]{padding:6px 12px;background:#255b88;color:white;border-radius:10px}
 [data-examples] [data-loading-placeholder]{min-height:12px;background:#65798b;border-radius:8px}
 [data-examples] [role=tooltip]{display:block;background:#2c3948;padding:8px 12px;border-radius:10px}
 </style>
 <header><strong>Primjeri · prijedlog B</strong><button aria-label="Zatvori" type="button">× Zatvori</button></header>
 <div data-auto-grid><article><span data-avatar>IP<i data-presence="online"></i></span> Ivana <br><span data-status>U izradi</span></article>
 <article><span data-priority>Visok prioritet</span><br><button data-date aria-selected="true">15</button> <span data-event>Rok</span></article></div>
 <div role="toolbar"><button aria-haspopup="menu" aria-expanded="false">Prikaz</button><button data-test-toast>Obavijest</button><button data-help>Savjet</button></div>
 <div role="menu" hidden><button role="menuitem">Mreža</button> <button role="menuitem">Popis</button></div>
 <div hidden><span role="tooltip">Odaberi prikaz sadržaja</span></div>
 <table><thead><tr><th>Zadatak</th><th>Rok</th></tr></thead><tbody><tr><td>Sažetak</td><td>Petak</td></tr><tr><td>Izvještaj</td><td>Subota</td></tr></tbody></table>
 <form><label>Naziv <input aria-invalid="true" placeholder="Naziv rada"></label><small role="alert">Unesi naziv rada.</small></form>
 <section><button disabled>Nedostupno</button> <button aria-pressed="true">Odabrano</button>
 <p draggable="true">Povuci stavku</p><div data-drop-target>Mjesto ispuštanja</div>
 <label>Gustoća <input type="range" min="0" max="10" value="6"></label>
 <p><mark>Rezultat</mark> pretrage · <kbd>Ctrl</kbd> + <kbd>K</kbd></p>
 <span data-attachment>Prilog.pdf</span> · <span data-counter>28 / 120</span>
 <p><span aria-current="step">Korak 2 od 3</span> <progress max="3" value="2"></progress></p></section>
 <div data-loading-placeholder></div><div data-empty><svg viewBox="0 0 64 32" width="160"><path d="M12 9h15l4 4h21v14H12Z" fill="#489eff"/></svg><p>Još nema skica.</p><button>Nova skica</button></div>
 <div data-chart><svg viewBox="0 0 200 60" width="100%"><rect data-series="0" x="20" y="12" width="52" height="48" fill="#489eff"/><rect data-series="1" x="96" y="24" width="52" height="36" fill="#347ac2"/><path d="M5 32L46 4L120 12L186 6" fill="none" stroke="white"/></svg><div data-legend>Započeto · predano</div></div><div data-toaster></div>`;
 const q=s=>box.querySelector(s);
 const draggable=q('[draggable]'),drop=q('[data-drop-target]');
 draggable.ondragstart=()=>draggable.dataset.dragging='true';
 draggable.ondragend=()=>delete draggable.dataset.dragging;
 drop.ondragover=e=>e.preventDefault();
 drop.ondrop=e=>{e.preventDefault();if(draggable.dataset.dragging)drop.append(draggable)};
 q('header button').onclick=()=>box.close();
 q('form').onsubmit=e=>e.preventDefault();
 q('[aria-haspopup]').onclick=e=>{
  const menu=q('[role=menu]');menu.hidden=!menu.hidden;
  e.currentTarget.setAttribute('aria-expanded',String(!menu.hidden));
 };
 q('[role=menu]').onclick=e=>{
  if(!e.target.matches('button'))return;
  q('[data-auto-grid]').style.gridTemplateColumns=e.target.textContent==='Popis'?'1fr':'';
  q('[aria-haspopup]').click();
 };
 q('[data-help]').onclick=()=>{const el=q('[role=tooltip]').parentElement;el.hidden=!el.hidden};
 q('[data-empty] button').onclick=()=>q('input').focus();
 q('[data-date]').onclick=e=>e.target.setAttribute('aria-selected',String(e.target.getAttribute('aria-selected')!=='true'));
 q('[data-test-toast]').onclick=()=>{
  const area=q('[data-toaster]'),message=d.createElement('div');
  message.dataset.toast='';message.textContent='Spremljeno · primjer '+(area.childElementCount+1);
  if(area.childElementCount>=3)area.firstChild.remove();
  area.append(message);
 };
 box.onclose=()=>box.remove();
 d.getElementById('root').append(box);box.showModal();
 return box;
}
