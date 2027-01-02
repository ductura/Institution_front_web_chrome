import {match,renderRules} from './extended.js';

const row='li[data-kind]>button[id^=mz-],.sectionLink,.pfSetting';
const dialog='dialog[open],[role=dialog],[role=alertdialog],.appearancePanel';
export const targets=['[aria-pressed=true],a[href],button[aria-haspopup=dialog]', 'h1,h2,p,button',
 'svg[data-art],.sectionLink>svg,.pfSetting>svg', 'li[data-kind]+li[data-kind],.pfSetting+.pfSetting',row,
 'button','button',row,row,'button','button,input,a[href]','[role=switch],input[type=checkbox]',
 '[role=menu],summary','[role=tabpanel],main h1','dialog[open],.appearancePanel','[role=tab],li[data-kind]',
 dialog,dialog,dialog,':is('+dialog+',[popover][aria-label="Postavke popisa"])>header',':is('+dialog+',[popover][aria-label="Postavke popisa"])>header',dialog,':is('+dialog+',[popover][aria-label="Postavke popisa"])>header button[aria-label^="Zatvori"]'];

// Copy the mounted state without running the application or any embedded page twice.
export async function snapshot(d,slot,sheet){
 const frame=document.createElement('iframe');
 frame.sandbox='allow-same-origin';frame.inert=true;frame.setAttribute('aria-hidden','true');
 frame.style.width=d.defaultView.innerWidth+'px';frame.style.height=d.defaultView.innerHeight+'px';
 slot.prepend(frame);
 const doc=frame.contentDocument,head=doc.head,base=doc.createElement('base');
 base.href=d.baseURI;head.append(base);
 for(const a of d.documentElement.attributes)doc.documentElement.setAttribute(a.name,a.value);
 const loads=[];let rules;
 for(const el of d.head.querySelectorAll('style,link[rel=stylesheet]')){
  const copy=doc.importNode(el,true);
  if(el===sheet)rules=copy;
  if(el.localName==='link')loads.push(new Promise((resolve,reject)=>{
   copy.onload=resolve;copy.onerror=()=>reject(Error('stylesheet'));
  }));
  head.append(copy);
 }
 const body=doc.importNode(d.body,true);
 const originals=[...d.body.querySelectorAll('*')],copies=[...body.querySelectorAll('*')];
 const map=new Map(),restore=[];
 copies.forEach((c,i)=>{
  const src=originals[i];map.set(src,c);
  if(c.matches('script,iframe,object,embed,video,audio,link,meta,base')){c.remove();return}
  for(const name of c.getAttributeNames())if(name.startsWith('on'))c.removeAttribute(name);
  if(c.matches('select'))c.selectedIndex=src.selectedIndex;
  if(c.matches('input[type=password]')){c.value='';c.removeAttribute('value')}
  if(src.scrollTop||src.scrollLeft)restore.push(()=>c.scrollTo(src.scrollLeft,src.scrollTop));
  if(src.matches(':modal'))restore.push(()=>{c.removeAttribute('open');c.showModal()});
  if(src.matches(':popover-open'))restore.push(()=>c.showPopover());
 });
 doc.body.replaceWith(body);
 const style=doc.createElement('style');head.append(style);
 style.textContent='*{scroll-behavior:auto!important;transition:none!important;animation-duration:0s!important;animation-delay:0s!important}';
 await Promise.all(loads);
 if(!frame.isConnected)return;
 for(const fn of restore)fn();
 // A transformed iframe can lose Chromium's backdrop filter along tile seams.
 // Blur the underlying layers in the inert copy, keeping the dialog sharp.
 const modal=doc.querySelector(':modal[aria-label="Korisničke postavke"]');
 if(modal&&doc.defaultView.getComputedStyle(modal,'::backdrop').backdropFilter!=='none'){
  for(let el=modal;el!==body;el=el.parentElement){
   for(const sibling of el.parentElement.children){
    if(sibling!==el&&sibling instanceof doc.defaultView.HTMLElement&&!sibling.matches('dialog,style,link'))
     sibling.style.setProperty('filter','blur(var(--p23-blur,19px))','important');
   }
  }
  style.textContent+='html[data-design-variant=b][data-settings-study=b] #root dialog[open][aria-label="Korisničke postavke"]:modal::backdrop{backdrop-filter:none!important}';
 }
 doc.defaultView.scrollTo(d.defaultView.scrollX,d.defaultView.scrollY);
 return {frame,doc,map,rules,slot};
}

