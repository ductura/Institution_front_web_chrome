import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(resolve('packages/app/package.json'))('@playwright/test');
const browser=await chromium.launch();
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
   await variant('a');
   await page.locator('#studyOpen').click();
   await variant('a');
   await page.locator('#proposal').click();
   await variant('b');
   await page.locator('#compare').click();
   await page.frameLocator('iframe').first().locator('html[data-design-variant=a]').waitFor({state:'attached'});
   await page.locator('#compare').click();
   await page.locator('#baseline').click();
   await variant('a');
   await page.locator('#leaveStudy').click();
   await variant('a');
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
