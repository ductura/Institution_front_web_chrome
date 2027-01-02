// Design Live only. Local preferences belong to one demo role in this browser.
const copy=x=>JSON.parse(JSON.stringify(x));
const activities=['Pisanje','Pregled zadataka','Čitanje','Prezentiranje'];
const activity=path=>/prezent|obrana/.test(path)?3:/editor|nastavi-pisati|pisanje|uredi-rad/.test(path)?0:/zadat|tjedan|rokov/.test(path)?1:/citanje|pregled-rada|predani-rad|recenzij/.test(path)?2:-1;
export function appearanceState(d,role,path){
 const key='ductura.looks.v1.'+role,root=d.documentElement;
 const system=matchMedia('(prefers-color-scheme: dark)');
 let data={mode:1,theme:'',saved:[],history:[],map:{},manual:''},trialTheme='';
 try{Object.assign(data,JSON.parse(localStorage.getItem(key)))}catch{}
 if(!Array.isArray(data.saved))data.saved=[];
 if(!Array.isArray(data.history))data.history=[];
 if(!data.map||typeof data.map!=='object')data.map={};
 if(![0,1,2].includes(data.mode))data.mode=1;
 const original=root.dataset.theme||'dark';
 function active(p=path){
  const id=data.map[data.manual!==''?data.manual:activity(p)];
  return data.saved.find(item=>item.id===id)||{values:{}};
 }
 function theme(t){
  if(t)trialTheme=t;
  const mode=trialTheme||active().theme||data.theme;
  if(!mode)return;
  const h=new Date().getHours();
  const next=mode==='auto'?(h>=7&&h<19?'light':'dark'):mode==='system'?(system.matches?'dark':'light'):mode;
  if(root.dataset.theme!==next)root.dataset.theme=next;
 }
 const tick=()=>theme(),timer=setInterval(tick,60000);
 system.addEventListener('change',tick);
 return {data,original,active,theme,write(){try{localStorage.setItem(key,JSON.stringify(data));return true}catch{return false}},
  destroy(){clearInterval(timer);system.removeEventListener('change',tick);if(trialTheme||data.theme||active().theme)root.dataset.theme=original}};
}

