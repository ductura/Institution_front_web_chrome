(()=>{
'use strict';
const h=(s='')=>String(s??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[name]||GLYPHS.CircleDot}</svg>`;
const button=(cmd,label,i='',variant='',extra='')=>`<button type="button" class="d-btn ${variant}" data-do="${h(cmd)}" ${extra}>${i?icon(i):''}${h(label)}</button>`;
function field(id,label,value='',placeholder='',type='text',extra=''){
 const attrs=`id="${h(id)}" placeholder="${h(placeholder)}" ${extra}`;
 return `<label class="d-field" for="${h(id)}"><span>${h(label)}</span>${type==='area'?`<textarea rows="3" ${attrs}>${h(value)}</textarea>`:`<input type="${h(type)}" value="${h(value)}" ${attrs}>`}</label>`;
}
const select=(id,label,opts,value)=>`<label class="d-field" for="${h(id)}"><span>${h(label)}</span><select id="${h(id)}">${Object.entries(opts).map(([k,v])=>`<option value="${h(k)}" ${String(value)===k?'selected':''}>${h(v)}</option>`).join('')}</select></label>`;
const box=(title,text)=>`<div class="d-box"><strong>${h(title)}</strong><p>${h(text)}</p></div>`;
const screens=new Map();
const register=(key,opts)=>{if(screens.has(key))throw Error(key);screens.set(key,opts)};
const groups=[
 ['Argumentacija','Waypoints',[
  ['map','Karta argumenata','Waypoints','Poveži tvrdnje s dokazima i pronađi otvorena pitanja.','1'],
  ['tags','Uloga odlomka','Highlighter','Označi što pojedini odlomak pridonosi radu.','10'],
  ['hypotheses','Hipoteze','FlaskConical','Zabilježi očekivanje i usporedi ga s nalazom.','24'],
  ['arrange','Raspored poglavlja','ListTree','Isprobaj redoslijed i usporedi ga s izvornikom.','4'],
  ['audit','Dosljednost rada','SearchCheck','Provjeri slažu li se najave, podaci i zaključci.','27']]],
 ['Istraživanje','BookOpen',[
  ['pdf','Izvor uz tekst','FileSearch','Poveži odlomak s označenim mjestom u PDF-u.','2'],
  ['split','Usporedno čitanje','Columns2','Čitaj dva dijela rada jedan uz drugi.','8'],
  ['values','Povezane vrijednosti','Hash','Pronađi sve pojave jednog podatka i uskladi ih.','3'],
  ['evidence','Podaci i dokazi','Table2','Poveži tvrdnju s vrijednostima iz tablice.','28'],
  ['glossary','Pojmovnik','BookMarked','Uredi definicije i pronađi različite nazive za isti pojam.','5, 6'],
  ['indexes','Popisi i numeriranje','ListOrdered','Pogledaj redoslijed slika, tablica i jednadžbi.','9']]],
 ['Pregled','ClipboardCheck',[
  ['rubric','Kriteriji i procjene','ClipboardCheck','Poveži kriterij s odlomkom i usporedi dvije procjene.','11, 12, 23'],
  ['hints','Smjernice za doradu','Lightbulb','Odaberi koliko pomoći želiš i primijeni savjet na još jednom mjestu.','14, 15'],
  ['standards','Mjerila i primjeri','Library','Sačuvaj kriterije i primjere za buduće preglede.','18, 19'],
  ['blind','Slijepi pregled','EyeOff','Čitaj rad bez podataka o autoru u sučelju.','13'],
  ['peer','Vršnjački pregled','Users','Razmijeni povratne informacije pod pseudonimom.','26']]],
 ['Suradnja','MessagesSquare',[
  ['board','Ploča za konzultacije','LayoutTemplate','Rasporedi bilješke, poveži ideje i dogovori sljedeći korak.','29'],
  ['ink','Bilješka rukom','PenLine','Označi dio odlomka rukom i sačuvaj crtež.','17'],
  ['voice','Glasovna bilješka','Mic','Snimi komentar uz odlomak ili upiši prijepis.','16'],
  ['coMentor','Dva mentora','Users','Uskladi različite preporuke za isti dio rada.','25'],
  ['transfer','Nastavi na uređaju','Smartphone','Prenesi tekst i mjesto čitanja putem lokalne datoteke.','7']]],
 ['Obrana','GraduationCap',[
  ['defense','Proba obrane','Speech','Odgovori na pitanje iz rada, a zatim promijeni jednu pretpostavku.','21, 22'],
  ['readiness','Priprema za pregled','ListChecks','Provjeri dogovorene korake i odluči je li rad spreman za čitanje.','20'],
  ['portfolio','Portfelj napretka','NotebookTabs','Usporedi iskustva iz različitih radova i zabilježi što želiš ponoviti.','30']]]
];
// Isti identifikatori prvih 30 funkcija zadržavaju stare zapise u pregledniku.
const added=[
 [
 ['alternatives','Dvije verzije','GitCompareArrows','Isprobaj dvije varijante istog odlomka i sačuvaj odluku.','31'],
 ['promises','Pitanja iz uvoda','Target','Provjeri ima li svako najavljeno pitanje odgovor u rezultatima i zaključku.','32'],
 ['bilingual','Sažetak na dva jezika','Globe','Usporedi dva sažetka, brojke, imena i ključne izraze.','35'],
 ['shelf','Polica odlomaka','BookmarkPlus','Odloži dio teksta i vrati ga na pravo mjesto kada ti zatreba.','36'],
 ['journal','Dnevnik odluka','NotebookPen','Zabilježi odabranu metodu, razloge i važne odluke istraživanja.','46']
 ],[
 ['impact','Bez ovog izvora','Waypoints','Privremeno isključi izvor i pogledaj koje veze treba ponovno provjeriti.','33'],
 ['calculations','Živi izračuni','Sigma','Od brojke u tekstu do izvornih ćelija, računa i zaokruživanja.','34'],
 ['matrix','Matrica literature','Table2','Usporedi metode, uzorke, nalaze i ograničenja odabranih radova.','43'],
 ['debate','Odnosi među izvorima','GitCompare','Poveži izvore prema slaganju, proturječju ili dopuni.','44'],
 ['citation','Kontekst citata','Quote','Pročitaj i ono što se nalazi ispred i iza navoda.','45'],
 ['reproduce','Ponovi istraživanje','ListRestart','Prođi dokumentirane korake i provjeri možeš li ponoviti izračun.','47'],
 ['charts','Podrijetlo grafikona','ChartNoAxesCombined','Prati prikazane podatke do izvorne tablice i primijenjenih filtara.','48']
 ],[
 ['understanding','Što smo razumjeli?','MessagesSquare','Usporedi namjeru autora s onim što je čitatelj razumio.','38'],
 ['method','Prvo metodologija','EyeOff','Procijeni istraživačko pitanje i metodu prije čitanja rezultata.','37'],
 ['lenses','Perspektive čitanja','ScanLine','Usredotoči se na jednu dimenziju rada u svakom prolazu.','40'],
 ['advice','Smjerovi dorade','Milestone','Usporedi mentorske prijedloge, odaberi smjer i obrazloži odluku.','41'],
 ['agreements','Praćenje dogovora','CheckCheck','Usporedi prethodni odlomak i novu verziju s dogovorenom promjenom.','42'],
 ['groupGuide','Uputa za grupu','Users','Pretvori učestala pitanja u zajedničku uputu bez osobnih podataka.','39']
 ],[
 ['writing','Pisanje i fokus','Feather','Izdvoji jednu rečenicu, prilagodi brze alate i ostavi si podsjetnik.','49, 52, 53, 54'],
 ['overview','Prostorni pregled','LayoutGrid','Pogledaj rad izdaleka, približi željeni dio i isprobaj drukčiji redoslijed.','50'],
 ['desk','Radni stol','Columns3','Složi odlomke, bilješke, podatke i izvore oko teksta.','51']
 ],[
 ['live','Obrana uživo','Speech','Postavi pitanje, pokaži dokaz iz rada i pokušaj obraniti suprotno stajalište.','55, 56, 57'],
 ['slides','Prezentacija rada','AppWindow','Od vlastitih odlomaka sastavi izlaganje i pokaži dokaze.','58'],
 ['preflight','Proba predaje','FileCheck2','Pregledaj sadržaj, prijelome i dostupne zahtjeve prije predaje rada.','59'],
 ['passport','Putovnica rada','BookCheck','Prati put od prve verzije preko potvrđenih odluka do obrane.','60']
 ]
];
groups[0][0]='Tekst i argumenti';groups[3][0]='Radni prostor';groups[3][1]='LayoutTemplate';
added.forEach((v,i)=>groups[i][2].unshift(...v));

const entries=groups.flatMap(([group,gi,items],g)=>items.map(([id,title,icon,desc,n])=>({id,title,icon,desc,n,group,g})));
const find=k=>entries.find(v=>v.id===k);
let shell,root,scroll,notice,head,rail,ctx,cleanup,oldFocus,key='home',args={},ui={},selected='',anchor=null,toastID,mem=new Map(),storageKey='',scopeKey='',quote='';
const now=()=>new Date().toLocaleString('hr-HR',{dateStyle:'short',timeStyle:'short'});
const uid=()=>'d'+(globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2)+Date.now());
const toast=msg=>{if(!msg)return;clearTimeout(toastID);notice.textContent=msg;notice.hidden=false;toastID=setTimeout(()=>notice.hidden=true,3400)};
// Samo suradnja u ovom pregledniku. Druge kartice ne dobivaju nacrte iz radne memorije.
const snapshots=new Map();
// The review frame never writes text or teacher notes to browser storage.
const inReview=()=>!!window.D30?.host?.nativeTools;
function download(file,name){
 if(D30.host?.rehearsal){
  // Let the transfer exercise reopen its packet without writing a file.
  const input=document.querySelector('#d-packet');
  if(name==='Ductura_nastavak.json'&&input){
   const files=new DataTransfer();
   files.items.add(new File([file],name,{type:file.type}));
   input.files=files.files;
   input.dispatchEvent(new Event('change'));
  }
  return toast('Vježba na kopiji · datoteka se ne sprema.');
 }
 const reader=new FileReader();
 reader.onload=()=>{
  const box=document.createElement('div');
  box.innerHTML='<a download="'+h(name)+'" href="'+h(reader.result)+'"></a>';
  const link=box.firstElementChild;
  document.body.append(link);link.click();link.remove();
 };
 reader.onerror=()=>toast('Datoteka nije dostupna.');
 reader.readAsDataURL(file);
}
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function dataFor(k){
 if(!mem.has(k)){
  let x={};if(!inReview()&&!D30.host?.rehearsal)try{x=JSON.parse(localStorage.getItem(k))||{}}catch{}
  mem.set(k,x);snapshots.set(k,JSON.stringify(x))
 }
 return mem.get(k)
}
function noteDecision(data,teacher,title,detail,block=''){
 if(!Array.isArray(data.events))data.events=[];
 data.events.push({title:String(title).slice(0,200),detail:String(detail||'').slice(0,1200),block:String(block||''),role:teacher?'Nastavnik':'Student',when:now()});
 if(data.events.length>120)data.events.splice(0,data.events.length-120);
}
function saveAt(k,msg){
 if(D30.host?.rehearsal){if(msg)toast('Samo u ovoj vježbi');return true}
 if(inReview()){
  if(k!=='ductura.studio30.v1.'+D30.host.scope()){if(msg)toast('Kopija u ovoj sesiji');return true}
  const doc=mem.get(k);
  // Uploaded media is temporary. Only the typed notes are private server drafts.
  const snapshot={...doc};
  if(doc.creative?.voice) snapshot.creative={...doc.creative,voice:doc.creative.voice
    .filter(entry=>entry.note).map(({clip,...entry})=>entry)};
  const tool=key;
  D30.host.save(JSON.stringify(snapshot),msg,()=>tool===key);
  return true
 }
 try{
  if(k.startsWith('ductura.studio30.v1.p.')){if(msg)toast('Kopija u ovoj sesiji · '+msg);return true}
  const doc=mem.get(k),old=JSON.parse(snapshots.get(k)||'{}'),saved=JSON.parse(localStorage.getItem(k)||'{}');
  // Ako je druga kartica već predala isti krug, prikaži noviji zapis umjesto njegova prepisivanja.
  if((saved?.committee?.revision||0)>(old?.committee?.revision||0)&&JSON.stringify(old.committee)!==JSON.stringify(doc.committee)){
    doc.committee=saved.committee;doc.events=saved.events||[];
    old.committee=saved.committee;old.events=doc.events;snapshots.set(k,JSON.stringify(old));
    toast('Druga je kartica prva spremila odgovor. Provjeri zadnji krug pa ponovi unos.');return false
  }
  for(const name of new Set([...Object.keys(old),...Object.keys(doc),...Object.keys(saved)])){
   if(JSON.stringify(doc[name])===JSON.stringify(old[name])){
    if(own(saved,name)&&JSON.stringify(saved[name])!==JSON.stringify(doc[name]))doc[name]=saved[name];
    else if(!own(saved,name)&&own(old,name))delete doc[name]
   }else if(name==='events'&&saved.events?.length&&Array.isArray(doc.events)&&JSON.stringify(saved.events)!==JSON.stringify(old.events)){
    doc.events=saved.events.concat(doc.events.slice(old.events?.length||0)).slice(-120)
   }
  }
  const raw=JSON.stringify(doc);localStorage.setItem(k,raw);snapshots.set(k,raw);
  if(msg)toast(msg);return true
 }catch{toast('Nema mjesta za spremanje. Promjene ostaju u ovoj kartici do zatvaranja.');return false}
}
function receivePair(e){
 if(!e.newValue||!mem.has(e.key)||!e.key.startsWith('ductura.studio30.v1.'))return;
 let other;try{other=JSON.parse(e.newValue)}catch{return}
 const doc=mem.get(e.key),prev=JSON.parse(snapshots.get(e.key)||'{}');
 if(!other?.committee||other.committee.revision<=(doc.committee?.revision||0))return;
 doc.committee=prev.committee=other.committee;doc.events=prev.events=other.events||[];
 snapshots.set(e.key,JSON.stringify(prev));
 if(e.key===storageKey&&!shell.hidden&&key==='live'){
  const pos=scroll.scrollTop;unmount();render(pos);toast('Nova poruka u obrani uživo.')
 }
}
function openPair(tool){
 if(ctx.imported||tool!=='live')return;
 if(D30.host?.rehearsal)return toggleRole();
 if(inReview())return toast('Za probu u dvije kartice otvori ogledni rad.');
 if(!saveAt(storageKey))return;
 const address=new URL(document.baseURI);address.search='';address.hash='';
 address.searchParams.set('studio','live');address.searchParams.set('pair',ctx.teacher?'student':'teacher');
 if(ctx.host==='mentor'||D30.host.edition)address.searchParams.set('edition',D30.host.edition||ctx.version.replace(/[^\d]/g,''));
 const holder=document.createElement('div');
 holder.innerHTML='<a target="_blank" rel="noopener noreferrer" href="?'+h(address.searchParams.toString())+'"></a>';
 const link=holder.firstElementChild;document.body.append(link);link.click();link.remove();
 toast('Druga uloga otvara se u novoj kartici. Ako je blokirana, promijeni ulogu ovdje.')
}

let pendingFirstText=null;
function unmount(){pendingFirstText=null;if(typeof cleanup==='function')cleanup();cleanup=null}
// An imported document has its own transient UI. It cannot consume or replace
// unsent drafts from the teacher's current submission, even if block IDs match.
let sourceView=null;
function forgetPacket(){
 mem.delete(storageKey);
 snapshots.delete(storageKey);
}
function previewPacket(packet){
 if(ui.$portable)forgetPacket();
 else {
  delete ui.packet;
  sourceView={ui,selected,scopeKey};
 }
 ui={$portable:{...packet,key:'p.'+uid()},packet};
 go('reader',{block:packet.selected});
}
function restoreSource(){
 forgetPacket();
 ui={};
 if(sourceView?.scopeKey===D30.host.scope()){
  ui=sourceView.ui;
  selected=sourceView.selected;
 }
 sourceView=null;
}
function releasePacket(){
 restoreSource();
 go('home');
}
function close(){
 if(!shell||shell.hidden)return;
 unmount();shell.hidden=true;document.getElementById('app').inert=false;
 // Discard the temporary copy, not the unsent drafts of the original review.
 if(ui.$portable)restoreSource();
 notice.hidden=true;
 D30.onExit?.();
 if(oldFocus?.isConnected)oldFocus.focus({preventScroll:true});else document.querySelector('.d30-entry')?.focus({preventScroll:true});
}
function jump(id){
 if(ctx.imported)return go('reader',{block:id});
 const b=ctx.blocks.find(x=>x.id===id);if(!b)return toast('Odlomak više nije dostupan.');
 close();D30.host.jump(b);
}
function pick(id){if(ctx.blocks.some(b=>b.id===id))ctx.selected=selected=id}
function toggleRole(){
 if(inReview())return toast('Obje uloge možeš isprobati na oglednom radu.');
 const y=scroll.scrollTop;unmount();D30.host.toggleRole();render(y);toast(ctx.teacher?'Prikaz nastavnika':'Prikaz studenta');
}
function go(k='home',a={}){
 if(!screens.has(k))return toast('Alat nije dostupan.');
 unmount();key=k;args=a||{};
 if(args.block)selected=args.block;
 render(0,true);
}
function redrawFirstText(view,refresh){
 if(ctx!==view||shell.hidden||!head.querySelector('#d-teacher[hidden]')||window.getSelection()?.isCollapsed===false)return;
 const focused=document.activeElement,heading=focused?.id==='d30-title',teacher=focused===head.querySelector('[data-sys=teacher]');
 // A tool that owns a draft can restore it and its caret across a redraw.
 if(typeof refresh==='function'){
  refresh();
  if(heading)shell.querySelector('#d30-title')?.focus({preventScroll:true});
  if(teacher)head.querySelector('[data-sys=teacher]').focus({preventScroll:true});
  return;
 }
 if(shell.contains(focused)&&!heading&&!teacher&&focused!==scroll)return;
 const y=scroll.scrollTop;
 unmount();
 render(y,heading);
 if(teacher)head.querySelector('[data-sys=teacher]').focus({preventScroll:true});
}
function firstText(){
 if(shell.hidden||!ctx.privateReview||ctx.imported||ctx.blocks.length)return;
 // A tool can update options in place, or request a redraw for an idle view.
 // Keep an active selection, the directory, and any open teacher menu intact.
 const model=D30.host.read();
 if(model.key!==ctx.key||!model.blocks.length)return;
 for(const replay of head.querySelectorAll('[data-sys=work-replay],[data-sys=replay]'))replay.disabled=false;
 const refresh=screens.get(key)?.firstText?.(ctx,model);
 // Forms keep their original context while a teacher types. Sync the entire
 // reading model after the tool has compared its old and new options.
 Object.assign(ctx,model);
 const label=head.querySelector('.d-file');
 if(label&&key!=='blind'&&key!=='peer')label.replaceChildren(model.title,label.querySelector('span'));
 const practice=head.querySelector('[data-sys=rehearse]');
 if(practice)practice.hidden=false;
 // Tools that populated their own pickers skipped render(). Set the same
 // toolbar target as a fresh open without linking anything in the form.
 if(ctx.blocks.length&&!ctx.selected){
  pick(ctx.blocks[0].id);
  head.querySelector('[data-sys=comment]').hidden=false;
 }
 const waiting=root.querySelector('[data-await-first-text]')||
   (root.querySelector('.d-empty')&&!root.querySelector('input,textarea,select,button,[contenteditable]'));
 if(key!=='home'&&(refresh??waiting)){
  if(head.querySelector('#d-teacher:not([hidden])'))pendingFirstText={view:ctx,refresh};
  else redrawFirstText(ctx,refresh);
 }
 toast('Stigao je prvi odlomak rada.');
}
function open(k='home',a={}){
 if(!shell.hidden)return go(k,a);
 D30.onEnter?.();oldFocus=document.activeElement;anchor=D30.host.prepare();quote=anchor.quote||'';
 const m=D30.host.read();
 if(scopeKey!==m.key){scopeKey=m.key;ui={}}
 selected=anchor.id||m.blocks[0]?.id||'';
 document.getElementById('app').inert=true;shell.hidden=false;
 go(k,a);
}
function context(){
 const base=D30.host.read(),p=ui.$portable;
 const model=p?{...base,...p,imported:true,canEdit:false,frozen:true,demo:false,author:'',mentor:'',sources:[],rules:[],history:[],workTitles:[p.title]}:base;
 const k=storageKey='ductura.studio30.v1.'+(p?p.key:base.key);
 const data=dataFor(k);data.events??=[];
 const canWrite=()=>!!model.canEdit&&!model.imported;
 const actions={record:(title,detail,block)=>noteDecision(data,model.teacher,title,detail,block),events:data.events,openPair,
 privateReview:inReview(), previewPacket:inReview()?previewPacket:null, comment:inReview()&&!p?D30.host.comment:null,
 applyDraft:(...params)=>canWrite()&&D30.host.applyDraft(...params),
 insertAfter:(...params)=>canWrite()&&D30.host.insertAfter(...params),park:(...params)=>canWrite()&&D30.host.park(...params)};

 if(!model.blocks.some(b=>b.id===selected))selected=model.blocks[0]?.id||'';
 // Local file previews are UI state. They must not send a notebook save
 // or wait for a server acknowledgement before reporting a parsing error.
 const redraw=()=>{
  if(k!==storageKey||shell.hidden)return;
  const y=scroll.scrollTop;unmount();render(y)
 };
 return {...model,...actions,root,data,ui,selected,quote:p?'':quote,args,save:msg=>saveAt(k,msg),redraw,refresh:msg=>{
  if(k!==storageKey||shell.hidden)return;
  saveAt(k,msg);redraw();
 },go,pick,jump,toggleRole,uid,now,toast,anchor,close,replace:(...params)=>!!model.canEdit&&D30.host.replace(...params)}
}
const navLink=(t,active=false)=>`<button type="button" data-dgo="${t.id}" ${active?'aria-current="page"':''}>${icon(t.icon,17)}<span>${t.title}</span></button>`;
// Signed-only actions belong to the teacher menu of the current tool.
// Keep each command in its screen action handler, including its access checks.
function teacherTool(tool,c){
 if(c.imported||!c.teacher)return '';
 const toolMenu=screens.get(tool)?.teacherTool;
 if(toolMenu)return toolMenu(c);
 const importer=!c.data.research?.sets?.length&&!c.ui.ev?.importing?['ev-new-table','Plus','Uvezi tablicu']:null;
 const entry={
  rubric:['as-assessment-info','ClipboardPenLine','Privatnost i samoprocjena'],
  map:['rg-node','Plus','Dodaj na kartu'],
  tags:['rg-new-tag','Plus','Označi odlomak'],
  hypotheses:['rg-review-add','Plus','Označi hipotezu'],
  values:importer,
  evidence:importer,
  peer:['as-peer-assignment','Users','Upravljaj recenzijama zadatka'],
  portfolio:['cc-portfolio-open','ArrowUpRight','Otvori podijeljene osvrte'],
  coMentor:['cc-pair-open','Users','Dogovor s drugim nastavnikom'],
  voice:['sharedVoice','Headphones','Podijeljene snimke'],
  slides:c.ui.committee?.editSlide||c.ui.committee?.present?null:
    !c.data.slides?.items?.length?['cm-add','PenLine','Sastavi slajd']:
    c.ui.committee?.slideReview?['cm-slide-mode','PenLine','Uređivanje i bilješke']:
    ['cm-slide-mode','Play','Pregled bez bilješki'],
  charts:['sc-evidence','Table2','Podaci i dokazi'],
  calculations:['sc-evidence','Table2','Podaci i dokazi']
 }[tool];
 if(!entry)return '';
 const [cmd,symbol,label]=entry;
 return `<button type="button" data-do="${cmd}">${icon(symbol,17)} ${label}</button>`;
}
function render(y=0,fresh=false){
 ctx=context();
 const item=find(key),masked=key==='blind'||key==='peer',home=key==='home';
 head.innerHTML=`<button type="button" class="d-return" data-sys="close" aria-label="Natrag na rad">${icon('ArrowLeft',19)}<span>Na rad</span></button><button type="button" data-dgo="home" class="d-logo"><img src="swallow.svg" alt="" width="31">Studio</button>
 <div class="d-file">${masked?'Anonimni prikaz':h(ctx.title)}<span>${h(ctx.version)}</span></div>
 ${inReview()&&!ctx.imported&&!masked?`<button type="button" class="d-work-replay" data-sys="work-replay" aria-haspopup="dialog" aria-label="Reprodukcija rada" ${ctx.blocks.length?'':'disabled'}>${icon('Play',15)}<span>Reprodukcija</span></button>`:''}
 ${inReview()?`<button type="button" class="d-role" data-sys="teacher" aria-expanded="false" aria-controls="d-teacher" title="Alati nastavnika">${icon('GraduationCap',17)}<span>Nastavnik</span>${icon('GitCompareArrows',15)}</button>
 <div id="d-teacher" class="d-teacher d-card" hidden>
   <div class="d-note">Bilješke su privatne. Slanje komentara potvrđuješ zasebno.</div>
   <div class="d-note" data-save-label></div>
   ${key==='pdf'?'<div class="d-note">PDF je dostupan do ponovnog učitavanja. Nakon toga uz spremljene oznake ponovno poveži izvornik s uređaja.</div>':''}
   ${teacherTool(key,ctx)}
   ${ctx.imported?'':key==='writing'&&ctx.blocks.length
    ?'<button type="button" data-do="wr-replay" aria-haspopup="dialog">'+icon('Play',17)+' Reprodukcija odlomka</button>'
    :'<button type="button" data-sys="replay" aria-haspopup="dialog">'+icon('Play',17)+' Reprodukcija</button>'}
   <button type="button" data-sys="comment">${icon('MessageCircle',17)} Komentar studentu</button>
   ${!ctx.imported&&D30.host.rehearse?'<button '+(ctx.blocks.length?'':'hidden ')+'type="button" data-sys="rehearse" aria-haspopup="dialog">'+icon('BookOpen',17)+' Vježba na kopiji predaje</button>':''}
   <button type="button" data-sys="example">${icon('GitCompareArrows',17)} Ogledni rad s obje uloge</button>
   <button type="button" data-sys="native">${icon('GraduationCap',17)} Alati aplikacije</button>
 </div>`:` <button type="button" class="d-role" data-sys="role" title="Promijeni ulogu" aria-label="Prikaz ${ctx.teacher?'nastavnika':'studenta'}. Promijeni ulogu">${icon(ctx.teacher?'GraduationCap':'UserRound',17)}<span>${ctx.teacher?'Nastavnik':'Student'}</span>${icon('GitCompareArrows',15)}</button>`}
 <button type="button" class="d-x" data-sys="close" aria-label="Zatvori Studio">${icon('X',20)}</button>`;
 shell.classList.toggle('d-home',home);
 rail.innerHTML=`<button data-dgo="home" class="d-toplink">${icon('LayoutGrid',18)} Svi alati</button>${groups.map(([group,i,sub],g)=>`<details ${g===item?.g?'open':''}><summary>${icon(i,17)}${group}${icon('ChevronDown',14)}</summary><div>${sub.map(([id])=>navLink(find(id),key===id)).join('')}</div></details>`).join('')}`;
 const title=home?'Studio':key==='reader'?'Preneseni rad':item?.title;
 shell.querySelector('.d-intro').innerHTML=`${ctx.imported?`<div class="d-tray d-between"><span>Prenesena kopija · bilješke traju do izlaska iz Studija</span><button data-sys="release">Povratak na izvorni rad</button></div>`:''}${home?'':`<div class="d-path"><button data-dgo="home">${icon('LayoutGrid',15)} Svi alati</button>${icon('ChevronRight',13)} <span>${item?.group||'Prijenos'}</span></div><h1 tabindex="-1" id="d30-title">${h(title)}</h1><p>${item?.desc||'Tekst je izdvojen iz izvornog pregleda.'}</p>`}`;
 const tool=screens.get(key);
 root.innerHTML=tool.render(ctx);
 if(inReview()){
  // Role previews run in isolation. It cannot change the viewer of a submission.
  for(const control of root.querySelectorAll('[data-do="as-toggle"],[data-do="mn-role"],[data-do="cc-role"],[data-do="cm-role"],[data-do="role"]')){
   control.dataset.sys='preview';
   control.title='Isprobaj u zasebnoj vježbi';
   control.setAttribute('aria-haspopup','dialog');
  }
  for(const control of root.querySelectorAll('[data-do="cm-pair"],[data-do="pair"]'))control.hidden=true;
  const intro=shell.querySelector('.d-intro');
  intro.insertAdjacentHTML('afterbegin','<div hidden class="d-note d-between" data-save-warning><span role="status" data-sync></span><button hidden data-sys="retry">Ponovi spremanje</button></div>');
  head.querySelector('[data-sys=comment]').hidden=!!ctx.imported||!ctx.selected;
  D30.host.status();
 }
 if(!inReview()&&home&&ctx.host==='mentor'&&!ctx.teacher&&!ctx.imported){
  const hero=root.querySelector('.d-hero .d-row');
  if(hero)hero.insertAdjacentHTML('afterbegin','<a class="d-btn" href="./draft.html?edition='+h(ctx.version.slice(1))+'">Otvori nacrt za pisanje</a>');
 }
 cleanup=tool.mount?.(ctx);
 scroll.scrollTop=y;
 if(fresh){
  const heading=shell.querySelector('#d30-title');
  // The hero is hidden when Studio opens on a selected quotation.
  (heading?.getClientRects().length?heading:shell.querySelector('.d-return')).focus({preventScroll:true});
 }
}
function boot(){
 window.addEventListener?.('storage',receivePair);
 const trigger=()=>{
  const area=document.querySelector('#head .headActions,#head .head-actions');
  if(area&&!area.querySelector('[data-studio]'))area.insertAdjacentHTML('afterbegin',`<button type="button" class="d30-entry" data-studio="home" title="Otvori Studio" aria-label="Otvori Studio">${icon('Waypoints',17)}<span>Studio</span></button>`);
 };
 trigger();new MutationObserver(trigger).observe(document.querySelector('#head'),{childList:true});
 document.body.insertAdjacentHTML('beforeend',`<section class="d30" role="dialog" aria-modal="true" aria-label="Ductura Studio" hidden><div class="d-head"></div><div class="d-floor"><nav class="d-rail" aria-label="Alati Studija"></nav><div class="d-scroll" tabindex="-1"><div class="d-wrap"><div class="d-intro"></div><div class="d-content"></div></div></div></div><div hidden role="status" class="d-toast"></div></section>`);
 shell=document.querySelector('section.d30');root=shell.querySelector('.d-content');scroll=shell.querySelector('.d-scroll');notice=shell.querySelector('.d-toast');head=shell.querySelector('.d-head');rail=shell.querySelector('.d-rail');
 document.addEventListener('mousedown',e=>{if(e.target.closest('[data-studio]'))e.preventDefault()},true);
 document.addEventListener('click',e=>{const b=e.target.closest('[data-studio]');if(!b)return;e.stopPropagation();e.preventDefault();open(b.dataset.studio,b.dataset.dblock?{block:b.dataset.dblock}:{})},true);
 function teacherMenu(show){
  const button=head.querySelector('[data-sys=teacher]'),menu=head.querySelector('#d-teacher');
  if(!menu)return;
  menu.hidden=!show;
  button.setAttribute('aria-expanded',String(show));
  if(!show&&pendingFirstText){
   // Let Escape restore focus or a selected command change screens first.
   const {view,refresh}=pendingFirstText;
   pendingFirstText=null;
   queueMicrotask(()=>redrawFirstText(view,refresh));
  }
 }
 shell.addEventListener('focusin',e=>{
  if(inReview()&&!e.target.closest('#d-teacher,[data-sys=teacher]'))teacherMenu(false);
 });
 shell.addEventListener('click',e=>{
  e.stopPropagation();
  if(inReview()&&!e.target.closest('#d-teacher,[data-sys=teacher]'))teacherMenu(false);
  const el=e.target.closest('[data-do],[data-sys],[data-dgo]');if(!el||el.disabled)return;e.preventDefault();
  const {sys,dgo}=el.dataset;
  if(sys==='close')return close();
  if(sys==='teacher')return teacherMenu(el.getAttribute('aria-expanded')!=='true');
  if(sys==='role')return toggleRole();
  if(sys==='preview'&&inReview())return D30.host.example(key,el,!ctx.imported&&ctx.selected);
  if(sys==='rehearse'&&inReview()&&!ctx.imported){
   teacherMenu(false);
   return D30.host.rehearse(key,ctx.selected);
  }
  if(sys==='example')return D30.host.example(find(key)?.id,el);
  if(sys==='retry')return D30.host.retry();
  if(sys==='work-replay'&&inReview()&&!ctx.imported)return D30.host.replay(ctx.selected,el);
  if(sys==='replay'&&inReview()&&!ctx.imported)return D30.host.replay(ctx.selected);
  if(sys==='comment')return D30.host.comment(ctx.selected);
  if(sys==='native')return D30.host.nativeTools();
  if(sys==='release'&&ui.$portable)return releasePacket();
  if(dgo)return go(dgo,el.dataset.dblock?{block:el.dataset.dblock}:el.hasAttribute('data-on-selection')?{block:ctx.selected}:{});
  if(inReview()&&el.closest('#d-teacher')&&
     (el.hasAttribute('data-close-menu')||['ev-new-table','rg-node','rg-new-tag','rg-review-add'].includes(el.dataset.do))){
   teacherMenu(false);
   head.querySelector('[data-sys=teacher]').focus();
  }
  screens.get(key)?.action?.(ctx,el.dataset.do,el,e);
 });
 shell.addEventListener('keydown',e=>{
   e.stopPropagation();if(e.defaultPrevented)return;
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();go('home');root.querySelector('[type=search]')?.focus();return}
   if(e.key==='Escape'&&head.querySelector('#d-teacher:not([hidden])')){
    e.preventDefault();teacherMenu(false);head.querySelector('[data-sys=teacher]').focus();return;
   }
   if(e.key==='Escape'){e.preventDefault();if(key==='home')close();else go('home')}
   if(e.key==='Tab'){const list=[...shell.querySelectorAll('button:not(:disabled),[href],input:not(:disabled),select,textarea,summary,[tabindex="0"]')].filter(n=>n.getClientRects().length);
    if(!list.length)return;
    if(e.shiftKey&&document.activeElement===list[0]){e.preventDefault();list.at(-1).focus()}
    else if(!e.shiftKey&&document.activeElement===list.at(-1)){e.preventDefault();list[0].focus()}}
 });
 for(const type of ['keyup','input','change','submit','pointerdown','mouseup','dblclick','paste','drop'])shell.addEventListener(type,e=>e.stopPropagation());
}
function shortcut(){
 return `<button type="button" class="d30-context" data-studio="home" title="Studio uz označeni tekst" aria-label="Studio uz označeni tekst">${icon('Waypoints',17)}<span>Studio</span></button>`
}
// Both mentor hosts expose the same immutable reading model. IDs and
// permissions are supplied by the host, never inferred from example data.
function mentorModel({key,title,version,history,chapters,sources,indexItems=[],teacher=true,demo=false,author='',mentor=''}){
 const sections=chapters.map(({id,title,depth=0,blocks})=>Object.freeze({
  id,title,depth,blocks:Object.freeze(blocks.map(b=>Object.freeze({
   id:b.id,chapter:id,heading:title,text:b.text,caption:'',kind:'p'
  })))
 }));
 return Object.freeze({
  host:'mentor',key,teacher,canEdit:false,frozen:true,demo,title,version,author,mentor,
  chapters:Object.freeze(sections),blocks:Object.freeze(sections.flatMap(section=>section.blocks)),
  history:Object.freeze(history),sources:Object.freeze(sources),indexItems:Object.freeze(indexItems),
  rules:Object.freeze([]),workTitles:Object.freeze([title])
 });
}
window.D30={mentorModel,download,toast,memory:(scope)=>dataFor('ductura.studio30.v1.'+scope),saveScope:(scope)=>saveAt('ductura.studio30.v1.'+scope),shortcut,register,h,icon,button,field,select,box,entries,groups,open,boot,close,firstText};
})();
