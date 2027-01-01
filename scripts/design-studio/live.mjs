import {readFileSync,writeFileSync,mkdirSync,cpSync,rmSync} from "node:fs";
import assert from "node:assert/strict";
const manifest=JSON.parse(readFileSync("dist/web124/version.json","utf8"));
assert.equal(manifest.branch,"design/live");
assert.equal(manifest.sha,process.env.VERCEL_GIT_COMMIT_SHA);
assert.ok(new Set(manifest.routes).size>=156 && manifest.routes.includes("/student/moji-zadaci"));
rmSync("design-output",{recursive:true,force:true});
mkdirSync("design-output");
cpSync("dist/web124","design-output/web124",{recursive:true});
writeFileSync("design-output/index.html", `<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Ductura · Razvoj</title>
<style>*{box-sizing:border-box}body{margin:0;background:#111;color:#eee;font:14px system-ui;height:100dvh;display:flex;flex-direction:column}header{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 12px;border-bottom:1px solid #333}select,a,button{background:#242424;color:inherit;padding:9px;border:0;border-radius:9px;text-decoration:none;font:inherit;max-width:100%}#route{flex:1;min-width:135px}strong{color:#55acff}main{overflow:auto;flex:1;display:grid;place-items:start center;background:#202124}iframe{border:none;background:#000;display:block}button{cursor:pointer}small{color:#ccc}</style>
<header><strong>Ductura</strong><small>Razvoj · ${manifest.sha.slice(0,7)}</small><button hidden id="latest">Učitaj izmjene</button><select id="route" aria-label="Ekran"></select><select id="device" aria-label="Uređaj"><option value="0">Prilagodi</option><option value="1">Računalo</option><option value="2">Tablet</option><option value="3">Mobitel</option></select><select id="phase" aria-label="Stanje"></select><button id="theme">Svijetlo</button><a id="reference" rel="noopener" target="_blank">v153 ↗</a><a id="studio" rel="noopener" target="_blank">Privatni Studio ↗</a></header>
<main><iframe title="WEB s oglednim podacima"></iframe></main><script type="module" src="./live.js"></script></html>`);
writeFileSync("design-output/live.js",`
const q=id=>document.getElementById(id), frame=document.querySelector('iframe'), route=q('route'),device=q('device'),phase=q('phase'),params=new URLSearchParams(location.search);
const data=await fetch('/web124/version.json').then(r=>r.json());

setInterval(async()=>{if(document.hidden)return;try{const next=await fetch('/web124/version.json',{cache:'no-store'}).then(r=>r.json());if(next.sha!==data.sha){const button=q('latest');button.hidden=false;button.onclick=()=>location.reload()}}catch{}},30000);
const home='/student/moji-zadaci';
for(const path of data.routes)route.add(new Option(path===home?'Moji zadaci':path,path));
route.value=data.routes.includes(params.get('screen'))?params.get('screen'):home;
device.value=['1','2','3'].includes(params.get('device'))?params.get('device'):'0';
let dark=params.get('theme')!=='light';
function render(){
 const path=route.value, pilot=path===home, state=phase.value;
 const roles={student:'student',nastavnik:'teacher',ustanova:'admin',operater:'operator',profil:'student',poruke:'student','ogledni-rad':'student','dodatak-word':'student','moja-prava':'student','moje-prijave':'student'};
 const role=path===params.get("screen")&&["student","teacher","admin","operator","engineer","appadmin","public"].includes(params.get("role"))?params.get("role"):path.startsWith('/operater/lektin-')?'appadmin':Object.hasOwn(roles,path.split('/')[1])?path.split('/')[1]:'public';
 const qs=new URLSearchParams({screen:path,role,device:device.value,theme:dark?'dark':'light',state,path:path.replace(/\\[(\\w+)\\]/g,(_,k)=>({skicaId:'nova',grupa:'Grupa A',courseId:role==='teacher'?'2c1d0e9f-8a7b-4c6d-9e5f-4a3b2c1d0e01':'0b9f6c1e-1d2a-4c3b-8e4f-5a6b7c8d9e01',conversationId:'00000000-0000-4000-8000-0000003510c1',questionnaireId:'00000000-0000-4000-8000-0000000000b1'})[k]||'1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e01')});
 q('theme').textContent=dark?'Svijetlo':'Tamno';
 history.replaceState(null,'','?'+qs);
 localStorage.setItem('ductura.appearance.v1',JSON.stringify({...JSON.parse(localStorage.getItem('ductura.appearance.v1')||'{}'),theme:qs.get('theme')}));
 const companion=new URLSearchParams(qs);companion.delete('path');if(companion.get('state')==='full')companion.set('state','ready');
 frame.src='/web124/'+(pilot?'index':'view')+'.html?'+qs;
 q('studio').href='https://ductura-zadaci-dizajn-a47d.totalcoyote65.chatgpt.site/?'+companion;
 const reference=new URL(q('studio').href);reference.searchParams.set('source','prototype');q('reference').href=reference.href;
 const [w,h]=[['100%','100%'],['1440px','900px'],['820px','1180px'],['390px','844px']][+device.value];
 frame.style.width=w;frame.style.height=h;
}
function states(){phase.replaceChildren();for(const key of (route.value===home?data.states:data.fullStates)) phase.add(new Option(({ready:'S podacima',full:'S podacima',empty:'Prazno',error:'Pogreška',loading:'Učitavanje',long:'Dugi tekst'})[key]||key,key));if([...phase.options].some(o=>o.value===params.get('state')))phase.value=params.get('state');render()}
route.onchange=states;phase.onchange=device.onchange=render;q('theme').onclick=()=>{dark=!dark;render()};states();
`);
