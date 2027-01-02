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
let html=`<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ductura · Pregled promjena</title>
<style>
*{box-sizing:border-box}body{margin:auto;padding:20px;max-width:1480px;background:#10151c;color:#e3edf8;font:15px/1.5 system-ui;color-scheme:dark}
h1{font-size:22px}p{color:#bac9db}section{margin:28px auto}summary{cursor:pointer}
header{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:9px 0}
input{accent-color:#83c1ff}input[type=range]{flex:1;min-width:100px}
figure{margin:auto;position:relative;isolation:isolate;--pos:50%}img{width:100%;display:block}
img+img{position:absolute;inset:0;clip-path:inset(0 0 0 var(--pos))}
figure:after{content:'';position:absolute;left:var(--pos);top:0;bottom:0;width:2px;background:#84c4ff}
section:has(:checked) img+img{clip-path:none;mix-blend-mode:difference}
section:has(:checked) figure:after{display:none}
</style><h1>Ductura · Moji zadaci</h1><p>Pomakni klizač za usporedbu. U prikazu razlika jednaki pikseli su crni. Razlike mogu uključivati dinamički sadržaj.</p>`;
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
  html+=`<section><header><strong>${w} × ${h}</strong> Prije
  <input type="range" aria-label="Usporedba ${w}" value="50" oninput="this.closest('section').querySelector('figure').style.setProperty('--pos',this.value+'%')">
  Poslije <label><input type="checkbox" onchange="this.closest('section').querySelector('[type=range]').disabled=this.checked"> Razlike</label></header>
  <figure style="max-width:${w}px"><img alt="Prije" src="${w}-prije.png"><img alt="Poslije" src="${w}-poslije.png"></figure></section>`;
 }
 writeFileSync('design-review/index.html',html);
}finally{await browser.close()}
