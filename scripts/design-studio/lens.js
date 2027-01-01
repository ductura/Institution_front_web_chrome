// Temporary visual tools for the two Design Live frames. No changes to the profile.
export function lens({host,docs,compare,select,mode:tab}){
 const wrap=document.createElement('div');host.append(wrap);wrap.className='lens31';
 wrap.innerHTML=`
 <style>
 .lens31{display:grid;gap:10px;font:13px/1.45 system-ui;color:#dce7f3}
 .lens31>section{display:grid;gap:7px;min-width:0}
 .lens31 [hidden]{display:none!important}
 .lens31 section>div{display:flex;flex-wrap:wrap;gap:5px}
 .lens31 button{padding:6px 9px;font:inherit;cursor:pointer}
 .lens31 button[aria-pressed=true]{background:#244465;color:#c9e6ff}
 .lens31 input{padding:0;accent-color:#83beff;flex:1;min-width:0}
 .lens31 output{white-space:pre-line;overflow-wrap:anywhere;color:#b1c6dc;font-size:12px}
 .lens31 label{display:flex;gap:8px;align-items:center}
 </style>
 <section>
 <strong>Usporedba uživo</strong>
 <div><button data-l="pair">Usporedi</button><button data-l="cut">Klizač</button><button data-l="diff">Razlike</button></div>
 <label hidden>Prije <input aria-label="Udio postojećeg prikaza" type="range" min="0" max="100" value="50"> Poslije</label>
 <div><button data-l="sync">Poveži klikove</button><button data-l="scroll">Poveži pomicanje</button></div>
 <output aria-live="polite"></output>
 </section>
 <section>
 <strong>Pregled elementa</strong>
 <div><button data-l="inspect">Odaberi element</button><button data-l="xray">X-Ray</button><button data-l="focus">Izdvoji</button></div>
 <output aria-live="polite">Odaberi element pa klikni u radnoj verziji.</output>
 <div><button data-l="edit">Uredi</button><button data-l="copy">Preuzmi stil</button><button data-l="paste">Prenesi stil</button><button data-l="all">Na slične</button><button data-l="undo">Poništi</button></div>
 <div data-l="sliders" hidden></div>
 <small>Prijenos i klizači služe za probu. Zatvaranje alata vraća izvorni stil.</small>
 </section>`;
 const [comparison,inspection]=wrap.querySelectorAll('section');
 inspection.hidden=tab==='compare';comparison.hidden=tab==='inspect';
 const [note,info]=wrap.querySelectorAll('output'),range=wrap.querySelector('input');
 const get=k=>wrap.querySelector('[data-l="'+k+'"]');
 const press=(k,on)=>get(k).setAttribute('aria-pressed',String(on));
 const is=k=>get(k).getAttribute('aria-pressed')==='true';
 const flip=k=>{const on=!is(k);press(k,on);return on};
 const stage=document.querySelector('body>main'),sheet=document.createElement('style');
 document.head.append(sheet);
 let mode='pair',left,right,selected,style,source,release,focusStyle,observer;
 const resets=[],skip=new WeakMap();
 const css=el=>el.ownerDocument.defaultView.getComputedStyle(el);
 function layout(){
  const frames=stage.querySelectorAll(':scope>iframe');
  if(frames.length!==2||mode==='pair'){sheet.textContent='';return}
  const width=parseFloat(frames[1].style.width),height=parseFloat(frames[1].style.height);
  if(!width||!height)return;
  const scale=Math.min(stage.clientWidth/width,stage.clientHeight/height);
  const x=(stage.clientWidth-width*scale)/2,y=(stage.clientHeight-height*scale)/2;
  const split=+range.value;
  sheet.textContent=`
   body>main{isolation:isolate}
   body>main>iframe{left:${x}px!important;top:${y}px!important;transform:scale(${scale})!important}
   body>main>iframe+iframe{${mode==='diff'?'mix-blend-mode:difference':'clip-path:inset(0 0 0 '+split+'%)'}}
   ${mode==='cut'?'body>main::after{content:"";position:absolute;z-index:5;pointer-events:none;top:'+y+'px;left:'+(x+width*scale*split/100)+'px;height:'+height*scale+'px;width:2px;background:#95ceff;box-shadow:0 0 3px #000}':''}`;
 }
 function setMode(key){
  mode=key;
  for(const name of ['pair','cut','diff'])press(name,name===key);
  range.parentElement.hidden=key!=='cut';
  note.textContent=key==='diff'?'Crna označava jednake piksele. Razlike uključuju animacije i različit sadržaj.':key==='cut'?'Lijevo je postojeći prikaz, desno radna verzija.':'Usporedba dvaju prikaza.';
  layout();
 }
 const resize=new ResizeObserver(layout);resize.observe(stage);
 observer=new MutationObserver(layout);observer.observe(stage,{childList:true,subtree:true,attributes:true,attributeFilter:['style']});
 for(const key of ['pair','cut','diff'])get(key).onclick=()=>{compare();setMode(key)};
 range.oninput=layout;
 for(const key of ['sync','scroll'])get(key).onclick=()=>{
  if(flip(key)){compare();note.textContent=key==='sync'?'Povezano je otvaranje istih izbornika i dijaloga.':'Pozicije pomicanja su povezane.'}
  else note.textContent='Veza je isključena.';
 };
 const action='button,[role="button"],[role="tab"],summary';
 const name=el=>(el.getAttribute('aria-label')||el.title||el.textContent||'').trim().replace(/\s+/g,' ');
 function mirror(el,doc){
  if(el===el.ownerDocument.scrollingElement)return doc.scrollingElement;
  const path=[];
  while(el&&el!==el.ownerDocument.body){
   if(!el.parentElement)return null;
   path.push([el.tagName,Array.prototype.indexOf.call(el.parentElement.children,el)]);
   el=el.parentElement;
  }
  let dest=doc.body;
  for(const [tag,index] of path.reverse()){
   dest=dest?.children[index];if(dest?.tagName!==tag)return null;
  }
  return dest;
 }
 function syncClick(e,other){
  const el=e.target.closest(action);
  if(!el||!e.isTrusted||!other||!is('sync')||el.closest('form,a'))return;
  const title=name(el);
  if(!title||!(/^(filtri|filteri|poredaj|prikaz|zatvori|natrag|otvori|pregled|moj|moji|moje|upute|izgled|postavke|sve postavke|profil|obavijesti|novi komentari|uredi korake|kalendar|za predaju|predano|skice|danas|mjesec|tjedan|dan|izbornik)( |$)/i.test(title)||el.matches('summary,[role=tab],[aria-expanded],[aria-haspopup]')))return;
  if(/odjav|pošalj|obriš|spremi|potvrdi|ukloni|predaj rad|izbriš|preuzmi|kupi|plati/i.test(title))return;
  const valid=t=>t?.matches(action)&&!t.closest('form,a,[inert],[disabled],[aria-disabled=true]')&&t.getClientRects().length&&name(t)===title&&t.getAttribute('aria-expanded')===el.getAttribute('aria-expanded');
  const twin=mirror(el,other);
  const targets=valid(twin)?[twin]:[...other.querySelectorAll(action)].filter(valid);
  if(targets.length===1)targets[0].click();
  else note.textContent='Nema jednoznačnog para za „'+title.slice(0,42)+'”.';
 }
 function scroll(e,other){
  if(!is('scroll')||!other)return;
  const el=e.target.nodeType===9?e.target.scrollingElement:e.target;
  const prev=skip.get(el);
  if(prev&&prev[0]===el.scrollLeft&&prev[1]===el.scrollTop)return;
  const twin=mirror(el,other);if(!twin)return;
  const ratio=(n,a,b)=>a>0?n*b/a:0;
  twin.scrollTo({behavior:'instant',top:ratio(el.scrollTop,el.scrollHeight-el.clientHeight,twin.scrollHeight-twin.clientHeight),left:ratio(el.scrollLeft,el.scrollWidth-el.clientWidth,twin.scrollWidth-twin.clientWidth)});
  skip.set(twin,[twin.scrollLeft,twin.scrollTop]);
 }
 const props=['color','background-color','border-radius','border-color','border-width','border-style','box-shadow','font-family','font-size','font-weight','letter-spacing','padding'];
 const snapshot=el=>{const s=css(el);return Object.fromEntries(props.map(p=>[p,s.getPropertyValue(p)]))};
 function patch(nodes,values){
  const before=nodes.map(el=>[el,el.getAttribute('style')]);
  resets.push(()=>before.forEach(([el,s])=>s===null?el.removeAttribute('style'):el.setAttribute('style',s)));
  for(const el of nodes)for(const [k,v] of Object.entries(values))el.style.setProperty(k,v,'important');
 }
 function describe(){
  if(!selected)return;
  const s=css(selected),r=selected.getBoundingClientRect();
  info.textContent=[selected.localName+' · '+Math.round(r.width)+' × '+Math.round(r.height)+' px',s.fontFamily.split(',')[0]+' · '+s.fontSize+' / '+s.fontWeight,s.color+' · '+s.backgroundColor,'Unutra '+s.padding+' · Izvana '+s.margin,'Kutovi '+s.borderRadius].join('\n');
 }
 function tools(){
  for(const k of ['edit','copy','focus'])get(k).disabled=!selected;
  get('paste').disabled=!selected||!style;
  get('all').disabled=!style;
  get('undo').disabled=!resets.length;
  get('sliders').hidden=!selected;
  if(!selected)return;
  describe();get('sliders').replaceChildren();
  for(const [prop,label,max] of [['border-radius','Kutovi',60],['padding','Odmak',64],['font-size','Slova',48],['width','Širina',Math.max(300,right.documentElement.clientWidth)]]){
   const line=document.createElement('label'),bar=document.createElement('input'),out=document.createElement('output');
   line.style.width='100%';line.append(label,bar,out);get('sliders').append(line);
   bar.type='range';bar.min=prop==='font-size'?9:0;bar.max=max;
   bar.value=parseInt(css(selected).getPropertyValue(prop))||0;out.textContent=bar.value+' px';
   let started=false;
   bar.oninput=()=>{
    if(!started){patch([selected],{});started=true}
    selected.style.setProperty(prop,bar.value+'px','important');
    out.textContent=bar.value+' px';describe();get('undo').disabled=false;
   };
   bar.onchange=()=>{started=false};
  }
 }
 function focus(){
  if(!focusStyle)return;
  focusStyle.textContent=(is('xray')?'body *{outline:1px solid #5cc5ff80!important}':'')+(selected?'[data-lens31]{outline:2px solid #5cabff!important;outline-offset:2px!important}':'')+(selected&&is('focus')?'body *:not([data-lens31], [data-lens31] *, :has([data-lens31])):is(body>*, :has([data-lens31])>*){filter:blur(4px)!important;opacity:.5!important}':'');
 }
 get('inspect').onclick=()=>{info.textContent=flip('inspect')?'Klikni element u radnoj verziji.':'Odabir je isključen.'};
 for(const k of ['xray','focus'])get(k).onclick=()=>{flip(k);focus()};
 get('edit').onclick=()=>select?.(selected);
 get('copy').onclick=()=>{style=snapshot(selected);source=selected;tools();info.textContent='Stil preuzet. Odaberi drugi element pa prenesi stil.';press('inspect',true)};
 get('paste').onclick=()=>{patch([selected],style);tools()};
 get('all').onclick=()=>{
  const similar=[...right.getElementsByTagName(source.tagName)].filter(t=>t!==source&&t.getAttribute('role')===source.getAttribute('role')&&t.className===source.className&&t.getClientRects().length);
  if(similar.length)patch(similar,style);
  tools();info.textContent='Slični elementi u radnoj verziji · '+similar.length;
 };
 get('undo').onclick=()=>{resets.pop()?.();tools()};
 function pick(e){
  if(e.target.ownerDocument!==right||!is('inspect'))return false;
  e.preventDefault();e.stopImmediatePropagation();press('inspect',false);
  selected?.removeAttribute('data-lens31');
  selected=e.target.closest(action+',a,input,select,textarea')||e.target;
  selected.setAttribute('data-lens31','');focus();tools();return true;
 }
 function clear(){
  release?.abort();focusStyle?.remove();selected?.removeAttribute('data-lens31');
  while(resets.length)resets.pop()();
  selected=source=style=null;tools();
 }
 function attach(){
  const [a,b]=docs();
  if(left===a&&right===b){
   if(selected&&!selected.isConnected){selected=null;tools();focus()}
   return;
  }
  clear();left=a;right=b;release=new AbortController();
  if(right?.head){
   focusStyle=right.createElement('style');right.head.append(focusStyle);focus();
  }
  if(!left&&stage.querySelectorAll(':scope>iframe').length<2){
   if(mode!=='pair')setMode('pair');
   press('sync',false);press('scroll',false);
  }
  for(const doc of [left,right]){
   if(!doc?.defaultView)continue;
   const opts={capture:true,signal:release.signal},other=doc===left?right:left;
   doc.defaultView.addEventListener('click',e=>{if(!pick(e))syncClick(e,other)},opts);
   doc.addEventListener('scroll',e=>scroll(e,other),opts);
  }
 }
 tools();attach();const watch=setInterval(attach,180);
 return ()=>{clearInterval(watch);resize.disconnect();observer.disconnect();clear();sheet.remove();wrap.remove()};
}
