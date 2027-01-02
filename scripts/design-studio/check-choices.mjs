import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(resolve('packages/app/package.json'))('@playwright/test');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
 for(const [width,height] of [[1440,900],[820,1180],[390,844]]){
  const page=await browser.newPage({viewport:{width,height}});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const box=page.locator('#decide'),picks=box.locator('.picks button');
  const profile=()=>page.evaluate(()=>localStorage.getItem('ductura.configurator.v2'));
  // A locked 8 px preview must still allow proposing and exporting 24 px.
  await page.addInitScript(()=>{
   if(window===top&&!localStorage.getItem('ductura.configurator.v2'))
    localStorage.setItem('ductura.configurator.v2',JSON.stringify({rules:{},saved:[],locks:{23:'3'}}));
  });
  await page.goto('http://127.0.0.1:4261/?tasks=b&choose=1');
  await box.waitFor();
  const original=await profile();
  await box.locator('.review').click();
  assert.ok(await box.locator('.copy42').isDisabled());
  await box.locator('.back').click();
  assert.equal(await box.locator('.rows button').count(),250);
  if(width===390){
   const jump=box.getByLabel('Postavka',{exact:true});
   await jump.selectOption('4');
   assert.equal(await box.locator('.intro h2').textContent(),'Gustoća');
   await jump.selectOption('0');
   assert.equal(await box.locator('.swatch').count(),34);
   assert.ok(await box.locator('.picks').evaluate(e=>e.scrollHeight<=e.clientHeight+1));
   const count=await box.evaluate(el=>{
    let total=0;
    for(let i=0;i<250;i++){
     el.querySelector('.rows button[data-id="'+i+'"]').click();
     const preview=el.querySelector('figure+figure');
     for(const b of el.querySelectorAll('.picks button')){
      b.click();
      const sample=preview.querySelector('iframe').contentDocument.querySelector('.x');
      if(!sample?.getBoundingClientRect().width||preview.querySelector('b').textContent!==b.textContent)throw Error('Missing example '+i);
      total++;
     }
    }
    el.querySelector('.rows button[data-id="0"]').click();
    return total;
   });
   assert.equal(count,2381);
  }
  await picks.nth(2).click();
  const colors=await box.locator('iframe').evaluateAll(nodes=>nodes.map(f=>f.contentWindow.getComputedStyle(f.contentDocument.querySelector('b')).color));
  assert.notEqual(colors[0],colors[1]);
  assert.equal(await profile(),original);
  await box.locator('.save').click();
  assert.equal(await box.locator('h2').first().textContent(),'Font');
  await box.locator('.later43').click();
  await picks.last().click();
  assert.equal(await picks.last().textContent(),'Helvetica');
  assert.equal(await picks.count(),25);
  const family=await box.locator('figure+figure iframe').evaluate(f=>f.contentWindow.getComputedStyle(f.contentDocument.querySelector('h3')).fontFamily);
  assert.match(family,/^Helvetica,/);
  assert.equal(await profile(),original);
  await page.reload();await box.waitFor();
  assert.equal(await box.locator('.queue43').textContent(),'Za kasnije · 1');
  assert.equal(await box.locator('.intro h2').textContent(),'Font');
  assert.equal(await box.locator('figure+figure b').textContent(),'Helvetica');
  await box.locator('.review').click();
  assert.equal(await box.locator('.decisions>div').count(),1);
  await box.locator('.back').click();
  await box.locator('input').fill('kutovi gumba');
  assert.equal(await box.locator('figure:first-child b').textContent(),'8 px');
  assert.ok(await box.locator('.save').isEnabled());
  await box.locator('.picks').getByText('24 px',{exact:true}).first().click();
  await box.locator('.save').click();
  if(!await box.locator('.summary').isVisible())await box.locator('.review').click();
  const event=page.waitForEvent('download');
  await box.locator('.export').click();
  const file=await event;
  const data=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.equal(data.scope,'global');
  assert.equal(data.decisions[1].previous,'8 px');
  assert.equal(data.decisions[1].id,23);
  assert.deepEqual(data.decisions.map(x=>x.label),['Ljubičasta','24 px']);
  assert.equal(await profile(),original);
  await page.reload();await box.waitFor();await box.locator('.review').click();
  assert.equal(await box.locator('.decisions>div').count(),2);
  await box.getByText('Ukloni',{exact:true}).first().click();
  assert.equal(await box.locator('.decisions>div').count(),1);
  await box.locator('.decisions>div button').first().click();
  for(const [name,value] of [['Računalo','16 px'],['Tablet','12 px'],['Mobitel','4 px']]){
   await box.locator('.scope37').getByText(name,{exact:true}).click();
   assert.equal(await box.locator('figure+figure b').textContent(),'24 px');
   await box.locator('.picks').getByText(value,{exact:true}).click();
   const web=box.frameLocator('.canvas38 iframe').frameLocator('main>iframe');
   const filter=web.locator('button[aria-label=Filtri]:visible').first();
   await filter.waitFor();
   const dimensions={Računalo:[1440,900],Tablet:[820,1180],Mobitel:[390,844]};
   assert.deepEqual(await web.locator('html').evaluate(e=>[e.clientWidth,e.clientHeight]),dimensions[name]);
   const radius=()=>filter.evaluate(e=>getComputedStyle(e).borderRadius);
   await box.locator('.before38').click();
   assert.equal(await radius(),'8px');
   await box.locator('.after38').click();
   assert.equal(await radius(),value.replace(' ',''));
   await box.locator('.save').click();
   assert.equal(await box.locator('figure+figure b').textContent(),value);
  }
  await page.reload();await box.waitFor();
  await box.locator('.review').click();
  const mixed=page.waitForEvent('download');
  await box.locator('.export').click();
  const json=JSON.parse(await readFile(await (await mixed).path(),'utf8'));
  assert.deepEqual(json.decisions.map(x=>[x.scope,x.label]),[['global','24 px'],['desktop','16 px'],['tablet','12 px'],['mobile','4 px']]);
  assert.equal(await box.locator('.progress43 progress').evaluate(e=>e.value),1);
  await box.locator('.together43').click();
  const combo=page.locator('#combined43');
  await combo.locator('.stage43 span').waitFor({state:'hidden'});
  const pane=combo.frameLocator('iframe').frameLocator('main>iframe');
  const control=pane.locator('button[aria-label=Filtri]:visible').first();
  const corners=()=>control.evaluate(e=>getComputedStyle(e).borderRadius);
  assert.equal(await corners(),'4px');
  await combo.locator('.switch43 button').first().click();
  assert.equal(await corners(),'8px');
  await combo.locator('.switch43 button').last().click();
  await combo.locator('summary').click();
  await combo.getByText(/zaključanog pravila/).first().waitFor({timeout:5000});
  await pane.locator('#root').evaluate(root=>{
   const test=document.createElement('button');
   test.style.cssText='position:fixed;top:10px;left:10px;background:#111!important;color:#222!important';
   test.textContent='Uzorak';root.append(test);
  });
  await combo.getByText(/Uzorak.*slab kontrast/).waitFor({timeout:5000});
  await combo.locator('.return43').click();
  assert.equal(await box.locator('.scope37 button[aria-pressed=true]').textContent(),'Mobitel');
  await box.locator('.diff42').click();
  assert.equal(await box.locator('.decisions>div').count(),4);
  assert.match(await box.locator('.decisions').textContent(),/8 px → 4 px/);
  assert.equal(await box.locator('.summary').evaluate(e=>e.scrollWidth-e.clientWidth),0);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.testCopy=text}}}));
  await box.locator('.copy42').click();
  const text=await page.evaluate(()=>window.testCopy);
  assert.deepEqual(JSON.parse(text.split('\n').at(-1)),json);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
  await box.locator('.copy42').click();
  assert.equal(await box.locator('.fallback42').inputValue(),text);
  await box.locator('.diff42').click();
  await box.locator('.decisions>div').last().locator('button').first().click();
  await box.locator('.inherit37').click();
  assert.equal(await box.locator('figure+figure b').textContent(),'24 px');
  assert.equal(await profile(),original);
  assert.equal(await box.evaluate(e=>e.scrollWidth-e.clientWidth),0);
  if(width===1440){
   // Personal changes belong to the preview role. Window preferences are independent.
   await page.goto('http://127.0.0.1:4261/?settings=b');
   const app=page.frameLocator('main>iframe');
   await app.locator('nav [aria-label="Izgled i personalizacija"]').first().click();
   const hub=app.locator('[data-home40]');
   assert.equal(await hub.locator('.modes button').count(),3);
   await hub.locator('.modes button').first().click();
   assert.ok(await hub.locator('.quick').isHidden());
   await hub.locator('.modes button').nth(1).click();
   assert.equal(await hub.locator('.quick select').count(),7);
   assert.ok(await app.getByText('Vizualni stil',{exact:true}).first().isVisible());
   await hub.locator('[data-personal-entry]').click();
   await box.locator('.prefs39').click();
   await box.locator('.window39 select').first().selectOption('1');
   await box.locator('.prefs39').click();
   assert.equal(await profile(),original);
   await picks.nth(2).click();
   await box.locator('.save').click();
   assert.equal(JSON.parse(await profile()).rules['device:student:1'][0],'2');
   const preview=box.frameLocator('.canvas38 iframe').frameLocator('main>iframe');
   await box.locator('.canvas38 span').waitFor({state:'hidden'});
   await box.locator('.inspect39').click();
   await preview.locator('button[aria-label=Filtri]:visible').first().click();
   await box.locator('.clear39').waitFor();
   assert.equal(await box.locator('.intro h2').textContent(),'Kutovi gumba');
   assert.ok(await box.locator('.save').isDisabled());
   await box.locator('.clear39').click();
   await box.locator('.rows button[data-id="0"]').click();
   await box.locator('.route39').click();
   await picks.nth(3).click();
   await box.locator('.save').click();
   assert.equal(JSON.parse(await profile()).rules['screen:student:/student/moji-zadaci'][0],'3');
   await box.locator('.inherit37').click();
   assert.equal(await app.locator('html').getAttribute('data-ds-color'),'2');
  }
  assert.deepEqual(errors,[]);
  console.log(width,'OK');
  await page.close();
 }
}finally{await browser.close()}
