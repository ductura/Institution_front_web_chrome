import {contrast} from './studio.js';

const interactive='button,a[href],input,select,textarea,summary,[role="button"],[role="switch"],[role="tab"],[role="menuitem"]';
const rows='li,tr,[role="row"],[role="listitem"]';
const textNodes=e=>[...e.childNodes].filter(n=>n.nodeType===3&&n.data.trim());
function visible(e){
 if(e.closest('[hidden],[inert],[aria-hidden=true]'))return false;
 const r=e.getBoundingClientRect(),w=e.ownerDocument.defaultView;
 if(!r.width||!r.height||r.right<=0||r.bottom<=0||r.left>=w.innerWidth||r.top>=w.innerHeight)return false;
 return e.checkVisibility?.({opacityProperty:true,visibilityProperty:true})??true;
}
function scan(doc){
 const flagged=new Set(),messages=new Set(),controls=[],families=new Map();
 let checked=0,skipped=0,texts=0;
 const root=doc?.documentElement;
 if(!doc?.defaultView||!doc.body)return {score:0,issues:['Pričekaj učitavanje prikaza.'],controls,flagged,checked,skipped};
 const note=(el,msg)=>{flagged.add(el);messages.add(msg)};
 if(root.scrollWidth>root.clientWidth+2)note(root,'Sadržaj je širi od ekrana.');
 for(const e of doc.body.querySelectorAll(interactive+',h1,h2,h3,label,span,p,small,th,td,div,li,strong')){
  const text=textNodes(e).map(n=>n.data.trim()).join(' '),active=e.matches(interactive);
  if((!text&&!active)||!visible(e))continue;
  const css=doc.defaultView.getComputedStyle(e);
  // Clipped assistive text is part of the accessible name, not a visible label.
  if(!active&&e.offsetWidth<=1&&e.offsetHeight<=1&&['absolute','fixed'].includes(css.position)&&
   (css.clip!=='auto'||css.clipPath!=='none'||css.overflow==='hidden'))continue;
  const title=(text||e.getAttribute('aria-label')||e.title||e.textContent.trim()).slice(0,40);
  const name='„'+(title||e.localName)+'”';
  if(active){
   controls.push(e);
   if(!title&&!e.getAttribute('aria-labelledby')&&!e.labels?.length&&!e.querySelector('img[alt],svg title')&&!e.matches('input[type=submit],input[type=button]'))note(e,name+' · provjeri pristupačni naziv.');
   const r=e.getBoundingClientRect();
   const labelledTarget=[...(e.labels||[])].some(label=>{
    const box=label.getBoundingClientRect();
    return visible(label)&&box.width>=24&&box.height>=24&&doc.defaultView.getComputedStyle(label).pointerEvents!=='none';
   });
   if(Math.min(r.width,r.height)<24&&!labelledTarget&&!e.matches(':disabled,a'))note(e,name+' · mala dodirna površina.');
  }
  if(!text)continue;
  texts++;
  const c=contrast(e);
  if(c){checked++;if(c.ratio<c.limit)note(e,name+' · kontrast '+c.ratio.toFixed(2)+' : 1, cilj '+c.limit+' : 1.')}
  else skipped++;
  if(e.clientWidth&&e.scrollWidth>e.clientWidth+2&&/hidden|clip/.test(css.overflowX)&&css.textOverflow!=='ellipsis')note(e,name+' · odrezan tekst.');
  if(e.clientHeight&&e.scrollHeight>e.clientHeight+3&&/hidden|clip/.test(css.overflowY)&&css.webkitLineClamp==='none')note(e,name+' · provjeri visinu retka.');
  if(active&&e.className){
   const key=[e.tagName,e.className,e.type,e.disabled,...['role','aria-current','aria-pressed','aria-selected','aria-expanded','aria-checked','aria-disabled','aria-haspopup','data-size','data-variant','data-tone'].map(a=>e.getAttribute(a))].join('|');
   if(!families.has(e.parentElement))families.set(e.parentElement,new Map());
   const groups=families.get(e.parentElement);
   if(!groups.has(key))groups.set(key,new Set());
   groups.get(key).add([css.fontFamily,css.fontSize,css.padding,css.borderRadius].join('/'));
  }
 }
 let images=0;
 for(const img of doc.images)if(img.complete&&img.currentSrc&&visible(img)){
  images++;
  if(!img.naturalWidth)note(img,'Slika se nije učitala · '+(img.alt||'bez opisa').slice(0,60));
 }
 for(const groups of families.values())for(const styles of groups.values())if(styles.size>1)messages.add('Kontrole iste klase imaju različit font, razmak ili kutove. Provjeri iznimke.');
 const total=texts+controls.length+images;
 if(!total)messages.add('Nema mjerljivog sadržaja.');
 const score=total?Math.round(100*(1-Math.min(1,flagged.size/total))):0;
 return {score,issues:[...messages],controls,flagged,checked,skipped};
}
export function audit(doc){
 const {score,issues}=scan(doc);
 return {score,issues};
}

