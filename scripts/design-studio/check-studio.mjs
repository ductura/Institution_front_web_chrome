import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(resolve('packages/app/package.json'))('@playwright/test');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
 for(const device of [1,2,3]){
  const page=await browser.newPage({viewport:{width:[0,1500,880,430][device],height:1080}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(18000);
  await page.goto('http://127.0.0.1:4261/?tasks=b&device='+device);
  const panel=page.locator('#configurator'),tools=panel.locator('.tools30');
  const button=name=>tools.getByRole('button',{name,exact:true});
  const field=tools.getByLabel('Svojstvo elementa'),value=tools.getByLabel('Nova vrijednost');
  const app=page.frameLocator('main>iframe').first();
  const day=app.locator('button[aria-label=Filtri]:visible').first();
  await day.waitFor();
  await page.locator('#configOpen').click();

  assert.equal(await panel.getByLabel('Opseg promjene').inputValue(),'role:student');
  const storage=()=>page.evaluate(()=>localStorage.getItem('ductura.configurator.v2'));
  const original=await storage();
  const inline=panel.locator('.line22 select[aria-label="Kutovi gumba"]');
  await inline.selectOption({label:'12 px'});
  await page.waitForFunction(()=>document.querySelector('.save31:enabled'));
  await page.getByRole('button',{name:'Sljedeći primjer'}).click();
  await page.locator('.focus31').getByText('Odustani').click();
  await inline.waitFor();
  assert.equal(await storage(),original);
  await tools.locator('summary').click();
  await button('Klikni i uredi').click();
  await day.click();
  await field.selectOption({label:'Kutovi gumba'});
  await value.selectOption({label:'24 px'});
  const focus=page.locator('dialog.focus31');
  const confirm=focus.getByRole('button',{name:'Primijeni'});
  await page.waitForFunction(()=>document.querySelector('.save31:enabled'));
  const corners=()=>focus.locator('iframe').evaluateAll(frames=>frames.map(f=>{
   const selected=f.contentDocument.querySelector('[data-spot31]');
   return [selected.getAttribute('aria-label'),f.contentWindow.getComputedStyle(selected).borderRadius];
  }));
  const [before,after]=await corners();
  assert.equal(after[0],'Filtri');assert.equal(after[1],'24px');assert.notEqual(before[1],after[1]);
  assert.equal(await storage(),original);
  assert.equal(await focus.locator('.crop31 i').count(),8);
  assert.ok(await focus.evaluate(el=>el.clientWidth===el.scrollWidth));
  await page.screenshot({path:'design-check/focus-'+device+'.png'});
  await page.keyboard.press('Escape');
  await value.waitFor();
  assert.equal(await day.evaluate(el=>getComputedStyle(el).borderRadius),before[1]);
  await value.selectOption({label:'16 px'});
  await page.waitForFunction(()=>document.querySelector('.save31:enabled'));
  await focus.locator('select').selectOption({label:'24 px'});
  await confirm.click();
  await panel.locator('.compareMode').click();
  assert.notEqual(await storage(),original);
  const size=()=>day.evaluate(el=>getComputedStyle(el).borderRadius);
  assert.equal(await size(),'24px');
  await button('Zaključaj svojstvo').click();
  assert.ok(await value.isDisabled());
  await tools.getByLabel('Naziv verzije').fill('Test');
  await button('Spremi verziju').click();
  await button('Otključaj svojstvo').click();
  await value.selectOption({label:'16 px'});
  await page.waitForTimeout(500); // Automatic audit must preserve the pending choice.
  await button('Primijeni na slične').click();
  assert.equal(await size(),'16px');
  await button('Vrati verziju').click();
  assert.equal(await size(),'24px');
  assert.ok(await value.isDisabled());
  await button('Otključaj svojstvo').click();
  await value.selectOption({index:0});
  await button('Primijeni na slične').click();
  const scope=panel.getByLabel('Opseg promjene');
  await scope.selectOption('global');
  await inline.selectOption({label:'24 px'});
  await scope.selectOption('role:student');
  await inline.selectOption({label:'4 px'});
  assert.equal(await size(),'4px');
  await inline.selectOption({label:'Naslijedi'});
  assert.equal(await size(),'24px');
  await scope.selectOption('global');
  await inline.selectOption({label:'Naslijedi'});
  await scope.selectOption('role:student');
  await day.evaluate(el=>{
   const p=el.ownerDocument.createElement('p');p.id='testContrast';p.style.cssText='color:rgb(120,120,120)!important;background:rgb(121,121,121)!important';p.textContent='Test';el.parentElement.append(p);
  });
  await panel.locator('.warning32:not([hidden])').waitFor();
  await app.locator('#testContrast').evaluate(el=>el.remove());
  await button('Provjeri kontrast i odstupanja').click();
  assert.match(await tools.innerText(),/ispod praga/);
  const count=await panel.evaluate(el=>{
   const blocks=[...el.querySelectorAll('details')].filter(x=>/^2\.(2\d|3\d|4[0-4]) /.test(x.firstChild.textContent));
   if(blocks.length!==25)throw Error('Missing groups: '+blocks.length);
   const fields=blocks.flatMap(x=>[...x.querySelectorAll('.line22 select')]);
   for(const s of fields){
    s.selectedIndex=1;s.dispatchEvent(new Event('change'));
    if(s.selectedIndex!==1)throw Error(s.ariaLabel);
    s.parentElement.nextElementSibling.click();
    if(s.selectedIndex!==0)throw Error('reset '+s.ariaLabel);
   }
   return fields.length;
  });
  assert.ok(count===80);
  await button('Primjeri komponenti').click();
  const example=app.locator('[data-examples]');
  await example.getByText('Obavijest',{exact:true}).click();
  assert.equal(await example.locator('[data-toast]').count(),1);
  await example.getByText('Prikaz',{exact:true}).click();
  await example.getByText('Popis',{exact:true}).click();
  await example.getByLabel('Zatvori').click();
  await page.locator('#configOpen').click();
  if(device===1){
   await button('Tri uređaja').click();
   for(const [index,width] of [1440,820,390].entries()){
    const doc=page.frameLocator('.devices30 iframe').nth(index).frameLocator('main iframe');
    await doc.locator('button[aria-label=Filtri]').first().waitFor();
    assert.equal(await doc.locator('html').evaluate(el=>el.ownerDocument.defaultView.innerWidth),width);
   }
   await page.locator('.devices30 button').click();
  }
  await page.keyboard.press('Escape');
  await page.locator('#baseline').click();
  await app.locator('html[data-design-variant=a]').waitFor();
  assert.notEqual(await size(),'24px');
  assert.deepEqual(errors,[]);
  console.log(device,count,'controls + inspector + locks + versions + audit OK');
  await page.close();
 }
}finally{await browser.close()}
