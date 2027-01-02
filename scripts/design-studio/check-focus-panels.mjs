import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(resolve('packages/app/package.json'))('@playwright/test');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
 for(const device of ['Računalo','Tablet','Mobitel']){
  const page=await browser.newPage({viewport:{width:1550,height:1000}});
  page.setDefaultTimeout(45000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:4261/?tasks=b&choose=1');
  const dialog=page.locator('#decide');
  await dialog.locator('.scope37').getByText(device,{exact:true}).click();
  for(const [id,panel,target] of [[53,'Pretraga','dialog[open] [role=option]'],[19,'Filtri','[popover]:popover-open>header'],[16,'Pretraga','dialog:modal'],[22,'Filtri','[popover]:popover-open>header button[aria-label^="Zatvori"]']]){
   await dialog.locator('.rows button[data-id="'+id+'"]').click();
   await page.waitForFunction(([panel,target])=>{
    const d=document.querySelector('#decide');
    const f=d.querySelector('.canvas38 iframe:not([inert])');
    if(!d.querySelector('.back47').innerText.includes(panel))return false;
    const app=f?.contentDocument?.querySelector('main>iframe')?.contentDocument;
    return app?.querySelector(target)?.getClientRects().length>0&&/Izdvojen|iza otvorenog/.test(d.querySelector('.hint47').innerText);
   },[panel,target]);
   await dialog.locator('.back47').click();
   await page.waitForFunction(()=>!document.querySelector('#decide .canvas38 iframe:not([inert])')?.contentDocument?.querySelector('main>iframe')?.contentDocument?.querySelector(':modal,[popover]:popover-open'));
   assert.equal(await dialog.locator('.review span').innerText(),'0');
  }
  await dialog.locator('.rows button[data-id="31"]').click();
  await page.waitForFunction(()=>{
   const d=document.querySelector('#decide');
   const app=d.querySelector('.canvas38 iframe:not([inert])')?.contentDocument?.querySelector('main>iframe')?.contentDocument;
   return app?.querySelector('[data-view="Mreža"] ul>li[data-kind]')&&d.querySelector('.hint47').innerText.includes('Izdvojen');
  });
  await dialog.locator('.back47').click();
  assert.equal(await dialog.locator('.review span').innerText(),'0');
  for(const id of [148,149]){
   await dialog.locator('.rows button[data-id="'+id+'"]').click();
   await page.waitForFunction(id=>{
    const d=document.querySelector('#decide');
    const app=d.querySelector('.canvas38 iframe:not([inert])')?.contentDocument?.querySelector('main>iframe')?.contentDocument;
    const pin=app?.querySelector('button[aria-label^="Prikvači:"]');
    return pin?.offsetWidth&&pin.getAttribute('aria-pressed')==='false'&&
     d.querySelector('.hint47').innerText.includes(id===148?'Prijelaz · Prikvači':'Pritisak · Prikvači')&&
     d.querySelector('.canvas38 div[aria-hidden=true]:not([hidden])');
   },id);
   if(await dialog.locator('.back47').isVisible())await dialog.locator('.back47').click();
   assert.equal(await dialog.locator('.review span').innerText(),'0');
  }
  assert.deepEqual(errors,[]);
  console.log(device,'OK');
  await page.close();
 }
}finally{await browser.close()}