export function position(pair,source,spacing,corner){
 const rects=pair.map(p=>{
  const target=p.map.get(source),r=target.getBoundingClientRect();
  if(corner)return {x:r.right-Math.min(r.width,198),y:r.y,width:Math.min(r.width,198),height:Math.min(r.height,104)};
  if(!spacing||!target.previousElementSibling)return r;
  const prev=target.previousElementSibling.getBoundingClientRect();
  if(!prev.height||prev.bottom>r.top+1)return r;
  return {x:r.x,y:prev.top,width:r.width,height:r.bottom-prev.top};
 });
 const scale=Math.min(1.7,...pair.flatMap(({slot},i)=>[
  (slot.clientWidth-34)/Math.max(1,rects[i].width),(slot.clientHeight-34)/Math.max(1,rects[i].height)]));
 pair.forEach(({frame,slot},i)=>{
  const r=rects[i],w=slot.clientWidth,h=slot.clientHeight;
  const x=(w-r.width*scale)/2,y=(h-r.height*scale)/2;
  frame.style.transform='translate('+(x-r.x*scale)+'px,'+(y-r.y*scale)+'px) scale('+scale+')';
  const l=x-4,t=y-4,b=h-t,a=w-l;
  const strips=[[0,0,h-t,0],[b,0,0,0],[t,w-l,h-b,0],[t,0,h-b,a]];
  slot.querySelectorAll('i').forEach((el,k)=>el.style.inset=strips[k].map(v=>v+'px').join(' '));
 });
}

