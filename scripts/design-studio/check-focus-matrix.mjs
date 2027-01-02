import {createHash} from 'node:crypto';
// Run from the repository root after prepare.mjs and live.mjs. No change to the built site.
import {createRequire} from 'node:module';
import {resolve,extname,sep} from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
// Default measures effects even for previously mapped settings. FOCUS_FAST=1
// only checks selector visibility (V) for those. Use a new directory per build.
// H/S = change in view / outside or occluded, I = interaction target,
// O = candidate outside or occluded, N = no measured change, G = global,
// - = no candidate. A matching selector does not prove a visual effect.
const {chromium}=createRequire(resolve('packages/app/package.json'))('@playwright/test');
const root=resolve('design-output'),read=file=>fs.readFileSync(resolve(root,file),'utf8');
const chooser=read('choose.js'),hints=JSON.parse(chooser.match(/const hints56=(.*);/)[1]);
const known=new Set(Object.values(hints).flat().flatMap(a=>a[1].split(',').map(e=>parseInt(e,10))));
const core=chooser.slice(chooser.indexOf(' const transient54='),chooser.indexOf(' let focusObserver48;'));
const full=process.env.FOCUS_FAST!=='1';
const probe='const full='+full+';const known=new Set('+JSON.stringify([...known])+');\n'+String.raw`import {match,renderRules} from './extended.js';
const wait=t=>new Promise(r=>setTimeout(r,t));
const f=document.querySelector('iframe');
window.check=async function(path,role){
 const u=new URL('/',location.href);u.search=new URLSearchParams({tasks:'b',trial:'1',previewOnly:'1',device:1,screen:path,role,theme:'dark',state:'ready'});
 f.src=u;
 let host,inner,app,q;
 for(let k=0;k<110;k++){
  await wait(150);
  host=f.contentDocument;inner=host?.querySelector('main>iframe');app=inner?.contentDocument;q=f.contentWindow.qa;
  if(!q||q.d!==app||!app?.getElementById('design-next')?.sheet||!app.body.innerText.trim()||app.querySelector('#root [aria-busy=true]'))continue;
  const skip=[...app.querySelectorAll('button')].find(x=>x.offsetWidth&&x.innerText==='Preskoči');
  if(skip){skip.click();await wait(250)}
  await wait(420);if(inner.contentDocument===app&&app.defaultView&&app.body.innerText.trim())break;
 }
 if(!app?.getElementById('design-next')?.sheet||q?.d!==app)throw Error('load');
 const {extra,defs,targets}=q;
 if(defs.length!==252)throw Error('catalog mismatch');
 const route=host.querySelector('#route').value,actual=host.querySelector('#role').value;
 let result=[];
 for(const [w,h] of [[1440,900],[820,1180],[390,844]]){
  inner.style.width=w+'px';inner.style.height=h+'px';await wait(215);
  const win=app.defaultView;
  for(let j=0;j<20&&win&&(win.innerWidth!==w||!app.body.innerText.trim());j++)await wait(150);
  if(!win||win.innerWidth!==w||!app.body.innerText.trim())throw Error('viewport '+w);
  if(inner.contentDocument!==app||q.d!==app)throw Error('navigation during resize');
  const {keys,panelFields}=q,names=defs.map(d=>d[1]);
  let focusObserver48;
  /* inject */
  function scan(){
   const modal=[...app.querySelectorAll(':modal')].at(-1),lock=app.createElement('style');
   lock.textContent='html *{transition:none!important}';app.head.append(lock);
   try{return defs.map((_,i)=>{
    const sel=extra[i-23]?.[2]||targets[i];
    if(i===250)return 'G';
    const interaction=interactionTargets(app,i,sel);
    const candidates=interaction?.nodes||[...app.querySelectorAll(match(sel))];
    const visible=candidates.filter(el=>(!modal||modal.contains(el))&&el.getClientRects().length);
    if(!visible.length&&i>4&&i!==251)return '-';
    const hit=el=>(!modal||modal.contains(el))&&visibleArea(app,el,i===218);
    if(interaction)return visible.some(hit)?'I':'O';
    if(known.has(i)&&!full)return visible.some(hit)?'V':visible.length?'O':'-';
    const sheet=app.querySelector('style[data-trial-sheet]');
    const changed=measure48(app,i,sheet.previewBase[i],sel,true);
    if(changed.some(hit))return 'H';
    return changed.length?'S':'N';
   }).join('')}finally{lock.remove()}
  }
  const row={w,route,actual,base:scan()};
  for(const [key,label] of [['filters','Filtri'],['search','Pretraga']]){
   const b=[...app.querySelectorAll('button[aria-label="'+label+'"]')].find(b=>b.offsetWidth&&!b.disabled&&b.type!=='submit');
   if(!b||app.querySelector(':modal,[popover]:popover-open'))continue;
   b.click();await wait(500);
   if(!app.defaultView||inner.contentDocument!==app)throw Error('navigation during '+key);
   const panel=app.querySelector(key==='filters'?'[popover]:popover-open':'dialog[open]');
   if(panel&&panel.getClientRects().length){
    row[key]=scan();
    const close=panel.querySelector('button[aria-label^="Zatvori"]');
    if(close)close.click();else if(b.ariaExpanded==='true')b.click();
    await wait(240);
   }
  }
  result.push(row);
 }
 return result
}
`.replace('/* inject */',()=>core);
const routes=JSON.parse(read('web124/full.json')).routes,catalog=JSON.parse(read('screens.json')),cache=new Map();
const server=http.createServer((req,res)=>{
 let path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/')path='/index.html';
 const file=resolve(root,'.'+path);
 if(!file.startsWith(root+sep)){res.writeHead(404).end();return}
 if(path==='/probe.html')return res.writeHead(200,{'Content-Type':'text/html'}).end('<iframe style="border:0;width:1440px;height:900px"></iframe><script type=module src="/probe.js"></script>');
 if(path==='/probe.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(probe);
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}
 if(!cache.has(file))cache.set(file,path==='/next.js'?read('next.js').replace('const disposeChooser=', 'window.qa=options;const disposeChooser='):fs.readFileSync(file));
 res.writeHead(200,{'Content-Type':({js:'text/javascript',css:'text/css',json:'application/json',html:'text/html',woff2:'font/woff2',webp:'image/webp'})[extname(file).slice(1)]||'application/octet-stream','Cache-Control':'max-age=3600'});res.end(cache.get(file));
});
const dir=process.env.FOCUS_DIR||'design-review/focus';fs.mkdirSync(dir,{recursive:true});
const version=JSON.parse(read('web124/version.json'));
const signature=createHash("sha256").update(JSON.stringify([version.sha,probe,chooser,read('focus.js'),read('next.css'),read('extended.js'),read('next.js')])).digest('hex');
const stamp=dir+'/source.json';
if(fs.existsSync(stamp)&&fs.readFileSync(stamp,'utf8')!==signature)throw Error('Choose a fresh FOCUS_DIR for a different source');
fs.writeFileSync(stamp,signature);
const queue=routes.map((path,i)=>[path,i]).filter(([p,i])=>!fs.existsSync(dir+'/'+i+'.json'));
async function work(k){
 let browser,page,count=0;
 while(queue.length){
  const [path,i]=queue.shift(),role=catalog[path]?.[1]?.[0]||'student',start=Date.now();
  try{
   if(!browser||count>=5){
    await browser?.close().catch(()=>{});
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
    page=await browser.newPage({viewport:{width:1440,height:900}});
    await page.goto('http://127.0.0.1:'+server.address().port+'/probe.html');
    count=0;
   }
   count++;
   const errors=[];
   const onError=e=>errors.push(e.name);
   page.on('pageerror',onError);
   let timer;
   const data=await Promise.race([
    page.evaluate(([path,role])=>window.check(path,role),[path,role]),
    new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('timeout')),full?300000:120000))
   ]).finally(()=>{clearTimeout(timer);page.off('pageerror',onError)});
   if(errors.length)throw Error('page errors '+errors.join(','));
   if(data.length!==3||data.some(r=>r.base.length!==252||r.actual!==role))throw Error('incomplete or unexpected role');
   fs.writeFileSync(dir+'/'+i+'.tmp',JSON.stringify({path,role,data}));
   fs.renameSync(dir+'/'+i+'.tmp',dir+'/'+i+'.json');
   console.log(k,i,Date.now()-start,data.map(r=>r.base.length));
  }catch(e){
   process.exitCode=1;
   console.log('ERR',i,e.message.slice(0,300));
   await browser?.close().catch(()=>{});
   browser=null;
  }
 }
 await browser?.close();
}
const workers=Math.max(1,Math.min(4,Number(process.env.FOCUS_WORKERS)||2));
server.listen(0,'127.0.0.1',()=>Promise.all(Array.from({length:workers},(_,k)=>work(k))).finally(()=>server.close()));
