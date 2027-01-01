import {audit} from './health.js';
const keys=['dsColor','dsFont','dsIcon','dsGap','dsDensity'];
const read=d=>keys.map(k=>d.documentElement.dataset[k]||'0');
export function guardian(doc,standard=['0','0','0','0','0']){
 const actual=read(doc),issues=[];
 if(!doc.querySelector('#root *'))issues.push('Nema sadržaja.');
 if(doc.documentElement.scrollWidth>doc.documentElement.clientWidth+2)issues.push('Vodoravno prelijevanje');
 for(const [i,v] of Object.entries(standard))if(actual[i]!==v)issues.push(['Boja','Font','Ikone','Razmak','Gustoća'][i]+' · odstupanje');
 return issues;
}
const samples=new Map();
export function autopilot({host,mode,docs,notify,visit,paths,label,rolesFor,defs,names,values,preview,reset,save}){
 const wrap=document.createElement('div');host.append(wrap);wrap.className='auto3';
 function add(tag,text='',p=wrap){const el=document.createElement(tag);el.textContent=text;p.append(el);return el}
 function button(text,run,p){const b=add('button',text,p);b.onclick=run;return b}
 const id=k=>document.getElementById(k).value;
 const size=+id('device')||(innerWidth<600?3:innerWidth<1000?2:1);
 const baseline=Object.fromEntries(keys.map((_,i)=>[i,'0']));

 const fmt=row=>Object.entries(row).map(([i,v])=>names[i]+' · '+defs[i][2].find(o=>o[0]===v)?.[1]).join(' / ');
 let applied=false,stop=false,cancel,row={};
 let dismiss;
 function compare(path,role,target,width,height){
  dismiss?.();
  const panel=add('dialog','',document.body);panel.id='result37';
  const frame=add('iframe','',panel);frame.title=label(path);
  const title=add('strong',label(path),panel);
  const apply=after=>{
   frame.contentDocument.dispatchEvent(new CustomEvent('appearance-trial',{detail:after?target:{}}));
   before.setAttribute('aria-pressed',String(!after));next.setAttribute('aria-pressed',String(after));
  };
  const before=button('Prije',()=>apply(false),panel),next=button('Poslije',()=>apply(true),panel);
  before.disabled=next.disabled=true;
  const fit=()=>{
   const k=Math.min((panel.clientWidth-16)/width,(panel.clientHeight-70)/height,1);
   Object.assign(frame.style,{width:width+'px',height:height+'px',transform:'scale('+k+')',left:(panel.clientWidth-width*k)/2+'px',top:60+'px'});
  };
  const resize=new ResizeObserver(fit);
  dismiss=()=>{resize.disconnect();panel.remove();dismiss=null};
  button('Zatvori',dismiss,panel);panel.oncancel=dismiss;
  frame.addEventListener('trial-ready',()=>{before.disabled=next.disabled=false;apply(true)});
  frame.src='/?'+new URLSearchParams({tasks:'b',trial:'1',previewOnly:'1',device:size,role,screen:path,theme:new URLSearchParams(location.search).get('theme')||'dark'});
  panel.showModal();resize.observe(panel);
 }
 const clean=()=>{if(applied)reset();applied=false};
 if(mode==='guardian'){
  add('p','Odobreni standard · '+fmt(baseline));
  add('p','GitHub Actions provjerava početni izgled Mojih zadataka u obje teme na tri uređaja, širinu i popis ekrana. Osobne prilagodbe mogu odstupati.');
  const result=add('output');
  const check=()=>{
   const issues=guardian(docs()[1],baseline);
   result.textContent=issues.length?'Ovaj prikaz · '+issues.join(', '):'Ovaj prikaz zadovoljava osnovna pravila.';
  };
  button('Ponovi provjeru',check);check();
  const a=add('a','Otvori provjere na GitHubu ↗');a.href='https://github.com/ductura/Institution_front_web_chrome/actions/workflows/design-live.yml';a.target='_blank';a.rel='noopener';a.style.color='#99cdff';
 }else{
  add('p','Dodaj omiljene prikaze. Za svako od pet svojstava predlažem vrijednost koju dijeli više od pola uzoraka. Neriješene izbore preskačem.');
  button('Dodaj trenutačni prikaz',()=>{
   const d=docs()[1],title=label(id('route'))+' · '+(d.querySelector('dialog[open] h2')?.textContent||id('role'));
   if(!d.querySelector('#root *'))return notify('Pričekaj učitavanje.');
   samples.set(title,read(d));update();
  });
  const list=add('div'),desc=add('p');
  const tryIt=button('Isprobaj prijedlog',()=>{if(applied)clean();else{preview(row);applied=true}tryIt.textContent=applied?'Vrati prikaz':'Isprobaj prijedlog'});
  const keep=button('Potvrdi za sve u Mojim odabirima',()=>{clean();save(row,0);update()});
  function update(){
   clean();tryIt.textContent='Isprobaj prijedlog';list.replaceChildren();row={};
   for(const [title] of samples)button(title+' ×',()=>{samples.delete(title);update()},list);
   for(let i=0;i<keys.length;i++){
    const vals=[...samples.values()].map(v=>v[i]);
    const v=vals.find(v=>vals.filter(x=>x===v).length>vals.length/2);
    if(v!==undefined)row[i]=v;
   }
   desc.textContent=fmt(row)||'Nema zajedničkih vrijednosti.';
   tryIt.disabled=keep.disabled=!Object.keys(row).length;
  }
  update();
 }
 add('strong','Automatski pregled · '+paths.length+' ekrana');
 add('p','Za svaku rutu provjeravam jednu ulogu na odabranom uređaju. Uspoređujem vidljivi sadržaj prije i poslije primjene odabira. Preostala upozorenja provjeri ručno.');
 const start=button('Pokreni pregled',run),progress=add('progress'),summary=add('output'),results=add('div');
 progress.max=paths.length;progress.value=0;
 let running=false;
 async function run(){
  if(running){stop=true;cancel?.();return}
  stop=false;running=true;start.textContent='Zaustavi';progress.value=0;results.replaceChildren();
  const target=mode==='dna'?{...values(size),...row}:baseline;
  const [width,height]=[[1440,900],[820,1180],[390,844]][size-1];
  let failed=0,total=0;
  try{
   for(const path of paths){
    if(stop)break;
    const frame=document.createElement('iframe'),role=rolesFor(path)[0]||id('role');
    frame.inert=true;frame.style.cssText='position:fixed;left:-6000px;top:0;width:'+width+'px;height:'+height+'px;border:0';
    const result=add('details','',results),head=add('summary',label(path)+' · učitavanje…',result);
    try{
     const ready=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error()),18000);
      cancel=()=>{clearTimeout(timer);reject(Error())};
      frame.addEventListener('trial-ready',()=>{clearTimeout(timer);resolve()},{once:true});
     });
     frame.src='/?'+new URLSearchParams({tasks:'b',trial:'1',previewOnly:'1',device:size,role,screen:path,theme:new URLSearchParams(location.search).get('theme')||'dark'});
     document.body.append(frame);await ready;
     const doc=frame.contentDocument,app=doc.querySelector('main>iframe').contentDocument;
     for(let i=0;i<60&&!stop;i++){
      await new Promise(r=>setTimeout(r,150));
      if(i>=2&&app.querySelector('#root button,#root a,#root input,#root h1')&&!app.querySelector('[aria-busy=true]'))break;
     }
     if(stop){result.remove();break}
     if(!app.querySelector('#root *')||doc.getElementById('route').value!==path)throw Error();
     const before=audit(app),diff=guardian(app,mode==='guardian'?baseline:Object.fromEntries(Object.entries(target).filter(([i])=>+i<5)));
     doc.dispatchEvent(new CustomEvent('appearance-trial',{detail:target}));
     await new Promise(r=>setTimeout(r,420));
     const after=audit(app);
     head.textContent=label(path)+' · '+before.score+' → '+after.score+' / 100';
     add('p','Prije · '+(diff.join(', ')||'Bez odstupanja od osnovnih pravila'),result);
     add('p','Nakon · '+(after.issues.join(' / ')||'Bez uočenih problema'),result);
     button('Usporedi prikaze',()=>compare(path,role,target,width,height),result);
     button('Otvori ekran',()=>visit(path,role),result);
     if(after.issues.length||diff.length)total++;
    }catch{if(stop){result.remove();break}failed++;head.textContent=label(path)+' · neprovjereno'}
    finally{frame.remove();cancel=null}
    progress.value++;summary.textContent=progress.value+' / '+paths.length+' · za pregled '+total+' · neprovjereno '+failed;
   }
  }finally{running=false;start.textContent='Ponovi pregled';if(stop)summary.textContent+=' · zaustavljeno'}
 }
 return ()=>{stop=true;cancel?.();dismiss?.();clean();wrap.remove()};
}
