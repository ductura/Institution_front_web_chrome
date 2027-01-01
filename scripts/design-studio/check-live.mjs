import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(resolve('packages/app/package.json'))('@playwright/test');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
mkdirSync('design-check',{recursive:true});
try {
 for(const [device,width,height] of [[1,1440,900],[2,820,1180],[3,390,844]]){
  for(const theme of ['dark','light']){
   const page=await browser.newPage({viewport:{width:width+40,height:height+140},locale:'hr-HR'});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:4261/?device='+device+'&theme='+theme);
   await page.locator('#route option').first().waitFor({state:'attached'});
   assert.ok(await page.locator('#route option').count()>=156);
   const frame=page.frameLocator('iframe');
   await frame.getByText('Moji zadaci',{exact:true}).first().waitFor({state:'attached'});
   await frame.locator('body').evaluate(async el=>{await el.ownerDocument.fonts.ready});
   const variant=async key=>{
    await frame.locator('html[data-design-variant="'+key+'"][data-task-study="b"][data-settings-study="b"]').waitFor({state:'attached'});
    assert.equal(await frame.locator('link#design-next').count(),key==='b'?1:0);
   };
   await variant('b');
   const tools=async id=>{await page.locator('#more41').click();await page.locator('#'+id).click()};
   const bar=page.locator('body>header');
   assert.ok(await bar.evaluate(x=>x.offsetHeight<=54&&x.scrollWidth<=x.clientWidth));
   await page.locator('#preview41').click();
   assert.ok(await bar.isHidden());
   await page.locator('#restore41').click();
   const issues=await page.evaluate(async()=>{
    const {guardian}=await import('/autopilot.js');
    return guardian(document.querySelector('main>iframe').contentDocument);
   });
   assert.deepEqual(issues,[],'Design Guardian · '+width+' · '+theme+' · '+issues.join(', '));
   await tools('baseline');
   await variant('a');
   await tools('proposal');
   await variant('b');
   await tools('legacy41');
   await page.frameLocator('main>iframe').first().locator('html[data-design-variant=a]').waitFor({state:'attached'});
   await page.locator('#compare').click();
   if(theme==='dark'){
    await tools('settings41');
    const settings=frame.locator('dialog[open][aria-label="Korisničke postavke"]');
    await settings.waitFor();
    await page.locator('#preview41').click();
    await settings.waitFor();
    await page.locator('#restore41').click();
    await tools('tasks41');
    await settings.waitFor({state:'hidden'});
    await tools('configOpen');
    await page.locator('#configurator:popover-open').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#compare').click();
    const left=page.frameLocator('main>iframe').first().frameLocator('main>iframe');
    await left.locator('html[data-design-variant=b]').waitFor({state:'attached'});
    const dock=page.locator('body>div>.dock44');
    const right=page.frameLocator('main>iframe').last().locator('html');
    const color=html=>html.getAttribute('data-ds-color');
    const before=await color(right);
    await dock.locator('button').first().click();
    await dock.locator('select').last().selectOption('2');
    assert.equal(await color(right),'2');
    assert.equal(await color(left.locator('html')),before);
    await dock.locator('button').nth(1).click();
    assert.equal(await color(right),before);
    await dock.locator('select').last().selectOption('3');
    await dock.locator('button').last().click();
    await page.locator('#compare').click();
    await dock.waitFor({state:'hidden'});
    assert.equal(await color(right),before);
    await page.locator('#compare').click();
    await dock.waitFor();
    assert.equal(await color(right),'3');
    await page.locator('#compare').click();
   }
   await tools('baseline');
   await variant('a');
   await tools('proposal');
   await variant('b');
   const size=await frame.locator('html').evaluate(el=>[innerWidth,innerHeight,el.scrollWidth]);
   const name=width+'-'+theme;
   await page.locator('iframe').screenshot({path:'design-check/'+name+'.png',animations:'disabled'});
   assert.deepEqual(size,[width,height,width],name);
   assert.deepEqual(errors,[]);
   console.log(name,'OK');
   await page.close();
  }
 }
}finally{await browser.close()}
