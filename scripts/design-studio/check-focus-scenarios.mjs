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
 if(!cache.has(file))cache.set(file,path==='/choose.js'?read('choose.js')
  .replace('let first47;', 'let first47,observed40;')
  .replace('const {r,x,y,right,bottom}=area;', 'observed40??=el;const {r,x,y,right,bottom}=area;')
  .replace('veil.hidden=false;', `veil.hidden=false;veil.audit40={id:index,correct:observed40?.matches((${JSON.stringify(expected)})[index]),tag:observed40?.tagName,path:host.getElementById('route').value,role:host.getElementById('role').value,width:win.innerWidth,
     state:new URL(app.URL).searchParams.get('state'),count:holes.length,interaction:!!interaction,first:holes[0].map(Math.round)};`):fs.readFileSync(file));
 res.writeHead(200,{'Content-Type':({js:'text/javascript',css:'text/css',json:'application/json',html:'text/html',woff2:'font/woff2',webp:'image/webp'})[extname(file).slice(1)]||'application/octet-stream','Cache-Control':'max-age=3600'});res.end(cache.get(file));
});
const ids=[103,116,144,145,146,147,150,151,154,155,158,159,175,188,189,193,200,203,204,209,213,214,215,216,229,230,231,232,233,234,235,236,237,238,239,240,242,244,245,246];
const teacher=[203,204,242];
const tasks=process.env.ONLY?process.env.ONLY.split(',').map(Number):ids;
const dir=process.env.SCENARIO_DIR||'design-review/scenarios';
fs.mkdirSync(dir,{recursive:true});
const report=dir+'/checks.jsonl';
const expected={
 103:'svg[data-art]',116:'[role=option],[data-sheet=text]',
 150:'button.copyCode',154:'button[aria-label^="Favorit "][aria-pressed]',158:'dialog[aria-label="Uredi navigaciju"]>header>button',
 175:'[data-task-status][data-late=true],[data-card-detail=remaining],[data-priority],.priority,[data-card-detail=urgency]',
 188:'input[aria-invalid=true]',189:'[role=alert]',193:'svg,img',200:'button[aria-pressed=true],[aria-selected=true]',
 203:'[data-chart] path',204:'[data-legend]',209:'[data-live-activity],[data-presence=online],.onlineDot',
 229:'[data-nav-source40]',232:'input[type=range]',235:'mark[data-search-match]',238:'kbd',242:'a[download],[data-attachment],[data-file]',244:'output[data-char-count]'
};
for(const i of [144,145,146,147,213,214,215,216])expected[i]='[role=tooltip]';
for(const i of [151,155,159,230,231,233,234,236,237,239,240,245,246])expected[i]=expected[i-1];
const passed=new Set();
if(process.env.RESUME==='1'&&fs.existsSync(report)){
 for(const line of fs.readFileSync(report,'utf8').trim().split('\n').filter(Boolean)){
  const row=JSON.parse(line);
  if(row.ok)passed.add(row.device+'-'+row.i);
 }
}else fs.writeFileSync(report,'');
const devices=['Računalo','Tablet','Mobitel'];
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
 for(const device of (process.env.WIDTHS||'1,2,3').split(',').map(Number)){
  for(const role of ['student','teacher']){
   const available=tasks.filter(i=>teacher.includes(i)===(role==='teacher')&&!passed.has(device+'-'+i));
   for(let start=0;start<available.length;start+=10){
   const runIds=available.slice(start,start+10);
   const page=await browser.newPage({viewport:{width:1550,height:1000}});
   page.setDefaultTimeout(90000);
   const failures=[];console.log('start',device,role,runIds.join(','));
   page.on('pageerror',e=>{failures.push(e.name);console.log('JS',e.message.slice(0,120))});
   const path=role==='student'?'/student/moji-zadaci':'/nastavnik/moji-kolegiji/[courseId]/zbirni-pregled';
   await page.goto('http://127.0.0.1:'+server.address().port+'/?tasks=b&choose=1&role='+role+'&screen='+encodeURIComponent(path));
   const dialog=page.locator('#decide');
   await dialog.locator('.scope37').getByText(devices[device-1],{exact:true}).click();
   await page.waitForFunction(()=>document.querySelector('#decide .canvas38 iframe')?.contentDocument?.querySelector('main>iframe')?.contentDocument?.querySelector('#root main'));
   for(const i of runIds){
    const t=Date.now();
    await dialog.locator('.rows button[data-id="'+i+'"]').click();
    let result=null;
    try{
     const handle=await page.waitForFunction(i=>{
      const d=document.querySelector('#decide');
      const el=d.querySelector('.canvas38 div[aria-hidden=true]:not([hidden])');
      return el?.audit40?.id===i&&el.style.maskImage&&el.audit40;
     },i,{timeout:+process.env.QA_TIMEOUT||60000,polling:150});
     result=await handle.jsonValue();await handle.dispose();
    }catch{}
    const hint=await dialog.locator('.hint47').innerText();
    if(await dialog.locator('.back47').isVisible()){await dialog.locator('.back47').click();await page.waitForTimeout(300)}
    const count=await dialog.locator('.review span').innerText();
    const ok=!!(result?.correct&&result.role===role&&result.width===[0,1440,820,390][device]&&
     result.count>0&&result.first[2]>0&&result.first[3]>0&&count==='0'&&!failures.length);
    if(!ok)process.exitCode=1;
    const row={device,role,i,result,hint,count,errors:failures.splice(0),ms:Date.now()-t,ok};
    fs.appendFileSync(report,JSON.stringify(row)+'\n');
    console.log(ok?'OK':'FAIL',device,i,result?.tag||'MISS',hint.slice(-55),row.ms);
   }
   await page.close();
   }
  }
 }
 }finally{await browser.close()}
}
server.listen(0,'127.0.0.1',()=>run().finally(()=>server.close()));
