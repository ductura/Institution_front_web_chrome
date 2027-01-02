// Design Live only. Trials are disposable and never write to the app profile.
export function gallery({host,mode,notify,visit,save,choices={},defs,names,values,locked={},sample}){
 const atlas=mode==='atlas',byId=id=>document.getElementById(id);
 const node=(p,t,c='',s='')=>{const el=document.createElement(t);el.className=c;el.textContent=s;p.append(el);return el};
 const button=(p,title,run)=>{const b=node(p,'button','',title);b.type='button';b.onclick=run;return b};
 const select=(p,title,options)=>{
  const s=node(p,'select');s.setAttribute('aria-label',title);
  for(const [key,name] of options)s.add(new Option(name,key));
  return s;
 };
 const panel=node(host,'section','gallery33');
 node(panel,'style','',`
 .gallery33{font:14px/1.45 system-ui;color:#e3eaf3;display:flex;flex-direction:column;gap:12px;min-height:0;width:100%;height:100%;overflow:auto;color-scheme:dark;--tile:300px}
 .gallery33 .row33{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
 .gallery33 :is(input,select,button){font:inherit;color:inherit;min-width:0;max-width:100%;background:#222a35;border:1px solid #ffffff18;border-radius:10px;padding:8px 12px}
 .gallery33 input[type=search]{flex:1 1 165px}
 .gallery33 button:enabled:hover,.gallery33 button:focus-visible{background:#264361;color:#bae0ff}
 .gallery33 button:disabled{opacity:.55}
 .gallery33 :is(small,output){font-size:13px;color:#b1bfce}
 .gallery33 .grid33{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(var(--tile),100%),1fr));gap:12px;grid-auto-rows:max-content;align-content:start;min-height:0;overflow:auto;flex:1 1 auto;padding:2px;scrollbar-gutter:stable}
 .gallery33 .grid33 h3{grid-column:1/-1;font-size:14px;margin:6px 0 0;color:#a6d4ff}
 .gallery33 .grid33 .tile33{padding:0;display:grid;grid-template-rows:max-content max-content;overflow:hidden;text-align:left;align-content:start;min-width:0;border:1px solid #ffffff17;background:#171e27;border-radius:12px}
 .gallery33 .caption33{padding:10px;display:flex;align-items:center;gap:8px;justify-content:space-between}
 .gallery33 .caption33 button,.gallery33 .primary33{color:#c3e3ff;background:#234162}
 .gallery33 .stage33{position:relative;overflow:hidden;display:grid;place-items:center;aspect-ratio:var(--ratio);width:100%;max-height:min(63dvh,var(--tile));color:#96aac2;background:#090e14;font-size:12px}
 .gallery33 .stage33 iframe{position:absolute;inset:0;border:0;pointer-events:none;transform-origin:top left;opacity:0}
 .gallery33 .trial33{grid-template-columns:repeat(2,minmax(0,1fr))}
 .gallery33 .trial33 .stage33{max-height:58dvh}
 .gallery33 .trial33:has(.tile33:nth-child(3)) .stage33{max-height:29dvh}
 .gallery33 .trial33:has(details){grid-template-columns:1fr}
 @media(max-width:650px){.gallery33 .trial33{grid-template-columns:1fr}.gallery33 :is(input,button,select){padding:7px;font-size:13px}.gallery33 .trial33 .stage33{max-height:30dvh}}
 `);
 const bar=node(panel,'div','row33'),status=node(panel,'output'),grid=node(panel,'div','grid33');
 const roles=[...byId('role').options].map(o=>[o.value,o.text]);
 const routes=[...byId('route').options].map(o=>[o.value,o.text]);
 const active=byId('role').value,path=byId('route').value;
 const size=select(bar,'Uređaj',[[1,'Računalo'],[2,'Tablet'],[3,'Mobitel']]);
 size.value=+byId('device').value||(innerWidth<600?3:innerWidth<1000?2:1);
 const dims=()=>[[1440,900],[820,1180],[390,844]][size.value-1];
 let scope=()=>+size.value;
 const live=new Map(),abort=new AbortController();
 const resize=new ResizeObserver(entries=>{for(const {target} of entries)live.get(target)?.fit()});
 function remove(slot){
  const item=live.get(slot);if(!item)return;
  clearTimeout(item.timer);resize.unobserve(slot);item.frame.remove();live.delete(slot);
  slot.firstChild.textContent='Prikaži pregled';
 }
 function clear(){for(const slot of live.keys())remove(slot);grid.replaceChildren()}
 function preview(slot,screen,role,row){
  const [w,h]=dims(),frame=document.createElement('iframe'),label=slot.firstChild;
  frame.title='Pregled · '+screen;frame.tabIndex=-1;frame.inert=true;
  const item={frame,row,ready:false,fit(){
   const k=Math.min(slot.clientWidth/w,slot.clientHeight/h);
   Object.assign(frame.style,{width:w+'px',height:h+'px',left:(slot.clientWidth-w*k)/2+'px',top:(slot.clientHeight-h*k)/2+'px',transform:'scale('+k+')'});
  },apply(){frame.contentDocument.dispatchEvent(new CustomEvent('appearance-trial',{detail:{...(values?.(scope())||choices),...item.row,...(atlas?{}:locked)}}))}};
  label.textContent='Učitavanje…';live.set(slot,item);
  item.timer=setTimeout(()=>{label.textContent='Pregled nije dostupan.'},20000);
  frame.addEventListener('trial-ready',()=>{
   if(live.get(slot)!==item)return;
   clearTimeout(item.timer);item.ready=true;item.apply();frame.style.opacity='1';label.textContent='';
   const choose=slot.parentElement.querySelector('button');if(choose)choose.disabled=false;
  });
  frame.src='/?'+new URLSearchParams({tasks:'b',trial:'1',previewOnly:'1',device:size.value,role,screen,theme:new URLSearchParams(location.search).get('theme')||'dark'});
  slot.append(frame);item.fit();resize.observe(slot);
 }
 function ratio(){panel.style.setProperty('--ratio',dims().join('/'))}
 ratio();
 let observer,filterTimer,hoverTimer,scrollTimer;
 if(atlas){
  const role=select(bar,'Uloga',[['','Sve uloge'],...roles]);
  const search=node(bar,'input');search.type='search';search.placeholder='Pretraži ekrane…';search.setAttribute('aria-label','Pretraži ekrane');
  const zoom=node(bar,'input');zoom.type='range';zoom.min=200;zoom.max=650;zoom.step=25;zoom.value=300;zoom.setAttribute('aria-label','Veličina pregleda');
  const counts=node(bar,'small','','300 px');
  zoom.oninput=()=>{counts.textContent=zoom.value+' px';panel.style.setProperty('--tile',counts.textContent.replace(' ',''))};
  const normalize=s=>s.toLocaleLowerCase('hr').normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d');
  const visible=new Set(),terms=new Map(routes.map(([p,t])=>[p,normalize(t+' '+p)]));
  function show(slot){
   if(!grid.contains(slot)||live.has(slot))return;
   if(live.size>=4)remove(live.keys().next().value);
   preview(slot,slot.dataset.path,slot.dataset.role,{});
  }
  observer=new IntersectionObserver(entries=>{
   for(const e of entries){
    if(!grid.contains(e.target))continue;
    if(e.isIntersecting)visible.add(e.target);
    else visible.delete(e.target)
   }
   clearTimeout(scrollTimer);
   scrollTimer=setTimeout(()=>{
    for(const slot of live.keys())if(!visible.has(slot))remove(slot);
    for(const slot of visible)if(live.size<4)show(slot);
   },110);
  },{root:grid});
  let catalog;
  function draw(){
   if(!catalog)return;
   clearTimeout(filterTimer);clearTimeout(hoverTimer);clearTimeout(scrollTimer);observer.disconnect();visible.clear();clear();ratio();grid.scrollTop=0;
   const query=normalize(search.value.trim());
   const groups=new Map([...roles,['shared','Zajednički ekrani']].map(([key,title])=>[key,{title,items:[]}]));
   let total=0;
   for(const [p,title] of routes){
    const allowed=catalog[p]?.[1]||[];
    if(role.value&&(allowed.length?!allowed.includes(role.value):role.value==='public'))continue;
    if(!terms.get(p).includes(query))continue;
    const key=role.value||(allowed.length===1?allowed[0]:'shared');
    groups.get(key).items.push([p,title,role.value||(allowed.includes(active)?active:allowed[0])||(active==='public'?'student':active)]);total++;
   }
   status.textContent=total+' / '+routes.length+' ekrana · Odaberi ekran za otvaranje.';
   if(!total)node(grid,'small','','Nema rezultata. Promijeni ulogu ili pojam pretrage.');
   for(const {items,title} of groups.values()){
    if(!items.length)continue;
    node(grid,'h3','',title+' · '+items.length);
    for(const [p,name,r] of items){
     const tile=button(grid,'',()=>visit(p,r));tile.className='tile33';tile.setAttribute('aria-label',name);tile.title=p;
     const slot=node(tile,'span','stage33');node(slot,'span','','Prikaži pregled');slot.dataset.path=p;slot.dataset.role=r;
     node(tile,'span','caption33',name);tile.onfocus=()=>show(slot);
     tile.onpointerenter=()=>{clearTimeout(hoverTimer);hoverTimer=setTimeout(()=>show(slot),150)};
     tile.onpointerleave=()=>clearTimeout(hoverTimer);observer.observe(slot);
    }
   }
  }
  search.oninput=()=>{clearTimeout(filterTimer);filterTimer=setTimeout(draw,160)};
  role.onchange=size.onchange=draw;
  status.textContent='Učitavanje kataloga…';
  fetch('/screens.json',{signal:abort.signal}).then(r=>r.json()).then(data=>{catalog=data;draw()}).catch(()=>{status.textContent='Katalog nije dostupan.'});
 }else{
  grid.classList.add('trial33');
  const length=select(bar,'Duljina turnira',[[5,'Brzi · 5'],[defs.length,'Sve · '+defs.length]]);
  const target=select(bar,'Primijeni odabire',[[1,'Ovaj uređaj'],[0,'Svi uređaji']]);
  const count=select(bar,'Broj varijanti',[[2,'Dvije varijante'],[4,'Četiri varijante']]);
  scope=()=>+target.value?+size.value:0;
  const store='ductura.tournament.v4.',letters='ABCD',history=[],seen=new Set();
  let options=[],pool=[],fields=[],last=-1,saved=false;
  const read=k=>{try{return JSON.parse(localStorage.getItem(store+k))||{}}catch{return {}}};
  const prefs=read('prefs');
  for(const [key,control] of Object.entries({size,length,target,count})){
   if([...control.options].some(o=>o.value===prefs[key]))control.value=prefs[key];
  }
  const session=()=>[length.value,scope()].join('.');
  function remember(){
   try{
    localStorage.setItem(store+'prefs',JSON.stringify({size:size.value,length:length.value,target:target.value,count:count.value}));
    localStorage.setItem(store+session(),JSON.stringify({history,options,pool,last,saved}));
   }catch{notify('Nije moguće spremiti napredak nakon zatvaranja.')}
  }
  const back=button(bar,'Prethodni krug',()=>{
   const step=history.pop();saved=false;last=step.i;options=step.options;pool=[];draw(true);
  });
  button(bar,'Ispočetka',()=>{history.length=0;saved=false;draw()});
  const actions=node(panel,'div','row33');
  const progress=node(panel,'progress','progress47');progress.setAttribute('aria-label','Završeni krugovi');status.before(progress);
  const probe=node(panel,'iframe');probe.hidden=true;probe.title='Usporedba uzoraka';probe.inert=true;
  const cache=new Map();
  function candidates(i){
   if(cache.has(i))return cache.get(i);
   const options=[],signatures=new Set();
   for(const [v] of defs[i][2]){
    if(v==='')continue;
    let key=v;
    if(sample&&i>=5){
     const doc=probe.contentDocument;sample(doc,i,v);
     // Keep different motion paths and timings even if their resting markup is identical.
     const motions=doc.getAnimations().map(a=>[a.effect.getKeyframes(),a.effect.getTiming()]);
     key=JSON.stringify([doc.body.innerHTML,motions]);
     if(matchMedia('(prefers-reduced-motion: reduce)').matches&&i<=15)key=v;
    }
    if(!signatures.has(key)){signatures.add(key);options.push(v)}
   }
   cache.set(i,options);return options;
  }
  function shuffle(arr){
   for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}
   return arr;
  }
  function roundOptions(i,all,rotate){
   const v=(values?.(scope())||choices)[i];
   const preferred=all.includes(v)?v:all[0];
   if(!rotate||!pool.length)pool=shuffle(all.filter(x=>x!==preferred));
   const picks=[preferred,...pool.splice(0,+count.value-1)];
   return shuffle([...picks,...shuffle(all.filter(x=>!picks.includes(x))).slice(0,+count.value-picks.length)]);
  }
  function advance(value){
   history.push({i:last,value,options});draw();
  }
  function draw(reuse=false,rotate=false){
   ratio();actions.replaceChildren();grid.scrollTop=0;
   seen.clear();for(const step of history)seen.add(step.i);
   let i=fields.find(id=>!seen.has(id));
   while(i!==undefined&&candidates(i).length<2){
    fields.splice(fields.indexOf(i),1);i=fields.find(id=>!seen.has(id));
   }
   const row=Object.fromEntries(history.filter(s=>s.value!=null).map(s=>[s.i,s.value]));
   progress.max=fields.length||1;progress.value=history.length;back.disabled=!history.length;count.disabled=i==null;
   const skipped=+length.value-fields.length;
   if(i==null){
    clear();status.textContent='Odabrano · '+Object.keys(row).length+' / '+fields.length+(skipped?' · Izuzeto '+skipped:'');
    const slot=node(node(grid,'div','tile33'),'div','stage33');node(slot,'span');preview(slot,path,active,row);
    const review=node(grid,'details');node(review,'summary','','Pregledaj odabire');
    for(const [id,v] of Object.entries(row))node(review,'p','',names[id]+' · '+defs[id][2].find(([k])=>k===v)[1]);
    const confirm=button(actions,saved?'Potvrđeno ✓':'Potvrdi u Mojim odabirima',()=>{
     if(save(row,scope())===false)return;
     saved=true;remember();confirm.disabled=true;confirm.textContent='Potvrđeno ✓';
    });
    confirm.className='primary33';confirm.disabled=saved||!Object.keys(row).length;remember();return;
   }
   const all=candidates(i);
   status.textContent='Krug '+(history.length+1)+' od '+fields.length+' · '+names[i]+(skipped?' · Izuzeto '+skipped+' zaključanih ili jednakih':'')+(i>=5?' · Uzorak':'');
   if(!reuse||last!==i||options.length!==Math.min(+count.value,all.length)||!options.every(v=>all.includes(v)))options=roundOptions(i,all,rotate);
   if(grid.children.length===1||(last>=5)!==(i>=5)||grid.querySelector('details'))clear();
   last=i;remember();
   while(grid.children.length>options.length){
    const tile=grid.lastElementChild;remove(tile.firstChild);tile.remove();
   }
   options.forEach((v,n)=>{
    const variant={...row,[i]:v};
    let tile=grid.children[n];
    if(!tile){
     tile=node(grid,'div','tile33');const slot=node(tile,'div','stage33');node(slot,'span');
     const label=node(tile,'div','caption33','Varijanta '+letters[n]);
     button(label,'Odaberi '+letters[n],()=>advance(options[n])).disabled=i<5;
     if(i<5)preview(slot,path,active,variant);
     else{
      slot.style.cssText='aspect-ratio:auto;height:clamp(135px,24dvh,230px)';
      const iframe=node(slot,'iframe');iframe.title='Uzorak '+letters[n];iframe.inert=true;
      iframe.style.cssText='opacity:1;width:100%;height:100%';
     }
    }else if(i<5){
     const item=live.get(tile.firstChild);item.row=variant;if(item.ready)item.apply();
    }
    if(i>=5)sample(tile.querySelector('iframe').contentDocument,i,v);
   });
   if(i>=5)button(actions,'Ponovi prikaz',()=>draw(true));
   if(all.length>options.length)button(actions,'Druge kombinacije',()=>draw(false,true));
   button(actions,'Preskoči',()=>advance(null));
  }
  function resume(){
   clear();fields=defs.map((_,i)=>i).slice(0,+length.value).filter(i=>locked[i]==null);
   const state=read(session());
   history.length=0;seen.clear();
   if(Array.isArray(state.history))for(const step of state.history){
    if(!fields.includes(step?.i)||seen.has(step.i)||!Array.isArray(step.options))continue;
    if(step.value!==null&&!defs[step.i][2].some(([v])=>v===step.value))continue;
    seen.add(step.i);history.push(step);
   }
   saved=state.saved===true;last=state.last??-1;
   options=Array.isArray(state.options)?state.options:[];pool=Array.isArray(state.pool)?state.pool:[];
   draw(true);
  }
  count.onchange=()=>draw();size.onchange=length.onchange=target.onchange=resume;resume();
 }
 return ()=>{clearTimeout(filterTimer);clearTimeout(hoverTimer);clearTimeout(scrollTimer);abort.abort();observer?.disconnect();resize.disconnect();clear();panel.remove()};
}
