import {createRequire} from 'node:module';
import {resolve,extname,sep} from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
const {chromium}=createRequire(resolve('packages/app/package.json'))('@playwright/test');
const root=resolve('design-output'),read=file=>fs.readFileSync(resolve(root,file),'utf8');
// Run after prepare.mjs + live.mjs. The diagnostic properties exist only on
// this isolated server. No test targets, masks or data are inserted into the app.
const cache=new Map();
const server=http.createServer((req,res)=>{
 let path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/')path='/index.html';
 const file=resolve(root,'.'+path);
 if(!file.startsWith(root+sep)){res.writeHead(404).end();return}
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}
 if(!cache.has(file))cache.set(file,path==='/next.js'?read('next.js').replace('const disposeChooser=', 'window.qa=options;const disposeChooser='):fs.readFileSync(file));
 res.writeHead(200,{'Content-Type':({js:'text/javascript',css:'text/css',json:'application/json',html:'text/html',woff2:'font/woff2',webp:'image/webp'})[extname(file).slice(1)]||'application/octet-stream','Cache-Control':'max-age=3600'});res.end(cache.get(file));
});

// Local-only regression check. Pass a JSON array from check-focus-matrix.mjs.
// Every value goes through the real appearance-trial handler. Equal pixels can
// mean inherited defaults, missing targets or gestures. Never treat as a pass.
import {createHash} from 'node:crypto';
const dir=process.env.VALUE_DIR||'design-review/values';
fs.mkdirSync(dir,{recursive:true});
const chooser=read('choose.js');
const prepare=chooser.slice(chooser.indexOf('async function prepareActions40'),chooser.indexOf(' function interactionTargets'));
const matrix=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const routes=JSON.parse(read('web124/full.json')).routes;
const stamp=createHash('sha256').update(fs.readFileSync(new URL(import.meta.url))).update(['next.js','extended.js','next.css','choose.js','web124/version.json'].map(read).join('')).digest('hex');
if(fs.existsSync(dir+'/build')&&fs.readFileSync(dir+'/build','utf8')!==stamp)throw Error('Use a new VALUE_DIR');
fs.writeFileSync(dir+'/build',stamp);
const home='/student/moji-zadaci';
const sizes=[[1440,900],[820,1180],[390,844]];
const jobs=[];
for(const [device,[width,height]] of sizes.entries()){
 const buckets=new Map();
 for(let i=0;i<252;i++){
  if(process.env.IDS&&!process.env.IDS.split(',').includes(String(i)))continue;
  const previous=dir+'/'+width+'-'+i+'.json';
  if(fs.existsSync(previous)&&JSON.parse(fs.readFileSync(previous,'utf8')).stable)continue;
  const list=[];
  for(const x of matrix){
   if(!routes.includes(x.path)||x.path.includes('/skica/'))continue;
   const r=x.data.find(y=>y.w===width&&y.route===x.path);if(!r)continue;
   for(const k of ['base','search','filters']){
    const c=r[k]?.[i],rank='HIGSO'.indexOf(c);
    if(rank>=0)list.push({path:x.path,role:x.role,k,rank:rank*100+(x.path===home?0:4)+(k==='base'?0:2)});
   }
  }
  let {path,role,k}=list.sort((a,b)=>a.rank-b.rank)[0]||{path:home,role:'student',k:'base'};
  let state='ready';
  if([150,151,154,155,158,159,229,230,231,232,233,234,31,175].includes(i)){path=home;role='student';k='base'}
  if([188,189,193,244,245,246].includes(i)){path=home;role='student';k='base';state='empty'}
  if([200,209].includes(i)){path='/student/moj-tjedan';role='student';k='base';state='full'}
  if([203,204,242].includes(i)){path=i===242?'/nastavnik/zadatak/[assignmentId]/predaje':'/nastavnik/moji-kolegiji/[courseId]/zbirni-pregled';role='teacher';k='base';state='full'}
  if([103,116,144,145,146,147,213,214,215,216,235,236,237,238,239,240].includes(i)){path=home;role='student';k='search'}
  const key=JSON.stringify([path,role,k,state,[31,175].includes(i)?i:[150,151].includes(i)?'copy':[154,155,158,159,229,230,231].includes(i)?'nav':[232,233,234].includes(i)?'quick':'']);
  if(!buckets.has(key))buckets.set(key,[]);
  buckets.get(key).push(i);
 }
 for(const [key,ids] of buckets)for(let j=0;j<ids.length;j+=12)jobs.push({width,height,device:device+1,info:JSON.parse(key),ids:ids.slice(j,j+12)});
}
const hash=b=>createHash('sha256').update(b).digest('hex').slice(0,20);
async function worker(){
 const b=await chromium.launch({args:["--disable-partial-raster","--disable-skia-runtime-opts","--disable-gpu-compositing","--disable-gpu-rasterization","--disable-font-subpixel-positioning"],executablePath:process.env.CHROMIUM_PATH});
 try{
 while(jobs.length){
  const job=jobs.shift(),{width,height,device,info:[path,role,k,state],ids}=job;
  const p=await b.newPage({viewport:{width,height}});
  p.setDefaultTimeout(40000);
  const errors=[];p.on('pageerror',e=>errors.push(e.name));
  try{
   await p.addInitScript({content:'window.prepareActions40='+prepare});
   const url='http://127.0.0.1:'+server.address().port+'/';
   await p.route(url+'probe',route=>route.fulfill({contentType:'text/html',body:'<style>*{margin:0;border:0}iframe{display:block;width:100vw;height:100vh}</style><iframe></iframe>'}));
   await p.goto(url+'probe');
   await p.evaluate(u=>document.querySelector('iframe').src=u,url+'?'+new URLSearchParams({tasks:'b',trial:1,previewOnly:1,role,screen:path,theme:'dark',device,state}));
   await p.waitForFunction(()=>{const h=document.querySelector('iframe').contentWindow,q=h.qa;return q?.d?.querySelector('#root main')&&q.d===h.document.querySelector('main>iframe').contentDocument&&q.d.querySelector('style[data-trial-sheet]')?.previewBase});
   const info=await p.evaluate(async k=>{
    const f=document.querySelector('iframe').contentWindow,h=f.document,q=f.qa,d=q.d;
    const sleep=t=>new Promise(r=>setTimeout(r,t));await sleep(1600);
    const inner=h.querySelector('main>iframe');
    const before=d.defaultView.innerWidth;
    // Keep the WEB frame at the device resolution for unscaled pixel reads.
    inner.style.cssText+=';position:fixed!important;inset:0!important;transform:none!important;z-index:2147483647!important;width:'+window.innerWidth+'px!important;height:'+window.innerHeight+'px!important';
    for(let n=inner.parentElement;n;n=n.parentElement){n.style.transform='none';n.style.overflow='visible'}
    await sleep(350);
    const skip=[...d.querySelectorAll('button')].find(x=>x.offsetWidth&&x.innerText==='Preskoči');if(skip){skip.click();await sleep(300)}
    if(k!=='base'){
     const btn=[...d.querySelectorAll('button[aria-label="'+(k==='search'?'Pretraga':'Filtri')+'"]')].find(e=>e.offsetWidth&&!e.disabled);
     if(btn){btn.click();await sleep(500)}
    }
    const style=d.createElement('style');style.textContent='*{transition:none!important;animation-duration:0s!important;animation-delay:0s!important;caret-color:transparent!important}';d.head.append(style);
    await d.fonts.ready;await sleep(200);
    if(!d.querySelector('#root main')?.innerText.trim()||d.querySelector('#root [aria-busy=true]'))throw Error('WEB not ready');
    if(k!=='base'&&!d.querySelector('dialog[open],[popover]:popover-open'))throw Error('Expected panel did not open');
    window.trial=async(i,v)=>{
     h.dispatchEvent(new CustomEvent('appearance-trial',{detail:v===null?{}:{[i]:v}}));
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     const sheet=d.querySelector('style[data-trial-sheet]');
     return [sheet.previewValues[i],sheet.previewBase[i],q.d===d&&d.defaultView?.innerWidth===window.innerWidth];
    };
    return {path:h.querySelector('#route').value,role:h.querySelector('#role').value,before,w:d.defaultView.innerWidth,h:d.defaultView.innerHeight,rect:inner.getBoundingClientRect().toJSON(),defs:q.defs};
   },k);
   const {defs,...page}=info;
   if(page.path!==path||page.w!==width||page.h!==height||page.role!==role||defs.length!==252||Math.abs(page.rect.x)>1||Math.abs(page.rect.y)>1)throw Error(JSON.stringify(page));
   const snap=async()=>p.screenshot({type:'png',timeout:15000});
   for(const i of ids){
    const choices=defs[i][2];
    await p.evaluate(async i=>{
     const h=document.querySelector('iframe').contentWindow,q=h.qa,d=q.d;
     if([150,151,154,155,158,159,229,230,231,232,233,234].includes(i)){
      let ready=false;
      for(let attempt=0;attempt<3&&!ready;attempt++){
       if(attempt)await new Promise(r=>setTimeout(r,450));
       ready=await window.prepareActions40(d,i);
      }
      if(!ready)throw Error('Missing interaction surface '+i);
     }
     if(i===31){
      d.querySelector('button[aria-label="Prikaz"][aria-expanded=false]')?.click();
      await new Promise(r=>setTimeout(r,350));
      [...d.querySelectorAll('[popover]:popover-open button')].find(x=>x.textContent.trim()==='Mreža')?.click();
      await new Promise(r=>setTimeout(r,350));
      d.querySelector('[popover]:popover-open header button[aria-label^="Zatvori"]')?.click();
     }
     if(i===175){
      const late=d.querySelector('button[id^="mz-"][aria-expanded=true] [data-task-status][data-late=true]');
      if(late&&!late.offsetWidth)d.querySelector('li[data-kind]>button[id^="mz-"][aria-expanded=false]')?.click();
     }
     if([188,189].includes(i))d.querySelector('main form input[name=kod]')?.dispatchEvent(new d.defaultView.FocusEvent('blur'));
     if([144,145,146,147,213,214,215,216].includes(i))d.dispatchEvent(new CustomEvent('design-help-preview',{detail:true}));
     if(i>=235&&i<=237)d.dispatchEvent(new CustomEvent('design-search-preview'));
     if(i===200)[...d.querySelectorAll('main [role=group] button[aria-pressed=false]')].find(x=>/^(Kalendar|Mjesec)$/.test(x.textContent.trim()))?.click();
    },i);
    const apply=v=>p.evaluate(([i,v])=>window.trial(i,v),[i,v]);
    // Keep cold-start drift visible. Warm the same glyphs and layers before
    // measuring and require byte-identical PNGs after restoring the setting.
    await apply(null);await p.waitForTimeout(720);
    const cold=await snap();
    for(const [v] of choices){
     const [actual,,valid]=await apply(v);
     if(!valid||actual!==v)throw Error('warmup mismatch '+i);
    }
    await apply(null);await p.waitForTimeout(720);
    const beforePNG=await snap(),base=hash(beforePNG),values=[];
    for(const [v,label] of choices){
     const [actual,original,valid]=await apply(v);
     if(!valid||actual!==v)throw Error('value mismatch '+i+' '+JSON.stringify([v,actual]));
     const frame=await snap(),pixels=hash(frame);
     values.push({v,label,pixels,default:v===original,changed:!frame.equals(beforePNG)});
    }
    await apply(null);await p.waitForTimeout(720);const afterPNG=await snap(),after=hash(afterPNG);
    if(errors.length)throw Error(errors.join(','));
    const record={width,height,i,name:defs[i][1],page,k,state,cold:hash(cold),warmupChanged:!cold.equals(beforePNG),base,after,stable:beforePNG.equals(afterPNG),values};
    if(!record.stable)process.exitCode=1;
    fs.writeFileSync(dir+'/'+width+'-'+i+'.json',JSON.stringify(record));
    console.log(width,i,choices.length,beforePNG.equals(afterPNG),values.filter(v=>v.changed).length);
   }
  }catch(e){process.exitCode=1;console.log('ERR',width,path,k,ids.join(','),e.message.slice(0,350))}
  finally{await p.close()}
 }
 }finally{await b.close()}
}
server.listen(0,'127.0.0.1',()=>Promise.all(Array.from({length:Number(process.env.WORKERS)||1},worker)).finally(()=>server.close()));
