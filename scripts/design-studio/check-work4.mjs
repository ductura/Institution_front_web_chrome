import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(resolve('packages/app/package.json'))('@playwright/test');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
 for(const [width,height] of [[390,844],[820,1180],[1440,900]]){
  const p=await browser.newPage({viewport:{width,height}});
  p.setDefaultTimeout(25000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const q=s=>p.locator(s),click=s=>q(s).click(),panel=q('#lab3'),text=t=>panel.getByText(t,{exact:true});
  const tool=async mode=>{if(!await panel.isVisible()){await click('#more41');await click('#labOpen')}else if(!await q('[data-tool='+mode+']').isVisible())await click('#lab3 .top3 button:first-child');
   await click('[data-tool='+mode+']');await q('.host3 > :first-child').waitFor();
   assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  };
  await p.goto('http://127.0.0.1:4261/?tasks=b&lab=1');
  await q('#chooseGlobal').waitFor();
  await tool('tournament');
  const count=await p.evaluate(()=>document.querySelector('#chooseGlobal').lab().defs.length);
  assert.ok(count>=252);
  const length=p.getByLabel('Duljina turnira');
  await length.selectOption(String(count));
  assert.equal(await length.inputValue(),String(count));
  await p.getByLabel('Primijeni odabire').selectOption('0');
  for(let i=0;i<5;i++)await text('Preskoči').click();
  await text('Odaberi A').click();
  await tool('finalists');
  await text('Iznenadi me').click();await text('Spremi favorit').click();await text('Potvrdi B').click();
  const rows=()=>p.evaluate(()=>document.querySelector('#chooseGlobal').lab().payload().count);
  const saved=await rows();assert.ok(saved>0);
  await tool('desk');
  await text('↶ Poništi').click();assert.equal(await rows(),0);
  await text('↷ Ponovi').click();assert.equal(await rows(),saved);
  await q('.desk4 section select').first().selectOption({index:2});
  await tool('release');
  const pending=p.waitForEvent('download');await text('Preuzmi paket').click();
  const pkg=JSON.parse(await readFile(await (await pending).path(),'utf8'));
  assert.equal(pkg.decisions.length,saved);assert.equal(pkg.rows.length,4);
  if(process.env.LAB_SHOTS)await p.screenshot({path:'../release'+width+'.png'});
  await p.reload();await q('#chooseGlobal').waitFor();await tool('desk');
  assert.equal(await q('.desk4 section select').first().inputValue(),'Odobreno');
  await tool('tournament');assert.equal(await q('.progress47').evaluate(e=>e.value),6);
  assert.deepEqual(errors,[]);await p.close();console.log(width,'Studio 4 OK');
 }
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 p.setDefaultTimeout(25000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:4261/?tasks=b&choose=1');
 const editor=p.locator('#decide');
 await editor.locator('.find input').fill('Gumb · sjena');
 await editor.locator('.picks button').last().click();
 for(const [device,w,h] of [['Računalo',1440,900],['Tablet',820,1180],['Mobitel',390,844]]){
  await editor.locator('.scope37').getByText(device,{exact:true}).click();
  await editor.locator('.shadow44 span').last().waitFor();
  assert.equal(await editor.locator('.picks [aria-pressed=true]').innerText(),'Izraženo');
  assert.deepEqual(await editor.locator('.crop44 iframe').evaluateAll(list=>list.map(f=>[f.contentWindow.innerWidth,f.contentWindow.innerHeight])),[[w,h],[w,h]]);
  const shadows=await editor.locator('.shadow44 span').evaluateAll(list=>list.map(el=>el.style.boxShadow));
  assert.equal(shadows.length,2);
  assert.notEqual(shadows[0],shadows[1]);
  assert.match(shadows[1],/20px/);
  assert.equal(await editor.locator('.review span').innerText(),'0');
 }
 const themeButtons=editor.locator('.themes45 div button');
 const selectTheme=async(n,expected)=>{
  await themeButtons.nth(n).click();
  await p.waitForFunction(t=>document.querySelector('#decide .canvas38 iframe')?.contentDocument?.querySelector('main>iframe')?.contentDocument?.documentElement.dataset.theme===t,expected);
  await editor.locator('.shadow44 span').last().waitFor();
 };
 const saveTheme=async index=>{
  await editor.locator('.picks button').nth(index).click();
  await editor.locator('.save').click();
 };
 await saveTheme(5);
 await selectTheme(1,'light');await saveTheme(2);
 await selectTheme(2,'dark');await saveTheme(7);
 await selectTheme(1,'light');
 assert.equal(await editor.locator('.picks [aria-pressed=true]').getAttribute('data-value'),'2');
 await editor.locator('.review').click();
 assert.equal(await editor.locator('.decisions>div').count(),3);
 const exported=p.waitForEvent('download');await editor.locator('.export').click();
 const data=JSON.parse(await readFile(await (await exported).path(),'utf8'));
 assert.deepEqual(data.decisions.map(e=>[e.scope,e.theme,e.value]),[['mobile','both','5'],['mobile','light','2'],['mobile','dark','7']]);
 await p.reload();await editor.waitFor();
 await editor.locator('.scope37 button[aria-pressed=true]').filter({hasText:'Mobitel'}).waitFor();
 await editor.locator('.shadow44 span').last().waitFor();
 await selectTheme(2,'dark');
 await p.evaluate(()=>{
  const app=document.querySelector('#decide .canvas38 iframe:not([inert])').contentDocument.querySelector('main>iframe').contentDocument;
  app.documentElement.dataset.theme='light';
 });
 await p.waitForFunction(()=>document.querySelector('#decide .canvas38 iframe:not([inert])')?.contentDocument?.querySelector('main>iframe')?.contentDocument?.documentElement.dataset.theme==='dark');
 assert.equal(await editor.locator('.picks [aria-pressed=true]').getAttribute('data-value'),'7');
 await editor.locator('.inherit37').click();
 assert.equal(await editor.locator('.picks [aria-pressed=true]').getAttribute('data-value'),'5');
 await selectTheme(1,'light');
 assert.equal(await editor.locator('.picks [aria-pressed=true]').getAttribute('data-value'),'2');
 assert.deepEqual(errors,[]);await p.close();
}finally{await browser.close()}
