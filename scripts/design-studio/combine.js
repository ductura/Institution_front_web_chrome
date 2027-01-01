import {contrast} from './studio.js';

// Measure rendered text only. Never count an unknown backdrop as passing contrast.
function measure(app,match){
 const issues=new Map(),root=app.documentElement,w=app.defaultView;
 let skipped=0,checked=0;
 if(root.scrollWidth>root.clientWidth+2)issues.set('page','Sadržaj je širi od ekrana.');
 for(const el of app.querySelectorAll(match('button,a,h1,h2,h3,label,span,p,small,th,td,[role=button]'))){
  const text=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join(' ').trim();
  if(!text||el.closest('[hidden],[inert],[aria-hidden=true]'))continue;
  const r=el.getBoundingClientRect();
  if(r.width<3||r.height<3||r.bottom<0||r.top>w.innerHeight||r.right<0||r.left>w.innerWidth)continue;
  const style=w.getComputedStyle(el);
  if(style.visibility!=='visible'||style.opacity==='0')continue;
  const name='„'+text.slice(0,42)+(text.length>42?'…':'')+'”';
  const c=contrast(el);
  if(c){
   checked++;
   if(c.ratio<c.limit)issues.set('contrast'+text,name+' · slab kontrast ('+c.ratio.toFixed(1)+' : 1, potrebno '+c.limit+' : 1).');
  }else skipped++;
  if(el.clientWidth&&el.scrollWidth>el.clientWidth+2&&['clip','hidden'].includes(style.overflowX)&&style.textOverflow!=='ellipsis')
   issues.set('width'+text,name+' · tekst izlazi iz širine elementa.');
  if(el.clientHeight&&el.scrollHeight>el.clientHeight+3&&['clip','hidden'].includes(style.overflowY)&&style.webkitLineClamp==='none')
   issues.set('height'+text,name+' · provjeri visinu i razmak redaka.');
 }
 return {issues,checked,skipped};
}

