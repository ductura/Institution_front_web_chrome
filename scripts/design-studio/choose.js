import {snapshot,position} from './focus.js';
import {renderRules,isHex,lightFilter} from './extended.js';
import {record,timeline,readWork,writeWork} from './history4.js';
import {combinedReview} from './combine.js';
import {appearanceHome} from './personal.js';
// An independent decision list. Trying or selecting a value never writes the B profile.
const storage='ductura.global-decisions.v1';
const clean=t=>t.replace(/^2\.\d+ /,'');
const norm=t=>t.toLocaleLowerCase('hr').normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d');
const help=[
 'Boja poveznica, odabranih stavki i glavnih gumba.',
 'Kako se čitaju naslovi i običan tekst, uključujući hrvatska slova.',
 'Pogledaj ispunu, boju i poteze iste ikone.',
 'Prazan prostor između susjednih redaka. Visina retka ostaje ista.',
 'Visina svakog retka. Niži redci ostavljaju više mjesta za sadržaj.',
 'Način na koji se element pojavljuje. Ponovi prikaz za usporedbu.',
 'Koliko se sučelje smije kretati. Primjer poštuje postavke uređaja.',
 'Koliko se redak oboji kada prijeđeš mišem preko njega.',
 'Koliko traje isticanje kada pokazivač dođe na redak.',
 'Koliko traje povratna reakcija na klik ili dodir.',
 'Obrub koji pokazuje gdje si kada se krećeš tipkom Tab.',
 'Koliko traje pomicanje prekidača pri uključivanju.',
 'Koliko traje otvaranje izbornika.','Koliko traje zamjena sadržaja.',
 'Koliko traje otvaranje prozora.','Koliko traje premještanje stavki.',
 'Koliko se detalja iza otvorenog prozora može razaznati.',
 'Koliko pozadine prolazi kroz površinu prozora. Viši postotak daje puniju boju.',
 'Koliko se zatamni ostatak ekrana dok je prozor otvoren.',
 'Visina trake s naslovom i gumbom za zatvaranje.',
 'Udaljenost naslova i gumba od bočnih rubova prozora.',
 'Koliko su zaobljeni vanjski kutovi prozora.',
 'Oblik gumba za zatvaranje u gornjem desnom kutu.'
];
const meaning={
 'border-radius':'Koliko su kutovi zaobljeni. Nula daje ravne kutove.',
 'font-weight':'Debljina slova. Veći broj znači izraženiji tekst.',
 'font-size':'Veličina teksta u pikselima.','letter-spacing':'Razmak između pojedinih slova.',
 'word-spacing':'Prazan prostor između riječi.','line-height':'Udaljenost između redaka teksta.',
 'gap':'Prazan prostor između stavki.','margin-top':'Prazan prostor iznad sljedeće stavke.',
 'padding-inline':'Odmak sadržaja od lijevog i desnog ruba.',
 'padding-block':'Odmak sadržaja od gornjeg i donjeg ruba.','padding':'Prostor između sadržaja i ruba.',
 'box-shadow':'Dubina sjene koja odvaja element od pozadine.',
 'background-image':'Jačina odsjaja na površini.','backdrop-filter':'Koliko se zamuti sadržaj ispod površine.',
 'min-height':'Najmanja visina elementa. Veći sadržaj i dalje može povećati visinu.',
 'min-width':'Najmanja širina područja koje prima dodir.',
 'transition-duration':'Koliko traje prijelaz iz jednog stanja u drugo. 1000 ms je jedna sekunda.',
 'scale':'Veličina ikone u odnosu na izvornu. Vrijednost 1 čuva izvornu veličinu.',
 'stroke-width':'Debljina poteza koji gradi oblik.','outline':'Obrub vanjskog ruba elementa.',
 'outline-offset':'Razmak između gumba i obruba fokusa tipkovnice.',
 'text-decoration-line':'Treba li poveznica biti podcrtana.','text-decoration-thickness':'Debljina crte ispod poveznice.',
 '@sticky':'Ostaje li naslov stupca vidljiv pri pomicanju tablice.',
 '@enter':'Kako se pojavljuje izbornik.','@open':'Otvara li se izbornik na klik ili zadržavanjem miša.',
 '@life':'Koliko dugo obavijest ostaje vidljiva.','@exit':'Koliko traje nestajanje obavijesti.',
 '@anchor':'U kojem se kutu ekrana pojavljuje obavijest.','@palette':'Boje stupaca i linija na grafikonu.',
 '@bottom':'Gdje se otvara panel na uskom ekranu.','@swipe':'Koliko daleko treba povući panel prema dolje za zatvaranje.',
 '@delay':'Koliko treba čekati prije pojave savjeta.','@load':'Što vidiš dok čekaš podatke.',
 '@touch':'Najmanja površina gumba na dodirnom ekranu.','@size':'Širina i visina profilne slike.',
 'scroll-behavior':'Kako se prikaz pomiče do odabrane stavke.','scrollbar-width':'Debljina trake za pomicanje.',
 'scrollbar-color':'Boja pomičnog dijela trake.','translate':'Pomak u odnosu na polazni položaj. Minus znači prema gore.',
 'grid-template-columns':'Koliko prostora treba jednom stupcu prije prijelaza u novi red.',
 'column-gap':'Vodoravni razmak između stupaca.','flex-wrap':'Što se događa kad sve radnje ne stanu u jedan red.',
 'opacity':'Koliko je vidljiva kontrola koja se trenutno ne može koristiti.',
 'cursor':'Oblik pokazivača miša nad ovim elementom.','accent-color':'Boja aktivnog dijela kontrole.',
 'inline-size':'Širina otvorenog izbornika.','max-inline-size':'Najveća dopuštena širina sadržaja.',
 'text-align':'Položaj sadržaja u retku.','justify-self':'Uz koji se rub poravnava izbornik.',
 'flex-direction':'Redoslijed i smjer prikazanih stavki.','rx':'Zaobljenje gornjih i donjih kutova stupaca.',
 'height':'Visina pojedinačnog retka.','margin-block':'Slobodan prostor iznad i ispod klizača.',
 'color':'Boja teksta ili simbola.','background-color':'Boja površine u prikazanom stanju.'
};
function explain(i,p,name){
 if(help[i])return help[i];
 if(/^border/.test(p)&&p!=='border-radius')return p.endsWith('style')?'Kako izgleda crta između stavki.':p.endsWith('color')?'Koliko se crta ističe na pozadini.':'Koliko je debela crta na rubu elementa.';
 if(name.endsWith('pritisak'))return 'Jačina boje dok držiš pritisnut gumb.';
 return meaning[p]||name;
}
export function chooser({preview,d,defs,groups,extra,base,model,download,curves,starts,keys,impact,targets,match,panelFields,personal}){
 const dialog=document.createElement('dialog');dialog.id='decide';dialog.setAttribute('aria-label','Odabir globalnog izgleda');
 dialog.innerHTML=`
 <div class="shell">
 <div class="top"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 7h3m6 0h9M3 17h9m6 0h3"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/></svg><strong>Odaberi izgled</strong><button class="review">Moji odabiri <span>0</span></button><button class="prefs39" aria-label="Prilagodi prozor" title="Prilagodi prozor" aria-expanded="false"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16M3 9h18"/></svg></button><button class="close" aria-label="Zatvori">×</button></div>
 <div class="window39" hidden><strong>Prilagodi prozor</strong><p>Samo za ovaj prozor u pregledniku.</p></div>
 <div class="workspace">
 <aside><label class="find"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></svg><input type="search" aria-label="Pretraži postavke" placeholder="Pretraži postavke…"></label><select aria-label="Kategorija"></select><select class="jump" aria-label="Postavka"></select><div class="progress43"><div><span></span><button class="queue43">Za kasnije</button></div><progress aria-label="Potvrđene postavke"></progress><small></small></div><div class="rows"></div></aside>
 <section class="work">
 <div class="scope37" role="group" aria-label="Primijeni odabir na"></div>
 <div class="themes45"><div role="group" aria-label="Primijeni na temu"></div><button type="button" class="view45"></button></div>
 <button class="route39" hidden aria-pressed="false">Samo ovaj ekran</button><button class="clear39" hidden></button><div class="intro"><div class="path"><small></small><span></span></div><h2></h2><p></p></div>
 <div class="screen38" hidden>
 <div class="bar38"><button class="back47" hidden style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left"></button><select aria-label="Ekran za pregled"></select><button class="inspect39" aria-pressed="false" title="Klikni element u pregledu">Klikni i uredi</button><button class="expand38" title="Povećaj ekran" aria-label="Povećaj ekran">⛶</button></div>
 <div class="canvas38"><span role="status">Učitavanje ekrana…</span></div>
 <div class="controls38" style="flex-wrap:wrap"><div style="display:flex;align-items:center;gap:6px;flex:1 0 100%;min-width:0;font-size:12px;color:var(--muted)"><div class="hint47" role="status" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></div><button hidden class="more47">Traži dalje</button></div><small></small><button type="button" class="focus46" aria-pressed="true" title="Zamuti sve osim odabranih elemenata">✓ Fokus</button><button class="zoom38">100 %</button><button class="before38">Sada</button><button class="after38" aria-pressed="true">Prijedlog</button></div>
 </div>
 <div class="source44" hidden><span role="status"></span><button type="button" hidden>Sljedeći element</button></div>
 <div class="pair"><figure><figcaption>Sada <b></b></figcaption><iframe tabindex="-1" title="Sada" sandbox="allow-same-origin"></iframe></figure><figure><figcaption>Prijedlog <b></b></figcaption><iframe tabindex="-1" title="Prijedlog" sandbox="allow-same-origin"></iframe></figure></div>
 <div class="meta"><span></span><output></output><button class="detail38" hidden>Detalj</button><button class="replay">↻ Ponovi</button></div>
 <div class="picks" role="group" aria-label="Moguće vrijednosti"></div>
 <div class="note37"><p class="status" role="status"></p><button class="inherit37" hidden>Kao svi</button></div>
 <div class="actions"><button aria-label="Prethodna postavka" title="Prethodna postavka">←</button><button class="later43" aria-pressed="false">Za kasnije</button><button class="skip">Preskoči</button><button class="save primary">Odaberi za sve</button></div>
 </section>
 <section class="summary" hidden>
 <div class="head42"><h2>Moji odabiri</h2><button class="together43">Usporedi sve</button><button class="diff42" aria-pressed="false">Pregled globalnih promjena</button></div>
 <p></p><div class="decisions"></div>
 <div class="feedback42" role="status"></div>
 <textarea class="fallback42" readonly hidden aria-label="Tekst za ručno kopiranje"></textarea>
 <div class="actions"><button class="back">Nastavi birati</button><button class="export">Preuzmi odabire</button><button class="copy42 primary">Kopiraj za ChatGPT</button></div></section>
 </div></div>`;

 const q=s=>dialog.querySelector(s),list=q('.rows'),search=q('input'),group=q('aside select'),picks=q('.picks'),state=q('.status');
 const button=(parent,t,fn)=>{const b=document.createElement('button');b.textContent=t;b.onclick=fn;parent.append(b);return b};
 const jump=q('.jump');jump.onchange=()=>group.value==='later'?goLater(+jump.value):show(+jump.value);
 const toggle=q('.review'),frames=[...dialog.querySelectorAll('.pair iframe')];
 const devices=['Svi uređaji','Računalo','Tablet','Mobitel'];
 const scopes=['global','desktop','tablet','mobile'];
 const tones=['both','light','dark'],titles=['Obje teme','Svijetla','Tamna'];
 const stride=personal?5:4,allRows=Array.from({length:stride*3},()=>({}));
 let tone=0,display=d.documentElement.dataset.theme==='light'?1:2;
 const choices=[];
 function bindTone(t){
  tone=t;
  if(t)display=t;
  choices.splice(0,choices.length,...allRows.slice(t*stride,(t+1)*stride));
 }
 bindTone(0);
 const layer=(n,t=tone)=>allRows[t*stride+n];
 const merged=(n,t=display)=>({...layer(0,0),...layer(n,0),...layer(0,t),...layer(n,t)});
 const underlying=(i,n=device,t=tone)=>t?(n?layer(0,t)[i]:undefined)??layer(n,0)[i]??layer(0,0)[i]??current(i,n,t)
   :n?layer(0,0)[i]??current(i,0,0):current(i,0,0);
 const selectedValue=i=>chosen[i]??(personal?current(i):underlying(i));
 function themeUI(){
  [...q('.themes45 div').children].forEach((b,t)=>{
   b.setAttribute('aria-pressed',String(t===tone));
   b.classList.toggle('picked',index in layer(scopeIndex(),t));
  });
  const switcher=q('.view45');
  switcher.hidden=!!tone;
  switcher.textContent=display===1?'☀':'☾';
  switcher.title='Pregled · '+titles[display]+' tema';
  switcher.setAttribute('aria-label',display===1?'Prikaži tamnu temu':'Prikaži svijetlu temu');
 }
 function selectTone(t){
  if(t===tone)return;
  const value=carry&&(draft||personal)?trial:undefined;
  bindTone(t);useScreen(screenOnly);clearDetail();
  if(group.value==='todo'&&index in chosen)group.value='all';
  show(index,false,index in chosen?undefined:value);
 }
 titles.forEach((name,t)=>button(q('.themes45 div'),name,()=>selectTone(t)));
 q('.view45').onclick=()=>{display=3-display;clearDetail();remember();paint()};
 let screenOnly=false;
 const scopeIndex=()=>screenOnly?4:device;
 function syncScreens(){
  tones.forEach((key,t)=>{allRows[t*stride+4]={...model().rules[personal.key(4,route.value,key)]}});
  bindTone(tone);
 }
 function useScreen(on){
  screenOnly=!!(personal&&device&&on);
  chosen=choices[scopeIndex()];
  q('.route39').setAttribute('aria-pressed',String(screenOnly));
 }
 q('.route39').onclick=()=>{
  const edited=trial!== (chosen[index]??current(index)),value=trial;
  useScreen(!screenOnly);show(index);
  if(edited){trial=value;carry=true;paint()}
 };
 let filtered=null,inspecting=false,detach=()=>{};
 const pref=q('.window39'),custom=q('.prefs39');
 function panel(on){pref.hidden=!on;custom.setAttribute('aria-expanded',String(on))}
 custom.onclick=()=>panel(pref.hidden);
 dialog.addEventListener('click',e=>{if(!pref.contains(e.target)&&!custom.contains(e.target))panel(false)});
 const prefKey='ductura.window.v1.'+(personal?.role||'studio');
 const controls=[];
 for(const [key,title,values] of [
  ['tone','Naglasak',['Plavi','Ljubičasti','Tirkizni','Jantarni']],
  ['surface','Podloga',['Grafit','Crna','Tamnoplava']],
  ['size','Tekst',['Zadani','Veći','Veliki']],
  ['compact','Razmaci',['Zadani','Zbijeni','Prozračni']],
  ['round','Kutovi',['Zadani','Ravni','Zaobljeni']]]){
  const label=document.createElement('label'),select=document.createElement('select');
  label.textContent=title;label.append(select);pref.append(label);
  values.forEach((v,i)=>select.add(new Option(v,i)));
  select.onchange=()=>{dialog.dataset[key]=select.value;try{localStorage.setItem(prefKey,JSON.stringify(dialogPrefs()))}catch{pref.querySelector('p').textContent='Pohrana nije dostupna.'}};
  controls.push([key,select]);
 }
 function dialogPrefs(){return Object.fromEntries(controls.map(([k,s])=>[k,s.value]))}
 function loadPrefs(){
  let values={};try{values=JSON.parse(localStorage.getItem(prefKey))||{}}catch{}
  for(const [key,select] of controls){select.value=values[key]||'0';if(!select.value)select.selectedIndex=0;dialog.dataset[key]=select.value}
 }
 button(pref,'Vrati zadano',()=>{for(const [,s] of controls)s.selectedIndex=0;controls[0][1].onchange();loadPrefs()});
 button(pref,'Zatvori',()=>{panel(false);custom.focus()});
 dialog.addEventListener('cancel',e=>{if(!pref.hidden){e.preventDefault();panel(false)}else if(inspecting){e.preventDefault();inspect(false)}});
 if(personal){
  dialog.dataset.personal='';dialog.setAttribute('aria-label','Moj izgled');
  q('.top strong').textContent='Moj izgled';
  q('.summary p').textContent='Spremljeno za ovu ulogu u ovom pregledniku. Ukloni odabir za povratak na naslijeđeni izgled.';
  for(const name of ['.export','.diff42','.copy42','.feedback42','.together43','.progress43','.later43'])q(name).hidden=true;
 }
 function syncPersonal(){
  if(!personal)return;
  tones.forEach((key,t)=>devices.forEach((_,n)=>allRows[t*stride+n]={...model().rules[personal.key(n,route.value,key)]}));
  syncScreens();useScreen(false);
 }
 const storedKey=n=>storage+(n%stride?'.'+scopes[n%stride]:'')+(n>=stride?'.'+tones[Math.floor(n/stride)]:'');
 let device=0,chosen=choices[0];
 const current=(i,n=device,t=tone)=>personal?personal.value(i,n,tones[t],route.value):model().locks?.[i]??(n?model().rules['device:'+n]?.[i]:undefined)??model().rules.global?.[i]??base[i];
 const shared=i=>underlying(i);
 const entries=()=>allRows.flatMap((row,k)=>indices.filter(i=>i in row).map(i=>({i,n:k%stride,t:Math.floor(k/stride),v:row[i]})));
 let carry=false;
 function switchDevice(n,keep=false){
  const value=keep&&carry&&!Object.hasOwn(layer(n),index)?trial:undefined;
  device=n;useScreen(false);
  detail=false;
  if(group.value==='todo'&&index in chosen)group.value='all';
  show(index,false,value);
 }
 devices.forEach((name,n)=>button(q('.scope37'),name,()=>switchDevice(n,true)));
 q('.inherit37').onclick=()=>{
  delete chosen[index];persist(scopeIndex());show(index);
 };
 const customHex=(i,v)=>extra[i-23]?.[3]==='@hex'&&isHex(v);
 const label=(i,v)=>customHex(i,v)?v:defs[i][2].find(([k])=>k===v)?.[1]||'Zadano';
 const category=i=>clean(groups[defs[i][0]]);
 const indices=groups.flatMap((_,g)=>defs.flatMap(([n],i)=>n===g?[i]:[]));
 const names=defs.map(([,name],i)=>i>=8&&i<=15&&i!==10?'Trajanje · '+name.toLocaleLowerCase('hr'):name.replace(' · tekst',' · debljina teksta').replace(' · rub',' · debljina ruba').replace(' · odmak',' · bočni razmak'));
 let index=0,trial,items=[],local=true,ready=false;
 const positionKey=storage+'.progress';
 let draft=false,diffs=false,progressOK=true,revision=0;
 const failed=new Set(),seen=new Set(),later=new Map();
 function progress(){
  if(personal)return;
  const confirmed=new Set(entries().map(x=>x.i));
  for(const id of confirmed)seen.add(id);
  const el=q('.progress43');
  el.querySelector('span').textContent='Potvrđeno '+confirmed.size+' / '+defs.length;
  const bar=el.querySelector('progress');bar.max=defs.length;bar.value=confirmed.size;
  el.querySelector('small').textContent='Pregledano '+seen.size+' / '+defs.length;
  const marker=q('.later43'),flag=later.has(index);
  marker.setAttribute('aria-pressed',String(flag));marker.textContent=flag?'Označeno':'Za kasnije';
  marker.title=flag?'Ukloni oznaku za kasnije':'Označi za kasnije';
  q('.queue43').textContent='Za kasnije · '+later.size;
  q('.queue43').setAttribute('aria-pressed',String(group.value==='later'));
  q('.queue43').disabled=!later.size;
 }
 function goLater(i){
  if(later.has(i)){index=i;switchDevice(later.get(i))}else show(i);
 }
 q('.queue43').onclick=()=>{
  group.value=group.value==='later'?'all':'later';clearFilter();search.value='';
  if(group.value==='later')goLater(later.keys().next().value);else show(index);
 };
 q('.later43').onclick=()=>{
  if(later.has(index))later.delete(index);else later.set(index,device);
  remember();
  if(group.value==='later'&&!later.has(index)){
   if(later.size)return goLater(later.keys().next().value);
   group.value='all';
  }
  rows();paint();
 };

 let previous;
 function restore(){
  if(personal)return;
  allRows.forEach((row,n)=>{
   if(failed.has(n))return;
   try{
    const data=JSON.parse(localStorage.getItem(storedKey(n))||'{}');
    allRows[n]={};
    for(const i of indices)if((n%stride===0||data[i]!=='')&&(customHex(i,data[i])||defs[i][2].some(([v])=>v===data[i])))allRows[n][i]=data[i];
   }catch{failed.add(n)}
  });
  let saved;
  try{saved=JSON.parse(localStorage.getItem(positionKey))}catch{progressOK=false}
  if(Array.isArray(saved?.seen))for(const id of saved.seen)if(indices.includes(id))seen.add(id);
  if(Array.isArray(saved?.later))for(const item of saved.later){
   if(Array.isArray(item)&&indices.includes(item[0])&&Number.isInteger(item[1])&&devices[item[1]])later.set(...item.slice(0,2));
  }
  if(saved&&indices.includes(saved.index)&&Number.isInteger(saved.device)&&devices[saved.device]){
   index=saved.index;device=saved.device;
   display=saved.display===1?1:saved.display===2?2:display;bindTone(Math.max(0,tones.indexOf(saved.theme)));
   if([...route.options].some(o=>o.value===saved.path))route.value=saved.path;
   if((customHex(index,saved.trial)||defs[index][2].some(([v])=>v===saved.trial))&&(!device||saved.trial!==''))draft=saved;
  }
  bindTone(tone);previous=allRows.map(r=>({...r}));
  chosen=choices[device];local=!failed.size&&progressOK;
 }
 function remember(){
  if(personal)return;
  const saved={index,device,theme:tones[tone],display,path:route.value,seen:[...seen],later:[...later]};
  if(draft)saved.trial=trial;
  try{localStorage.setItem(positionKey,JSON.stringify(saved));progressOK=true}catch{progressOK=false}
  local=!failed.size&&progressOK;
 }
 function persist(n,replaying=false,t=tone){
  if(personal){local=personal.save(n,layer(n,t),route.value,tones[t]);return}
  n+=t*stride;
  if(!replaying){
   const locks=readWork().locked||{};
   for(const [id,v] of Object.entries(locks))if(previous&&allRows[n][id]!==previous[n][id]&&allRows[n][id]!==v){
    if(previous[n][id]==null)delete allRows[n][id];else allRows[n][id]=previous[n][id];
    document.dispatchEvent(new CustomEvent('live-note',{detail:'Zaključano · '+names[id]}));
   }
  }
  try{localStorage.setItem(storedKey(n),JSON.stringify(allRows[n]));failed.delete(n)}catch{failed.add(n)}
  if(!replaying&&!failed.size){record(previous,allRows);previous=allRows.map(r=>({...r}))}
  local=!failed.size&&progressOK;
 }
 group.add(new Option('Sve kategorije','all'));group.add(new Option('Još nisam odabrao','todo'));
 if(!personal){
  group.add(new Option('Za kasnije','later'));
  group.add(new Option('Još nisam pregledao','unseen'));
 }
 groups.forEach((g,n)=>group.add(new Option(clean(g),n)));
 const terms=names.map((name,i)=>norm([name,category(i),explain(i,extra[i-23]?.[3],name)].join(' ')));
 let unseenCurrent=-1,lastRows='',activeRow;
 function rows(){
  const query=norm(search.value.trim());
  items=indices.filter(i=>(!filtered||filtered.has(i))&&(group.value==='all'||(group.value==='todo'?!(i in chosen):group.value==='later'?later.has(i):group.value==='unseen'?!seen.has(i)||i===unseenCurrent:defs[i][0]===+group.value))&&terms[i].includes(query));
  if(query)items.sort((a,b)=>Number(norm(names[b])===query)-Number(norm(names[a])===query));

  const mobile=matchMedia('(max-width: 720px)').matches;
  const signature=[mobile,group.value,...items.map(i=>i*4+Number(i in chosen)+2*Number(later.has(i)))].join(',');
  if(signature===lastRows){
   activeRow?.setAttribute('aria-current','false');
   activeRow=list.querySelector('[data-id="'+index+'"]');
   activeRow?.setAttribute('aria-current','true');
   if(mobile&&items.includes(index))jump.value=index;
   progress();toggle.querySelector('span').textContent=allRows.reduce((sum,row)=>sum+Object.keys(row).length,0);
   return;
  }
  lastRows=signature;list.replaceChildren();jump.replaceChildren();let last;
  for(const i of items){
   if(last!==category(i)){last=category(i);const t=document.createElement('small');t.textContent=last;list.append(t)}
   if(mobile)jump.add(new Option((later.has(i)?'★  ':i in chosen?'✓  ':'')+names[i],i,false,i===index));
   const b=button(list,names[i],()=>group.value==='later'?goLater(i):show(i));b.dataset.id=i;b.setAttribute('aria-current',String(i===index));
   if(i===index)activeRow=b;
   if(i in chosen)b.dataset.chosen='true';
   if(later.has(i))b.dataset.later='';
  }
  if(!items.length)list.textContent=group.value==='later'?'Nema oznaka za kasnije.':group.value==='todo'&&!query?'Sve je odabrano.':'Nema rezultata.';
  jump.disabled=!items.length;
  if(!items.length)jump.add(new Option(list.textContent,''));
  progress();
  toggle.querySelector('span').textContent=allRows.reduce((sum,row)=>sum+Object.keys(row).length,0);
 }
 const diffButton=q('.diff42'),copyButton=q('.copy42'),feedback=q('.feedback42'),fallback=q('.fallback42');
 const changed=({i,n,v,t})=>v!==current(i,n,t)||v!==underlying(i,n,t);
 diffButton.onclick=()=>{diffs=!diffs;review(true)};
 function review(on){
  revision++;feedback.textContent='';fallback.hidden=true;fallback.value='';
  if(!on)diffs=false;
  if(on){cancelProbe();enlarge(false)}
  q('.summary').hidden=!on;q('.work').hidden=on;dialog.classList.toggle('reviewing',on);
  if(!on)return;
  const host=q('.decisions');host.replaceChildren();
  const confirmed=entries(),changes=personal?[]:confirmed.filter(changed);
  const ids=diffs?changes:confirmed;
  let lastGroup;
  q('.together43').disabled=copyButton.disabled=q('.export').disabled=diffButton.disabled=!confirmed.length;
  if(!personal){
   diffButton.setAttribute('aria-pressed',String(diffs));
   diffButton.textContent=diffs?'Svi odabiri':'Pregled globalnih promjena';
   q('.summary h2').textContent=diffs?'Globalne promjene':'Moji odabiri';
   const count=changes.filter(x=>!x.n).length;
   q('.summary p').textContent=diffs
    ?'Za sve uređaje · '+count+'   /   Po uređaju · '+(changes.length-count)+'. Pojedinačni odabir ima prednost. Kopiranje i JSON uključuju sve potvrđene odabire.'
    :'Potvrđeno · '+confirmed.length+'   /   Promjene · '+changes.length+'. Klikni odabir za izmjenu. Kopiranje ne šalje podatke.';
   feedback.textContent=!local?'Pohrana nije dostupna. Sačuvaj odabire kao JSON.':draft?'Nepotvrđeni nacrt ostaje u ovom pregledniku.':'Automatski spremljeno u ovom pregledniku.';
  }
  if(!ids.length)host.textContent=diffs?'Svi su odabiri jednaki trenutnim vrijednostima.':personal?'Nema spremljenih odabira. Odaberi vrijednost i klikni „Primijeni”.':'Još nema odabira. Isprobaj vrijednost i klikni „Odaberi za sve”.';
  for(const {i,n,v,t} of ids){
   const headingText=titles[t]+' · '+(n===4?route.selectedOptions[0]?.text:devices[n])+' · '+category(i);
   if(lastGroup!==headingText){
    lastGroup=headingText;
    const heading=document.createElement('small');heading.textContent=lastGroup;host.append(heading);
   }
   const line=document.createElement('div');host.append(line);
   const edit=button(line,names[i],()=>{clearFilter();search.value='';group.value='all';index=i;bindTone(t);clearDetail();if(n===4){device ||= personal.device;useScreen(true);show(i)}else switchDevice(n)});
   const value=document.createElement('span');
   value.textContent=personal?label(i,v):v===current(i,n,t)?'Zadržano · '+label(i,v):label(i,current(i,n,t))+' → '+label(i,v);
   if(diffs&&v===current(i,n,t))value.textContent='Zadrži '+label(i,v)+' · naslijeđeno '+label(i,underlying(i,n,t));
   if(diffs&&i in (model().locks||{}))value.textContent+=' · zaključano';
   edit.append(value);
   button(line,'Ukloni',()=>{delete layer(n,t)[i];persist(n,false,t);if(!entries().length)diffs=false;rows();review(true)});
  }
 }
 function show(i,resume=false,value){
  if(i==null)return;
  if(group.value==='unseen')unseenCurrent=i;
  if(!personal)seen.add(i);
  before=false;index=i;trial=selectedValue(i);review(false);rows();
  if(resume&&draft)trial=draft.trial;
  carry=value!==undefined||!!(resume&&draft);
  if(value!==undefined)trial=value;
  draft=!personal&&carry&&trial!==(selectedValue(i));remember();
  [...q('.scope37').children].forEach((b,n)=>{
   b.setAttribute('aria-pressed',String(n===device));
   b.classList.toggle('picked',i in choices[n]);
  });
  const entry=list.querySelector('[aria-current=true]');
  if(entry){
   if(entry.offsetTop<list.scrollTop||entry.offsetTop+entry.offsetHeight>list.scrollTop+list.clientHeight)
    list.scrollTop=entry.offsetTop-list.clientHeight/3;
   list.scrollLeft=0;
  }
  const p=extra[i-23]?.[3];
  q('.pair').classList.toggle('tall',i===4||(i>=16&&i<=22)||p==='@swipe');
  q('.intro small').textContent=category(i);
  q('.path span').textContent=(items.indexOf(i)+1)+' / '+items.length;
  q('h2').textContent=names[i];q('.intro p').textContent=explain(i,p,names[i]);
  q('.actions button').disabled=items.indexOf(i)<=0;
  q('.skip').textContent=items.indexOf(i)===items.length-1?'Pregled':device?'Dalje':'Preskoči';
  q('.replay').hidden=!(i>=5&&i<=15||['transition-duration','scroll-behavior','@sticky','@enter','@delay','@load','@life','@exit','@open'].includes(p));
  picks.replaceChildren();
  picks.dataset.kind=i===0?'palette':i===1?'fonts':'standard';
  q('.meta').title=device?devices[device]+' · pojedinačni odabir':impact(i,'global');
  const enlarged=/^border.*width$/.test(p)||p==='outline'||p==='text-decoration-thickness';
  if(enlarged&&extra[i-23][4].some(x=>String(x).includes('0.5px')))q('.intro p').textContent+=' Detalj crte povećan je 4 puta.';
  if(['inline-size','grid-template-columns','max-inline-size'].includes(p))q('.intro p').textContent+=' Primjer je umanjen.';
  const level=p==='@brightness',hex=p==='@hex';
  if(level||hex){
   q('.intro p').textContent=level?'Priguši bijelu ili posvijetli tamnu temu. 100 % je izvorni prikaz.':'Vlastita boja ima prednost pred paletom. Za povratak odaberi Naslijedi.';
   const bar=document.createElement('div'),input=document.createElement('input');
   bar.style.cssText='display:flex;align-items:center;width:100%;gap:10px;padding:3px';
   input.type=level?'range':'color';input.setAttribute('aria-label',names[i]);
   input.style.cssText='flex:1;min-width:0;height:32px;accent-color:#79bcff;cursor:pointer';
   const change=v=>{before=false;carry=true;trial=v;draft=!personal&&trial!==selectedValue(i);remember();paint()};
   bar.append(input);picks.append(bar);
   if(level){
    input.min=70;input.max=110;input.step=1;
    input.oninput=()=>change(String(+input.value-70));
   }else{
    const code=document.createElement('input');code.type='text';code.maxLength=7;
    code.style.cssText='width:92px;background:#151e2b;color:white;border:1px solid #53667c;border-radius:8px;padding:7px';
    code.setAttribute('aria-label','HEX boja');bar.append(code);
    input.oninput=()=>change(input.value);
    code.oninput=()=>{const v='#'+code.value.replace(/^#/,'');code.setCustomValidity(isHex(v)?'':'Upiši šest HEX znamenki');if(isHex(v))change(v)};
    code.onblur=()=>{code.setCustomValidity('');code.value=input.value};
   }
  }
  for(const [v,t] of defs[i][2]){
   if(level&&v!==''&&![70,85,94,100,110].includes(+v+70))continue;
   if(hex&&v!=='')continue;
   if(!level&&!hex&&device&&v===''&&trial!=='')continue;
   const b=button(picks,v===''?'Naslijedi':t,()=>{before=false;carry=true;trial=v;draft=!personal&&trial!==(selectedValue(i));remember();paint()});b.dataset.value=v;
   if(i===0){
    b.style.setProperty('--swatch',colors[+v]);b.className='swatch';b.title=t;b.setAttribute('aria-label',t);
    const preview=()=>q('.meta output').textContent=t;
    const restore=()=>q('.meta output').textContent=label(i,trial);
    b.onpointerenter=preview;b.onfocus=preview;b.onpointerleave=restore;b.onblur=restore;
   }
  }
  picks.scrollTop=0;q('.work').scrollTop=0;
  q('.meta span').textContent=(i===0?'Paleta':i===1?'Fontovi':'Vrijednosti')+' · '+picks.children.length;
  paint();const selected=picks.querySelector('[aria-pressed=true]');
  if(selected)picks.scrollTop=Math.max(0,selected.offsetTop-8);
 }
 function paint(){
  const i=index;themeUI();
  const slider=picks.querySelector('input[type=range]'),picker=picks.querySelector('input[type=color]');
  if(slider)slider.value=trial===''?100:70+Number(trial);
  if(picker){
   picker.value=isHex(trial)?trial:trial===''?'#489eff':extra[i-23][4][+trial];
   const code=picks.querySelector('input[type=text]');
   if(document.activeElement!==code)code.value=picker.value;
  }
  if(slider||picker)q('.meta span').textContent=slider?'Svjetlina':'Boja naglaska';
  for(const b of picks.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.value===trial));
  q('.meta output').textContent=i===0||slider||picker?label(i,trial):'';
  if(i===1)q('.intro p').textContent=[current(i),trial].some(v=>label(i,v)==='Helvetica')
   ?'Ako Helvetica nije instalirana, koristi se Helvetica Neue, Arial ili zamjenski font uređaja.'
   :help[i];
  // A review decision never edits the protected preview profile.
  q('.save').textContent=device?'Za '+devices[device].toLocaleLowerCase('hr'):trial===current(i)?'Zadrži za sve':'Odaberi za sve';
  q('.inherit37').hidden=!device||(!(i in chosen)&&trial===shared(i));
  if(device&&trial==='')q('.save').textContent='Kao svi';

  state.textContent=!local?'Lokalna pohrana nije dostupna. Preuzmi odabire prije zatvaranja.':chosen[i]===trial?'Na popisu za slanje.':trial===''?'Naslijedi vraća izvorni stil komponente.':trial===current(i)?'Odaberi vrijednost za usporedbu.':'Potvrdom dodaješ odabir na popis.';
  if(device&&local){
   state.textContent=(chosen[i]===trial?'Zaseban odabir. ':trial===shared(i)?'Prati sve uređaje. ':'Samo pregled. ')+'Za sve · '+label(i,shared(i));
  }else if(!device&&local){
   const custom=devices.filter((_,n)=>n&&i in choices[n]);
   if(custom.length)state.textContent='Zaseban odabir ostaje za '+custom.map(t=>t.toLocaleLowerCase('hr')).join(', ')+'.';
  }
  if(personal){
   q('.route39').hidden=!device;
   q('.route39').textContent=screenOnly?'✓ Samo ovaj ekran · svi uređaji':'Samo ovaj ekran';
   q('.inherit37').textContent=screenOnly?'Ukloni iznimku':'Kao svi';
   q('.inherit37').hidden=!device||!(i in chosen);
   const locked=i in (model().locks||{});
   q('.save').disabled=locked;
   q('.save').textContent=locked?'Zaključano':chosen[i]===trial?'Spremljeno':'Primijeni';
   state.textContent=locked?'Ovu postavku određuje globalno pravilo.':!local?'Pohrana nije dostupna.':chosen[i]===trial?'Spremljeno u ovom pregledniku.':device?'Samo za '+devices[device].toLocaleLowerCase('hr')+' · '+document.getElementById('role').selectedOptions[0].text:'Za sve veličine ekrana ove uloge.';
   if(!locked&&local&&screenOnly)state.textContent=(chosen[i]===trial?'Spremljeno · ':'Za sve uređaje · ')+route.selectedOptions[0]?.text;
   if(!locked&&local&&device&&!screenOnly&&i in choices[4])state.textContent='Ovaj ekran ima zaseban odabir. Odaberi „Samo ovaj ekran” za izmjenu.';
  }
  if(!personal&&draft&&local)state.textContent='Nacrt · potvrdi za dodavanje na popis.';
  if(!personal&&!device&&!tone)q('.save').textContent='Za obje teme';
  if(tone){
   if(!personal&&!device)q('.save').textContent='Za '+(tone===1?'svijetlu':'tamnu');
   if(!screenOnly)q('.inherit37').hidden=!(i in chosen);
   q('.inherit37').textContent='Naslijedi';
   if(local&&!q('.save').disabled&&!screenOnly)state.textContent=titles[tone]+' tema · '+(chosen[i]===trial?'Spremljeno':i in chosen?'Izmjena':'Samo pregled')+' · '+devices[device];
  }else{
   q('.inherit37').textContent='Kao svi';
   if(local&&!screenOnly&&!q('.save').disabled&&[1,2].some(t=>i in layer(0,t)||i in layer(device,t)))state.textContent='Zaseban odabir teme ima prednost. Ovdje isprobavaš zajedničku vrijednost.';
  }
  if(lastIndex!==i){resetSearch();clearDetail();identity=null;offset44=0;lastIndex=i;if(device)source.textContent=devices[device]+' · Priprema detalja…'}
  updateScreen();
  q('.pair').classList.toggle('scoped44',!!device);
  [current(i),trial].forEach((v,n)=>{
   const frame=frames[n];frame.previousElementSibling.querySelector('b').textContent=label(i,v);
   if(device){
    const [w,h]=sizes[device];
    frame.style.width=w+'px';frame.style.height=h+'px';
   }else{frame.style.width='';frame.style.height=''}
   frame.contentDocument.documentElement.dataset.theme=tones[display];
   draw(frame.contentDocument,i,v,extra[i-23],label(i,v),keys,curves,starts);
   fitExample(frame);
  });
 }
 function advance(){
  const next=items[items.indexOf(index)+1];rows();
  if(next!=null)group.value==='later'?goLater(next):show(next);else review(true);
 }
 q('.actions button').onclick=()=>show(items[items.indexOf(index)-1]);
 q('.skip').onclick=advance;
 q('.save').onclick=()=>{draft=false;later.delete(index);remember();if(device&&trial==='')delete chosen[index];else chosen[index]=trial;persist(scopeIndex());
  if(group.value==='later'){
   if(later.size)return goLater(later.keys().next().value);
   group.value='all';rows();review(true);return;
  }
  if(personal||group.value!=='todo'&&group.value!=='unseen')show(index);else advance()};
 q('.replay').onclick=paint;
 q('.close').onclick=()=>dialog.close();toggle.onclick=()=>q('.summary').hidden?review(true):q('.back').click();
 q('.back').onclick=()=>{if(!personal&&draft&&items.includes(index)){review(false);paint();return}if(!items.length){group.value='all';search.value='';rows()}show(items.includes(index)?index:items[0])};
 function payload(){
  const decisions=entries().map(({i,n,t,v})=>({id:i,scope:scopes[n],device:devices[n],theme:tones[t],category:category(i),name:names[i],previous:label(i,current(i,n,t)),value:v,label:label(i,v)}));
  const split=decisions.some(item=>item.scope!=='global'),themed=decisions.some(item=>item.theme!=='both');
  return {format:'ductura.global-decisions',version:themed?3:split?2:1,scope:themed?'by-theme':split?'by-device':'global',count:decisions.length,total:defs.length,decisions};
 }
 q('.export').onclick=()=>download('Ductura-globalni-odabiri.json',payload());
 copyButton.onclick=async()=>{
  const data=payload();
  if(!data.count||personal)return;
  const id=++revision;
  const text='Ductura · Postavi ove potvrđene odabire kao zadane vrijednosti za sve ekrane i uloge u Design Liveu. Redoslijed od najnižeg prema najvišem prioritetu je obje teme, uređaj za obje teme, pojedinačna tema, uređaj za pojedinačnu temu. Ostale postavke i osobne prilagodbe ostavi nepromijenjene. Prijavi sukobe sa zaključanim pravilima.\n'+JSON.stringify(data);
  fallback.hidden=true;
  try{
   await navigator.clipboard.writeText(text);
   if(id===revision)feedback.textContent='Kopirano. Zalijepi poruku u razgovor s ChatGPT-om.';
  }catch{
   if(id!==revision)return;
   feedback.textContent='Označeni tekst kopiraj ručno pa ga zalijepi u razgovor.';
   fallback.value=text;fallback.hidden=false;fallback.focus();fallback.select();
  }
 };
 search.oninput=group.onchange=()=>{unseenCurrent=-1;clearFilter();rows();if(items.length)group.value==='later'?goLater(items[0]):show(items[0]);else {q('.work').hidden=true;q('.summary').hidden=true;dialog.classList.remove('reviewing')}};
 const colors=['#65b5ff'];
 function address(opened){
  if(personal)return;
  const u=new URL(location.href);
  if(opened)u.searchParams.set('choose','1');else u.searchParams.delete('choose');
  history.replaceState(null,'',u);
 }
 dialog.onclose=()=>{stopScreen();if(personal)d.dispatchEvent(new Event("personal-refresh"));address(false);dialog.remove();ready=false};
 function open(start){
  if(document.querySelector('#decide[open]'))return;
  loadPrefs();panel(false);filtered=null;q('.clear39').hidden=true;
  if(personal){device=start?.size||personal.device;route.value=start?.path||outerRoute.value;syncPersonal();detail=false;index=start?.index||0}
  document.body.append(dialog);dialog.showModal();address(true);
  if(!ready){
   ready=true;
   const sheets=[...d.styleSheets].flatMap(s=>{try{return [...s.cssRules]}catch{return []}});
   const fonts=sheets.filter(r=>r.type===5).map(r=>r.cssText.replace(/url\(["']?([^)"']+)["']?\)/g,(_,p)=>'url("'+new URL(p,r.parentStyleSheet.href||d.baseURI).href+'")')).join('\n');

   const theme=sheets.filter(r=>r.selectorText==='html[data-design-variant="b"]').map(r=>r.cssText).join('\n');
   for(const m of theme.matchAll(/data-ds-color="(\d+)"\][^{]*\{\s*--ds21:\s*(#[\da-f]+)/gi))colors[+m[1]]=m[2];
   for(const frame of frames){
    const doc=frame.contentDocument,s=doc.createElement('style');doc.head.append(s);s.textContent=fonts+theme+sampleCSS;
    doc.documentElement.dataset.designVariant='b';
   }
  }
  draft=false;restore();group.value='all';search.value='';rows();show(index,true);dialog.tabIndex=-1;dialog.focus({preventScroll:true});
 }
 // Compare two inert crops at the actual device viewport. The live app stays interactive.
 const source=q('.source44 span'),cycle=q('.source44 button');
 const slots=frames.map(frame=>{
  const slot=document.createElement('div');slot.className='crop44';slot.hidden=true;
  slot.setAttribute('aria-hidden','true');frame.after(slot);return slot;
 });
 let revision44=0,timer44,preferred,offset44=0,lastIndex,activePair,identity;
 const identify=el=>el.id||el.getAttribute('aria-label')||el.textContent.trim().slice(0,100);
 function clearDetail(){
  ++revision44;clearTimeout(timer44);activePair=null;cycle.hidden=true;
  slots.forEach(slot=>{slot.hidden=true;slot.replaceChildren()});
 }
 // Run the isolated fallback at the device width too, without scaling its text.
 function fitExample(frame){
  const body=frame.contentDocument?.body;
  if(!body)return;
  const slot=frame.parentElement;
  body.style.width=device?slot.clientWidth+'px':'';
  body.style.height=device?Math.max(1,slot.clientHeight-slot.querySelector('figcaption').offsetHeight)+'px':'';
 }
 function alignDetail(){
  if(!activePair||!slots[0].clientWidth)return;
  const {pair,target,i,prop}=activePair;
  position(pair,target,i===3||prop==='margin-top',i===21);
 }
 const resize44=new ResizeObserver(()=>{frames.forEach(fitExample);alignDetail()});
 frames.forEach(f=>resize44.observe(f.parentElement));
 slots.forEach(slot=>resize44.observe(slot));
 cycle.onclick=()=>{preferred=null;identity=null;offset44++;queueDetail(0)};
 function queueDetail(delay=60){
  clearTimeout(timer44);
  const rev=++revision44;
  timer44=setTimeout(()=>detailView(rev).catch(()=>{
   if(rev===revision44){clearDetail();source.textContent=devices[device]+' · Ogledni primjer'}
  }),delay);
 }
 async function detailView(rev){
  if(!loaded||!dialog.open||!device||rev!==revision44)return;
  const app=live?.contentDocument.querySelector('main>iframe')?.contentDocument;
  const sheet=app?.querySelector('style[data-trial-sheet]');
  if(!sheet?.previewValues)return;
  const i=index,rule=extra[i-23],prop=rule?.[3]||'';
  const selector=rule?.[2]||targets[i];
  const old=sheet.previewBase[i],next=trial;
  frames[0].previousElementSibling.querySelector('b').textContent=label(i,old);
  if(old!==current(i))draw(frames[0].contentDocument,i,old,rule,label(i,old),keys,curves,starts);
  const example=reason=>{
   clearDetail();source.textContent=devices[device]+' · Primjer · '+reason;
  };
  if(i>=5&&i<=15||!q('.replay').hidden||transient54(selector)||prop==='cursor'||prop==='@swipe')return example('interakcija');
  if(['@touch','@bottom'].includes(prop)&&!app.defaultView.matchMedia('(max-width:700px),(pointer:coarse)').matches)return example('samo na dodir');
  const modal=[...app.querySelectorAll(':modal')].at(-1);
  const visible=el=>!!visibleArea(app,el);
  const nodes=measure48(app,i,trial,selector).filter(el=>(!modal||modal.contains(el))&&visible(el));
  if(i===23||selector.includes('_btn_'))nodes.sort((a,b)=>Number(b.matches('a,[class*="_main_"],[class*="_primary_"]'))-Number(a.matches('a,[class*="_main_"],[class*="_primary_"]')));
  if(!nodes.length)return example('element nije vidljiv');
  const selected=preferred?.closest(match(selector))||identity&&nodes.find(el=>identify(el)===identity);
  const pos=nodes.includes(selected)?nodes.indexOf(selected):offset44%nodes.length;
  const target=nodes[pos];
  offset44=pos;identity=identify(target);
  const title=(target.getAttribute('aria-label')||target.innerText||target.textContent||target.localName).trim().replace(/\s+/g,' ').slice(0,40);
  if(!activePair||activePair.target!==target||activePair.i!==i||activePair.sheet!==sheet){
   activePair=null;
   const jobs=slots.map(slot=>{
    slot.hidden=true;slot.replaceChildren();
    for(let n=0;n<4;n++)slot.append(document.createElement('i'));
    return snapshot(app,slot,sheet);
   });
   const pair=await Promise.all(jobs);
   if(rev!==revision44)return;
   if(!target.isConnected||pair.some(p=>!p?.rules))return example('element nije vidljiv');
   activePair={pair,target,i,prop,sheet};
  }
  const {pair}=activePair;
  for(const [n,p] of pair.entries()){
   const value=n?next:old,root=p.doc.documentElement,vals=sheet.previewValues.slice();
   vals[i]=value;
   if(i<5){if(value==='0')delete root.dataset[keys[i]];else root.dataset[keys[i]]=value}
   if(i>=16&&i<23){const [key,,unit]=panelFields[i-16];root.style.setProperty('--p23-'+key,value+unit)}
   p.rules.textContent=renderRules(p.doc,extra,vals.slice(23),vals[5]==='Instant'||vals[6]!=='Prati sustav'||matchMedia('(prefers-reduced-motion: reduce)').matches).css;
   p.slot.hidden=false;
  }
  const rects=pair.map(p=>p.map.get(target).getBoundingClientRect());
  if(rects.some(r=>!r.width||!r.height))return example('element nije vidljiv');
  if(prop==='box-shadow'){
   for(const p of pair){
    const targetStyle=p.doc.defaultView.getComputedStyle(p.map.get(target));
    const swatch=p.slot.querySelector('div')||p.slot.appendChild(document.createElement('div'));
    swatch.className='shadow44';
    swatch.title='Ista sjena na svjetlijoj podlozi';
    const sample=swatch.firstChild||swatch.appendChild(document.createElement('span'));
    sample.style.boxShadow=targetStyle.boxShadow;
    sample.style.borderRadius=targetStyle.borderRadius;
   }
  }
  source.textContent=devices[device]+' · '+title;
  source.title=source.textContent;
  cycle.hidden=nodes.length<2;cycle.textContent=(pos+1)+' / '+nodes.length+'  ›';
  cycle.setAttribute('aria-label','Sljedeći element · '+(pos+1)+' od '+nodes.length);
  alignDetail();pair.forEach(p=>p.doc.fonts.ready.then(alignDetail));
 }

 const screen=q('.screen38'),canvas=q('.canvas38'),route=q('.bar38 select');
 const sizes=[null,[1440,900],[820,1180],[390,844]];
 const outerRoute=document.getElementById('route');
 for(const opt of outerRoute.options)if(!personal||!opt.hidden)route.add(new Option(opt.text,opt.value));
 route.value=outerRoute.value;
 let live,loadedDevice=0,detail=false,before=false,zoomed=false,loaded=false;
 // Identify painted changes, not just elements whose selector matched.
 const transient54=s=>/:(hover|active|focus-visible)\b/.test(s)&&!s.includes(',button:active')&&!s.includes(',[draggable=true]:active');
 // Keep interaction guidance distinct from a measured static style change.
 const motionTarget=new WeakMap();
async function prepareActions40(app,i){
 const nav=[154,155,158,159,229,230,231].includes(i),copy=[150,151].includes(i);
 if(!nav&&!copy&&![232,233,234].includes(i))return false;
 const pause=t=>new Promise(resolve=>setTimeout(resolve,t));
 const visible=s=>[...app.querySelectorAll(s)].find(b=>!b.disabled&&b.getClientRects().length&&b.checkVisibility?.({visibilityProperty:true})!==false);
 const lookup=async s=>{
  for(let n=0;n<28&&app.defaultView;n++){const b=visible(s);if(b)return b;await pause(95)}
 };
 const opened='dialog[open][aria-label="Uredi navigaciju"]';
 const looks='dialog.lookLibrary[open]';
 const quick='.quickAppearance .lookPopover input[type=range]';
 const modal=app.querySelector(':modal');
 if(modal&&!modal.matches(nav?opened:copy?looks:'[data-no-quick-action]'))return false;
 if(nav){
  if(!visible(opened)){
   const edit='button[type=button][aria-label="Uredi navigaciju"][aria-haspopup=dialog]';
   // The docked layout keeps the settings launcher in a collapsed rail.
   // Invoke only its explicit non-mutating dialog trigger on this disposable page.
   for(let n=0;n<40&&app.defaultView&&!visible(opened);n++){
    const b=app.querySelector('aside '+edit+':not(:disabled)');
    if(b&&n%8===0)b.click();
    if(!b&&n===4)visible('button[aria-controls="bocna-navigacija"][aria-expanded=false]')?.click();
    await pause(125);
   }
  }
  if(!await lookup(opened+' button[aria-label^="Favorit · "]'))return false;
 }else{
  if(!visible(looks)&&!visible(quick)){
   const trigger=await lookup('button[aria-label="Izgled"]:is(.lookToggle,[data-quick-launch])');
   if(!trigger)return false;
   if(trigger.hasAttribute('data-quick-launch')){for(let n=0;n<16&&!app.querySelector('.quickAppearance .lookToggle');n++)await pause(95);await pause(180)}
   trigger.click();
  }
  if(copy){
   if(!visible(looks)){
    const library=await lookup('button.lookName[aria-haspopup=dialog]');if(!library)return false;library.click();
   }
   if(!await lookup(looks))return false;
   const control=app.querySelector(looks+' button.copyCode');if(!control)return false;
   const details=control.closest('details');if(details&&!details.open)details.open=true;
   control.scrollIntoView({block:'center',behavior:'instant'});
  }else if(!await lookup(quick))return false;
 }
 await pause(320);
 const selector=copy?looks+' button.copyCode':nav?(i>=229?opened+' [data-nav-source40]':i>=158?opened+' >header>button':opened+' button[aria-label^="Favorit · "]'):quick;
 return !!visible(selector);
}
 function interactionTargets(app,i,sel){
  const elements=s=>[...app.querySelectorAll(match(s))];
  const controls=':is(button,a[href],summary,[role=button],[role=tab],select):not(:disabled,[aria-disabled=true])';
  const point=(s,hint,prefer=':hover')=>{
   const all=elements(s);
   const active=all.filter(el=>el.matches(prefer));
   return {nodes:active.length?active:all,hint,one:!active.length};
  };
  if(i===184)return {nodes:elements(sel),hint:app.documentElement.dataset.motion22==='full'?'Cilj animacije otvaranja izbornika.':'Animacija otvaranja je isključena.'};
  if(i===185)return {nodes:elements(sel).filter(el=>!el.disabled),hint:'Otvori izbornik klikom ili zadržavanjem miša.'};
  if(i===218)return {nodes:elements(sel).filter(el=>el.querySelector('button[aria-label="Zatvori"],button[title="Zatvori"],button[aria-label="Zatvori pretragu"]')),hint:'Područje geste · povuci prstom prema dolje za zatvaranje.'};
  if(i===7)return point(':is(.sectionLink,.pfSetting,[data-task-desk] li[data-kind]>button[id^=mz-],button[role=option],[data-index-study] button):not(:disabled,[aria-disabled=true])','Prijeđi mišem preko retka.');
  if(i===8||i===9)return point(controls+':not([role=switch])',i===8?'Prijeđi mišem preko kontrole.':'Pritisni i zadrži kontrolu.',i===8?':hover':':active');
  if(i===10||i===168){
   const focused=elements(':is(button,input,select,textarea,summary,a[href],[tabindex]):focus-visible');
   const nodes=focused.length?focused:elements(':is(button,input,select,textarea,summary,a[href],[tabindex]):not(:disabled,[tabindex="-1"],[inert],[inert] *)');
   return {nodes,hint:focused.length?'Fokus tipkovnice · Tab za dalje.':'Pritisni Tab u pregledu.',one:true};
  }
  if(i===11)return point(':is([role=switch],input[type=checkbox]):not(:disabled,[aria-disabled=true])','Promijeni stanje prekidača.');
  if(i===5||i===6||i>=12&&i<=15){
   const latest=motionTarget.get(app);
   const key=['menu','content','dialog','layout'][i-12];
   const actual=latest?.node;
   if(actual?.isConnected&&actual.matches(match('*'))&&(!key||key===latest.key)&&actual.getClientRects().length){
    return {nodes:[actual],hint:latest.ms?'Cilj animacije · '+latest.ms+' ms':'Animacija je isključena.'};
   }
   if(i===12)return {nodes:elements('[role=menu],[role=listbox],[popover]:popover-open,details>summary'),hint:'Otvori ili zatvori izbornik.'};
   if(i===13)return {nodes:elements('[role=tabpanel]:not([hidden])'),hint:'Promijeni karticu sadržaja.'};
   if(i===15){
    const panels=elements('[aria-label*="Prikaz"],.appearanceViews,.settingsLayout').map(group=>group.parentElement?.querySelector('[data-index-study],.settingsPart,[role=list],ul')).filter(el=>el&&el.matches(match('*')));
    return {nodes:[...new Set(panels)],hint:'Promijeni raspored prikaza.'};
   }
   return {nodes:elements('dialog[open],[role=dialog],.appearancePanel'),hint:'Otvori prozor za prikaz animacije.'};
  }
  if(i>=148&&i<=163){
   const press=!!(i%2);
   return point(':is('+sel.replace(/:active\b/g,'')+'):not(:disabled,[aria-disabled=true])',press?'Pritisak · '+names[i]:'Prijelaz · '+names[i],press?':active':':hover');
  }
  if(i===197||i===198)return {nodes:elements(sel).filter(x=>!x.matches('[role=alert],[data-tone=error]')),hint:i===197?'Vrijeme prikaza privremene poruke.':'Nestajanje privremene poruke.'};
  if(i===212)return {nodes:elements(sel).filter(x=>{
   if(!app.defaultView)return false;
   const style=app.defaultView.getComputedStyle(x);
   return (x.scrollHeight>x.clientHeight&&/auto|scroll/.test(style.overflowY))||(x.scrollWidth>x.clientWidth&&/auto|scroll/.test(style.overflowX));
  }),hint:'Područje pomicanja · prijeđi na povezani sadržaj.',one:true};
  if(i===213)return {nodes:elements(sel),hint:'Odgoda prikaza savjeta.'};
  if(i===178)return point(sel.replace(/:hover\b/g,''),'Prijeđi mišem preko kartice.');
  if(i===225||i===229)return point(sel,'Prijeđi mišem preko označenog elementa.');
  if(i===230)return point('[data-nav-source40],[data-dragging=true],[aria-grabbed=true],[draggable=true]','Povuci naslov retka.', '[data-nav-moving40],[data-dragging=true],[aria-grabbed=true],:active');
  if(i===231){
   const over=elements(sel),dest=elements('[data-nav-source40]:not([data-nav-moving40])');
   return {nodes:over.length?over:dest,hint:over.length?'Mjesto ispuštanja.':'Povuci naslov drugog retka ovamo.',one:!over.length};
  }
  return null;
 }
 // Clip to scroll containers too. A viewport-only rectangle can expose rows hidden
 // behind a sticky header or outside a nested panel, especially on narrow screens.
 function visibleArea(app,el,gesture=false){
  if(!el?.isConnected||el.checkVisibility?.({opacityProperty:true,visibilityProperty:true})===false)return null;
  const win=app.defaultView,r=el.getBoundingClientRect();
  let x=Math.max(0,r.left),y=Math.max(0,r.top);
  let right=Math.min(win.innerWidth,r.right),bottom=Math.min(win.innerHeight,gesture?r.top+Math.min(64,r.height):r.bottom);
  for(let parent=el.parentElement;parent&&parent!==app.body&&!el.matches(':modal,:popover-open');parent=parent.parentElement){
   if(right-x<1||bottom-y<1)return null;
   const style=win.getComputedStyle(parent);
   if(style.overflowX!=='visible'||style.overflowY!=='visible'){
    const b=parent.getBoundingClientRect();
    if(style.overflowX!=='visible'){x=Math.max(x,b.left);right=Math.min(right,b.right)}
    if(style.overflowY!=='visible'){y=Math.max(y,b.top);bottom=Math.min(bottom,b.bottom)}
   }
   if(parent.matches(':modal,:popover-open'))break;
  }
  if(right-x<1||bottom-y<1)return null;
  const hit=app.elementFromPoint((x+right)/2,(y+bottom)/2);
  // The midpoint of a two-column grid can fall in the gutter, over the header's backdrop.
  if(hit&&!el.contains(hit)&&el.matches('[data-view="Mreža"] ul:has(>li[data-kind])')){
   const tiles=[...el.children].filter(tile=>{
    const b=tile.getBoundingClientRect(),cx=b.x+b.width/2,cy=b.y+b.height/2;
    return cx>=x&&cx<right&&cy>=y&&cy<bottom&&tile.contains(app.elementFromPoint(cx,cy));
   });
   if(tiles.length>=2)return {r,x,y,right,bottom};
  }
  if(!hit||!(el.contains(hit)||hit.contains(el)&&el.closest('svg')&&hit.closest('svg')===el.closest('svg')))return null;
  return {r,x,y,right,bottom};
 }
 function measure48(app,i,proposal,selector,batch=false){
  const sheet=app.querySelector('style[data-trial-sheet]'),win=app.defaultView,root=app.documentElement;
  const prop=extra[i-23]?.[3]||'',accent=i===0||prop==='@hex';
  const modal=[...app.querySelectorAll(':modal')].at(-1);
  const scope=accent||i===1||i===3||i===4?'*':i===2?'svg,svg *':selector;
  const candidates=[...app.querySelectorAll(match(scope)+(prop==='@palette'?' :is([data-series],rect[data-stage],.recharts-bar rect,.recharts-line path)':''))].filter(el=>!modal||modal.contains(el));
  if(!sheet?.previewBase||prop==='@brightness')return [];
  if(i>=5&&i<=15||prop.startsWith('@')&&!accent&&!['@size','@touch','@bottom','@sticky','@palette','@anchor','@load'].includes(prop))return [];
  const text=el=>el.matches('input,textarea,select')||[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
  const nodes=candidates.filter(el=>el.getClientRects().length&&el.checkVisibility?.({opacityProperty:true,visibilityProperty:true})!==false&&(i!==1||text(el)));
  if(!nodes.length)return [];
  const base=sheet.previewBase[i];
  // When the draft matches the baseline, the first choice often has no paint (0, none).
  // Only probe alternatives in that case. An explicit no-op must stay a no-op.
  const values=proposal===base?[...new Set(defs[i][2].map(([v])=>v).filter(v=>v!==base&&v!==''))]:[proposal];
  const probes=proposal===base?[...new Set([values.at(-1),values[0],values[Math.floor(values.length/2)]])]:values;
  const saved=sheet.textContent,attr=keys[i],original=attr&&root.dataset[attr],style=root.getAttribute('style');
  const stop=batch?null:app.createElement('style');if(stop){stop.textContent='html *{transition:none!important}';app.head.append(stop)}
  function set(v){
   if(i<5){if(v==='0')delete root.dataset[attr];else root.dataset[attr]=v}
   else if(i<23){const [key,,unit]=panelFields[i-16];root.style.setProperty('--p23-'+key,v+unit)}
   else{const vals=sheet.previewValues.slice(23);vals[i-23]=v;sheet.textContent=renderRules(app,extra,vals,true).css}
  }
  // A computed declaration alone cannot tell whether a column moved, an icon was
  // painted, or an element received inherited text styling. Measure the used geometry.
  function specialPaint(el,c){
   const box=el.getBoundingClientRect();
   if(box.width<1||box.height<1||c.clipPath==='inset(50%)')return '';
   if(i===190)return [c.backgroundColor,c.borderColor,c.borderRadius,c.opacity,c.width,c.height].join('|');
   if(i===191)return [c.backgroundColor,c.borderColor,text(el)?c.color:''].join('|');
   if(i===192||i===204){
    const range=app.createRange();range.selectNodeContents(el);
    return [...range.getClientRects()].map(r=>[r.x-box.x,r.y-box.y]).join('|');
   }
   if(i===193||i===207||i===214||i===219||i===233)return [box.width,box.height].join('|');
   if(i===195||i===196){
    if(!el.innerText?.trim()&&!el.querySelector('[data-toast],.toast'))return '';
    if(i===195)return [box.x,box.y].join('|');
   }
   if(i===202){
    if(!el.closest('svg')||el.closest('defs,clipPath,mask'))return '';
    return [c.fill,c.stroke].join('|');
   }
   if(i===203)return c.stroke==='none'?'':c.strokeWidth;
   if(i===205)return el.closest('defs,clipPath,mask')||c.fill==='none'&&c.stroke==='none'?'':c.rx;
   if(i===196||i===220||i===221||i===222){
    if(i===222?!c.display.includes('flex'):i!==196&&!c.display.includes('grid'))return '';
    return [...el.children].filter(x=>x.getClientRects().length).map(x=>{
     const r=x.getBoundingClientRect();return [r.x-box.x,r.y-box.y,r.width,r.height];
    }).join('|');
   }
   if([175,189,194,199,208,227,237,238,244,245,246].includes(i)){
    const field=i===246?'color':i===189||i===199||i===238||i===244?'fontSize':'fontWeight';
    return [el,...el.querySelectorAll('*')].filter(x=>text(x)&&x.getClientRects().length&&x.checkVisibility?.({opacityProperty:true,visibilityProperty:true})!==false).map(x=>win.getComputedStyle(x)[field]).join('|');
   }
   if((i===232||i===247)&&c.appearance==='none')return '';
   if(i===211&&c.scrollbarWidth==='none')return '';
   if(i===206&&el.matches('img,video'))return c.borderRadius;
   if(i===248&&el.matches('progress')&&c.appearance!=='none')return '';
   if(i===235&&!el.textContent.trim())return '';
   return null;
  }
  function read(el){
   const c=win.getComputedStyle(el);
   if(i>=173&&i<250){const result=specialPaint(el,c);if(result!==null)return result}
   if(accent){
    const paint=[c.backgroundColor,c.backgroundImage,c.boxShadow];
    if(text(el))paint.push(c.color);
    if(el.closest('svg'))paint.push(c.fill,c.stroke);
    for(const edge of ['Top','Right','Bottom','Left'])if(parseFloat(c['border'+edge+'Width']))paint.push(c['border'+edge+'Color']);
    return paint.join('|');
   }
   if(i===53)return [el,...el.querySelectorAll('span')].filter(text).map(x=>win.getComputedStyle(x).fontWeight).join('|');
   if(i===1)return c.fontFamily;
   if(i===2)return [c.stroke,c.strokeWidth,c.strokeLinecap,c.strokeLinejoin,c.fill,c.filter,c.scale].join('|');
   if(i===3)return [c.marginTop,c.marginBottom,c.rowGap,c.columnGap].join('|');
   if(i===4)return [c.minHeight,c.paddingBlock].join('|');
   if(i===16||i===18){
    if(!el.matches(':modal'))return i===16?c.backdropFilter:'';
    const b=win.getComputedStyle(el,'::backdrop');return i===16?b.backdropFilter:b.backgroundColor;
   }
   if(i<23)return [c.backgroundColor,c.borderRadius,c.height,c.paddingInline].join('|');
   if(prop==='@palette')return [c.fill,c.stroke].join('|');
   if(prop==='accent-color'&&!el.matches('progress,input:is([type=checkbox],[type=radio],[type=range])'))return '';
   if(prop.startsWith('scrollbar-')&&!((/auto|scroll/.test(c.overflowY)&&el.scrollHeight>el.clientHeight)||(/auto|scroll/.test(c.overflowX)&&el.scrollWidth>el.clientWidth)))return '';
   if(prop==='text-decoration-thickness'&&c.textDecorationLine==='none')return '';
   if(/^border-(top|bottom|left|right)-color$/.test(prop)&&!parseFloat(c.getPropertyValue(prop.replace('color','width'))))return '';
   if(prop==='@bottom')return el.getBoundingClientRect().top;
   if(prop==='@touch')return [el.offsetWidth,el.offsetHeight].join('|');
   if(prop==='@size')return [c.width,c.height].join('|');
   if(prop.startsWith('@'))return [c.height,c.width,c.minHeight,c.minWidth,c.alignSelf,c.maxHeight,c.position,c.margin,c.inset].join('|');
   if(prop==='border-radius'&&c.backgroundColor==='rgba(0, 0, 0, 0)'&&!['Top','Right','Bottom','Left'].some(edge=>parseFloat(c['border'+edge+'Width']))&&c.boxShadow==='none'&&c.backgroundImage==='none')return '';
   if(prop==='justify-self')return el.getBoundingClientRect().left;
   if(prop==='stroke-width'&&(c.stroke==='none'||!parseFloat(c.strokeOpacity))&&!el.querySelector('path[stroke]:not([stroke=none])'))return '';
   if(prop==='font-weight'&&i<148){
    const labels=[el,...el.querySelectorAll('*')].filter(n=>text(n)&&n.getClientRects().length&&n.checkVisibility?.({opacityProperty:true,visibilityProperty:true})!==false);
    return labels.map(n=>win.getComputedStyle(n).fontWeight).join('|');
   }
   if(prop==='min-height'||prop==='min-width')return [el.offsetWidth,el.offsetHeight].join('|');
   if(prop==='gap'&&(!/flex|grid/.test(c.display)||[...el.children].filter(x=>x.getClientRects().length).length<2))return '';
   if(prop==='border-width'&&c.borderStyle==='none')return '';
   if(prop==='transition-duration')return '';
   return c.getPropertyValue(prop);
  }
  try{
   if(!batch||sheet.previewValues[i]!==base)set(base);const a=nodes.map(read);
   for(const value of probes){
    if(value===undefined)continue;
    set(value);
    const changed=nodes.filter((el,k)=>read(el)!==a[k]);
    if(changed.length)return [...new Set(changed.map(el=>i===202||i===203||i===205?el:el.closest('svg')||el))];
   }
   return [];
  }finally{
   if(i<5){if(original===undefined)delete root.dataset[attr];else root.dataset[attr]=original}
   else if(i<23){if(style==null)root.removeAttribute('style');else root.setAttribute('style',style)}
   else sheet.textContent=saved;
   if(stop){void root.offsetWidth;stop.remove();focusObserver48?.takeRecords()}
  }
 }
 let focusObserver48;
 // Focus stays outside the app so modal top layers and fixed elements remain interactive.
 const focusButton=q('.focus46'),veil=document.createElement('div');
 veil.setAttribute('aria-hidden','true');
 veil.style.cssText='position:absolute;pointer-events:none;z-index:1;transform-origin:top left;backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);background:#10162233';
 veil.hidden=true;canvas.append(veil);
 const mask=document.createElement('canvas');
 let focused=true,focusFrame=0,lastMask='',attempted=-1,watchFocus=()=>{};
 const hint=q('.hint47'),back47=q('.back47'),more47=q('.more47');
 let home47=null,probe=null,delay47,expiry47,read47,seen47=false,moved47=false,paused47=false,cache47=new Map(),tried47=new Set(),limit47=3;
 const say=t=>{if(hint.textContent!==t)hint.textContent=t};
 function cancelProbe(){
  clearTimeout(delay47);delay47=null;clearTimeout(expiry47);clearTimeout(read47);
  probe?.remove();probe=null;more47.hidden=true;
 }
 let localPanel=null;
 function closeLocal(){
  if(!localPanel)return;
  const {app,action,timer}=localPanel;clearTimeout(timer);
  localPanel=null;
  const close=action==='Filtri'?'[popover][aria-label="Postavke popisa"] header button[aria-label^="Zatvori"]':'dialog[open] button[aria-label="Zatvori pretragu"]';
  app.querySelector(close)?.click();
  back47.hidden=true;route.hidden=false;q('.inspect39').hidden=false;
 }
 function resetSearch(restore=true){
  live?.contentDocument?.querySelector('main>iframe')?.contentDocument?.dispatchEvent(new CustomEvent('design-help-preview',{detail:false}));
  closeLocal();
  cancelProbe();seen47=moved47=paused47=false;tried47.clear();limit47=3;attempted=-1;
  if(home47){
   detach();clearDetail();live.remove();live=home47;home47=null;
   live.style.visibility='';live.inert=false;back47.hidden=true;route.hidden=false;
   q('.inspect39').hidden=false;veil.hidden=true;
   if(restore){bindInspector(live.contentDocument.querySelector('main>iframe')?.contentDocument);fitScreen();applyTrial()}
  }
 }
 back47.onclick=()=>{resetSearch();paused47=true;attempted=index;scheduleFocus()};
 more47.onclick=()=>{paused47=seen47=moved47=false;limit47+=4;more47.hidden=true;scheduleFocus()};
 // Measured ready-state routes. A suggestion must still pass the live measurement and role check.
 const hints56={"student":[["/student/zadatak/[id]/recenzija-radova/rad/[taskId]","0,1,2,3,23.3,24,38,39,40,42,43,44,45,46,47,48,68,70,71,72,100,101,102,108,109,110,117,118,119,120,121,122,123,124,125,126,127,132,133,134,135,140,141,142,143,164,165,166,167,169,187,219.4,226,227,228,247,248,249,251"],["/student/radni-prostor/[assignmentId]","23.4,34.4,35,41,63,65,66,67,104,105,106,107,176,177,210,211,223,224"],["/student/moji-radovi","4,28,49,51,52,79,80,81,114,115,128,129,130,131,179,217.4"],["/student/zahtjev-za-mentorstvo","25.1,33,86,136,137,138,139,180"],["/student/izvoz-kodiranja","25.6,97,98,99,181"],["/student/moj-tjedan","26,192.3,193.1,194.1,199"],["/student/radni-prostor/[assignmentId]/podrijetlo-teksta","82,83,84"],["/student/lektini-alati","34.3"],["/student/statisticka-analiza","37.3"],["/student/zadatak/[id]","186.1"],["/student/radni-prostor/[assignmentId]/predaja/pregled","201.1"],["/student/moji-zadaci","27"]],"nastavnik":[["/nastavnik/moji-kolegiji/[courseId]/popis-studenata","0,1,3,23.5,24.5,25.5,26,28,33,38,40,41.5,42,43,44,45.5,46.5,47.5,48.5,49,51,52,68,70,71,72,100,101,108,109,110,117,118,119,120,121,122,123,124,125,126,127,128.2,129.2,130.2,131.2,140,141,142,143,164,165,166,167,169,176.2,177.2,219.4,226,227,251"],["/nastavnik/brz-put","24.2,25.2,34.3,35.3,45.2,46.2,47.2,48.2,63.3,65.3,66.3,67.3,104,105,128.1,129.1,130.1,131.1,176.5,177.5,223,224,228.3"],["/nastavnik/kalendar","128.4,129.4,130.4,131.4,132,133,134,135,136,137,138,139"],["/nastavnik/moji-kolegiji/[courseId]/izvoz-ocjena-u-isvu","23.2,37,41.2,69,97.1,98.5,99.1,179,180,181"],["/nastavnik/zadatak/[assignmentId]/predaje","195,196,241.3,243.3"],["/nastavnik/moji-kolegiji","82,83,84"],["/nastavnik/zadatak/[assignmentId]/uredi","186,187"],["/nastavnik/statisticka-analiza","248,249"],["/nastavnik/moji-kolegiji/[courseId]/radne-ocjene","27,50"],["/nastavnik/rad/[id]/reprodukcija","106.5,107.5,228.4"],["/nastavnik/radovi-uz-mentora","63.4,65.4,66.4,67.4"],["/nastavnik/rad/[id]/sazetak","35.4,86"],["/nastavnik/moji-kolegiji/[courseId]/zbirni-pregled","205"],["/nastavnik/rad/[id]/priprema-razgovora","97.6,98.2"],["/nastavnik/zadatak/[assignmentId]/produljenje","174.2"]],"ustanova":[["/ustanova/pokrivenost-profila","1,3,24,25,34,35,38,40.3,42.3,43.3,44.3,45,46,47,48,63,64,65,66,67,68,70,71,72,98,100,101,108,109,110,117,118,119,120,121,122,123,124,125,126,127,140,141,142,143,164,165,166,176,177,179,180.3,181.3,219.4,223,224"],["/ustanova/trag-pristupa","0,23,40.4,41,42.4,43.4,44.4,97.3,99.3,136,137,138,139,181.4,251"],["/ustanova/opterecenje-mentora","27,28,49,50,51,52,167.6,180.4"],["/ustanova/upute","33,128,129,130,131,167.1,169"],["/ustanova/izvoz-podataka","26,186,187"],["/ustanova/korisnici","226,227"],["/ustanova/kolegiji","195,196"],["/ustanova/isvu","37,69"]],"operater":[["/operater/dnevnik-operatera","0,1,3,23,24,25,38.2,40,41,42,43,44,45,46,47,48,68.2,70.2,71.2,72.2,98.2,100,101,108,109,110,117,118,119.3,120,121,122,123,124,125,126,127,136.2,137.2,138.2,139.2,140,141,142,143,164,165,166,176,177,179.2,180.2,181.2,219.4,251"],["/operater/infrastruktura","98.5,119.4,136.5,137.5,138.5,139.5,167,169,179.5,180.1,181.5,226,227"],["/operater/stanje-sustava","4,33,38.5,68.5,70.5,71.5,72.5,173.3,174"],["/operater/izlazak-ustanove","28,49,51,52,27"],["/operater/ustanove","128,129,130,131"],["/operater/postavke","82,83,84"],["/operater/lektin-popravak","97.3,99.3,180.4"],["/operater/potrosnja","187"]]};
 for(const rows of Object.values(hints56))for(const item of rows){
  const mask=new Uint8Array(defs.length);
  for(const entry of item[1].split(',')){
   const [key,bits]=entry.split('.');
   mask[+key]=bits?+bits:7;
  }
  item[1]=mask;
 }
 function candidates(sel){
  const key=device+'|'+document.getElementById('role').value+'|'+index+'|'+sel;
  const role=({student:'student',teacher:'nastavnik',admin:'ustanova',operator:'operater'})[document.getElementById('role').value]||route.value.split('/')[1];
  const hints=Object.hasOwn(hints56,role)?hints56[role]:[];
  // These controls need a specific view. They are hints only, never evidence of a match.
  const preferredPath=({
   student:[['/student/moji-zadaci',[7,29,31,32,58,59,60,61,62,85,87,148,149,190,191,192,194,220,221]]],
   nastavnik:[
    ['/nastavnik/moji-kolegiji/[courseId]/zbirni-pregled',[202,203,204,205]],
    ['/nastavnik/rad/[id]/pregled',[13,36,162,163,225]],
    ['/nastavnik/zadatak/[assignmentId]/predaje',[11,12,160,161,195,241,242,243]]
   ]
  })[role]?.find(([,indices])=>indices.includes(index))?.[0];
  const verified=path=>path===preferredPath||hints.some(([screen,codes])=>screen===path&&(codes[index]&(1<<(device-1))));
  const pattern=/table|row|column|grid|thead|tbody/.test(sel)?/rezultat|evidenc|ocjene|student|korisni|izvje/:
   /progress|step|task|kind|badge/.test(sel)?/zadac|zadat|radovi|predaj/:
   /search|filter|listbox|menu/.test(sel)?/pretra|zadac|kolegij|korisni/:
   /day|date|calendar/.test(sel)?/kalendar|raspored/:
   /input|textarea|form|label|switch/.test(sel)?/profil|postav|uredi|novi|zadac/:/zadac|kolegij|naslovnica/;
  const rank=o=>o.value===cache47.get(key)?4:verified(o.value)?3:pattern.test(norm(o.text))?2:1;
  return [...outerRoute.options].filter(o=>o.value&&o.value!==route.value&&!o.hidden&&!o.disabled&&!tried47.has(o.value))
   .sort((a,b)=>rank(b)-rank(a));
 }
 // Use the already mounted trial first, avoiding another WEB load and its timeout.
 function openLocal(app){
  const action=subview();
  if(!action||localPanel||home47||paused47||seen47||attempted===index||app.querySelector(':modal,[popover]:popover-open'))return false;
  const trigger=[...app.querySelectorAll('#root button:not(:disabled)')].find(b=>
   b.type!=='submit'&&b.getAttribute('aria-label')===action&&b.getClientRects().length&&b.getAttribute('aria-expanded')!=='true');
  if(!trigger)return false;
  attempted=index;cancelProbe();trigger.click();
  const pending=localPanel={app,action};
  pending.timer=setTimeout(()=>{
   if(localPanel!==pending||seen47||!focused||!loaded)return;
   // Do not wait forever for a panel or control that this route cannot render.
   if(!app.querySelector(':modal,[popover]:popover-open')){
    closeLocal();tried47.add('panel:'+route.value+':'+action);scheduleFocus();
   }else say('Ova vrijednost nema vidljiv učinak na otvorenom panelu.');
  },2100);
  back47.textContent='← Natrag · '+action;back47.title=action==='Filtri'?'Zatvori filtre':'Zatvori pretragu';
  back47.hidden=false;route.hidden=true;q('.inspect39').hidden=true;
  say('Otvaram · '+action);scheduleFocus();return true;
 }
 function prepareSearch40(app,owned){
  if(!app)return;
  if(index>=144&&index<=147||index>=213&&index<=216)app.dispatchEvent(new CustomEvent('design-help-preview',{detail:true}));
  if(owned&&index>=235&&index<=237)app.dispatchEvent(new CustomEvent('design-search-preview'));
 }
 function subview(){
  if([102,103,116,144,145,146,147,213,214,215,216,235,236,237,238,239,240].includes(index))return 'Pretraga';
  if([12,19,20,22,29,88,89,90].includes(index))return 'Filtri';
  if([5,6,14,16,17,18,21,30,53,54,55,56,57,73,74,75,76,77,78,91,92,93,94,95,96,111,112,113,170,171,172,182,183,184,217,218].includes(index))return 'Pretraga';
  return '';
 }
function prepareSpecial40(app,i){
 if(i===188||i===189){
  const field=app.querySelector('main form input[name=kod][maxlength]');
  if(!field||field.value)return false;
  if(!field.hasAttribute('aria-invalid'))field.dispatchEvent(new app.defaultView.FocusEvent('blur'));
  return field.hasAttribute('data-live-invalid');
 }
 if(i===200){
  if(app.querySelector('button[aria-controls="month-agenda"][aria-pressed=true]'))return true;
  const month=[...app.querySelectorAll('main [role=group] button[type=button][aria-pressed]')].find(x=>/^(Kalendar|Mjesec)$/.test(x.textContent.trim()));
  if(month?.getAttribute('aria-pressed')==='false')month.click();
  return false;
 }
 return true;
}

 // Open only known non-mutating views in a disposable WEB preview, under the selected role.
 function scenario40(i){
  const role=document.getElementById('role').value;
  const home='/student/moji-zadaci';
  if(role==='student'){
   if([150,151,154,155,158,159,229,230,231,232,233,234].includes(i))
    return {value:home,state:'ready',text:i===150||i===151?'Dijeljenje izgleda':i>=232?'Izgled':'Uredi navigaciju',actions:true};
   if([188,189,193,244,245,246].includes(i))return {value:home,state:'empty',text:'Upis kolegija'};
   if(i===200||i===209)return {value:'/student/moj-tjedan',state:'full',text:'Moj tjedan'};
   if(i===175)return {value:home,state:'ready',text:'Moji zadaci'};
  }
  if(role==='teacher'){
   if(i===203||i===204)return {value:'/nastavnik/moji-kolegiji/[courseId]/zbirni-pregled',state:'full',text:'Zbirni pregled'};
   if(i===242)return {value:'/nastavnik/zadatak/[assignmentId]/predaje',state:'full',text:'Predaje'};
  }
 }
 function locate(sel){
  if(home47||paused47||seen47){
   say('Element nije vidljiv. '+(home47?'Vrati se na početni ekran.':'Pogledaj primjer ispod.'));
   more47.hidden=!!home47;return;
  }
  if(probe||delay47)return;
  const scenario=scenario40(index);
  if(scenario&&tried47.has('scenario')){
   say('Ova vrijednost nema vidljiv učinak · '+scenario.text);return;
  }
  const action=subview(),key='panel:'+route.value+':'+action;
  const grid=[31,220,221].includes(index)&&document.getElementById('role').value==='student';
  const pin=[148,149].includes(index)&&document.getElementById('role').value==='student'&&!tried47.has('pin');
  const gridPath='/student/moji-zadaci';
  const phase=index===190||index===191?'loading':index>=192&&index<=194?'empty':'';
  if(grid&&tried47.has('grid')){say('Mreža nema vidljivu promjenu pri ovoj širini.');return}
  const local=(scenario||action||phase||grid||pin)&&!tried47.has(key);
  const next=scenario|| (pin?{value:gridPath,text:'Moji zadaci · detalj zadatka'}:grid?{value:gridPath,text:'Moji zadaci · Mreža'}:local?{value:route.value,text:action||(phase==='loading'?'Učitavanje':'Prazno stanje')}:candidates(sel)[0]);
  if(!next||tried47.size>=limit47){
   say(next?'Nema rezultata na '+tried47.size+' ekrana.':'Nema rezultata · pogledaj primjer ispod.');
   more47.hidden=!next;return;
  }
  say('Tražim · '+names[index]);
  delay47=setTimeout(()=>{
   delay47=null;
   if(!focused||!loaded||detail||inspecting||!dialog.open||q('.work').hidden)return;
   tried47.add(scenario?'scenario':pin?'pin':grid?'grid':local?key:next.value);
   const preview=probe=document.createElement('iframe'),url=new URL(live.src);
   if(phase||grid||pin||scenario)url.searchParams.set('state',scenario?.state||phase||'ready');
   url.searchParams.set('screen',next.value);url.searchParams.set('trial','1');url.searchParams.set('previewOnly','1');
   url.searchParams.delete('choose');url.searchParams.set('theme',tones[display]);
   url.searchParams.set('role',document.getElementById('role').value);
   preview.style.cssText=live.style.cssText;preview.style.opacity='0';preview.style.pointerEvents='none';
   preview.title='Traženje elementa';say('Tražim · '+next.text);
   const skip=()=>{if(probe!==preview)return;cancelProbe();scheduleFocus()};
   expiry47=setTimeout(skip,scenario?50000:local?20000:10500);
   preview.addEventListener('trial-ready',()=>{
    if(probe!==preview)return;
    const host=preview.contentDocument;
    if(host.getElementById('route')?.value!==next.value||host.getElementById('role')?.value!==document.getElementById('role').value)return skip();
    let tries=0,opened=false,step=0;
    function read(){
     if(probe!==preview)return;
     const app=host.querySelector('main>iframe')?.contentDocument;
     if(scenario&&!opened){
      if(app?.getElementById('design-next')?.sheet&&app.querySelector('#root main')){
       if(scenario.actions){
        prepareActions40(app,index).then(ready=>{
         if(probe!==preview)return;
         if(!ready){
          // The appearance launcher may be replaced during initial rendering.
          // Reacquire it in the same disposable preview, never click Copy itself.
          if((index===150||index===151)&&step++<2){read47=setTimeout(read,350);return}
          return skip();
         }
         opened=true;tries=0;read47=setTimeout(read,180);
        }).catch(skip);
        return;
       }
       if(prepareSpecial40(app,index)){
        opened=true;tries=0;read47=setTimeout(read,250);return;
       }
      }
      if(++tries<75)read47=setTimeout(read,160);else skip();return;
     }
     if(pin&&app?.getElementById('design-next')?.sheet&&!opened){
      // On narrow layouts the pin action belongs to the task detail, not the "Prikvačeni" filter.
      if(interactionTargets(app,index,sel).nodes.some(el=>visibleArea(app,el)))opened=true;
      else{
       const row=app.querySelector('[data-task-desk] li[data-kind]>button[type=button][id^="mz-"][aria-expanded=false]');
       if(!step&&row?.getClientRects().length){step++;row.click()}
       if(++tries<26)read47=setTimeout(read,160);else skip();return;
      }
     }
     if(grid&&app?.getElementById('design-next')?.sheet&&!opened){
      // Change the layout only inside the disposable preview. Never save a default.
      const desk=app.querySelector('[data-task-layout][data-view]');
      const panel=app.querySelector('[popover][aria-label="Postavke popisa"]:popover-open');
      if(desk?.getAttribute('data-view')==='Mreža'){
       if(panel)panel.querySelector('header button[aria-label^="Zatvori"]')?.click();
       opened=true;tries=0;read47=setTimeout(read,350);return;
      }
      if(step===0&&desk){
       const trigger=app.querySelector('button[type=button][aria-label="Prikaz"][aria-expanded=false]');
       if(trigger){step++;trigger.click()}
      }else if(step===1&&panel){
       const tile=[...panel.querySelectorAll('button[type=button][aria-pressed=false]')].find(x=>x.textContent.trim()==='Mreža');
       if(tile){step++;tile.click()}
      }
      if(++tries<30)read47=setTimeout(read,160);else skip();return;
     }
     if(action&&!opened&&app?.getElementById('design-next')?.sheet){
      const trigger=[...app.querySelectorAll('#root button[type=button]:not(:disabled)')].find(b=>
       b.getAttribute('aria-label')===action&&b.getClientRects().length&&
       (action==='Pretraga'?b.getAttribute('aria-haspopup')==='dialog':b.getAttribute('aria-expanded')==='false'));
      if(trigger){opened=true;trigger.click();read47=setTimeout(read,320);return}
      if(local){if(++tries<14)read47=setTimeout(read,120);else skip();return}
     }
     // WEB selects its initial task asynchronously. Only in this disposable
     // preview, select a neighbouring task if that selection hid the overdue label.
     if(scenario&&index===175&&!step&&app){
      const due=app.querySelector('li[data-kind]>button[id^="mz-"][aria-expanded=true] [data-task-status][data-late=true]');
      if(due&&!due.getClientRects().length){
       const other=[...app.querySelectorAll('li[data-kind]>button[type=button][id^="mz-"][aria-expanded=false]:not(:disabled)')].find(b=>b.offsetWidth);
       if(other){step++;other.click();read47=setTimeout(read,350);return}
      }
     }
     prepareSearch40(app,opened);
     const candidates=app?.getElementById('design-next')?.sheet&&(interactionTargets(app,index,sel)?.nodes??measure48(app,index,trial,sel)).filter(el=>el.getClientRects().length&&el.checkVisibility?.({visibilityProperty:true})!==false);
     const node=candidates&&(candidates.find(el=>visibleArea(app,el,index===218))||candidates[0]);
     // WEB can mount the shell before its lazy controls and styles are ready.
     if(!node){if(++tries<(scenario?75:opened?7:25))read47=setTimeout(read,150);else skip();return}
     node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
     if(!visibleArea(app,node,index===218)){if(++tries<(scenario?75:9))read47=setTimeout(read,150);else skip();return}
     if(!local)cache47.set(device+'|'+document.getElementById('role').value+'|'+index+'|'+sel,next.value);
     probe=null;cancelProbe();detach();clearDetail();preferred=null;identity=null;
     home47=live;home47.style.visibility='hidden';home47.inert=true;
     live=preview;live.inert=false;live.style.pointerEvents='';live.style.opacity='';live.title='Primjer · '+next.text;
     back47.textContent='← Natrag · '+next.text;back47.title='Vrati se na '+route.selectedOptions[0].text;
     back47.hidden=false;route.hidden=true;q('.inspect39').hidden=true;
     bindInspector(app);fitScreen();applyTrial();
    }
    read();
   },{once:true});
   preview.src=url.href;canvas.append(preview);
  },tried47.size?150:750);
 }
 focusButton.onclick=()=>{
  focused=!focused;focusButton.setAttribute('aria-pressed',String(focused));
  focusButton.textContent=focused?"✓ Fokus":"Fokus";resetSearch();scheduleFocus();
 };
 function scheduleFocus(){
  if(!focused||inspecting||!loaded||!device||detail||!dialog.open){
   cancelProbe();veil.hidden=true;
   say(inspecting?'Klikni element koji želiš urediti.':!focused?'Cijeli ekran · uključi Fokus za izdvajanje.':'Pripremam pregled…');return;
  }
  if(!focusFrame)focusFrame=requestAnimationFrame(()=>{focusFrame=0;updateFocus()});
 }
 function updateFocus(){
  veil.hidden=true;
  if(!focused||inspecting||!loaded||!device||detail||!dialog.open||!live||q(".work").hidden)return;
  const host=live.contentDocument,frame=host?.querySelector('main>iframe'),app=frame?.contentDocument;
  if(!app?.querySelector('#root')||!app.getElementById('design-next')?.sheet){say('Učitavam stilove…');return}
  const rule=extra[index-23],prop=rule?.[3]||'',sel=rule?.[2]||targets[index];
  if(localPanel&&localPanel.app===app){
   const open=app.querySelector(':modal,[popover]:popover-open');
   if(open)localPanel.wasOpen=true;
   else if(localPanel.wasOpen){clearTimeout(localPanel.timer);localPanel=null;back47.hidden=true;route.hidden=false;q('.inspect39').hidden=false;paused47=true;cancelProbe()}
  }
  prepareSearch40(app,localPanel?.app===app);
  const interaction=interactionTargets(app,index,sel);
  if(!interaction&&transient54(sel)&&!app.querySelector(match(sel))){
   say(sel.includes(':focus-visible')?'Pritisni Tab u pregledu za prikaz fokusa.':sel.includes(':hover')?'Prijeđi mišem preko kartice u pregledu.':'Drži pritisnutu kontrolu u pregledu · '+names[index]);return;
  }
  if(!interaction&&prop.startsWith('@')&&!['@size','@touch','@bottom','@sticky','@palette','@anchor','@load','@hex','@brightness'].includes(prop)){say('Interakcija · pogledaj primjer ispod.');return}
  if(!interaction&&['transition-duration','cursor','scroll-behavior'].includes(prop)){say('Promjena je vidljiva tijekom interakcije.');return}
  if(!sel||prop==='@brightness'){say('Ova promjena vrijedi za cijeli ekran.');return}
  const modal=[...app.querySelectorAll(':modal')].at(-1);
  const selector=sel.replace(/:(hover|active|focus-visible)\b/g,'')||'button,input,a,textarea,select';
  const box=frame.getBoundingClientRect(),win=app.defaultView;
  if(!box.width||!box.height||!win.innerWidth||!win.innerHeight)return;
  const sx=box.width/win.innerWidth,sy=box.height/win.innerHeight;
  const holes=[],pad=prop==='box-shadow'?18:3;
  let first47;
  for(const el of interaction?.nodes??measure48(app,index,trial,sel)){
   if(modal&&!modal.contains(el))continue;
   if(interaction?.one&&holes.length)break;
   if(!first47&&el.getClientRects().length&&el.checkVisibility?.({opacityProperty:true,visibilityProperty:true})!==false)first47=el;
   const area=visibleArea(app,el,index===218);
   if(!area)continue;
   const {r,x,y,right,bottom}=area;
   if(prop.startsWith('scrollbar-')){
    const c=win.getComputedStyle(el);
    if(el.scrollHeight>el.clientHeight&&/auto|scroll/.test(c.overflowY))holes.push([box.left+(c.direction==='rtl'?x:Math.max(x,right-20))*sx-pad,box.top+y*sy-pad,20*sx+2*pad,(bottom-y)*sy+2*pad]);
    if(el.scrollWidth>el.clientWidth&&/auto|scroll/.test(c.overflowX))holes.push([box.left+x*sx-pad,box.top+Math.max(y,bottom-20)*sy-pad,(right-x)*sx+2*pad,20*sy+2*pad]);
    continue;
   }
   let top=y;
   if(index===3||prop==='margin-top'){
    const prev=el.previousElementSibling?.getBoundingClientRect();
    if(prev&&prev.width&&prev.bottom<=y&&prev.right>x&&prev.left<right&&y-prev.bottom<80)top=Math.max(0,prev.bottom-8);
   }
   holes.push([box.left+x*sx-pad,box.top+top*sy-pad,(right-x)*sx+2*pad,(bottom-top)*sy+2*pad]);
  }
  if(!holes.length){
   if(index>=235&&index<=237&&!localPanel&&app.querySelector('dialog[open] input[type=search]')){say('Upiši dio naziva za isticanje pronađenog teksta.');return}
   if(index===219&&!win.matchMedia('(max-width:700px),(pointer:coarse)').matches){say('Ova postavka vrijedi na mobitelu ili dodirnom uređaju.');return}
   if(interaction&&seen47){say(interaction.hint);return}
   if(!seen47&&!paused47&&!moved47&&first47){
    moved47=true;first47.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    say('Prikazujem element…');scheduleFocus();return;
   }
   if(seen47||paused47){locate(selector);return}
   // On smaller layouts the main action is inside the task detail.
   if(attempted!==index&&!modal&&sel.includes('_btn_')&&host.getElementById('route')?.value==='/student/moji-zadaci'){
    const task=[...app.querySelectorAll('button[type=button][id^="mz-"][aria-expanded=false]')].find(el=>el.querySelector('[data-card-detail]')&&el.getClientRects().length);
    if(task){attempted=index;cancelProbe();task.click();scheduleFocus();return}
   }
   if([31,220,221].includes(index)&&app.querySelector('[data-view="Mreža"] ul:has(>li[data-kind])')){
    say('Odabrana vrijednost ne mijenja raspored pri ovoj širini.');return;
   }
   if(scenario40(index)){locate(selector);return}
   if(subview()){
    if(index===217&&!win.matchMedia('(max-width:700px),(pointer:coarse)').matches){say('Donji panel vrijedi na mobitelu ili dodirnom uređaju.');return}
    if(openLocal(app))return;
    if(localPanel){
     say('Cilj još nije vidljiv · '+localPanel.action);return;
    }
    locate(selector);return;
   }
   // Only open known read-only UI in the isolated preview, never arbitrary application actions.
   if(attempted!==index&&!modal&&!app.querySelector('dialog[open],[role=dialog],.appearancePanel')&&
      /search|listbox|role=menu|role=switch|checkbox/.test(sel)){
    const filters=[...app.querySelectorAll('#root button:not(:disabled)')].find(b=>
     /^(Filtri|Filteri|Otvori filtre)$/i.test((b.getAttribute('aria-label')||b.textContent).trim())&&
     b.type!=='submit'&&b.getClientRects().length&&b.getAttribute('aria-expanded')!=='true');
    if(filters){attempted=index;filters.click();scheduleFocus();return}
   }
   if(attempted!==index&&!modal&&!app.querySelector('dialog[open],[role=dialog],.appearancePanel')&&
      (index===3||index===14||index>=16&&index<=22||/dialog/.test(sel)&&!sel.includes('main'))&&
      app.querySelector('#root button,#root main')){
    const open=host.getElementById('settings');
    if(open&&!open.disabled){attempted=index;open.click();scheduleFocus();return}
   }
   locate(selector);return;
  }
  if(index===16||index===18){if(!seen47)queueDetail(120);cancelProbe();seen47=true;say('Promjena je vidljiva iza otvorenog prozora.');return}
  if(!seen47)queueDetail(120);
  seen47=true;cancelProbe();
  say((home47||localPanel?'Privremeni pregled · ':'')+(trial===app.querySelector('style[data-trial-sheet]')?.previewBase?.[index]?'Primjer · ': '')+(holes.length===1?'Izdvojen je 1 element':'Izdvojeno · '+holes.length)+' · '+names[index]);
  if(interaction)say((home47||localPanel?'Privremeni pregled · ':'')+interaction.hint);
  const [w,h]=sizes[device],key=JSON.stringify([w,h,holes]);
  if(key!==lastMask){
   mask.width=w;mask.height=h;
   const ctx=mask.getContext('2d');ctx.fillRect(0,0,w,h);
   ctx.globalCompositeOperation='destination-out';
   for(const [x,y,width,height] of holes){
    ctx.beginPath();ctx.roundRect(x,y,width,height,Math.min(7,pad+2));ctx.fill();
   }
   veil.style.maskImage='url('+mask.toDataURL()+')';lastMask=key;
  }
  const bounds=live.getBoundingClientRect();
  Object.assign(veil.style,{width:bounds.width+'px',height:bounds.height+'px',left:live.style.left,top:live.style.top,maskSize:'100% 100%',maskRepeat:'no-repeat',backdropFilter:'blur(4px)'});
  veil.hidden=false;
 }
 function observeFocus(app){
  attempted=-1;
  const ready48=()=>{scheduleFocus();queueDetail(120)};
  const css48=app.getElementById('design-next');css48?.addEventListener('load',ready48);
  const mo=focusObserver48=new MutationObserver(records=>{scheduleFocus();if(records.some(r=>r.type==='childList'&&r.target.closest?.('#root')))queueDetail(200)});
  mo.observe(app.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','open','hidden','aria-expanded','data-theme','data-dragging','data-drag-over','data-nav-moving40','data-nav-over40','data-nav-source40','aria-grabbed','aria-disabled','aria-selected']});
  const ro=new ResizeObserver(scheduleFocus);ro.observe(app.documentElement);
  const events=['scroll','toggle','transitionend','animationend','input','resize'];
  for(const name of events)app.defaultView.addEventListener(name,scheduleFocus,true);
  const interaction=e=>{
   if(e.type==='design-motion-preview'&&e.detail?.node?.ownerDocument===app)motionTarget.set(app,e.detail);
   if(index>=5&&index<=15||index>=148&&index<=163||[168,178,225,229,230,231].includes(index)||transient54(extra[index-23]?.[2]||''))scheduleFocus();
  };
  const inputs=['design-motion-preview','dragstart','dragenter','dragleave','drop','dragend','pointerover','pointerout','pointerdown','pointerup','pointercancel','focusin','focusout','keydown'];
  for(const name of inputs)app.addEventListener(name,interaction,true);
  watchFocus=()=>{for(const name of inputs)app.removeEventListener(name,interaction,true);css48?.removeEventListener('load',ready48);mo.disconnect();ro.disconnect();for(const name of events)app.defaultView?.removeEventListener(name,scheduleFocus,true)};
  scheduleFocus();
 }
 function fitScreen(){
  scheduleFocus();
  if(!live||!device||!canvas.clientWidth||!canvas.clientHeight)return;
  const [w,h]=sizes[device],scale=zoomed?1:Math.min(1,canvas.clientWidth/w,canvas.clientHeight/h);
  Object.assign(live.style,{width:w+'px',height:h+'px',transform:'scale('+scale+')',
   left:Math.max(0,(canvas.clientWidth-w*scale)/2)+'px',top:Math.max(0,(canvas.clientHeight-h*scale)/2)+'px'});
  q('.controls38 small').textContent=canvas.clientWidth<365?'':w+' × '+h;
  q('.zoom38').textContent=zoomed?'Prilagodi':'100 %';
  canvas.style.overflow=zoomed?'auto':'hidden';
  if(!zoomed)canvas.scrollTo(0,0);
 }
 function inspect(on){
  inspecting=on;scheduleFocus();
  q('.inspect39').setAttribute('aria-pressed',String(on));
  q('.inspect39').textContent=on?'Odustani':'Klikni i uredi';
  live?.contentDocument?.querySelector('main>iframe')?.contentDocument?.body?.classList.toggle('picking30',on);
 }
 q('.inspect39').onclick=()=>inspect(!inspecting);
 function clearFilter(){filtered=null;q('.clear39').hidden=true}
 q('.clear39').onclick=()=>{clearFilter();search.value='';group.value='all';show(index)};
 function bindInspector(app){
  detach();inspect(false);
  if(!app)return;
  observeFocus(app);
  const cancel=e=>{if(inspecting&&e.key==='Escape'){e.preventDefault();e.stopPropagation();inspect(false)}};
  const pick=e=>{
   if(!inspecting)return;
   e.preventDefault();e.stopImmediatePropagation();inspect(false);
   const target=e.target;
   preferred=target;identity=null;
   filtered=new Set();
   defs.forEach((_,i)=>{
    const selector=extra[i-23]?.[2]||targets[i];
    if(!selector)return;
    const clean=selector.replace(/:(hover|active|focus-visible)\b/g,'')||'button,input,a,textarea,select';
    if(target.closest(match(clean)))filtered.add(i);
   });
   if(!filtered.size)filtered=new Set([0,1,2,3,4]);
   search.value='';group.value='all';enlarge(false);
   const el=target.closest('button,a,input,h1,h2,[role=tab]')||target;
   const name=(el.getAttribute('aria-label')||el.textContent||el.localName).trim().slice(0,30);
   q('.clear39').hidden=false;q('.clear39').textContent=name+' · '+filtered.size+' postavki  ×';
   show(filtered.has(23)?23:filtered.values().next().value);
  };
  app.addEventListener('click',pick,true);app.addEventListener('keydown',cancel,true);
  const changed=()=>{activePair=null;offset44=0;queueDetail(180)};
  app.addEventListener('click',changed);
  app.addEventListener('scroll',changed,true);
  app.addEventListener('toggle',changed,true);
  detach=()=>{watchFocus();app.removeEventListener('click',changed);app.removeEventListener('scroll',changed,true);app.removeEventListener('toggle',changed,true);app.removeEventListener('click',pick,true);app.removeEventListener('keydown',cancel,true)};
 }
 const observer38=new ResizeObserver(fitScreen);observer38.observe(canvas);
 function stopScreen(){
  resetSearch(false);
  veil.hidden=true;clearDetail();preferred=null;detach();inspect(false);live?.remove();live=null;loadedDevice=0;loaded=false;zoomed=false;before=false;
  enlarge(false);dialog.classList.remove('device38');
 }
 function applyTrial(){
  if(!loaded||!live||!device)return;
  const doc=live.contentDocument;
  const values=personal
   ? Object.fromEntries(indices.map(i=>[i,model().locks?.[i]??layer(4,display)[i]??layer(device,display)[i]??layer(0,display)[i]??layer(4,0)[i]??current(i,device,0)]))
   : merged(device);
  values.theme=tones[display];
  if(!before)values[index]=trial;
  else delete values[index];
  doc.dispatchEvent(new CustomEvent('appearance-trial',{detail:values}));
  scheduleFocus();queueDetail();
  q('.before38').setAttribute('aria-pressed',String(before));
  q('.after38').setAttribute('aria-pressed',String(!before));
 }
 function updateScreen(){
  q('.source44').hidden=!device;
  if(!device){stopScreen();screen.hidden=true;q('.pair').hidden=false;q('.detail38').hidden=true;return}
  if(loadedDevice!==device){
   source.textContent=devices[device]+' · Učitavanje…';
   stopScreen();loadedDevice=device;
   const url=new URL(location.href);
   if(personal){url.searchParams.delete('settings');url.searchParams.delete('account');url.searchParams.set('tasks','b')}
   for(const key of ['tasks','settings'])if(url.searchParams.has(key))url.searchParams.set(key,'b');
   url.searchParams.delete('choose');url.searchParams.set('previewOnly','1');
   url.searchParams.set('trial','1');url.searchParams.set('device',device);
   url.searchParams.set('theme',tones[display]);
   url.searchParams.set('screen',route.value);
   live=document.createElement('iframe');live.title='WEB · '+devices[device];
   live.addEventListener('trial-ready',event=>{
    if(event.target!==live)return;
    const active=live.contentDocument.getElementById('route');
    if(active&&route.value!==active.value){
     route.value=active.value;
     if(personal){syncScreens();useScreen(screenOnly);show(index,false,carry?trial:undefined)}
    }
    loaded=true;fitScreen();applyTrial();
    const app=live.contentDocument.querySelector('main>iframe')?.contentDocument;
    bindInspector(app);
    const status=canvas.querySelector('span');
    const start=performance.now();
    function check(){
     if(event.target!==live||!loaded||app!==live.contentDocument.querySelector('main>iframe')?.contentDocument)return;
     if(app?.querySelector('#root button,#root main,#root a,#root input')||performance.now()-start>8000){
      status.hidden=true;queueDetail();return;
     }
     setTimeout(check,100);
    }
    check();
   });
   canvas.querySelector('span').hidden=false;live.src=url.href;canvas.append(live);
  }
  dialog.classList.toggle('device38',!detail);
  screen.hidden=detail;q('.pair').hidden=false;q('.detail38').hidden=false;
  q('.detail38').textContent=detail?'Cijeli ekran':'Povećaj detalj';
  fitScreen();applyTrial();
 }
 route.onchange=()=>{
  resetSearch(false);
  remember();clearFilter();rows();
  if(personal){syncScreens();useScreen(screenOnly);show(index,false,carry?trial:undefined)}
  const inner=live?.contentDocument?.getElementById('route');
  if(!inner||!loaded){loadedDevice=0;updateScreen();return}
  clearDetail();preferred=null;identity=null;loaded=false;veil.hidden=true;canvas.querySelector('span').hidden=false;
  inner.value=route.value;inner.dispatchEvent(new Event('change'));
 };
 q('.before38').onclick=()=>{before=true;applyTrial()};
 q('.after38').onclick=()=>{before=false;applyTrial()};
 q('.zoom38').onclick=()=>{zoomed=!zoomed;fitScreen()};
 q('.detail38').onclick=()=>{detail=!detail;updateScreen()};
 function enlarge(on){
  dialog.classList.toggle('enlarged38',on);
  const title=on?'Smanji ekran':'Povećaj ekran';
  q('.expand38').setAttribute('aria-label',title);q('.expand38').title=title;
  q('.expand38').textContent=on?'×':'⛶';
 }
 q('.expand38').onclick=()=>enlarge(!dialog.classList.contains('enlarged38'));
 dialog.addEventListener('cancel',e=>{if(dialog.classList.contains('enlarged38')){e.preventDefault();enlarge(false)}});
 const breakpoint=matchMedia('(max-width: 720px)');
 const resize=()=>{if(dialog.open)rows()};
 breakpoint.addEventListener('change',resize);
 if(personal){
  const entry=d.createElement('button');entry.type='button';entry.dataset.personalEntry='';
  entry.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="4"/><path d="M7 10h10M7 14h10"/><circle cx="10" cy="10" r="1.7" fill="currentColor"/><circle cx="15" cy="14" r="1.7" fill="currentColor"/></svg><span>Odaberi izgled<small>Isprobaj promjene na svojim ekranima</small></span><span aria-hidden="true">›</span>';
  entry.onclick=open;
  let deepLink=new URL(performance.getEntriesByType('navigation')[0]?.name||location.href).searchParams.get('look')==='1';
  const hub=appearanceHome({d,personal,model,defs,extra,match,targets,route,open,sizes});
  function place(){
   const heading=d.querySelector('dialog[open][aria-label="Korisničke postavke"] section > h2');
   if(!heading||!['Moj profil','Izgled i personalizacija'].includes(heading.textContent.trim())){entry.remove();hub.hide();return}
   const title=heading.textContent.trim();
   if(deepLink){
    deepLink=false;
    const tab=d.querySelector('nav [aria-label="Izgled i personalizacija"]');
    if(tab&&title!=='Izgled i personalizacija'){tab.click();return}
   }
   if(title==='Izgled i personalizacija'){entry.remove();hub.show(heading);return}
   hub.hide();
   const anchor=heading.nextElementSibling;
   if(anchor&&anchor!==entry&&entry.previousElementSibling!==anchor)anchor.after(entry);
  }
  const watch=new MutationObserver(place);watch.observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});place();
  return ()=>{watch.disconnect();hub.destroy();entry.remove();stopScreen();resize44.disconnect();observer38.disconnect();breakpoint.removeEventListener('change',resize);dialog.remove()};
 }
  // Reuse the chooser catalogue and decision store without opening a blocking modal.
 function dock(host,scope,preview){
  const bar=document.createElement('div');bar.className='dock44';
  bar.innerHTML='<button aria-expanded="false">Odaberi izgled</button><div hidden><select aria-label="Postavka za usporedbu"></select><select aria-label="Vrijednost za usporedbu"></select><button disabled>Vrati</button><button disabled></button><output></output></div>';
  host.append(bar);
  const [toggle,reset,save]=bar.querySelectorAll('button'),box=bar.querySelector('div'),status=bar.querySelector('output');
  const [field,value]=bar.querySelectorAll('select');
  let group,edits={};
  for(const i of indices){
   if(group?.label!==category(i)){group=document.createElement('optgroup');group.label=category(i);field.append(group)}
   group.append(new Option(names[i],i));
  }
  function sync(){
   const i=+field.value,n=scope(),v=edits[i]??merged(n)[i]??current(i,n);
   value.replaceChildren(...defs[i][2].map(([key,title])=>new Option(title,key)));
   value.value=v;
   save.textContent='Potvrdi · '+titles[tone]+(n?' · '+devices[n]:'');
   save.disabled=reset.disabled=!(i in edits);
   const count=Object.keys(edits).length;
   status.textContent=count?'Nepotvrđeno · '+count:'';
  }
  const update=()=>{sync();preview(edits)};
  toggle.onclick=()=>{box.hidden=!box.hidden;toggle.setAttribute('aria-expanded',String(!box.hidden));sync()};
  field.onchange=sync;
  value.onchange=()=>{edits[field.value]=value.value;update()};
  reset.onclick=()=>{delete edits[field.value];update()};
  save.onclick=()=>{
   const i=+field.value,n=scope(),v=edits[i];
   if(n&&v==='')delete choices[n][i];else choices[n][i]=v;
   seen.add(i);later.delete(i);persist(n);
   if(index===i&&device===n)draft=false;
   remember();delete edits[i];update();
   if(dialog.open){rows();review(true)}
   if(!local)status.textContent='Samo u ovoj kartici';
   else if(!status.textContent)status.textContent='Potvrđeno ✓';
  };
  sync();
  return {bar,clear(){edits={};sync()},refresh:sync};
 }
 // Opt-in QA. Runs only against disposable preview frames.
 if(!personal&&window===top&&new URL(performance.getEntriesByType('navigation')[0]?.name||location.href).searchParams.get('focusAudit')==='1'&&!document.getElementById('qa48')){
  const report=document.createElement('dialog');report.id='qa48';report.style.cssText='width:min(90vw,850px);max-height:85vh;background:#171c24;color:white;padding:22px;border-radius:16px';
  const heading=document.createElement('h2'),log=document.createElement('pre');
  log.style.whiteSpace='pre-wrap';report.append(heading);document.body.append(report);
  const close=button(report,'Zatvori',()=>report.close());report.append(log);report.showModal();
  const allowed48=[...outerRoute.options].map(o=>o.value);
  const paths48=allowed48.slice();
  const full54=new URL(performance.getEntriesByType('navigation')[0].name).searchParams.has('allOptions');
  const errors54=new Set(),totals54=defs.map(()=>({H:0,A:0,I:0,N:0,O:0,E:0,G:0}));
  let tested54=0;
  const detail54=document.createElement('details'),summary54=document.createElement('summary'),listing54=document.createElement('pre');
  if(full54){
   const raw=document.createElement('details'),head=document.createElement('summary'),data=document.createElement('pre');
   head.textContent='Rezultati po ekranima';raw.append(head,data);report.append(raw);
   raw.ontoggle=()=>{if(raw.open)data.textContent=results.map(x=>[x.path,x.n,x.codes||'-'].join(' ')).join('\n')};
   summary54.textContent='Rezultati po postavci';detail54.append(summary54,listing54);report.append(detail54);
   detail54.ontoggle=()=>{if(detail54.open)listing54.textContent=totals54.map((c,i)=>names[i]+' · '+Object.values(c).join(' ')).join('\n')};
  }
  const scratch54=document.createElement('iframe'),seen54=new Set();
  if(full54){
   scratch54.style.cssText='position:fixed;left:-2000px;top:0;pointer-events:none;border:none';scratch54.setAttribute('aria-hidden','true');report.append(scratch54);
   const doc=scratch54.contentDocument,css=doc.createElement('style');css.textContent=sampleCSS;doc.head.append(css);
  }
  function audit54(app,w,h){
   scratch54.width=w;scratch54.height=h;
   const sample=scratch54.contentDocument;
   const show=(i,v)=>draw(sample,i,v,extra[i-23],label(i,v),keys,curves,starts);
   if(!seen54.has(w)){
    seen54.add(w);
    defs.forEach(([,name,choices],i)=>{for(const [v] of choices)try{show(i,v)}catch(e){errors54.add(name+' · '+v+' · '+e.message)}});
   }
   const sheet=app.querySelector('style[data-trial-sheet]');
   if(!sheet?.previewBase)throw Error('nedostaje osnovni stil');
   const win=app.defaultView;
   const hit=el=>{
    const r=el.getBoundingClientRect(),x=Math.max(0,r.left),y=Math.max(0,r.top),right=Math.min(w,r.right),bottom=Math.min(h,r.bottom);
    if(right-x<1||bottom-y<1)return false;
    const top=app.elementFromPoint((x+right)/2,(y+bottom)/2);
    return top&&(el.contains(top)||top.contains(el));
   };
   const check=i=>{
    const [,,sel=targets[i],prop='']=extra[i-23]||[];
    const options=defs[i][2].filter(([v])=>v!==''&&v!==sheet.previewBase[i]);
    if(!options.length)throw Error('nema alternativne vrijednosti');
    const v=options.at(-1)[0];
    if(prop==='@brightness'){
     const prev=sheet.textContent,vals=sheet.previewValues.slice(23),before=win.getComputedStyle(app.documentElement).filter;
     try{vals[i-23]=v;sheet.textContent=renderRules(app,extra,vals,true).css;return win.getComputedStyle(app.documentElement).filter!==before?'G':'N'}finally{sheet.textContent=prev}
    }
    const dynamic=i>=5&&i<=15||transient54(sel)||['transition-duration','cursor','scroll-behavior'].includes(prop)||prop.startsWith('@')&&!['@size','@touch','@bottom','@sticky','@palette','@anchor','@load','@hex'].includes(prop);
    if(dynamic){show(i,v);return sample.querySelector('main .x')?'I':'E'}
    if(i>4&&prop!=='@hex'&&(!sel||!app.querySelector(match(sel))))return 'A';
    const nodes=measure48(app,i,v,sel,true);
    if(nodes.length)return nodes.some(hit)?'H':'O';
    if(i>4&&prop!=='@hex'&&![...app.querySelectorAll(match(sel))].some(el=>el.getClientRects().length))return 'A';
    if(options.length>1){
     const other=measure48(app,i,options[0][0],sel,true);
     if(other.length)return other.some(hit)?'H':'O';
    }
    return 'N';
   };
   const lock=app.createElement('style');lock.textContent='html *{transition:none!important}';app.head.append(lock);
   try{return defs.map((_,i)=>{
    let code;
    try{code=check(i)}catch(e){code='E';errors54.add(names[i]+' · '+e.message)}
    totals54[i][code]++;tested54++;return code;
   }).join('')}finally{void app.documentElement.offsetWidth;lock.remove()}
  }
  const retry48=new URL(performance.getEntriesByType('navigation')[0].name).searchParams.has('retryFocus');
  if(retry48){
   const filter=document.createElement('textarea');filter.placeholder='Putanje za ponovnu provjeru';filter.rows=6;filter.style.cssText='display:block;width:100%';report.append(filter);
   const start=button(report,'Provjeri označene ekrane',()=>{
    const requested=new Set(filter.value.split(/\s+/).filter(x=>x.startsWith('/')));
    const found=allowed48.filter(x=>requested.has(x));if(!found.length){heading.textContent='Nema podudarnih ekrana';return}
    paths48.splice(0,paths48.length,...found);total=found.length*3;filter.remove();start.remove();begin48();
   });
  }
  let total=paths48.length*3,results=[],fails=[];
  function render(){
   heading.textContent='Provjera fokusa · '+results.length+' / '+total;
   if(full54){
    if(detail54.open)detail54.ontoggle();
    const sheet54=report.querySelector('details');
    if(sheet54?.open)sheet54.ontoggle();
    const sum=k=>totals54.reduce((a,x)=>a+x[k],0);
    log.textContent=defs.length+' postavki · '+tested54+' / '+(total*defs.length)+' provjera\nFokus '+sum('H')+' · nema cilja '+sum('A')+' · interakcija '+sum('I')+' · bez razlike '+sum('N')+' · izvan prikaza '+sum('O')+' · greška '+sum('E')+' · cijeli ekran '+sum('G')+'\n'+[...errors54,...fails].join('\n');
    return;
   }
   log.textContent='Ekrani s potvrđenom promjenom · '+results.filter(x=>x.hits).length+'\nBez potvrde · '+fails.length+'\n'+[0,1,2,3].map(i=>['Boja','Font','Ikone','Razmak'][i]+' · '+results.filter(x=>x.counts?.[i]).length).join('   ')+'\n'+fails.join('\n')+'\n'+results.slice(-3).map(x=>x.path+' · '+x.n+' · '+x.counts).join('\n');
  }
  render();
  const pending=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
  async function run(){
   let f;
   while(pending.length&&report.open){
    const path=pending.shift(),done=new Set();
    let timer;
    try{
     if(!f){
      f=document.createElement('iframe');f.style.cssText='position:fixed;left:0;top:0;opacity:0;pointer-events:none;border:0;width:1440px;height:900px';f.setAttribute('aria-hidden','true');
     }
     await new Promise((ok,bad)=>{
      timer=setTimeout(()=>bad(Error('timeout')),full54?90000:25000);
      f.addEventListener('trial-ready',ok,{once:true});
      if(!f.isConnected){
       const u=new URL(location.href);u.search=new URLSearchParams({tasks:'b',trial:'1',previewOnly:'1',device:1,screen:path,theme:'dark',state:'ready'});
       f.src=u.href;document.body.append(f);
      }else{
       const select=f.contentDocument.getElementById('route');select.value=path;select.dispatchEvent(new Event('change'));
      }
     });
     clearTimeout(timer);
     const host=f.contentDocument,inner=host.querySelector('main>iframe');
     let stable=0,last='',app;
     for(let k=0;k<35;k++){
      await wait(180);app=inner.contentDocument;
      const root=app?.getElementById('root'),content=root?.innerText.trim();
      if(content&&app.getElementById('design-next')?.sheet&&!root.querySelector('[aria-busy=true]')&&content===last)stable++;
      else stable=0;
      if(k>=(retry48?12:6)&&stable>=3&&root.querySelector('h1,h2,main,button,a'))break;
      last=content;
     }
     if(host.getElementById('route').value!==path)throw Error('preusmjerenje');
     if(!app?.getElementById('design-next')?.sheet||!last)throw Error('nije učitan prikaz');
     for(const n of [1,2,3]){
      const [w,h]=sizes[n];
      inner.style.width=w+'px';inner.style.height=h+'px';
      await wait(retry48?720:260);
      if(!app.defaultView||Math.abs(app.defaultView.innerWidth-w)>2)throw Error('promjena prikaza');
      if(full54){
       const codes=audit54(app,w,h);
       results.push({path,n,codes});done.add(n);
       if(!codes.includes('H'))fails.push(path+' '+n+' bez fokusa');
       continue;
      }
      const ids=[0,1,2,3,4,23,24,27,defs.findIndex(x=>x[1]==='Gumb · sjena')].filter(i=>i>=0);
      const scan48=()=>ids.map(i=>measure48(app,i,i===1?'2':i===2?'8':defs[i][2].at(-1)[0],extra[i-23]?.[2]||targets[i]).filter(el=>{
       const r=el.getBoundingClientRect(),x=Math.max(0,r.left),y=Math.max(0,r.top),right=Math.min(w,r.right),bottom=Math.min(h,r.bottom);
       if(right-x<1||bottom-y<1)return false;
       const hit=app.elementFromPoint((x+right)/2,(y+bottom)/2);
       return hit&&(el.contains(hit)||hit.contains(el));
      }).length);
      let counts=scan48();
      if(!counts.some(Boolean)){await wait(1400);counts=scan48()}
      const hits=counts.some(Boolean);
      results.push({path,n,counts,hits});done.add(n);
      if(!hits)fails.push(path+' '+n+' bez promjene');
     }
     inner.style.width='1440px';inner.style.height='900px';
    }catch(e){
     for(const n of [1,2,3])if(!done.has(n)){results.push({path,n});fails.push(path+' '+n+' '+e.message)}
     f?.remove();f=null;
    }finally{clearTimeout(timer);render()}
   }
   f?.remove();
  }
  function begin48(){pending.push(...paths48);render();Promise.all([1,2,3].map(run)).then(()=>{if(report.open)heading.textContent+=' · Gotovo'})}
  if(!retry48)begin48();
 }
 const pair=document.getElementById('pair41');
 const size=()=>+document.getElementById('device').value;
 let inline,observer;
 if(pair){
  const host=document.createElement('div');pair.after(host);
  const paintRight=edits=>preview({...merged(size(),d.documentElement.dataset.theme==='light'?1:2),...edits});
  inline=dock(host,size,paintRight);
  function compareMode(){
   inline.bar.querySelector('button').setAttribute('aria-expanded','false');
   inline.bar.querySelector('div').hidden=true;
   host.hidden=pair.hidden;
   if(pair.hidden){inline.clear();preview({});return}
   draft=false;restore();inline.clear();paintRight({});
  }
  observer=new MutationObserver(()=>{if(host.hidden!==pair.hidden)compareMode()});
  observer.observe(pair,{attributes:true,attributeFilter:['hidden']});
  host.hidden=pair.hidden;
  if(!pair.hidden)compareMode();
  dialog.addEventListener('close',()=>{if(!pair.hidden){inline.clear();paintRight({})}});
  inline.destroy=()=>{observer.disconnect();host.remove()};
 }
 const combined=combinedReview({dock,dialog,route,merged,theme:()=>tones[display],sizes,devices,names,model,device:()=>device,match});
 q('.together43').onclick=combined.open;
 const trigger=document.getElementById('chooseGlobal');trigger.hidden=false;trigger.onclick=open;
 trigger.lab=()=>{
  draft=false;restore();
  const values=n=>merged(n,d.documentElement.dataset.theme==='light'?1:2);
  const reset=()=>preview(pair&&!pair.hidden?values(size()):{});
  const {history,cursor}=timeline(allRows);
  if(draft)trial=draft.trial;
  const locked=readWork().locked||{};
  return {defs,names,values,reset,download,impact,payload,locked,history:history.slice(0,cursor+1),timeline:history,cursor,
   setLocks:next=>writeWork({locked:{...next}}),
   travel(pos){
    if(!history[pos])return false;
    history[pos].rows.forEach((row,n)=>{allRows[n]={...row};persist(n%stride,true,Math.floor(n/stride))});
    bindTone(tone);previous=allRows.map(r=>({...r}));chosen=choices[device];draft=false;remember();inline?.refresh();reset();
    return local&&writeWork({cursor:pos});
   },
   sample(doc,i,v){
    if(!doc.getElementById('sample4')){
     const style=doc.createElement('style');style.id='sample4';style.textContent=sampleCSS;doc.head.append(style);
    }
    draw(doc,i,v,extra[i-23],label(i,v),keys,curves,starts);
   },
   preview:row=>preview({...values(size()),...row}),save(row,n=size()){
   for(const [id,v] of Object.entries(row)){
    const i=+id;
    if(!customHex(i,v)&&!defs[i]?.[2].some(([k])=>k===v))continue;
    layer(n,0)[i]=v;seen.add(i);later.delete(i);
    if(index===i&&device===n)draft=false;
   }
   persist(n,false,0);remember();inline?.refresh();reset();return local;
  }};
 };
 if(new URL(performance.getEntriesByType('navigation')[0]?.name||location.href).searchParams.get('choose')==='1'&&!window.didChoose&&!document.documentElement.hasAttribute('data-trio')){
  window.didChoose=true;setTimeout(()=>{if(trigger.onclick===open&&!dialog.open)open()},160);
 }
 return ()=>{inline?.destroy();combined.close();stopScreen();resize44.disconnect();observer38.disconnect();breakpoint.removeEventListener('change',resize);dialog.remove();delete trigger.lab;trigger.hidden=true;trigger.onclick=null};
}
const sampleCSS=`
*{box-sizing:border-box}html{--accent:#65b5ff;color-scheme:dark;background:#10141b;color:#eff4fc;font:15px/1.4 'Ductura UI',system-ui}
body{margin:0;height:100dvh;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);display:grid;place-items:center;overflow:hidden;padding:14px}
main{width:100%;height:100%;display:grid;grid-template-columns:minmax(0,1fr);place-items:center;position:relative;min-width:0;min-height:0}
.x,.item{background:#242f40;border:1px solid #779bc544;border-radius:10px;padding:10px 15px;max-width:100%;min-width:0}
.item{background:#29394d;padding:7px 10px}.flat{background:none;border:none;padding:0}
b{color:var(--accent)}p,h3{margin:0}svg{display:block;max-width:100%}.stack{display:flex;flex-direction:column;gap:6px;max-width:100%}
.glass{background:linear-gradient(125deg,#2c5a90,#12213a 55%,#5a477b);border-radius:14px}
.glass:before{content:'Moji zadaci    •    Novi rad   +   Kolegiji';position:absolute;inset:15px;font-size:23px;font-weight:650;color:#fff9;overflow:hidden}
.glass .x{position:relative;backdrop-filter:blur(6px);background:#162231b5;width:80%}
html[data-theme=light]{color-scheme:light;background:#f3f6fb;color:#14243b;--accent:#155fab}
html[data-theme=light] :is(.x,.item):not(.flat){background:#fff;border-color:#cdd8e6}
html[data-theme=light] .glass{background:linear-gradient(125deg,#a4bcdd,#e4edff 55%,#c6aecf)}
@keyframes spin{to{rotate:1turn}}`;
function draw(doc,i,id,rule,label,keys,curves,starts){
 const [g,name,,p,opts]=rule||[];let v=id!==''&&rule?opts[+id]:null;
 const root=doc.documentElement;
 root.style.removeProperty('filter');
 keys.forEach(k=>delete root.dataset[k]);if(i<5&&id!=='0')root.dataset[keys[i]]=id;
 doc.body.innerHTML='<main><div class="x">Spremi promjene</div></main>';
 const area=doc.querySelector('main'),x=area.firstChild,s=x.style;
 const text=t=>x.textContent=t,html=h=>x.innerHTML=h,flat=()=>x.classList.add('flat');
 const stack=()=>x.classList.add('stack');
 const pair=(a,b)=>{flat();stack();html('<div class="item">'+a+'</div><div class="item">'+b+'</div>')};
 const animate=(frames,ms,delay=0,easing='ease-out',el=x)=>{
  if(ms>0&&!matchMedia('(prefers-reduced-motion: reduce)').matches)el.animate(frames,{duration:ms,delay,easing,fill:'both'});
 };
 const book='<svg data-art width="56" height="56" viewBox="0 0 32 32" fill="none" stroke="#aad8ff" stroke-width="1.5"><rect x="5" y="4" width="21" height="24" rx="4" fill="#337ccb"/><path d="M10 4v24h-1a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z" fill="#82c5fc"/><path d="M14 11h8m-8 5h6" fill="none" stroke="white"/></svg>';
 if(p==='@brightness'||p==='@hex'){
  if(p==='@brightness')root.style.filter=lightFilter(v);
  const accent=isHex(id)?id:v;
  if(p==='@hex'&&isHex(accent))s.setProperty('--accent',accent);
  stack();html('<strong>Moji zadaci</strong><b>Za predaju · 3</b><span>Pregled rada</span>');
  s.borderBottom='3px solid var(--accent)';return;
 }
 if(i===0){html('<b>✓　Za predaju</b>');s.borderBottom='3px solid var(--accent)';s.background='color-mix(in srgb,var(--accent) 15%,transparent)';return}
 if(i===1){flat();html('<h3>Moji zadaci</h3><p>Četvrtak, 12. ožujka</p>');s.fontSize='19px';return}
 if(i===2){flat();html(book);return}
 if(i===3||i===4){pair('Moj plan','Novi komentari');s.gap='var(--ds-space,6px)';if(i===4)for(const e of x.children)e.style.cssText='display:flex;align-items:center;height:var(--ds-size,50px);font-size:13px;padding:4px 8px';return}
 if(i<=15){
  const n=['Ductura Original','Smooth','Minimal','Fluid','Spring','Fade','Slide','Scale','Instant'].indexOf(id);
  text(({5:'Moji zadaci',6:'Moj plan',7:'Novi komentari',8:'Novi komentari',9:'Spremi',10:'Otvori upute',12:'Filtri　⌄',13:'Pregled rada',14:'Upute za rad',15:'Prikaz popisa'})[i]);
  if(i===7)s.background='color-mix(in srgb,var(--accent) '+id+'%,transparent)';
  else if(i===10){s.outline=id.match(/\d+/)[0]+'px '+(id.includes('Dvostruki')?'double ':'solid ')+(id.includes('Kontrast')?'white':'var(--accent)');s.outlineOffset='4px'}
  else if(i===11){html('<div style="width:24px;height:24px;border-radius:50%;background:white;margin-left:28px"></div>');s.cssText='padding:4px;border-radius:30px;background:#3688d9';animate([{translate:'-28px 0'},{translate:'0 0'}],+id,250,'ease-in-out',x.firstChild)}
  else if(i!==7){
   const start=i===5?starts[n]:i===6&&id==='Smanjeno'?{opacity:.6}:i===8?{backgroundColor:'#55acff88'}:i===9?{scale:'.84'}:i===15?{translate:'0 24px'}:{translate:'0 15px',opacity:0};
   animate([start,{}],i===5?280:i===6?(id==='Isključeno'?0:id==='Smanjeno'?90:300):+id,250,curves[n]||'ease-out');
  }
  return;
 }
 if(i<23){
  area.className='glass';html('<div style="display:flex;align-items:center;justify-content:space-between"><strong>Upute</strong><span style="display:grid;place-items:center;background:#ffffff20;width:34px;height:34px;font-size:20px">×</span></div><div style="padding:8px 14px 14px">Predaja rada</div>');
  s.padding='0';s.borderRadius=(i===21?id:20)+'px';s.background='rgb(18 27 44 / '+(i===17?id:71)+'%)';
  s.backdropFilter='blur('+(i===16?id:10)+'px)';x.firstChild.style.height=(i===19?id:52)+'px';x.firstChild.style.paddingInline=(i===20?id:14)+'px';
  x.querySelector('span').style.borderRadius=(i===22?id:10)+'px';
  if(i===18){s.boxShadow='0 0 0 500px rgb(0 0 0 / '+id+'%)';area.style.overflow='hidden'}
  return;
 }
 const subject=name.split(' · ')[0];
 if((/^border.*width$/.test(p)||p==='outline'||p==='text-decoration-thickness')&&opts.some(t=>String(t).includes('0.5px'))){
  const px=v==null?1:parseFloat(v);
  area.style.gridTemplateRows='1fr auto';
  const detail=doc.createElement('div');detail.style.cssText='width:80%;background:#96caff;height:'+4*px+'px;margin-bottom:8px';area.append(detail);
  x.style.setProperty('--detail',4*px+'px');
 }
 if(p==='inline-size'||p==='max-inline-size'){
  const width=parseFloat(v??(g===22?96:220));
  s.maxWidth='100%';s.width=(width/(g===22?192:p==='inline-size'?380:320)*100)+'%';
  if(g===22)s.minWidth='0';
 }
 text(({3:'Spremi',4:'⌕　Pretraži zadatke',5:'Moj plan',6:'Za predaju',7:'✓　Rad je spremljen',8:subject,9:'Novi komentari',11:'Pregled rada',13:subject,14:'Aa',15:'Postavke prikaza',16:'U izradi',17:'Seminarski rad',18:'Predaja rada',19:'Prikaz　　　⌄',20:'Naziv rada',21:'Učitavanje…',22:'Nema zadataka',23:'✓　Spremljeno',24:'15',26:'IP',28:'Otvori upute za predaju završnog rada',29:'Postavke popisa',31:'Nedostupno',32:'Za predaju',33:'Pomakni stavku',35:'Zadatak',36:'Ctrl + K',37:'↗　Rad.pdf',38:'28 / 120',39:'2 od 3'})[g]||subject);
 if(g===3&&/Polje|polja|unosa/.test(name))text('Naziv rada');
 if(g===4&&/opcija|Opcija|izbornika/.test(name))text('Svi kolegiji　⌄');
 if(g===6)s.borderBottom='2px solid var(--accent)';
 if(g===8||g===15)area.className='glass';
 if(g===9){s.border='0';s.borderRadius='0';s.width='90%';s.background='transparent';s[p.includes('bottom')?'borderBottom':'borderTop']='2px solid #8b9bb3'}
 if(g===10){flat();html(book.replace(/stroke-width="1.5"/,'').replace('stroke="#aad8ff"','stroke="#aad8ff" style="stroke-width:inherit"'));s.strokeWidth='1.5'}
 if(g===12){flat();text(p==='line-height'?'Predaja rada prije završetka kolegija':'Čitanje rada');s.maxWidth='185px';s.fontSize=({Naslov:22,Podnaslov:18,Odjeljak:16,Opis:13,Datum:13,Oznaka:14,Pomoć:13})[subject]+'px'}
 if(g===13&&p==='transition-duration')animate([{backgroundColor:'#368be9',scale:'.9'},{}],parseFloat(v??'160'),250);
 if(g===14&&p.startsWith('text-')){flat();text('Otvori upute');s.color='var(--accent)';s.textDecoration='underline'}
 if(p==='outline-offset')s.outline='2px solid var(--accent)';
 if(p==='word-spacing'){flat();text('Moj plan rada')}
 if(g===16||g===24){s.color='#b2dcff';s.background='#265086'}
 if(p==='gap'||p==='margin-top'||p==='column-gap'){pair('Moj plan','Pregled rada');if(p==='margin-top'){s.gap='0';x.lastChild.style.marginTop=v==null?'6px':v+'px';return}
 if(p==='column-gap'||name.includes('mreži')||g===6){s.display='grid';s.gridTemplateColumns='1fr 1fr';s.fontSize='12px'}}
 if(g===11&&p!=='gap')html('<div class="item">Pregled rada</div>');
 if(p==='@sticky'||g===27){
  flat();s.cssText='overflow-y:scroll;height:106px;width:86%;border-radius:6px';
  html('<strong style="display:block;top:0;background:#255684;padding:6px">Zadaci</strong>'+['Uvod','Razrada','Zaključak','Literatura','Prilozi','Predaja'].map(t=>'<div style="padding:5px">'+t+'</div>').join(''));
  if(p==='@sticky')x.firstChild.style.position=v||'static';
  if(p==='@sticky'||p==='scroll-behavior'){if(p==='scroll-behavior')s.scrollBehavior=v||'auto';setTimeout(()=>{if(x.isConnected)x.scrollTo({top:95,behavior:p==='@sticky'?'smooth':v||'auto'})},280);return}
 }
 if(g===19){if(p==='@enter')animate([{opacity:0,transform:({up:'translateY(12px)',down:'translateY(-12px)',scale:'scale(.8)'})[v]||'none'},{}],220,220);
 if(p==='@open'){text(v==='hover'?'Zadrži miš　↖':'Klikni　↖');animate([{opacity:.4},{}],180,v==='hover'?350:0)}}
 if(g===20&&p==='flex-direction'){pair('Naziv','Moj rad');s.fontSize='13px'}
 if(g===20&&p==='font-size'){flat();s.color='#ff9f9e';text('Unesi naziv rada.')}
 if(g===21){flat();s.color='#73baff';if(p==='@load'){text('');s.background='currentColor';s.width='150px';s.height='12px';s.borderRadius='10px';
 if(v==='spin')s.cssText='width:32px;height:32px;border-radius:50%;border:3px solid #405065;border-top-color:#78bcff;animation:spin 1s linear infinite';
 if(v==='reveal')animate([{opacity:0},{}],800,150)}}
 if(g===22||p==='text-align'){if(p!=='max-inline-size')s.width='96%';if(p==='max-inline-size'){flat();html(book);x.firstChild.style.width='100%';x.firstChild.style.height='auto'}}
 if(g===23){
  if(p==='@anchor'){s.placeSelf=({'tl':'start start','tr':'start end','bl':'end start','br':'end end'})[v]||'end end'}
  if(p==='flex-direction')pair('1　Rad je spremljen','2　Novi komentar');
  if(p==='@life'||p==='@exit')animate([{}, {opacity:0}],p==='@exit'?Math.max(1,parseFloat(v??160)):250,p==='@life'?1000*Number(v??4):650);
 }
 if(g===25){
  flat();s.width='86%';html('<svg viewBox="0 0 200 70"><rect x="14" y="20" width="38" height="50"/><rect x="78" y="8" width="38" height="62" opacity=".8"/><rect x="142" y="32" width="38" height="38" opacity=".6"/><path d="M5 32L86 4L192 26" stroke="white" fill="none"/></svg><small>Predano</small>');
  x.querySelector('svg').style.fill=p==='@palette'&&v?v:'#489eff';
  if(p==='rx'){x.querySelectorAll('rect').forEach(r=>r.style.rx=v||'0');return}
 }
 if(g===26){s.cssText='display:grid;place-items:center;background:#245695;width:54px;height:54px;padding:0;border-radius:50%;position:relative';
 if(p==='@size')s.width=s.height=v||'40px';if(p==='background-color'){html('<i style="position:absolute;bottom:0;right:0;border-radius:50%;width:14px;height:14px;background:#41bb89"></i>');if(v)x.firstChild.style.background=v;return}}
 if(p==='@delay')animate([{opacity:0},{}],120,parseFloat(v??160));
 if(p==='@bottom')s.alignSelf=v||'end';
 if(p==='@swipe'){s.alignSelf='start';s.translate='0 '+(Number(v)/2||0)+'px';text(Number(v)?'↓ '+v+' px':'Bez povlačenja')}
 if(p==='@touch')s.minWidth=s.minHeight=v||'44px';
 if(p==='grid-template-columns'){pair('A','B');s.display='grid';s.width='100%';const width=parseInt((v||'').match(/(\d+)px/)?.[1]||180);
 s.gridTemplateColumns='repeat(auto-fit,minmax('+width/4.2+'%,1fr))';s.gap='3px';
 html('<div class="item">A</div><div class="item">B</div>');
 const ruler=doc.createElement('div');ruler.style.cssText='grid-column:1/-1;border-top:3px solid #7ebdff;width:'+width/4.2+'%';x.append(ruler)}
 if(p==='flex-wrap'){pair('Uredi','Spremi');s.flexDirection='row';s.width='95px';s.fontSize='11px';for(const el of x.children){el.style.flexShrink='0';el.style.padding='6px'}}
 if(p==='cursor'){const symbol={'not-allowed':'⊘',grab:'✋',move:'✥',default:'➤',auto:'↖'};text(x.textContent+'　'+symbol[v||'auto'])}
 if(g===35||g===36||g===38)s.padding='4px 8px';
 if(p==='accent-color'){flat();html(g===39?'<progress max="5" value="3"></progress>':'<input type="range" value="60">')}
 if(g===34&&p!=='accent-color'){
  html('<input type="range" value="60" style="width:100%">');s.width='94%';
  if(p==='margin-block'){s.display='grid';s.padding='0';x.firstChild.style.marginBlock=v||'4px';return}
 }
 if(v!=null&&!p.startsWith('@')&&!['grid-template-columns','inline-size','max-inline-size'].includes(p))s.setProperty(p,typeof v==='number'?v+'px':v);
}