export function focusPreview({d,make,btn,pop,action,defs,extra,offset,sheet,keys,panelFields,curves,starts,scope,read,preview,set,impact,contrast}){
 let enabled=true,current=null;
 const toggle=btn(action,'Usporedi promjene',()=>{enabled=!enabled;toggle.setAttribute('aria-pressed',String(enabled))});
 toggle.className='compareMode';toggle.setAttribute('aria-pressed','true');
 function open(i,v,key,selected=null){
  if(!enabled)return false;
  const old=read(),[,name,options]=defs[i],rule=extra[i-offset];
  const selector=(rule?.[2]||targets[i]).replace(/:(hover|active|focus-visible)\b/g,'');
  const matchSelector=match(selector===':focus-visible'||!selector?'button,a[href],input,select,textarea':selector);
  const spacing=i===3||rule?.[3]==='margin-top';
  const corner=i===21;
  const preferred=selected?.isConnected&&selected.closest(matchSelector);
  const visible=n=>{
   const r=n.getBoundingClientRect();
   return r.width>2&&r.height>2&&r.right>0&&r.bottom>0&&r.top<d.defaultView.innerHeight&&r.left<d.defaultView.innerWidth&&n.checkVisibility({visibilityProperty:true});
  };
  const nodes=[...d.querySelectorAll(matchSelector)].filter(visible);
  const modal=[...d.querySelectorAll(':modal')].at(-1);
  if(modal&&!modal.contains(preferred||null)){
   for(let j=nodes.length-1;j>=0;j--)if(!modal.contains(nodes[j]))nodes.splice(j,1);
  }
  if(preferred&&nodes.includes(preferred))nodes.unshift(...nodes.splice(nodes.indexOf(preferred),1));
  else nodes.sort((a,b)=>Number(!!b.closest(':modal,:popover-open'))-Number(!!a.closest(':modal,:popover-open')));
  const savedFocus=document.activeElement,top=pop.scrollTop;
  const box=current=make(document.body,'dialog',null,'focus31');
  box.setAttribute('aria-label','Usporedba promjene');
  const bar=make(box,'div',null,'bar31');make(bar,'h2',name);
  btn(bar,'× Zatvori',()=>box.close());
  const grid=make(box,'div',null,'pair31');
  const slots=['Sada','Nakon promjene'].map((title,index)=>{
   const fig=make(grid,'figure'),cap=make(fig,'figcaption');make(cap,'b',title);
   if(!index)make(cap,'span',options.find(o=>o[0]===old[i])?.[1]);
   const slot=make(fig,'div',null,'crop31');for(let k=0;k<4;k++)make(slot,'i');
   return slot;
  });
  const choice=make(grid.querySelector('figure:last-child figcaption'),'select');
  choice.setAttribute('aria-label','Vrijednost za usporedbu');
  for(const [id,title] of options)choice.add(new Option(title,id));
  choice.value=v;
  const note=make(box,'p','Pripremam usporedbu…');note.setAttribute('role','status');
  make(box,'small',impact(i,key),'impact32');
  const foot=make(box,'footer'),nav=make(foot,'span');
  let pair,index=0;
  const back=btn(nav,'‹',()=>step(-1)),count=make(nav,'small'),next=btn(nav,'›',()=>step(1));
  back.setAttribute('aria-label','Prethodni primjer');next.setAttribute('aria-label','Sljedeći primjer');
  nav.hidden=nodes.length<2;
  const replay=btn(foot,'Ponovi',()=>draw());replay.hidden=!(i>=5&&i<=15&&i!==10&&i!==7);
  btn(foot,'Odustani',()=>box.close());
  const apply=btn(foot,'Primijeni',()=>{set(i,choice.value,key);box.close()});apply.className='save31';
  const observer=new ResizeObserver(align);
  function align(){
   if(!box.open||!pair||!box.isConnected)return;
   position(pair,nodes[index],spacing,corner);
  }
  box.onclose=()=>{
   observer.disconnect();box.remove();current=null;
   if(pop.isConnected&&!pop.hidden&&sheet.isConnected){pop.showPopover();savedFocus?.focus({preventScroll:true});pop.scrollTop=top}
  };
  function step(delta){index=(index+delta+nodes.length)%nodes.length;draw()}
  const prefix=scope.selectedOptions[0].text.replace(/^\d+\.\d+ · /,'')+' · ';
  function draw(){
   const values=preview(i,choice.value,key);
   apply.disabled=choice.value===old[i];
   if(!pair)return;
   count.textContent=(index+1)+' / '+nodes.length;
   const source=nodes[index],after=pair[1],root=after.doc.documentElement;
   if(i<5){if(values[i]==='0')delete root.dataset[keys[i]];else root.dataset[keys[i]]=values[i]}
   if(i>=16&&i<offset){const [k,,unit]=panelFields[i-16];root.style.setProperty('--p23-'+k,values[i]+unit)}
   const reduced=d.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches;
   const stop=values[5]==='Instant'||values[6]!=='Prati sustav'||reduced;
   after.rules.textContent=renderRules(after.doc,extra,values.slice(offset),stop).css;
   pair.forEach(({doc,map,rules},n)=>{
    const el=map.get(source),vals=n?values:old;
    for(const prev of doc.querySelectorAll('[data-spot31]')){prev.removeAttribute('data-spot31');if(rule?.[3]==='border-radius'||i===21||i===22)prev.style.removeProperty('outline')}
    el.dataset.spot31='';
    if(rule?.[3]==='border-radius'||i===21||i===22)el.style.setProperty('outline','1px solid #6baaffaa','important');
    if(rule&&/:(hover|active|focus-visible)/.test(rule[2]))rules.textContent=rules.textContent.replaceAll(rule[2],selector+'[data-spot31]');
    const sim=doc.getElementById('sim31')||doc.head.appendChild(doc.createElement('style'));sim.id='sim31';
    const ring=defs[10][2].findIndex(x=>x[0]===vals[10]);
    sim.textContent=i===10||rule?.[2]===':focus-visible'?'#root [data-spot31]{outline:'+(2+ring%3)+'px '+(ring>=3&&ring<6?'double':'solid')+' '+(ring>=6?'CanvasText':'var(--accent,#55acff)')+'!important;box-shadow:'+(ring>=3?'0 0 0 3px Canvas':'none')+'!important}':
     i===7?'#root [data-spot31]{background-color:color-mix(in srgb,var(--accent,#55acff) '+vals[i]+'%,transparent)!important}':'';
    if(!replay.hidden){
     const idx=defs[5][2].findIndex(x=>x[0]===vals[5]);
     const ms=Number(vals[i<=6?14:i]);
     el.getAnimations().forEach(a=>a.cancel());
     if(ms&&!reduced&&vals[6]!=='Isključeno'&&vals[5]!=='Instant'){
      const first=i===8?{backgroundColor:'var(--accent,#55acff)'}:i===9?{filter:'brightness(.7)'}:starts[idx];
      if(vals[6]==='Prati sustav')el.animate([first,{}],{duration:ms,easing:curves[idx]});
     }
    }
   });
   align();
   requestAnimationFrame(align);
   setTimeout(align,300);
   for(const p of pair)p.doc.fonts.ready.then(align);
   const css=pair.map(p=>p.doc.defaultView.getComputedStyle(p.map.get(source)));
   const prop=rule?.[3]||['color','font-family','filter','margin-top','min-height'][i];
   const diff=prop&&!prop.startsWith('@')&&i!==2?css.map(s=>s.getPropertyValue(prop)):null;
   note.textContent=prefix+(choice.value!==''&&values[i]!==choice.value?'Uža iznimka ima prednost.':diff&&diff[0]===diff[1]?'Na ovom primjeru nema vidljive promjene.':!replay.hidden?'Primjer animacije.':rule?.[3].startsWith('@')?'Statični prikaz. Provjeri ponašanje nakon primjene.':'Promjena još nije spremljena.');
   const result=contrast(after.map.get(source));
   if(result&&result.ratio<result.limit)note.textContent+=' Slab kontrast '+result.ratio.toFixed(2)+':1 · cilj '+result.limit+':1.';
  }
  choice.onchange=draw;
  box.showModal();
  if(!nodes.length){
   grid.hidden=true;bar.after(choice);replay.hidden=true;
   note.textContent=prefix+'Na ekranu nema vidljivog primjera. Otvori odgovarajući dio ili odaberi Primjeri komponenti u 3.0.';
   draw();return true;
  }
  apply.disabled=true;choice.disabled=true;nav.hidden=true;replay.disabled=true;
  Promise.all(slots.map(slot=>snapshot(d,slot,sheet))).then(async views=>{
   if(!box.open)return;
   pair=views;choice.disabled=false;nav.hidden=nodes.length<2;replay.disabled=false;draw();observer.observe(slots[0]);
   await Promise.all(views.map(p=>p.doc.fonts.ready));
   align();
  }).catch(()=>{if(box.open){note.textContent='Prikaz nije dostupan. Zatvori i pokušaj ponovno.';apply.disabled=true}});
  return true;
 }
 return {open,destroy(){if(current){current.onclose=null;current.close();current.remove()}}};
}

