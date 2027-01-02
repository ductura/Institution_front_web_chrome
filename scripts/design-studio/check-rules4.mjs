import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {rules} from './rules4.js';
const {chromium}=createRequire(resolve('packages/app/package.json'))('@playwright/test');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const path='scripts/design-studio/rules4.js',old=process.env.DESIGN_BASE;
const before=old?execFileSync('git',['show',old+':'+path],{encoding:'utf8'}):'export const rules=[{},{},{},{}]';
mkdirSync('design-review',{recursive:true});
let html='<meta charset=utf-8><title>Promjene dizajna</title><style>body{background:#131920;color:white;font:16px system-ui}img{width:49%;vertical-align:top}h3{margin-top:32px}</style>';
try{
 for(const [device,w,h] of [[1,1440,900],[2,820,1180],[3,390,844]]){
  const names=['prije','poslije'];
  for(const name of names){
   const p=await browser.newPage({viewport:{width:w+40,height:h+140}});
   try{
    if(name==='prije')await p.route('**/rules4.js',r=>r.fulfill({body:before,contentType:'text/javascript'}));
    await p.goto('http://127.0.0.1:4261/?device='+device+'&tasks=b');
    await p.locator('#chooseGlobal').waitFor();
    const frame=p.frameLocator('main>iframe');
    await frame.locator('#root button').first().waitFor({state:'attached'});
    if(name==='poslije'){
     const effective={...rules[0],...rules[device]};
     const settings=await p.evaluate(()=>document.getElementById('chooseGlobal').lab().defs);
     for(const [id,v] of Object.entries(effective))assert.ok(settings[id]?.[2].some(([key])=>key===v),'Invalid rule '+id);
    }
    await frame.locator('body').evaluate(async e=>{await e.ownerDocument.fonts.ready});
    await p.locator('main>iframe').screenshot({path:'design-review/'+w+'-'+name+'.png',animations:'disabled'});
   }finally{await p.close()}
  }
  html+='<h3>'+w+' × '+h+' · Prije / Poslije</h3>'+names.map(n=>'<img alt="'+n+'" src="'+w+'-'+n+'.png">').join(' ');
 }
 writeFileSync('design-review/index.html',html);
}finally{await browser.close()}