export function health({host,mode,docs,notify}){
 const wrap=document.createElement('section');
 wrap.className='health35';
 wrap.innerHTML=`<style>
 .health35{display:grid;gap:9px;min-width:0;font:13px/1.45 system-ui;color:#dfeafa;color-scheme:dark}
 .health35 label{display:grid;gap:3px}
 .health35 :is(select,button){padding:7px 9px;border-radius:8px;background:#232f3f;color:#e3efff;border:1px solid #ffffff14;font:inherit;width:100%;cursor:pointer}
 .health35 button:hover,.health35 button[aria-pressed=true]{background:#244568;color:#bbddff}
 .health35 small{color:#b0bfd0;font-size:12px}
 .health35 ul{margin:0;padding:0 0 0 18px;max-height:28dvh;overflow:auto;overflow-wrap:anywhere}
 .health35 input{accent-color:#83c1ff;width:100%}
 </style>`;
 host.append(wrap);
 const q=s=>wrap.querySelector(s);
 const make=(tag,html)=>{const e=document.createElement(tag);e.innerHTML=html;wrap.append(e);return e};
 let undo=[];
 const clear=()=>{for(const fn of undo.reverse())fn();undo=[]};
 const addStyle=(doc,css)=>{
  const style=doc.createElement('style');style.textContent=css;doc.head.append(style);undo.push(()=>style.remove());
 };
 if(mode==='health'){
  const output=make('output',''),map=make('button','Karta interakcija');
  map.setAttribute('aria-pressed','false');
  make('small','Plavo označava kontrole, narančasto one za provjeru. Ocjena se temelji na udjelu označenih elemenata među vidljivim tekstovima, kontrolama i slikama.');
  const detail=make('small',''),list=make('ul','');
  function run(){
   clear();
   const doc=docs()[1],result=scan(doc);
   output.textContent='Ocjena · '+result.score+' / 100';
   detail.textContent='Kontrole · '+result.controls.length+' · Izmjeren kontrast · '+result.checked+' · Neizmjereno · '+result.skipped;
   list.replaceChildren();
   for(const msg of result.issues){const item=document.createElement('li');item.textContent=msg;list.append(item)}
   if(!result.issues.length)list.textContent='Bez uočenih odstupanja u vidljivom dijelu.';
   if(map.getAttribute('aria-pressed')==='true'&&doc){
    for(const e of result.controls){e.dataset.map35=result.flagged.has(e)?'warn':'ok';undo.push(()=>delete e.dataset.map35)}
    addStyle(doc,'[data-map35]{outline:2px solid #70c4ff!important;outline-offset:-2px!important}[data-map35=warn]{outline-color:#ffab57!important}');
   }
  }
  map.onclick=()=>{map.setAttribute('aria-pressed',String(map.getAttribute('aria-pressed')!=='true'));run()};
  make('button','Ponovi provjeru').onclick=run;run();
 }else{
  const form=make('form',`<label>Širina prikaza <output>Automatski</output><input type="range" min="320" max="1920" step="1"></label>
  <label>Sadržaj<select><option>Izvorni</option><option>Duga imena i naslovi</option><option>Prazan popis</option><option>Još 50 redaka</option></select></label>
  <label>Veličina teksta<select><option>100 %</option><option>125 %</option><option>150 %</option><option>200 %</option></select></label>
  <label>Brzina animacije<select><option>1 ×</option><option>0.5 ×</option><option>0.25 ×</option><option>0.1 ×</option></select></label>
  <label>Simulacija vida<select><option>Izvorni prikaz</option><option>Bez boja</option><option>Slabiji kontrast</option><option>Zamućenje</option></select></label>`);
  form.style.cssText='display:grid;gap:8px;margin:0';
  const [content,font,rate,vision]=form.querySelectorAll('select'),width=q('input'),label=q('output');
  const status=make('small','Promjene vrijede samo za ovaj pregled.');
  const outer=document.createElement('style');wrap.append(outer);
  let custom=false;
  function fit(){
   const frame=docs()[1]?.defaultView?.frameElement;
   outer.textContent='';
   if(!frame)return;
   const box=frame.parentElement,w=+width.value,paired=box.querySelectorAll(':scope>iframe').length>1;
   const vertical=paired&&box.clientWidth<700;
   const area=box.clientWidth/(paired&&!vertical?2:1),height=box.clientHeight/(vertical?2:1);
   const k=Math.min(1,area/w);
   const filter=['none','grayscale(1)','contrast(.52)','blur(2px)'][vision.selectedIndex];
   const sizing=custom&&k>0?'width:'+w+'px!important;height:'+Math.floor(height/k)+'px!important;left:'+(box.clientWidth-area+(area-w*k)/2)+'px!important;top:'+(vertical?height:0)+'px!important;transform:scale('+k+')!important;':'';
   outer.textContent='main>iframe:last-of-type{'+sizing+'filter:'+filter+'!important}';
   label.textContent=custom?w+' px':'Automatski';
  }
  const resize=new ResizeObserver(fit),area=docs()[1]?.defaultView?.frameElement?.parentElement;
  if(area)resize.observe(area);
  width.value=docs()[1]?.documentElement.clientWidth||1440;
  width.oninput=()=>{custom=true;fit()};
  function apply(){
   clear();fit();
   const doc=docs()[1];if(!doc?.body)return;
   status.textContent='Promjene vrijede samo za ovaj pregled.';
   const scope=doc.querySelector('dialog[open]')||doc.querySelector('main')||doc.body;
   if(content.selectedIndex===1){
    const nodes=[...scope.querySelectorAll('h1,h2,h3,td,li,button,span,p,strong')].filter(e=>e.getClientRects().length&&!e.closest('[hidden],[inert],[aria-hidden=true]')).flatMap(textNodes).filter(n=>n.data.trim().length>4).slice(0,30);
    for(const node of nodes){
     const old=node.data,long=old+' · Međunarodna suradnja i interdisciplinarni istraživački projekti';
     node.data=long;undo.push(()=>{if(node.data===long)node.data=old});
    }
    status.textContent='Produljeni tekstovi · '+nodes.length;
   }else if(content.selectedIndex>1){
    const lists=new Map();
    for(const item of scope.querySelectorAll(rows)){
     if(item.closest('thead,nav,header,footer')||!item.getClientRects().length)continue;
     const parent=item.closest('[class*="_items_"]')||item.parentElement;if(!lists.has(parent))lists.set(parent,[]);
     lists.get(parent).push(item);
    }
    const items=[...lists.values()].sort((a,b)=>b.length-a.length)[0];
    if(!items)status.textContent='Nema prepoznatljivog popisa. Otvori popis ili tablicu i ponovi test.';
    else if(content.selectedIndex===2){
     for(const e of items){e.dataset.empty35='';undo.push(()=>delete e.dataset.empty35)}
     addStyle(doc,'[data-empty35]{display:none!important}');
     status.textContent='Skriveni retci · '+items.length;
    }else{
     for(let i=0;i<50;i++){
      const item=items[i%items.length],copy=item.cloneNode(true);copy.inert=true;copy.removeAttribute('id');
      copy.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));
      item.parentElement.append(copy);undo.push(()=>copy.remove());
     }
     status.textContent='Dodano je 50 oglednih redaka bez interakcija.';
    }
   }
   if(font.selectedIndex){
    const sizes=new Map();
    for(const e of doc.body.querySelectorAll('*')){
     if(!textNodes(e).length||!e.getClientRects().length||e.closest('script,style,noscript'))continue;
     const size=parseFloat(doc.defaultView.getComputedStyle(e).fontSize);
     sizes.set(size,size*parseFloat(font.value)/100);
     e.dataset.font35=size;undo.push(()=>delete e.dataset.font35);
    }
    addStyle(doc,[...sizes].map(([s,v])=>'[data-font35="'+s+'"]{font-size:'+v+'px!important}').join(''));
   }
   if(rate.selectedIndex){
    const original=new Map(),speed=parseFloat(rate.value);
    const slow=()=>{for(const a of doc.getAnimations())if(!original.has(a)){original.set(a,a.playbackRate);a.playbackRate*=speed}};
    slow();const timer=setInterval(slow,50);
    undo.push(()=>{clearInterval(timer);for(const [a,r] of original)a.playbackRate=r});
   }
  }
  for(const select of [content,font,rate])select.onchange=apply;
  vision.onchange=fit;
  make('button','Ponovi test').onclick=apply;
  make('button','Vrati izvorni prikaz').onclick=()=>{form.reset();custom=false;width.value=area?.clientWidth||1440;apply()};
  return ()=>{resize.disconnect();clear();wrap.remove()};
 }
 return ()=>{clear();wrap.remove()};
}