export function combinedReview({dock,dialog,route,merged,theme,sizes,devices,names,model,device,match}){
 const panel=document.createElement('dialog');panel.id='combined43';panel.setAttribute('aria-label','Usporedba svih odabira');
 panel.innerHTML=`
 <div class="title43"><strong>Usporedi sve</strong><button class="return43">Natrag na odabire</button></div>
 <div class="bar43"><select aria-label="Ekran za usporedbu"></select><select aria-label="Uređaj za usporedbu"></select><button class="zoom43">100 %</button></div>
 <div class="stage43"><span role="status">Učitavanje ekrana…</span></div>
 <div class="switch43"><button>Sada</button><button>Svi odabiri</button></div>
 <details><summary aria-live="polite">Provjeravam kompatibilnost…</summary><ul></ul><p></p></details>`;
 const q=s=>panel.querySelector(s),stage=q('.stage43'),path=q('select'),size=q('select+select'),busy=q('.stage43 span');
 const [old,next]=panel.querySelectorAll('.switch43 button');
 let frame,app,after=true,zoom=false,timeout,watch,baseline,scanTimer,sequence=0;
 let trial={};
 const editor=dock(panel,()=>+size.value,edits=>{trial=edits;apply(true)});
 q('.bar43').after(editor.bar);
 const values=()=>({...merged(+size.value),...trial});
 const fit=()=>{
  if(!frame)return;
  const [width,height]=sizes[+size.value],k=zoom?1:Math.min(stage.clientWidth/width,stage.clientHeight/height,1);
  Object.assign(frame.style,{width:width+'px',height:height+'px',transform:'scale('+k+')',left:Math.max(0,(stage.clientWidth-width*k)/2)+'px',top:Math.max(0,(stage.clientHeight-height*k)/2)+'px'});
  stage.style.overflow=zoom?'auto':'hidden';
  q('.zoom43').textContent=zoom?'Prilagodi':'100 %';
  if(!zoom)stage.scrollTo(0,0);
 };
 const resize=new ResizeObserver(fit);
 function report(){
  if(!app?.defaultView||!app.querySelector('#root *'))return;
  const {issues,checked,skipped}=measure(app,match),v=values();
  const messages=[];
  if(after){
   for(const [id,value] of Object.entries(v)){
    const lock=model().locks?.[id];
    if(lock!=null&&lock!==value)messages.push(names[id]+' · odabir se razlikuje od zaključanog pravila.');
   }
   if((v[5]==='Instant'||v[6]==='Isključeno')&&Object.keys(v).some(k=>+k>=8&&+k<=15&&+k!==10))
    messages.push('Isključene animacije mogu prikriti odabrana trajanja prijelaza.');
  }
  for(const [key,text] of issues)messages.push((after&&baseline?.has(key)?'Vidljivo i prije · ':'')+text);
  const title=q('summary');
  title.textContent=(after?(Object.keys(trial).length?'Probni izgled':'Svi odabiri'):'Sada')+' · '+(messages.length?'Upozorenja ('+messages.length+')':checked?'Bez uočenih problema':'Kontrast nije moguće procijeniti');
  title.dataset.warning=String(!!messages.length);
  q('ul').replaceChildren();
  for(const message of messages){const item=document.createElement('li');item.textContent=message;q('ul').append(item)}
  q('p').textContent='Vidljivi dio ekrana · provjeren kontrast za '+checked+' tekstova. Neizmjereno zbog podloge ili efekata · '+skipped+'. Provjeri i otvorene dijaloge.';
 }
 function schedule(){
  clearTimeout(scanTimer);scanTimer=setTimeout(report,380);
 }
 function apply(on){
  after=on;
  old.setAttribute('aria-pressed',String(!on));next.setAttribute('aria-pressed',String(on));
  if(!app)return;
  frame.contentDocument.dispatchEvent(new CustomEvent('appearance-trial',{detail:{...on?values():{},theme:theme()}}));
  q('summary').textContent='Provjeravam kompatibilnost…';schedule();
 }
 function stop(){
  sequence++;watch?.disconnect();clearTimeout(timeout);clearTimeout(scanTimer);
  app?.removeEventListener('scroll',schedule,true);app=null;baseline=null;
 }
 function load(){
  trial={};editor.clear();stop();frame?.remove();frame=document.createElement('iframe');frame.title='Cijeli ekran sa svim odabirima';
  const url=new URL('/',location.href);
  url.search=new URLSearchParams({tasks:'b',trial:'1',previewOnly:'1',device:size.value,role:document.getElementById('role').value,screen:path.value,theme:theme()});
  busy.hidden=false;busy.textContent='Učitavanje ekrana…';
  old.disabled=next.disabled=true;zoom=false;
  q('summary').textContent='Provjeravam kompatibilnost…';q('ul').replaceChildren();q('p').textContent='';
  frame.addEventListener('trial-ready',e=>{
   if(e.target!==frame)return;
   stop();const token=sequence,doc=frame.contentDocument;
   path.value=doc.getElementById('route').value;
   const content=doc.querySelector('main>iframe').contentDocument;
   const start=performance.now();
   function ready(){
    if(token!==sequence)return;
    if(!content.querySelector('#root button,#root a,#root h1,#root input')){
     if(performance.now()-start<12000){timeout=setTimeout(ready,120);return}
     busy.hidden=true;q('summary').textContent='Nema sadržaja za provjeru.';return;
    }
    app=content;baseline=measure(app,match).issues;
    old.disabled=next.disabled=false;busy.hidden=true;apply(after);
    watch=new MutationObserver(schedule);
    watch.observe(app.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['open','hidden','aria-expanded','data-open']});
    app.addEventListener('scroll',schedule,true);
   }
   timeout=setTimeout(ready,240);
  });
  frame.src=url.href;stage.append(frame);fit();
 }
 function close(){
  stop();resize.disconnect();frame?.remove();frame=null;
  if(panel.open)panel.close();panel.remove();
 }
 q('.return43').onclick=close;
 panel.oncancel=e=>{e.preventDefault();close()};
 old.onclick=()=>apply(false);next.onclick=()=>apply(true);
 q('.zoom43').onclick=()=>{zoom=!zoom;fit()};
 path.onchange=size.onchange=load;
 return {close,open(){
  if(!dialog.open||panel.open)return;
  path.replaceChildren(...[...route.options].map(o=>new Option(o.text,o.value)));
  path.value=route.value;size.replaceChildren();
  devices.slice(1).forEach((name,i)=>size.add(new Option(name,i+1)));
  size.value=device()||+document.getElementById('device').value||(innerWidth<600?3:innerWidth<1000?2:1);
  q('.title43 strong').textContent='Usporedi sve · '+(theme()==='light'?'Svijetla':'Tamna');
  after=true;q('details').open=false;
  document.body.append(panel);panel.showModal();resize.observe(stage);load();
 }};
}
