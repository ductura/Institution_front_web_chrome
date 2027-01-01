import {rules} from './rules4.js';
import {audit} from './health.js';
const keys=['dsColor','dsFont','dsIcon','dsGap','dsDensity'];
const read=d=>keys.map(k=>d.documentElement.dataset[k]||'0');
function standardFor(n){
 const row={...rules[0],...rules[n]};
 return keys.map((_,i)=>row[i]??'0');
}
export function guardian(doc,standard){
 if(!standard)standard=standardFor(+new URL(doc.URL).searchParams.get('device'));
 const actual=read(doc),issues=[];
 if(!doc.querySelector('#root *'))issues.push('Nema sadržaja.');
 if(doc.documentElement.scrollWidth>doc.documentElement.clientWidth+2)issues.push('Vodoravno prelijevanje');
 for(const [i,v] of Object.entries(standard))if(actual[i]!==v)issues.push(['Boja','Font','Ikone','Razmak','Gustoća'][i]+' · odstupanje');
 return issues;
}
const samples=new Map(),sampleKey='ductura.dna42';
try{
 const saved=JSON.parse(localStorage.getItem(sampleKey));
 if(Array.isArray(saved))for(const [title,values] of saved)if(typeof title==='string'&&Array.isArray(values))samples.set(title,values);
}catch{}
export function autopilot({host,mode,docs,notify,visit,paths,label,rolesFor,defs,names,values,preview,reset,save,revision,changedPaths,changedFrom,locked={}}){
 const wrap=document.createElement('div');host.append(wrap);wrap.className='auto3';
 function add(tag,text='',p=wrap){const el=document.createElement(tag);el.textContent=text;p.append(el);return el}
 function button(text,run,p){const b=add('button',text,p);b.onclick=run;return b}
 const id=k=>document.getElementById(k).value;
 const size=+id('device')||(innerWidth<600?3:innerWidth<1000?2:1);
 const baseline=Object.fromEntries(standardFor(size).entries());

 const fmt=row=>Object.entries(row).map(([i,v])=>names[i]+' · '+defs[i][2].find(o=>o[0]===v)?.[1]).join(' / ');
 let applied=false,row={};
 let dismiss;
 function compare(path,role,target,width,height,size){
  dismiss?.();
  const panel=add('dialog','',document.body);panel.id='result37';
  const frame=add('iframe','',panel);frame.title=label(path);
  const title=add('strong',label(path),panel);
  const apply=after=>{
   frame.contentDocument.dispatchEvent(new CustomEvent('appearance-trial',{detail:after?target:{}}));
   before.setAttribute('aria-pressed',String(!after));next.setAttribute('aria-pressed',String(after));
  };
  const before=button('Prije',()=>apply(false),panel),next=button('Poslije',()=>apply(true),panel);
  before.disabled=next.disabled=true;
  const fit=()=>{
   const k=Math.min((panel.clientWidth-16)/width,(panel.clientHeight-70)/height,1);
   Object.assign(frame.style,{width:width+'px',height:height+'px',transform:'scale('+k+')',left:(panel.clientWidth-width*k)/2+'px',top:60+'px'});
  };
  const resize=new ResizeObserver(fit);
  dismiss=()=>{resize.disconnect();panel.remove();dismiss=null};
  button('Zatvori',dismiss,panel);panel.oncancel=dismiss;
  frame.addEventListener('trial-ready',()=>{before.disabled=next.disabled=false;apply(true)});
  frame.src='/?'+new URLSearchParams({tasks:'b',trial:'1',previewOnly:'1',device:size,role,screen:path,theme:new URLSearchParams(location.search).get('theme')||'dark'});
  panel.showModal();resize.observe(panel);
 }
 const clean=()=>{if(applied)reset();applied=false};
 if(mode==='guardian'){
  add('p','Odobreni standard · '+fmt(baseline));
  add('p','GitHub Actions provjerava početni izgled Mojih zadataka u obje teme na tri uređaja, širinu i popis ekrana. Osobne prilagodbe mogu odstupati.');
  const result=add('output');
  const check=()=>{
   const issues=guardian(docs()[1],baseline);
   result.textContent=issues.length?'Ovaj prikaz · '+issues.join(', '):'Ovaj prikaz zadovoljava osnovna pravila.';
  };
  button('Ponovi provjeru',check);check();
  const a=add('a','Otvori provjere na GitHubu ↗');a.href='https://github.com/ductura/Institution_front_web_chrome/actions/workflows/design-live.yml';a.target='_blank';a.rel='noopener';a.style.color='#99cdff';
 }else{
  add('p','Dodaj omiljene prikaze. Predlažem osnovna i prilagođena svojstva koja dijeli više od pola uzoraka. Neriješene izbore preskačem.');
  button('Dodaj trenutačni prikaz',()=>{
   const d=docs()[1],title=label(id('route'))+' · '+(d.querySelector('dialog[open] h2')?.textContent||id('role'));
   if(!d.querySelector('#root *'))return notify('Pričekaj učitavanje.');
   const values=read(d);
   for(const select of document.querySelectorAll('#configBody .line22[data-index] select')){
    const i=+select.closest('[data-index]').dataset.index;
    if(i>=5&&select.value!==''&&select.value!==(i===5?'Minimal':defs[i][2][0][0]))values[i]=select.value;
   }
   samples.set(title+' · '+id('device'),values);update();
   refresh();
  });
  const list=add('div'),desc=add('p');
  const tryIt=button('Isprobaj prijedlog',()=>{if(applied)clean();else{preview(row);applied=true}tryIt.textContent=applied?'Vrati prikaz':'Isprobaj prijedlog'});
  const keep=button('Potvrdi za sve u Mojim odabirima',()=>{clean();save(row,0);update();refresh()});
  function update(){
   try{localStorage.setItem(sampleKey,JSON.stringify([...samples]))}catch{notify('Uzorci su dostupni samo u ovoj kartici.')}
   clean();tryIt.textContent='Isprobaj prijedlog';list.replaceChildren();row={};
   for(const [title] of samples)button(title+' ×',()=>{samples.delete(title);update();refresh()},list);
   for(let i=0;i<defs.length;i++){
    const vals=[...samples.values()].map(v=>v[i]);
    const v=vals.find(v=>vals.filter(x=>x===v).length>vals.length/2);
    if(v!=null&&defs[i][2].some(([key])=>key===v)&&!(i in locked))row[i]=v;
   }
   desc.textContent=fmt(row)||'Nema zajedničkih vrijednosti.';
   tryIt.disabled=keep.disabled=!Object.keys(row).length;
  }
  update();
 }
 add('strong','Automatski pregled · '+paths.length+' ekrana');
 add('p','Uspoređujem vidljivi sadržaj prije i poslije promjene za jednu ulogu po ekranu. Dovršene provjere čuvam u ovom pregledniku.');
 const dims=[null,[1440,900],[820,1180],[390,844]],devices=['Sva tri uređaja','Računalo','Tablet','Mobitel'];
 const theme=new URLSearchParams(location.search).get('theme')||'dark';
 const storage='ductura.audit42.'+mode+'.'+theme;
 const opt=(name,labels)=>{
  const el=add('select');el.setAttribute('aria-label',name);
  labels.forEach((s,i)=>el.add(new Option(s,i)));
  el.style.cssText='max-width:100%;min-width:0;padding:7px';return el;
 };
 const scope=opt('Uređaji za pregled',devices);
 const strategy=opt('Opseg provjere',['Nastavi · samo izmjene i nedovršeno','Ponovi sve']);
 const start=button('Pokreni pregled',run),progress=add('progress'),summary=add('output');
 const filter=opt('Grupiraj po problemu',['Svi rezultati']);
 const results=add('div');
 const cache=new Map(),reports=new Map(),groups=new Map(),stoppers=new Set();
 const readStore=key=>{try{return localStorage.getItem(key)}catch{return null}};
 try{
  const saved=JSON.parse(readStore(storage));
  if(Array.isArray(saved))for(const [k,v] of saved)if(v&&Array.isArray(v.issues)&&Array.isArray(v.diff))cache.set(k,v);
 }catch{}
 const version=revision||document.querySelector('#tools41>small:last-child')?.textContent||String(performance.timeOrigin);
 const hash=text=>{
  let h=2166136261;
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
  return (h>>>0).toString(36);
 };
 let dirty=false,timer,active=false,stopped=false,disposed=false;
 function flush(){
  clearTimeout(timer);
  if(!dirty)return;
  try{localStorage.setItem(storage,JSON.stringify([...cache]));dirty=false}
  catch{notify('Nema prostora za spremanje. Rezultati vrijede samo do zatvaranja alata.')}
 }
 const choice=n=>mode==='dna'?{...values(n),...row,...locked}:Object.fromEntries(standardFor(n).entries());
 function tasks(){
  const sizes=+scope.value?[+scope.value]:[1,2,3],preferred=id('role');
  const profile={};
  let model={};try{model=JSON.parse(readStore('ductura.configurator.v2')||'{}')||{}}catch{}
  const rules=model.rules||{};
  const targets=sizes.map(choice);
  return paths.flatMap(path=>{
   const roles=rolesFor(path),role=roles.includes(preferred)?preferred:roles[0]||preferred;
   profile[role]??=['ductura.design.2.1.','ductura.design.2.2.','ductura.design.2.3.','ductura.looks.v1.'].map(k=>readStore(k+role));
   return sizes.map((n,i)=>{
    const target=targets[i],key=JSON.stringify([path,role,n]);
    const prefs=['global','role:'+role,'device:'+n,'device:'+role+':'+n,'screen:'+role+':'+path].map(k=>rules[k]);
    const stamp=hash(JSON.stringify([theme,profile[role],prefs,model.locks,target,matchMedia('(prefers-reduced-motion: reduce)').matches]));
    const hit=cache.get(key);
    const valid=hit?.stamp===stamp&&(hit.version===version||
     (changedFrom&&hit.version===changedFrom&&Array.isArray(changedPaths)&&!changedPaths.includes(path)));
    return {path,role,n,target,key,stamp,hit:valid?hit:null};
   });
  });
 }
 let failed=0,total=0;
 function showCounts(){
  progress.value=reports.size;
  summary.textContent=reports.size+' / '+progress.max+' · za pregled '+total+' · neprovjereno '+failed+(stopped?' · zaustavljeno':'');
 }
 function narrow(){
  for(const {node,kinds} of reports.values())node.hidden=filter.value!=='0'&&!kinds.has(filter.value);
 }
 filter.onchange=narrow;
 function report(job,item){
  const {path,role,n,target,key}=job;
  const node=add('details','',results),head=add('summary',label(path)+' · '+devices[n]+' · ',node);
  const kinds=new Set();
  if(item){
   head.textContent+=item.before+' → '+item.after+' / 100';
   add('p',role+' · Prije · '+(item.diff.join(', ')||'Bez odstupanja od osnovnih pravila'),node);
   add('p','Nakon · '+(item.issues.join(' / ')||'Bez uočenih problema'),node);
   button('Usporedi prikaze',()=>compare(path,role,target,...dims[n],n),node);
   for(const msg of [...item.diff,...item.issues]){
    kinds.add(msg.replace(/^„.*?” · /,'').replace(/^kontrast .*/,'Slab kontrast'));
   }
   if(kinds.size)total++;
  }else{
   head.textContent+='neprovjereno';failed++;kinds.add('Neprovjereno');
  }
  button('Otvori ekran',()=>visit(path,role),node);
  for(const kind of kinds){
   if(!groups.has(kind)){
    const o=new Option(kind,kind);filter.add(o);groups.set(kind,{o,count:0});
   }
   const g=groups.get(kind);g.o.text=kind+' · '+(++g.count);
  }
  reports.set(key,{node,kinds});node.hidden=filter.value!=='0'&&!kinds.has(filter.value);
  showCounts();
 }
 function refresh(){
  if(active||disposed)return;
  stopped=false;failed=total=0;reports.clear();groups.clear();results.replaceChildren();filter.length=1;
  const all=tasks();progress.max=all.length;
  for(const job of all)if(job.hit&&!+strategy.value)report(job,job.hit);
  start.textContent=reports.size===all.length?'Provjeri izmjene':reports.size?'Nastavi pregled':'Pokreni pregled';
  showCounts();
 }
 scope.onchange=strategy.onchange=refresh;
 refresh();
 async function inspect(job){
  const {path,role,n,target}=job,[width,height]=dims[n];
  const frame=document.createElement('iframe');
  frame.inert=true;frame.style.cssText='position:fixed;left:-6000px;top:0;width:'+width+'px;height:'+height+'px;border:0';
  let cancel;
  try{
   const ready=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error()),30000);
    cancel=()=>{clearTimeout(timer);frame.remove();reject(Error())};stoppers.add(cancel);
    frame.addEventListener('trial-ready',()=>{clearTimeout(timer);resolve()},{once:true});
   });
   frame.src='/?'+new URLSearchParams({tasks:'b',trial:'1',previewOnly:'1',device:n,role,screen:path,theme});
   document.body.append(frame);await ready;
   const doc=frame.contentDocument,app=doc.querySelector('main>iframe').contentDocument;
   const sleep=ms=>new Promise(r=>setTimeout(r,ms));
   for(let i=0;i<60&&!stopped;i++){
    await sleep(150);
    if(i>=2&&app.querySelector('#root button,#root a,#root input,#root h1')&&!app.querySelector('[aria-busy=true]'))break;
   }
   if(stopped||!app.querySelector('#root *')||doc.getElementById('route').value!==path||app.querySelector('[aria-busy=true]'))return null;
   const before=audit(app),diff=guardian(app,Object.fromEntries(Object.entries(target).filter(([i])=>+i<5)));
   doc.dispatchEvent(new CustomEvent('appearance-trial',{detail:target}));await sleep(420);
   if(stopped||app!==doc.querySelector('main>iframe').contentDocument)return null;
   const after=audit(app);
   if(after.issues.includes('Nema mjerljivog sadržaja.'))return null;
   return {stamp:job.stamp,version,before:before.score,after:after.score,diff,issues:after.issues};
  }finally{frame.remove();stoppers.delete(cancel)}
 }
 function stop(){
  stopped=true;for(const cancel of stoppers)cancel();flush();
 }
 async function run(){
  if(active){stop();start.disabled=true;return}
  refresh();
  const jobs=tasks().filter(job=>!reports.has(job.key));
  if(!jobs.length){notify('Sve su provjere ažurne.');return}
  active=true;start.textContent='Zaustavi';
  const controls=[...wrap.querySelectorAll('button,select')].filter(el=>el!==start&&el!==filter&&!results.contains(el)&&!el.disabled);
  for(const el of controls)el.disabled=true;
  const worker=async()=>{
   while(!stopped&&jobs.length){
    const job=jobs.shift();let item;
    try{item=await inspect(job)}catch{}
    if(stopped)return;
    if(item)cache.set(job.key,item);else cache.delete(job.key);
    dirty=true;clearTimeout(timer);timer=setTimeout(flush,250);report(job,item);
   }
  };
  try{await Promise.all([worker(),worker()])}
  finally{
   active=false;flush();
   if(!disposed){
    for(const el of controls)el.disabled=false;
    start.disabled=false;strategy.value='0';showCounts();
    start.textContent=stopped?'Nastavi pregled':failed?'Ponovi neprovjereno':'Provjeri izmjene';
   }
  }
 }
 window.addEventListener('pagehide',flush);
 return ()=>{disposed=true;window.removeEventListener('pagehide',flush);stop();dismiss?.();clean();wrap.remove()};
}