const css=`
:host{display:block;width:100%;min-width:0;container-type:inline-size;color:var(--ink,#edf3fa);--blue:var(--accent,#79bdff);--line:color-mix(in srgb,currentColor 13%,transparent);--tint:color-mix(in srgb,var(--blue) 14%,transparent);font:500 14px/1.4 var(--ff-ui,system-ui)}
*{box-sizing:border-box} [hidden]{display:none!important}
button,input,select{font:inherit;min-width:0;color:inherit;border:0;background:transparent;border-radius:9px;min-height:36px;padding:6px 9px;cursor:pointer;transition:background .16s,color .16s}
button:hover,select:hover,button[aria-pressed=true]{color:var(--blue);background:var(--tint)}
button:disabled,select:disabled{opacity:.42;cursor:default}
button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid var(--blue);outline-offset:1px}
option{background:Canvas;color:CanvasText}
.row,.tabs,.bar,summary,.foot{display:flex;align-items:center;gap:5px}
.row{flex-wrap:wrap;justify-content:space-between}
.tabs{background:color-mix(in srgb,currentColor 6%,transparent);padding:3px;border-radius:12px;gap:2px}
.tabs button{font-size:13px;min-height:32px;padding:4px 11px}
.bar{margin:10px 0 7px}.bar select,.grow{flex:1}
.bar select{font-weight:600;max-width:100%;text-overflow:ellipsis}
svg{display:block;flex:none}button:has(svg){display:inline-flex;align-items:center;gap:6px;justify-content:center}
.stage{display:grid;place-items:center;position:relative;background:radial-gradient(ellipse at 50% 140%,#23374d,#0a0e14 78%);border-radius:16px;box-shadow:0 0 0 1px var(--line);overflow:hidden;height:clamp(215px,55cqi,348px)}
.stage iframe{border:0;position:absolute;transform-origin:top left;box-shadow:0 5px 35px #0005;background:#0b0f14}
.stage span{position:absolute;color:#b9c9de;background:#10141c;inset:0;display:grid;place-items:center}
.foot{margin:9px 0;flex-wrap:wrap;font-size:13px}
.primary,.primary:hover{color:#092039;background:#96cdff;padding:9px 16px;font-weight:650;border-radius:11px}
.primary:hover{background:#b4dbff}
.small,small{font-size:12px;color:color-mix(in srgb,currentColor 73%,transparent)}
.status{font-size:12px;min-height:18px;margin:2px 0 10px;overflow-wrap:anywhere}
.quick,.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:20px}
label,.quick>div{display:flex;align-items:center;justify-content:space-between;gap:4px;border-top:1px solid var(--line);padding:5px 0;min-width:0;font-size:13px}
label select{color:var(--blue);max-width:64%;text-align:right;padding-inline:3px;text-overflow:ellipsis}
.colors{display:flex;align-items:center;gap:4px}
.colors button{width:24px;height:29px;min-height:0;padding:3px}
.colors i{display:block;border-radius:50%;aspect-ratio:1;background:var(--color)}
.colors [aria-pressed=true] i{outline:1.5px solid currentColor;outline-offset:2px}
.colors select{width:34px;color:transparent;background:linear-gradient(45deg, transparent 48%,var(--blue) 49% 62%,transparent 63%) 10px 51%/7px 7px no-repeat,linear-gradient(-45deg,transparent 48%,var(--blue) 49% 62%,transparent 63%) 15px 51%/7px 7px no-repeat;appearance:none}
.colors select:hover{color:transparent}.colors option{color:CanvasText}
@container(max-width:550px){
 .foot{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
 .foot .grow{display:none}.foot .primary{grid-column:1/-1;min-height:41px}
 .foot button{font-size:13px;line-height:18px}
 .colors{gap:2px}.colors button{width:22px}
}
details{border-top:1px solid var(--line)}summary{list-style:none;padding:12px 2px;cursor:pointer;font-weight:600}
summary:after{content:'＋';margin-left:auto;color:var(--blue)}details[open] summary:after{content:'−'}
.strip{display:flex;gap:9px;overflow:auto;scrollbar-width:thin;padding:6px 2px 12px}
.strip button{flex:none;width:108px;padding:5px;text-align:left;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mini{display:block;height:49px;position:relative;margin:0 0 6px;border-radius:7px;background:var(--bg);border:1px solid #8885;overflow:hidden}
.mini:before{content:'';position:absolute;inset:0 75% 0 0;background:linear-gradient(transparent 25%,var(--tone) 25% 35%,transparent 35%),#80808030}
.mini:after{content:'';position:absolute;left:34%;top:20%;width:43%;height:4px;background:var(--tone);box-shadow:0 var(--step) #8889,0 calc(2 * var(--step)) #8886,0 calc(3 * var(--step)) #8884}
.tools{display:flex;gap:4px;flex-wrap:wrap;font-size:13px;margin:4px 0 9px}
.tools button{color:var(--blue)}input{border:1px solid var(--line);width:100%;cursor:text}
.inside{border-left:2px solid var(--blue);padding-left:12px;margin:8px 0}
.inside select{max-width:55%}
@container(max-width:550px){.quick,.fields{grid-template-columns:minmax(0,1fr)}.tabs button{padding:4px 7px;font-size:12px}.row .tabs:first-child{width:100%}.tabs:first-child button{flex:1}.foot button{padding:6px 8px}.stage{height:240px}.bar{gap:1px}.bar button{padding:5px}.foot{gap:1px}.row{justify-content:center}.small{font-size:11px}}
@media(prefers-reduced-motion:reduce){*{transition:none}}
`;
const paths=['M3 4h18v13H3z M9 21h6m-3-4v4','M5 2h14v20H5z M11 19h2','M7 2h10v20H7z M11 19h2','M9 4H4v5 M15 4h5v5 M4 15v5h5m6 0h5v-5','M9 5l-6 6 6 6M4 11h10q6 0 6 7','M15 5l6 6-6 6m5-6H10q-6 0-6 7','M5 21l4-1L21 8l-5-5L4 15zM13 6l5 5','M4 3l16 9-7 1-3 7z'];
const icon=n=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[n]+'"/></svg>';
const themes=[['dark','Tamna'],['light','Svijetla'],['system','Sustav'],['auto','Prema dobu dana']];
const preset=[['Moji zadaci',0,0,0,0,0],['Akademski',2,2,0,2,2],['Minimalistički',5,0,1,1,3],['Fokus',1,1,3,2,1]];
export function appearanceHome({d,personal:p,model,defs,extra,match,targets,route,open,sizes}){
 const host=d.createElement('div');host.dataset.home40='';
 const sh=host.attachShadow({mode:'open'}),q=s=>sh.querySelector(s);
 const {data,original,active}=p.looks;
 sh.innerHTML='<style>'+css+'</style>'+`
 <div class="row"><div class="tabs modes" role="group" aria-label="Prikaz uređivača"></div><div class="tabs devices" role="group" aria-label="Uređaj"></div></div>
 <div class="bar"><select aria-label="Ekran za pregled"></select><button class="undo" aria-label="Poništi" title="Poništi"></button><button class="redo" aria-label="Ponovi" title="Ponovi"></button><button class="expand" aria-label="Povećaj pregled" title="Povećaj pregled"></button></div>
 <div class="stage"><span>Učitavanje pregleda…</span></div>
 <div class="foot"><button class="compare">Drži za usporedbu</button><button class="pick">Klikni i uredi</button><div class="grow"></div><button class="primary" data-personal-entry>Uredi izgled</button></div>
 <div class="inside" hidden></div><div class="quick"></div>
 <div class="row extras"><button class="all">Primijeni na sve uređaje</button><button class="save">Spremi kao…</button></div>
 <div class="status" role="status"></div>
 <div class="more"><details class="library"><summary>Moji spremljeni izgledi</summary><div class="strip"></div><div class="tools"></div><form hidden><input maxlength="50" required aria-label="Naziv izgleda" placeholder="Naziv izgleda"><div class="tools"><button>Spremi</button><button type="button">Odustani</button></div></form></details>
 <details class="automation"><summary>Izgled prema aktivnosti</summary><div class="fields"></div><small>Odaberi automatsko prepoznavanje ekrana ili ručno uključi aktivnost. Odabrana kombinacija ima prednost nad brzim postavkama.</small></details>
 <details class="history"><summary>Povijest izgleda</summary><div class="strip"></div></details></div>`;
 const make=(h,tag,t)=>{const a=d.createElement(tag);a.textContent=t;h.append(a);return a};
 const btn=(h,t,fn)=>{const b=make(h,'button',t);b.onclick=fn;return b};
 const options=(s,items,v)=>{s.replaceChildren();for(const [k,t] of items)s.add(new Option(t,k));s.value=v};
 const select=(h,t,items,v,fn)=>{const l=make(h,'label',t),s=make(l,'select','');s.setAttribute('aria-label',t);options(s,items,v);s.onchange=()=>fn(s.value);return s};
 const note=t=>q('.status').textContent=t;
 const screen=q('.bar select'),stage=q('.stage'),inside=q('.inside');
 for(const opt of route.options)screen.add(new Option(opt.text,opt.value));
 screen.value=p.screen;
 let size=p.device,frame,ready=false,picking=false,expanded=false,selected=-1,previous=null,comparing=false,cleanup=()=>{};
 const undo=[],redo=[],key=()=>p.key(size);
 const validRow=row=>Object.fromEntries(Object.entries(row||{}).filter(([i,v])=>p.valid(v,+i)));
 const own=k=>k===p.key(0)||k.startsWith(p.key(0)+':theme:')||k.startsWith('device:'+p.role+':')||k.startsWith('screen:'+p.role+':');
 function snapshot(){
  return copy({rules:Object.fromEntries(Object.entries(model().rules).filter(([k])=>own(k))),theme:data.theme,map:data.map,manual:data.manual});
 }
 function values(state,path=screen.value){
  const rules=state.rules;
  const look=data.saved.find(x=>x.id===state.map[state.manual!==''?state.manual:activity(path)]);
  const mode=look?.theme||state.theme||original;
  const h=new Date().getHours();
  const theme=mode==='auto'?(h>=7&&h<19?'light':'dark'):mode==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):mode;
  const row=Object.assign({},rules[p.key(0)],model().rules['device:'+size],rules[key()],rules[p.key(4,path)],rules[p.key(0,path,theme)],rules[p.key(size,path,theme)],rules[p.key(4,path,theme)],look?.values,model().locks);
  const values=defs.map(([,name,opts],i)=>p.valid(row[i],i)?row[i]:model().rules.global?.[i]??(i===5?'Minimal':opts[0][0]));
  return {values,theme:look?.theme||state.theme||original};
 }
 const current=()=>values(snapshot());
 function write(){if(!p.looks.write())note('Lokalna pohrana nije dostupna.')}
 function commit(state,message,record=true){
  previous=snapshot();
  if(record){undo.push(previous);redo.length=0}
  data.history.unshift({...previous,time:Date.now(),size});data.history.length=Math.min(12,data.history.length);
  Object.assign(data,{theme:state.theme,map:state.map,manual:state.manual});
  const rows=Object.fromEntries(Object.keys(previous.rules).map(k=>[k,{}]));
  const ok=p.replace({...rows,...state.rules});
  if(!state.theme&&!active().theme)d.documentElement.dataset.theme=original;
  render();note(ok?message:'Pohrana nije dostupna.');write();
 }
 function change(i,v){
  const state=snapshot();
  if(i==='theme')state.theme=v;
  else if(!(i in (model().locks||{}))){
   const row=state.rules[key()]??={};
   if(v==='')delete row[i];else row[i]=v;
   const page=state.rules[p.key(4,screen.value)];if(page&&i in page){if(v==='')delete page[i];else page[i]=v}
  }
  commit(state,active(screen.value).values[i]!==undefined?'Aktivna kombinacija određuje ovu vrijednost.':i==='theme'&&v==='auto'?'Svijetla od 7 do 19 h, zatim tamna.':'Spremljeno u ovom pregledniku.');
 }
 function fit(){
  if(!frame)return;
  const [w,h]=sizes[size],s=expanded?1:Math.min(stage.clientWidth/w,stage.clientHeight/h,1);
  Object.assign(frame.style,{width:w+'px',height:h+'px',transform:'scale('+s+')',left:Math.max(0,(stage.clientWidth-w*s)/2)+'px',top:Math.max(0,(stage.clientHeight-h*s)/2)+'px'});
 }
 const observer=new ResizeObserver(()=>{if(host.isConnected&&stage.clientWidth&&!frame)load();else fit()});observer.observe(stage);
 function preview(){
  if(!ready||!frame?.contentDocument)return;
  const result=values(comparing&&previous?previous:snapshot());
  frame.contentDocument.dispatchEvent(new CustomEvent('appearance-trial',{detail:{...result.values,theme:result.theme}}));
 }
 function inspect(on){
  picking=on;q('.pick').setAttribute('aria-pressed',String(on));q('.pick').textContent=on?'Odustani':'Klikni i uredi';
  frame?.contentDocument?.querySelector('main>iframe')?.contentDocument?.body?.classList.toggle('picking30',on);
 }
 function load(){
  cleanup();frame?.remove();ready=false;inside.hidden=true;inspect(false);q('.stage span').hidden=false;
  frame=make(stage,'iframe','');frame.title='Pregled izgleda';
  const url=new URL('/',location.href);
  url.search=new URLSearchParams({tasks:'b',trial:'1',previewOnly:'1',device:size,role:p.role,screen:screen.value,theme:original});
  frame.addEventListener('trial-ready',()=>{
   const doc=frame.contentDocument,app=doc.querySelector('main>iframe').contentDocument;
   const path=doc.getElementById('route').value;
   if([...screen.options].some(o=>o.value===path))screen.value=path;
   cleanup();ready=true;fit();preview();inspect(data.mode===2);
   const pick=e=>{
    if(!picking)return;
    e.stopImmediatePropagation();e.preventDefault();inspect(false);
    const ids=[];
    defs.forEach(([,name],i)=>{
     const selector=(extra[i-23]?.[2]||targets[i]||'').replace(/:(hover|active|focus-visible)\b/g,'');
     if(selector&&e.target.closest(match(selector)))ids.push([i,name]);
    });
    if(!ids.length)for(const i of [0,1,2,3,4])ids.push([i,defs[i][1]]);
    inside.replaceChildren();inside.hidden=false;
    const field=select(inside,'Svojstvo',ids,ids.some(([i])=>i===23)?23:ids[0][0],update);
    const control=select(inside,'Vrijednost',[],'',v=>change(+field.value,v));
    function update(){const i=+field.value;options(control,defs[i][2],current().values[i]);control.disabled=i in (model().locks||{})}
    update();btn(inside,'Zatvori',()=>inside.hidden=true);
   };
   app.addEventListener('click',pick,true);
   const done=()=>{if(app.querySelector('#root button,#root main,#root a')){q('.stage span').hidden=true;watch.disconnect()}};
   const watch=new MutationObserver(done);watch.observe(app.body,{childList:true,subtree:true});done();
   cleanup=()=>{watch.disconnect();app.removeEventListener('click',pick,true)};
  });
  frame.src=url.href;fit();
 }
 const palette=['#65b5ff','#46d4bf','#bea4ff','#f2bb64','#ff998b','#d4d7dc','#90bdff','#83d9c2'];
 for(const sheet of d.styleSheets)try{
  for(const rule of sheet.cssRules)if(rule.selectorText==='html[data-design-variant="b"]')
   for(const m of rule.cssText.matchAll(/data-ds-color="(\d+)"\]\s*\{\s*--ds21:\s*(#[\da-f]+)/gi))palette[+m[1]]=m[2];
 }catch{}
 function mini(host,title,look,fn){
  const b=btn(host,'',fn);b.title=title;
  const m=make(b,'i','');m.className='mini';
  m.style.setProperty('--tone',palette[look.values[0]]||palette[0]);
  m.style.setProperty('--step',[7,8,9,5,6,6,8,9,10][look.values[4]]+'px');
  m.style.setProperty('--bg',look.theme==='light'?'#f0f3f9':'#11151b');
  b.append(title);return b;
 }
 function applyLook(item){
  const state=snapshot();state.rules[key()]=validRow(item.values);
  if(item.theme)state.theme=item.theme;
  commit(state,'Primijenjeno · '+item.name);
 }
 function library(){
  const strip=q('.library .strip'),tools=q('.library .tools');strip.replaceChildren();tools.replaceChildren();
  for(const [name,...a] of preset){
   const item={name,values:a.map(String)};
   mini(strip,name,item,()=>applyLook(item));
  }
  data.saved.forEach((item,i)=>{
   const b=mini(strip,item.name,item,()=>{selected=i;applyLook(item)});
   b.setAttribute('aria-pressed',String(i===selected));
  });
  const item=data.saved[selected];
  if(item){
   btn(tools,'Preimenuj',()=>edit(true));
   btn(tools,'Dupliciraj',()=>edit(false,item));
  }
  btn(tools,'Novi izgled',()=>edit(false));
  const history=q('.history .strip');history.replaceChildren();
  if(!data.history.length)make(history,'small','Nakon prve promjene ovdje možeš vratiti prethodni izgled.');
  for(const state of data.history){
   const t=new Date(state.time).toLocaleTimeString('hr',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
   mini(history,t,values(state),()=>commit(copy(state),'Vraćena verzija · '+t));
  }
 }
 const form=q('form'),input=q('input');
 function edit(rename,duplicate){
  q('.library').open=true;form.hidden=false;
  const item=data.saved[selected],source=rename?item:duplicate;
  input.value=rename?item.name:source?source.name.slice(0,40)+' · kopija':'';
  input.focus();form.onsubmit=e=>{
   e.preventDefault();const name=input.value.trim();if(!name)return;
   if(rename)item.name=name;
   else selected=data.saved.push({...(source?copy(source):current()),name,id:crypto.randomUUID()})-1;
   form.hidden=true;render();note('Spremljeno · '+name);write();
  };
 }
 form.querySelector('[type=button]').onclick=()=>form.hidden=true;
 const modeNames=['Minimal','Interaktivni','Studio'],deviceNames=['Računalo','Tablet','Mobitel'];
 const modes=modeNames.map((t,i)=>btn(q('.modes'),t,()=>{data.mode=i;write();inside.hidden=true;inspect(i===2);render()}));
 const devices=deviceNames.map((t,i)=>{
  const b=btn(q('.devices'),'',()=>{size=i+1;render();load()});b.title=t;b.setAttribute('aria-label',t);b.innerHTML=icon(i);return b;
 });
 const quick=q('.quick');
 const themeSelect=select(quick,'Tema',themes,original,v=>change('theme',v));
 const colors=make(quick,'div','Naglasak'),swatches=make(colors,'span','');swatches.className='colors';
 const dots=palette.slice(0,5).map((tone,i)=>{
  const b=btn(swatches,'',()=>change(0,String(i)));b.title=defs[0][2][i][1];b.setAttribute('aria-label',b.title);make(b,'i','').style.setProperty('--color',tone);return b;
 });
 const allColors=make(swatches,'select','');allColors.setAttribute('aria-label','Boja naglaska');options(allColors,defs[0][2],0);allColors.onchange=()=>change(0,allColors.value);
 const controls=[allColors,...['Font','Ikone','Razmak','Gustoća','Animacije'].map((t,n)=>select(quick,t,defs[n+1][2],0,v=>change(n+1,v)))];
 function render(){
  const look=current();
  modes.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===data.mode)));
  devices.forEach((b,i)=>b.setAttribute('aria-pressed',String(i+1===size)));
  for(const s of ['.quick','.extras','.more','.pick'])q(s).hidden=data.mode===0;
  q('.undo').disabled=!undo.length;q('.redo').disabled=!redo.length;q('.compare').disabled=!previous;
  themeSelect.value=look.theme;
  allColors.title=defs[0][2].find(x=>x[0]===look.values[0])?.[1]||'Sve boje';
  controls.forEach((s,i)=>{s.value=look.values[i];s.disabled=i in (model().locks||{})});
  dots.forEach((b,i)=>{b.setAttribute('aria-pressed',String(+look.values[0]===i));b.disabled=allColors.disabled});
  const fields=q('.fields');fields.replaceChildren();
  select(fields,'Aktivnost',[['','Automatski'],...activities.map((v,i)=>[i,v])],data.manual,v=>{const state=snapshot();state.manual=v;commit(state,'Promijenjena aktivnost.')});
  activities.forEach((t,i)=>select(fields,t,[['','Uobičajeno'],...data.saved.map(x=>[x.id,x.name])],data.map[i]||'',v=>{
   const state=snapshot();state.map[i]=v;commit(state,'Spremljeno · '+t);
  }));
  library();preview();
 }
 for(const [s,i] of [['.undo',4],['.redo',5],['.expand',3],['.primary',6],['.pick',7]])q(s).insertAdjacentHTML('afterbegin',icon(i));
 q('.primary').onclick=()=>open({size,path:screen.value});
 q('.undo').onclick=()=>{redo.push(snapshot());commit(undo.pop(),'Poništeno.',false)};
 q('.redo').onclick=()=>{undo.push(snapshot());commit(redo.pop(),'Ponovljeno.',false)};
 q('.compare').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);comparing=true;preview()};
 const endCompare=()=>{comparing=false;preview()};
 q('.compare').onlostpointercapture=endCompare;
 q('.compare').onkeydown=e=>{if(e.key===' '||e.key==='Enter'){comparing=true;preview()}};
 q('.compare').onkeyup=q('.compare').onblur=endCompare;
 q('.pick').onclick=()=>inspect(!picking);
 q('.expand').onclick=()=>{
  expanded=!expanded;stage.style.height=expanded?'max(320px,64dvh)':'';
  stage.style.overflow=expanded?'auto':'hidden';stage.scrollTo(0,0);fit();
  q('.expand').setAttribute('aria-pressed',String(expanded));
  q('.expand').title=expanded?'Prilagodi veličini prozora':'Povećaj pregled';
  q('.expand').setAttribute('aria-label',q('.expand').title);
  stage.scrollIntoView({block:'nearest'});
 };
 q('.all').onclick=()=>{
  const state=snapshot(),row=validRow(current().values);
  for(const n of [1,2,3])state.rules[p.key(n)]={...row};
  commit(state,'Primijenjeno na sve tri veličine. Iznimke za ekrane ostaju.');
 };
 q('.save').onclick=()=>edit(false);
 screen.onchange=()=>{render();load()};
 function returned(){if(host.isConnected){render();load()}}
 d.addEventListener('personal-refresh',returned);
 function hide(){if(!host.isConnected&&!frame)return;cleanup();frame?.remove();frame=null;ready=false;host.remove();}
 return {
  show(heading){
   if(host.previousElementSibling===heading)return;
   hide();heading.after(host);render();
   if(host.getClientRects().length)load();
  },
  hide,destroy(){hide();observer.disconnect();d.removeEventListener('personal-refresh',returned)}
 };
}
