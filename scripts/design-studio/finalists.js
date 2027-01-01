// Finalists use isolated app frames and only commit explicit decisions.
export function finalists({host,notify,choices={},defs,names,values,save,locked={},setLocks,history=[]}){
 const key='ductura.studio.favorites.1',id=s=>document.getElementById(s);
 const valid=(i,v)=>Number.isInteger(+i)&&String(+i)===String(i)&&defs[i]?.[2].some(([k])=>k===v);
 const clean=row=>Object.fromEntries(Object.entries(row||{}).filter(([i,v])=>valid(i,v)));
 const label=(i,v)=>defs[i][2].find(([k])=>k===v)?.[1]||'Naslijedi';
 const root=document.createElement('section');root.className='final43';host.append(root);
 root.innerHTML=`
 <style>
 .final43{display:grid;align-content:start;gap:12px;min-width:0;font:14px/1.45 system-ui;color:#e4edf9}
 .final43 .line43{display:flex;flex-wrap:wrap;align-items:center;gap:7px;min-width:0}
 #lab3 .final43 :is(select,input,button){border-radius:10px;padding:8px 11px;color:inherit;background:#1a2532;font:inherit;min-width:0;border:1px solid #ffffff1a;max-width:100%}
 #lab3 .final43 :is(button:enabled:hover,.accent43,button[aria-pressed=true]){background:#234260;color:#c0e0ff}
 .final43 .flex43{flex:1 1 155px}
 .final43 .cards43{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
 .final43 article{display:flex;flex-direction:column;min-width:0;border-radius:16px;overflow:hidden;background:#171e28;border:1px solid #ffffff17}
 .final43 article.on43{border-color:#7fc3ff96}
 .final43 article>.line43{padding:9px}
 .final43 .frame43{position:relative;overflow:hidden;display:grid;place-items:center;min-height:160px;height:clamp(200px,43vh,620px);background:#090c11;color:#b1ccdf}
 .final43 iframe{position:absolute;border:0;transform-origin:top left;opacity:0}
 .final43 :is(output,small){color:#b4c6d9;font-size:13px}
 .final43 details{background:#171f2a;border-radius:12px;padding:10px 12px}
 .final43 summary{cursor:pointer;color:#a6d5ff}
 .final43 details[open] summary{margin-bottom:10px}
 .final43 ul{margin:0;padding-left:22px;max-height:150px;overflow:auto}
 .final43 .actions43{margin-top:auto}
 @media(max-width:700px){.final43 .cards43{grid-template-columns:minmax(0,1fr)}.final43{font-size:13px;gap:8px}.final43 .frame43{height:30dvh}}
 </style>
 <div class="line43">
 <select aria-label="Uređaj za finaliste"><option value="1">Računalo</option><option value="2">Tablet</option><option value="3">Mobitel</option></select>
 <select aria-label="Primijeni odabir"><option value="device">Samo ovaj uređaj</option><option value="all">Svi uređaji</option></select>
 <button>Preporuči mi</button><button>Iznenadi me</button>
 </div>
 <output aria-live="polite"></output>
 <div class="cards43"></div>
 <div class="line43"><strong></strong><input class="flex43" aria-label="Naziv favorita" maxlength="60" placeholder="Naziv favorita"><button>Spremi favorit</button><button>Ukloni favorit</button></div>
 <details><summary></summary><div class="line43"><select class="flex43" aria-label="Svojstvo"></select><select class="flex43" aria-label="Vrijednost"></select><button></button></div><small>Zaključane vrijednosti vrijede za oba finalista i buduće prijedloge. Za promjenu prvo otključaj svojstvo.</small><div class="line43"></div></details>
 <details><summary></summary><ul></ul></details>`;
 const [size,scope,field,option]=root.querySelectorAll('select');
 const [recommend,surprise,store,remove,lock]=root.querySelectorAll('button');
 const [locksTitle,diffTitle]=root.querySelectorAll('summary'),chips=root.querySelector('details div:last-child'),list=root.querySelector('ul');
 const output=root.querySelector('output'),input=root.querySelector('input'),activeName=root.querySelector('strong');
 size.value=+id('device').value||(innerWidth<600?3:innerWidth<1000?2:1);
 const scopeId=()=>scope.value==='all'?0:+size.value;
 const current=()=>clean(values?.(scopeId())||choices);
 const base=()=>({...Object.fromEntries([0,1,2,3,4].map(i=>[i,defs[i][2][0][0]])),...current()});
 let pins=clean(locked),favorites=[],active=1;
 try{
  const stored=JSON.parse(localStorage.getItem(key)||'[]');
  if(Array.isArray(stored))favorites=stored.filter(f=>typeof f?.name==='string'&&f.row).map(f=>({name:f.name,row:clean(f.row)}));
 }catch{notify('Nije moguće učitati favorite.')}
 const persist=()=>{try{localStorage.setItem(key,JSON.stringify(favorites));return true}catch{notify('Promjena favorita vrijedi samo u ovoj kartici.');return false}};
 // Count only transitions. An unchanged value carried through unrelated edits is not a new vote.
 function suggest(){
  const votes=new Map(),row=base();
  let prev={};
  history.forEach(({rows},n)=>{
   if(!rows)return;
   const next=clean({...rows[0],...rows[scopeId()]});
   for(const [i,v] of Object.entries(next)){
    if(prev[i]===v||v==='')continue;
    if(!votes.has(i))votes.set(i,new Map());
    const scores=votes.get(i);
    scores.set(v,(scores.get(v)||0)+1+(n+1)/(history.length+1));
   }
   prev=next;
  });
  for(const [i,scores] of votes)row[i]=[...scores].sort((a,b)=>b[1]-a[1])[0][0];
  return {row,title:'Preporuka',reason:votes.size?'Preferencije prema učestalosti i redoslijedu tvojih odabira · '+votes.size+' svojstava.':'Još nema povijesti. Prijedlog koristi tvoje trenutačne odabire i zadani stil.'};
 }
 const themes=[
  ['Laguna',1,1,1,5,1],['Čitaonica',3,2,0,6,6],['Jutro',4,8,5,7,2],
  ['Grafit',5,23,3,1,4],['Safir',6,7,0,0,0],['Iris',25,5,2,6,5]
 ];
 function random(){
  const before=effective(cards[active]);
  const options=themes.filter(theme=>theme.slice(1).some((v,i)=>!(i in pins)&&before[i]!==String(v)));
  if(!options.length)return notify('Otključaj barem jedno od prvih pet svojstava.');
  const [title,...style]=options[Math.floor(Math.random()*options.length)];
  replace({title,row:{...before,...clean(style.map(String))},reason:'Usklađeni prijedlog boje, fonta, ikona, razmaka i gustoće. Ostali odabiri ostaju isti.'});
 }
 const effective=c=>({...base(),...c.row,...pins});
 const cards=[{title:'Moji odabiri',row:{}},suggest()];
 const views=cards.map((_,n)=>{
  const card=document.createElement('article'),letter='AB'[n];root.querySelector('.cards43').append(card);
  card.innerHTML='<div class="line43"><button>Uredi '+letter+'</button><select class="flex43" aria-label="Finalist '+letter+'"></select></div><div class="frame43"><span></span></div><div class="line43 actions43"><small class="flex43"></small><button class="accent43">Potvrdi '+letter+'</button></div>';
  const [edit,confirm]=card.querySelectorAll('button'),pick=card.querySelector('select'),box=card.querySelector('.frame43'),hint=card.querySelector('span');
  let frame,timer,ready=false,w,h;
  function fit(){
   if(!frame)return;
   const scale=Math.min(box.clientWidth/w,box.clientHeight/h,1);
   Object.assign(frame.style,{width:w+'px',height:h+'px',left:(box.clientWidth-w*scale)/2+'px',top:(box.clientHeight-h*scale)/2+'px',transform:'scale('+scale+')'});
  }
  function apply(){
   if(!ready)return;
   frame.contentDocument.dispatchEvent(new CustomEvent('appearance-trial',{detail:effective(cards[n])}));
  }
  function clear(){clearTimeout(timer);frame?.remove();frame=null;ready=false}
  function mount(){
   clear();[w,h]=[[1440,900],[820,1180],[390,844]][size.value-1];
   const el=frame=document.createElement('iframe');el.title='Finalist '+letter;
   hint.textContent='Učitavanje…';confirm.disabled=true;
   timer=setTimeout(()=>{hint.textContent='Pregled nije dostupan.'},20000);
   el.addEventListener('trial-ready',()=>{
    if(el!==frame)return;
    clearTimeout(timer);ready=true;apply();el.style.opacity='1';hint.textContent='';confirm.disabled=false;
   });
   el.src='/?'+new URLSearchParams({tasks:'b',trial:'1',previewOnly:'1',device:size.value,role:id('role').value,screen:id('route').value,theme:new URLSearchParams(location.search).get('theme')||'dark'});
   box.append(el);fit();
  }
  const resize=new ResizeObserver(fit);resize.observe(box);
  edit.onclick=()=>{active=n;draw(false)};
  pick.onchange=()=>{
   active=n;const ref=favorites[+pick.value];
   replace(ref?{title:ref.name,row:{...ref.row},ref}:{title:'Moji odabiri',row:{}});
  };
  confirm.onclick=()=>{
   const row=effective(cards[n]);
   if(save(row,scopeId())!==false){active=n;draw();output.textContent='Finalist '+letter+' potvrđen · '+(scopeId()?size.selectedOptions[0].text:'Svi uređaji')+'. Pojedinačni odabiri imaju prednost.'}
  };
  return {mount,apply,clear(){resize.disconnect();clear()},refresh(){
   const c=cards[n];
   card.classList.toggle('on43',n===active);edit.setAttribute('aria-pressed',String(n===active));
   pick.replaceChildren(new Option('Moji odabiri','original'),...favorites.map((f,i)=>new Option('★ '+f.name,i)));
   if(c.ref&&favorites.includes(c.ref))pick.value=favorites.indexOf(c.ref);
   else if(c.title!=='Moji odabiri'){pick.add(new Option(c.title,'custom'));pick.value='custom'}
   const v=effective(c);card.querySelector('small').textContent=label(0,v[0])+' · '+label(1,v[1]);
  }};
 });
 function replace(c){cards[active]=c;draw()}
 function controls(){
  const i=field.value,v=effective(cards[active])[i]??defs[i][2][0][0];
  option.replaceChildren(...defs[i][2].map(([value,name])=>new Option(name,value)));
  option.value=v;option.disabled=i in pins;
  lock.textContent=i in pins?'Otključaj':'Zaključaj';
  lock.disabled=!(i in pins)&&option.value==='';
 }
 function draw(apply=true){
  views.forEach(v=>{v.refresh();if(apply)v.apply()});
  const c=cards[active];input.value='';activeName.textContent='Uređuješ '+ 'AB'[active];
  remove.disabled=!favorites.includes(c.ref);
  output.textContent=c.reason||'Odaberi stranu za uređivanje pa isprobaj prijedlog ili spremljeni favorit.';
  locksTitle.textContent='Zadrži što mi se sviđa · '+Object.keys(pins).length+' zaključano';
  chips.replaceChildren();
  for(const [i,v] of Object.entries(pins)){
   const b=document.createElement('button');b.textContent=names[i]+' · '+label(i,v)+' ×';
   b.onclick=()=>toggle(i);chips.append(b);
  }
  controls();
  const a=effective(cards[0]),b=effective(cards[1]);list.replaceChildren();
  names.forEach((name,i)=>{
   if(a[i]===b[i])return;
   const li=document.createElement('li');li.textContent=name+' · A '+(a[i]!=null?label(i,a[i]):'Naslijedi')+' / B '+(b[i]!=null?label(i,b[i]):'Naslijedi');list.append(li);
  });
  diffTitle.textContent=list.children.length?'Razlike između finalista · '+list.children.length:'Finalisti imaju iste vrijednosti';
 }
 function toggle(i){
  if(i in pins)delete pins[i];else pins[i]=option.value;
  field.options[+i].text=(i in pins?'✓ ':'')+names[i];
  setLocks({...pins});draw();
 }
 names.forEach((name,i)=>field.add(new Option((i in pins?'✓ ':'')+name,i)));
 field.onchange=controls;option.onchange=()=>{
  const c=cards[active];replace({title:'Prilagođeno',row:{...c.row,[field.value]:option.value}});
 };
 lock.onclick=()=>toggle(field.value);
 recommend.onclick=()=>replace(suggest());surprise.onclick=random;
 store.onclick=()=>{
  let n=favorites.length+1;while(favorites.some(f=>f.name==='Favorit '+n))n++;
  const name=input.value.trim()||'Favorit '+n;
  if(favorites.some(f=>f.name===name)){notify('Naziv već postoji. Upiši drugi naziv.');input.focus();return}
  const ref={name,row:effective(cards[active])};favorites.push(ref);
  persist();replace({title:name,row:{...ref.row},ref});
 };
 remove.onclick=()=>{
  const ref=cards[active].ref;
  if(!ref)return;
  favorites=favorites.filter(f=>f!==ref);persist();draw();
 };
 function changeScope(){
  cards.forEach((card,i)=>{if(card.reason&&card.title==='Preporuka')cards[i]=suggest()});
  draw();
 }
 size.onchange=()=>{views.forEach(v=>v.mount());changeScope()};
 scope.onchange=changeScope;
 views.forEach(v=>v.mount());draw(false);
 return ()=>{views.forEach(v=>v.clear());root.remove()};
}
