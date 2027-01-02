import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(resolve('packages/app/package.json'))('@playwright/test');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
 for(const [width,height] of [[390,844],[820,1180],[1440,900]]){
  const p=await browser.newPage({viewport:{width,height}});
  p.setDefaultTimeout(25000);
  const errors=[];p.on('pageerror',e=>errors.push(e.stack||e.message));
  const q=s=>p.locator(s),click=s=>q(s).click(),panel=q('#lab3');
  const tool=async mode=>{if(!await panel.isVisible()){await click('#more41');await click('#labOpen')}else await click('#lab3 .top3 button:first-child');
   await click('[data-tool='+mode+']');await q('.host3 > :first-child').waitFor();
   assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  };
  const shot=async n=>{if(process.env.LAB_SHOTS)await p.screenshot({path:'../'+n+width+'.png'})};
  try{
   await p.goto('http://127.0.0.1:4261/?tasks=b');
   await q('#chooseGlobal').waitFor();
   await p.frameLocator('main>iframe').locator('[aria-label=Filtri]:visible').first().waitFor();
   await tool('compare');await click('[data-l=cut]');
   await p.frameLocator('main>iframe').first().frameLocator('main>iframe').locator('#root button').first().waitFor({state:'attached'});
   await shot('cut');await click('[data-l=diff]');await click('[data-l=pair]');
   await click('#compare');await tool('inspect');await click('[data-l=xray]');await click('[data-l=xray]');
   await tool('health');await click('.health35 button:first-of-type');await shot('quality');
   await tool('stress');await q('.health35 select').first().selectOption({index:1});
   await q('.health35 input').fill('470');await shot('stretch');
   await tool('guardian');await shot('guardian');
   await tool('dna');await panel.getByText('Dodaj trenutačni prikaz').click();
   await panel.getByText('Isprobaj prijedlog').click();await panel.getByText('Vrati prikaz').click();
   if(width===1440){
    await panel.getByText('Pokreni pregled').click();
    await q('.auto3 progress').evaluate(e=>new Promise((resolve,reject)=>{let n=0;const t=setInterval(()=>{if(e.value>0||++n>150){clearInterval(t);if(e.value)resolve();else reject(Error('audit'))}},200)}));
    await panel.getByText('Zaustavi').click();await shot('scan');
    assert.match(await q('.auto3 summary').first().textContent(),/100/);
    await q('.auto3 summary').first().click();await panel.getByText('Usporedi prikaze').first().click();
    await q('#result37 button').first().click();await q('#result37 button').last().click();
   }
   await tool('atlas');await q('.tile33').first().waitFor();assert.ok(await q('.tile33').count()>=156);
   await q('.gallery33 input[type=search]').fill('Moji zadaci');await shot('atlas');
   await tool('tournament');await panel.getByText('Odaberi A',{exact:true}).click();await shot('round');
   for(let i=0;i<4;i++)await panel.getByText('Preskoči').click();
   await panel.getByText('Potvrdi u Mojim odabirima').click();await click('#lab3 .top3 button:last-child');
   await click('#chooseGlobal');await click('.review');assert.equal(await q('.decisions>div').count(),1);
   assert.deepEqual(errors,[]);console.log(width,'Studio 3 OK');
  }catch(e){await shot('fail');console.log(errors.slice(0,3));throw e}
  finally{await p.close()}
 }
}finally{await browser.close()}
