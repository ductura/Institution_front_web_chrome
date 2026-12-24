(()=>{
'use strict';
const M=FolioModel,h=esc,$=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],flow=$('#flow'),article=$('#material'),side=$('#rail'),popup=$('#popup'),float=$('#float');
const I=(k,s=18)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[k]||GLYPHS.FileText}</svg>`;
const B=(id,label,icon='',cls='soft',attrs='')=>btn(id,(icon?I(icon):'')+label,cls,'',attrs);
const IB=(a,i,t,s=18,c='')=>btn(a,I(i,s),'icon-btn '+c,t);
const H=(name,v)=>`<div class="fr-pair"><span>${name}</span><strong>${v}</strong></div>`;
const small=()=>matchMedia('(max-width:980px)').matches, short=n=>String(n).padStart(2,'0');
let mem=false,dirty=false,infoTimer,drawerOpener,returnFocus,anchor,editing=null,oldText='',draftType='personal',query='',highlight=null,flashTimer,active=0,mode='read',panel='contents',filter='open',diffOnly=true,prevMark=null;
function read(k){try{return JSON.parse(localStorage.getItem(k))}catch{mem=true;return null}}
const orig=read('ductura-review-demo-2026.12.v1');
let data=orig&&Array.isArray(orig.comments)&&Array.isArray(orig.submissions)?orig:seed();
try{prepareDemo(data,!!orig)}catch{data=prepareDemo(seed())}
const urlParams=new URLSearchParams(location.search);
const version=seq().includes(+urlParams.get('v'))&&+urlParams.get('v')>=3?+urlParams.get('v'):latest();
let from=version-1;
const storageName='ductura.student-submitted.v1.lana.'+version;
const d=Object.assign(M.make(),read(storageName)||{});
let look=Object.assign({theme:data.theme||'dark',paper:data.paper||'light',size:100,sans:false},read('ductura.final-look')||{});
function save(local=false){
 try{if(local)localStorage.setItem('ductura.final-look',JSON.stringify(look));else{
 const other=read(storageName);
 if(other&&other.edited>d.edited){dirty=true;return message('Pregled je promijenjen u drugoj kartici. Osvježi prikaz prije nastavka.',true)}
 d.edited=Date.now();localStorage.setItem(storageName,JSON.stringify(d))}mem=false}
 catch{mem=true}
 if(mem)message('Bilješke ostaju samo u otvorenoj kartici.',true)
 return !mem&&!dirty
}
function message(text,sticky=false){
 const el=$('#notice');clearTimeout(infoTimer);el.textContent=text;
 if(!sticky)infoTimer=setTimeout(()=>el.textContent='',2950)
}
const comments=()=>data.comments.filter(x=>x.version===version);
const unresolved=()=>comments().filter(x=>!x.resolved);
const linked=id=>unresolved().filter(c=>anchors(c).some(a=>a.block===id&&validAnchor(a)));
const finalDone=()=>!!d.published&&!M.different(d,version);
const completed=i=>d.read.includes(i);
function theme(){
 const html=document.documentElement;
 html.dataset.theme=look.theme;html.dataset.paper=look.paper;
 html.style.setProperty('--reading-size',look.size/100);
 html.classList.toggle('sanserif',look.sans)
}
function mast(){
 const done=finalDone();
 $('#mast').innerHTML=`<div class="fr-brand">${btn('menu','<img width="34" height="31" alt="" src="../swallow.svg"><span>Ductura</span>','fr-logo','Izbornik Ducture')}<i></i><span>Predani rad</span></div>
 <nav aria-label="Prikazi rada">${[['read','Cijeli rad','BookOpen'],['diff','Usporedba','Columns2'],['receipt','O predaji','FileCheck2']].map(([m,t,i])=>B('view:'+m,t,i,'fr-nav',m===mode?'aria-current="page"':'')).join('')}</nav>
 <div class="fr-actions">${IB('exports','Download','Preuzmi ili ispiši',19)}
 ${B('review',done?'Pregled završen':'Završni osvrt',done?'CircleCheck':'Feather','primary fr-mainact')}
 ${IB('menu','Menu','Više mogućnosti',21,'fr-phone')}</div>`;
 $('#pocket').innerHTML=`${[['contents','Sadržaj','ListTree'],['remarks','Komentari','MessagesSquare'],['notes','Bilješke','NotebookPen'],['info','Predaja','FileCheck2']].map(([a,t,i])=>B('panel:'+a,t,i,'fr-navitem')).join('')}`;
}
function bar(){
 const full=document.body.classList.contains('fr-full');
 $('#bar').innerHTML=`<div class="fr-metabar">${mode==='read'?I('LockKeyhole',15)+'<strong>Verzija '+version+'</strong>'+M.words(version)+' riječi<span class="fr-ext">'+chapters.length+' poglavlja</span>':B('view:read','Cijeli rad','BookOpen','quiet')+'<span> / </span>'+(mode==='diff'?'Usporedba':'O predaji')}</div><div class="fr-row">
 ${mode==='read'?IB('bookmark',d.place?'BookmarkCheck':'Bookmark',d.place?'Nastavi čitati ili promijeni oznaku':'Označi mjesto za nastavak',18,d.place?'fr-gold':'')+IB('search','Search','Pronađi u radu')+btn('appearance','Aa','icon-btn fr-aa','Postavke čitanja'):IB('appearance','SunMoon','Postavke čitanja')}
 ${IB('focus',full?'Minimize':'Maximize',full?'Izađi iz fokusa':'Čitanje bez ometanja',17)}</div>`
}
const cover=()=>`<header class="fr-cover"><div class="fr-inkprint"></div><div class="fr-imprint"><div class="fr-eyebrow"><em></em> Diplomski rad</div>
<h1>Politička participacija<br class="fr-break"> mladih u digitalnom dobu</h1>
<div class="fr-who"><span class="fr-monogram">LH</span><span><b>${h(student)}</b><small>Fakultet političkih znanosti</small></span></div></div></header>`;
function markText(id){
 const tx=content(id,version),n=d.notes.filter(n=>n.block===id&&validAnchor(n));
 const focus=highlight?.block===id&&validAnchor(highlight)?highlight:null;
 const ranges=[...n,focus].filter(Boolean);
 const points=[...new Set([0,tx.length,...ranges.flatMap(z=>[z.start,z.end])])].sort((a,b)=>a-b);
 return points.slice(1).map((b,j)=>{
 const a=points[j],part=h(tx.slice(a,b)),inRange=z=>z&&z.start<=a&&b<=z.end;
 if(inRange(focus))return '<mark class="fr-hit">'+part+'</mark>';
 const k=n.find(inRange);
 return k?`<mark data-note="${k.id}" class="fr-${k.type}">${part}</mark>`:part
 }).join('')
}
function para(id){
 const notes=d.notes.filter(n=>n.block===id),voices=linked(id),sel=highlight?.block===id;
 const icon=notes.length?'NotebookPen':voices.length?'MessageSquareText':'Plus';
 return `<div class="fr-para${sel?' targeted':''}" id="para-${id}"><p data-p="${id}">${markText(id)}</p>
 <div class="fr-margin">${btn('at:'+id,I(icon,16)+(voices.length+notes.length>1?'<span>'+(voices.length+notes.length)+'</span>':''),'fr-pin '+(notes.length?'is-note':voices.length?'is-voice':'empty'),(notes.length||voices.length?'Bilješke i komentari':'Dodaj bilješku')+', '+blockName(id))}</div></div>`
}
const label=i=>(i<6?(i+1)+'. ':'')+chapters[i].title;
function endChapter(i){
 const ok=completed(i);
 return `<div class="fr-end">${B('read:'+i,ok?'Pročitano':'Označi kao pročitano',ok?'CircleCheck':'Circle','fr-endmark'+(ok?' on':''),'aria-pressed="'+ok+'"')}
 ${i===6?B('review','Završni osvrt','Feather','fr-endmark'):''}</div>`
}
function manuscript(){
 article.className='fr-sheet';
 article.innerHTML=cover()+`<div class="fr-blocks">${chapters.map((c,i)=>`<section class="fr-chapter" id="part-${i}" data-ch="${i}"><header><h2>${label(i)}</h2>${IB('note:'+c.blocks[0][0],'SquarePen','Bilješka uz poglavlje '+c.title,18)}</header>
 ${c.blocks.filter(([id])=>content(id,version)).map(([id])=>para(id)).join('')}${endChapter(i)}</section>`).join('')}
 <footer class="fr-colophon"><img src="../swallow.svg" width="23" alt="">Kraj rada</footer></div>`
}
function jump(node,offset=27){
 if(!node)return;
 let v=flow.scrollTop+node.getBoundingClientRect().top-flow.getBoundingClientRect().top-offset;
 flow.scrollTop=Math.max(0,v)
}
function locateAnchor(a){
 if(!a||!validAnchor(a))return message('Odabrani dio nije dostupan u ovoj verziji.');
 prevMark=mode==='read'&&a.block!==closestPassage()?closestPassage():null;
 hideAside();if(popup.open)popup.close();
 if(mode!=='read')view('read',false);
 highlight=a;manuscript();active=block(a.block)?.section??0;positionSide();
 const el=$('#para-'+a.block);if(prevMark&&prevMark!==a.block)offerBack(prevMark);jump(el?.querySelector('.fr-hit')||el,Math.min(142,flow.clientHeight*.26));
 clearTimeout(flashTimer);flashTimer=setTimeout(()=>{if(highlight===a){highlight=null;el?.classList.remove('targeted');const p=el?.querySelector('[data-p]');if(p&&!getSelection()?.toString())p.innerHTML=markText(a.block)}},6700)
}
let timeoutBack;
function offerBack(id){
 const back=$('#return-spot');clearTimeout(timeoutBack);
 back.innerHTML=B('backTo:'+id,'Natrag: '+h(chapterName(id)),'Undo2','secondary');
 timeoutBack=setTimeout(()=>back.replaceChildren(),7700);
}
function closestPassage(){
 const frame=flow.getBoundingClientRect(),steps=all('#material [data-p]');
 const first=steps.find(n=>n.getBoundingClientRect().bottom>=frame.top+Math.min(90,frame.height*.15))||steps.at(-1);
 return first?.dataset.p
}
function bookmark(){
 const saved=block(d.place),here=closestPassage();
 const excerpt=id=>'<span class="fr-tag">'+h(chapterName(id))+'</span><blockquote class="fr-quote">'+h(content(id,version))+'</blockquote>';
 if(!here)return;
 dlg('Mjesto za nastavak','<div class="fr-stack">'+(saved?excerpt(saved.id)+B('resume','Nastavi čitati','BookOpen','primary'):'')+
 (here!==saved?.id?'<b>Trenutačni odlomak</b>'+excerpt(here)+B('mark:'+here,saved?'Premjesti oznaku ovamo':'Označi ovo mjesto','BookmarkPlus',saved?'secondary':'primary'):'')+
 '<small class="fr-fine">Oznaka je vidljiva samo tebi na ovom uređaju.</small></div>',(saved?B('unmark','Ukloni oznaku','BookmarkMinus','quiet'):'')+B('dismiss','Zatvori','','soft'))
}
function goChapter(i){
 hideAside();if(popup.open)popup.close();$('#return-spot').replaceChildren();
 if(mode==='receipt'||(mode==='diff'&&!$('#part-'+i)))view('read',false);
 highlight=null;active=i;positionSide();i===0?flow.scrollTop=0:jump($('#part-'+i),9);
}
function positionSide(){
 all('.fr-tocrow').forEach((el,i)=>{el.classList.toggle('is-current',i===active);const btn=el.querySelector('button');if(i===active)btn.setAttribute('aria-current','location');else btn.removeAttribute('aria-current')})
}
function syncChapter(){
 if(mode==='receipt')return;
 let n=0,top=flow.getBoundingClientRect().top;
 all('[data-ch]').forEach(x=>{if(x.getBoundingClientRect().top<=top+Math.min(160,flow.clientHeight*.33))n=+x.dataset.ch});
 if(flow.scrollTop>0&&flow.scrollTop+flow.clientHeight>=flow.scrollHeight-4)n=+(all('[data-ch]').at(-1)?.dataset.ch||0);
 if(n!==active){active=n;positionSide()}
}
function readChapter(i){
 let before=completed(i);
 d.read=before?d.read.filter(n=>n!==i):[...d.read,i];save();
 const end=$('#part-'+i+' .fr-end');if(end)end.outerHTML=endChapter(i);
 renderSide();
 message(before?'Uklonjena je oznaka čitanja.':d.read.length===chapters.length?'Sva su poglavlja pročitana.':chapters[i].title+', pročitano')
}
function receiptCard(){
 return `<section class="fr-proof">
 <div class="fr-between"><h2>Predaja</h2><span class="fr-status">${I('CircleCheck',15)} Predano</span></div>
 <div class="fr-dateline">${I('CalendarDays',16)} ${h(M.timeOf(version))}</div>
 <div class="fr-timeline">${[version-2,version-1,version].map((n,j)=>btn(j===2?'view:receipt':'compare:'+n,`<b>V${n}</b><i></i><small>${h(shortDates[n-1])}</small>`,j===2?'final':'',j===2?'Otvori potvrdu predaje':'Usporedi V'+n+' s predanom verzijom')).join('')}</div>
 </section>`
}
function toc(){
 return `<div class="fr-toc">${chapters.map((c,i)=>{
 const done=completed(i);
 return `<div class="fr-tocrow${i===active?' is-current':''}">
 ${btn('jump:'+i,`<span class="fr-num">${i===6?I('BookMarked',15):short(i+1)}</span><span>${c.title}</span>`,'fr-chlink','',i===active?'aria-current="location"':'')}
 ${btn('read:'+i,I(done?'CircleCheck':'Circle',17),'fr-check'+(done?' done':''),(done?'Ukloni oznaku čitanja':'Označi kao pročitano')+', '+c.title,'aria-pressed="'+done+'"')}</div>`}).join('')}</div>
 <div class="fr-progress"><div class="fr-between"><span>Pročitano</span><b>${d.read.length} od ${chapters.length}</b></div>
 <div class="fr-track">${chapters.map((_,i)=>`<i class="${completed(i)?'done':''}"></i>`).join('')}</div></div>`
}
function commentBox(c){
 const a=anchors(c).find(validAnchor);
 return `<section class="fr-record"><div class="fr-between"><span class="fr-tag">${I(c.resolved?'CheckCheck':'MessagesSquare',15)} ${h(chapterName(c.block))}, ${c.resolved?'Riješeno':'Otvoreno'}</span></div>
 ${a?btn('remark:'+c.id,h(a.quote),'fr-quote'):''}<p>${h(c.body)}</p>
 ${(c.replies||[]).map(r=>`<p class="fr-reply"><strong>${r.role==='student'?'Studentica':'Nastavnik'}</strong> ${h(r.text)}</p>`).join('')}
 <div class="fr-row">${a?B('remark:'+c.id,'U radu','ScanText','quiet'):''}<a class="fr-link" href="../index.html?v=${version}&amp;komentar=${c.id}">${I('MessagesSquare',15)} Razgovor</a></div></section>`
}
function noteBox(n){
 return `<section class="fr-record"><div class="fr-between"><span class="fr-tag">${I(n.type==='personal'?'LockKeyhole':n.type==='question'?'Speech':'Feather',15)} ${M.types[n.type]}</span>
 ${IB('edit:'+n.id,'Pencil','Uredi bilješku',15)}</div>
 ${btn('locate:'+n.id,h(n.quote),'fr-quote')}<p>${M.escaped(n.text)}</p>
 <div class="fr-between"><small>${h(chapterName(n.block))}</small>${B('locate:'+n.id,'U radu','ScanText','quiet')}</div></section>`
}
function panelBody(){
 if(panel==='contents')return toc();
 if(panel==='notes')return `<div class="fr-stack">${B('new','Dodaj bilješku','Plus','secondary')}${d.notes.length?d.notes.map(noteBox).join(''):'<p class="fr-fine">Označi rečenicu u radu ili odaberi odlomak. Uz njega možeš spremiti privatnu bilješku, osvrt ili pitanje za obranu.</p>'}</div>`;
 if(panel==='remarks'){
 const rows=comments().filter(c=>filter==='all'||!c.resolved);
 return `<div class="fr-stack"><div class="fr-between">${B('filter:open','Otvoreni, '+unresolved().length,'','quiet '+(filter==='open'?'gold':''))}${B('filter:all','Svi, '+comments().length,'','quiet '+(filter==='all'?'gold':''))}</div>${rows.map(commentBox).join('')||'<p class="fr-fine">Nema otvorenih komentara za ovu verziju.</p>'}</div>`
 }
 return receiptCard()+B('view:receipt','Podaci i potvrda predaje','FileCheck2','secondary fr-w100')
}
function renderSide(){
 const pills=[['contents','Sadržaj'],['remarks','Komentari',unresolved().length],['notes','Bilješke',d.notes.length]];
 side.innerHTML=`<div class="fr-phone fr-dhead"><b>${panel==='info'?'O predaji':'Moj pregled'}</b>${IB('hideAside','X','Zatvori pregled')}</div>
 <div class="fr-wide">${receiptCard()}</div>
 <nav class="fr-side-tabs" aria-label="Pregled rada">${pills.map(([a,l,n])=>B('panel:'+a,l+(n?`<span>${n}</span>`:''),'','','aria-pressed="'+(a===panel)+'"')).join('')}</nav>
 <div class="fr-sidebody">${panelBody()}</div>
 <div class="fr-last">${B('preview','Prikaz studenta','Eye','soft')}${IB('menu','Ellipsis','Ostali alati')}</div>`;
}
function hideAside(){
 if(!side.classList.contains('shown'))return;
 side.classList.remove('shown');$('#veil').hidden=true;
 $('#return-spot').inert=false;$('#mast').inert=false;$('#reading').inert=false;$('#pocket').inert=false;
 if(drawerOpener?.isConnected)drawerOpener.focus({preventScroll:true})
}
function showPanel(k){
 panel=k;renderSide();
 if(small()){
 if(!side.classList.contains('shown'))drawerOpener=document.activeElement;
 side.classList.add('shown');$('#veil').hidden=false;
 $('#return-spot').inert=true;$('#mast').inert=true;$('#reading').inert=true;$('#pocket').inert=true;
 side.querySelector('[data-act=hideAside]').focus({preventScroll:true})
 }else document.body.classList.remove('fr-full');
}

function difference(){
 const ids=M.changed(from,version);
 const group=chapters.map((c,i)=>{
 let rows=c.blocks.filter(([id])=>!diffOnly||ids.some(b=>b.id===id)).map(([id])=>{
  const old=content(id,from),now=content(id,version);
  if(!old&&!now)return '';
  const pick=now?B('passage:'+id,'Otvori u radu','ScanText','fr-endmark'):'';
  const big=old.length*now.length>3200000;
  return `<div class="fr-differ"><p>${big?'<del>'+h(old)+'</del> <ins>'+h(now)+'</ins>':wordDiff(old,now)}</p>${pick}</div>`
 }).join('');
 return rows?`<section class="fr-chapter" id="part-${i}" data-ch="${i}"><h2>${label(i)}</h2>${rows}</section>`:''
 }).join('');
 article.className='fr-sheet fr-alt';
 article.innerHTML=`<div class="fr-eyebrow"><em></em> Poslane verzije</div><h1>Usporedba rada</h1>
 <div class="fr-row fr-wrap">${seq().filter(t=>t<version).map(t=>B('compare:'+t,'V'+t+' i V'+version,'','fr-option','aria-pressed="'+(t===from)+'"')).join('')}</div>
 <div class="fr-legend"><span><del>Uklonjeno</del> iz V${from}</span><span><ins>Dodano</ins> u V${version}</span></div>
 <div class="fr-between fr-wrap"><span>Izmijenjeni odlomci: ${ids.length}</span>${B('filterdiff','Samo razlike',diffOnly?'CircleCheck':'Circle','fr-endmark','aria-pressed="'+diffOnly+'"')}</div>
 ${group||'<p class="fr-caption">U ovim verzijama nema razlike u tekstu.</p>'}`
}
function receipt(){
 article.className='fr-sheet fr-alt';
 article.innerHTML=`<div class="fr-eyebrow"><em></em> Ogledni primjer</div><h1>Potvrda predaje</h1>
 <h2 class="fr-receipt-title">${h(title)}</h2>
 <div class="fr-details">${H('Autor',h(student))}${H('Ustanova','Fakultet političkih znanosti')+H('Vrsta rada','Diplomski rad')+H('Nastavnik',h(teacher))}${H('Datum predaje',h(M.timeOf(version)))}${H('Oznaka predaje','FPZG-2026-011-V'+version)}${H('Dokument',M.words(version)+' riječi, '+chapters.length+' poglavlja')+H('Stanje',I('LockKeyhole',16)+' Zaključana verzija '+version)}</div>
 <div class="fr-row fr-wrap">${B('proof','Preuzmi potvrdu','FileDown','fr-option')+B('text','Preuzmi rad','Download','fr-option')}</div>
 <section class="fr-records"><h2>Prilozi i izjava</h2><p>U ovom primjeru zasebna izjava i prilozi nisu dostupni. Potvrda je ogledna i nema službenu valjanost.</p>
 <h2>Poslane verzije</h2>${seq().filter(v=>v<=version).map(v=>`<div class="fr-pair"><span>V${v}, ${h(dates[v-1])}</span><b>${M.words(v)} riječi</b>${v===version?B('view:read','Čitaj','BookOpen','fr-endmark'):B('compare:'+v,'Usporedi','Columns2','fr-endmark')}</div>`).join('')}
 <h2>Prethodne konzultacije</h2><p>Uz ovu verziju rada imaš ${comments().length} komentara. Možeš ih pročitati i odgovoriti u kartici Komentari.</p>
 <div class="fr-row fr-wrap">${B('panel:remarks','Komentari','MessagesSquare','fr-option')}
 ${version===3?'<a class="fr-option" href="../index.html?prikaz=reprodukcija">'+I('CirclePlay')+' Reprodukcija</a>':''}</div>
 </section>`
}
function view(m,top=true){
 if(popup.open)popup.close();hideAside();float.hidden=true;mode=m;$('#return-spot').replaceChildren();
 mast();bar();if(m==='read')manuscript();else if(m==='diff')difference();else receipt();
 if(top)flow.scrollTop=0;syncChapter();if(panel==='info')panel='contents';renderSide()
}
function dlg(title,body,foot='',kind=''){
 if(!popup.open)returnFocus=document.activeElement;
 float.hidden=true;
 popup.className='fr-dialog '+kind;
 popup.innerHTML=`<div class="fr-dtop"><h2 id="modalHeading">${title}</h2>${IB('dismiss','X','Zatvori')}</div><div class="fr-dbody">${body}</div>${foot?`<div class="fr-dfoot">${foot}</div>`:''}`;
 if(!popup.open)popup.showModal();
 popup.querySelector('.fr-dbody').scrollTop=0;
 const focus=popup.querySelector('[data-first]')||popup.querySelector('button');focus?.focus({preventScroll:true})
}
popup.addEventListener('close',()=>{if(!popup.open&&returnFocus?.isConnected)returnFocus.focus({preventScroll:true})});
const paragraph=id=>M.quoted(id,version,0,content(id,version).length);
function atBlock(id){
 const list=d.notes.filter(n=>n.block===id),threads=linked(id);
 if(!threads.length&&!list.length)return edit(paragraph(id));
 dlg(h(chapterName(id))+', Uz tekst',`<div class="fr-stack">${list.map(noteBox).join('')}${threads.map(commentBox).join('')}</div>`,B('passage:'+id,'U radu','ScanText','soft')+B('note:'+id,'Dodaj bilješku','Plus','primary'))
}
function newNote(){
 const all=blocks.filter(b=>content(b.id,version));
 dlg('Odaberi odlomak',`<div class="fr-picker">${[...all.filter(b=>b.section===active),...all.filter(b=>b.section!==active)].map(b=>btn('note:'+b.id,`<strong>${h(chapterName(b.id))}</strong><span>${h(content(b.id,version))}</span>`,'fr-pick')).join('')}</div>`)
}
let newText='';
function edit(a,type='personal',n=null,txt){
 if(!a||!validAnchor(a))return message('Prvo odaberi tekst u predanoj verziji.');
 anchor={block:a.block,quote:a.quote,version,start:a.start,end:a.end};editing=n;draftType=type;newText=txt??n?.text??'';
 dlg(n?'Uredi bilješku':'Dodaj uz tekst',`<div class="fr-stack"><div class="fr-caption">${h(chapterName(a.block))}, V${version}</div><blockquote class="fr-quote">${h(a.quote)}</blockquote>
 <div class="fr-types">${Object.entries(M.types).map(([id,name])=>B('type:'+id,name,id==='personal'?'LockKeyhole':id==='question'?'Speech':'Feather','fr-type','aria-pressed="'+(id===type)+'"')).join('')}</div>
 <label class="fr-field">${type==='personal'?'Samo za mene':type==='question'?'Pitanje studentici':'Povratna informacija'}<textarea rows="4" id="entry" data-first placeholder="Upiši tekst…" maxlength="3200">${h(newText)}</textarea></label>
 <small class="fr-fine">${type==='personal'?'Ostaje u osobnim bilješkama i izostavlja se iz studentskog prikaza.':'Ulazi u nacrt završnog osvrta. Studentica će ga vidjeti nakon što zaključiš pregled u ovom primjeru.'}</small></div>`,
 (n?IB('erase','Trash2','Izbriši bilješku'):'')+B('dismiss','Odustani','','soft')+B('keep','Spremi bilješku','Check','primary',newText.trim()?'':'disabled'))
}
function keep(){
 const text=$('#entry').value.trim();if(!text||!anchor||!validAnchor(anchor))return;
 const note={...anchor,type:draftType,text,id:editing?.id||Date.now()};
 if(editing)d.notes=d.notes.map(n=>n.id===note.id?note:n);else d.notes.unshift(note);
 popup.close();panel='notes';getSelection()?.removeAllRanges();locateAnchor(note);renderSide();mast();$('#return-spot').replaceChildren();
 if(save())message(draftType==='personal'?'Privatna bilješka na ovom uređaju.':'Dodano u nacrt završnog osvrta.')
}
function showReview(){
 const packet=M.publicPreview(d,version),priv=d.notes.filter(n=>n.type==='personal').length;
 dlg('Završni osvrt',`<div class="fr-stack"><div class="fr-summarybadge">${I('BookCheck',22)}<span><b>${h(student)}, V${version}</b><small>Pročitana poglavlja, ${d.read.length} od ${chapters.length}</small></span></div>
 <label class="fr-field">Poruka studentici<textarea id="reflection" rows="5" maxlength="8000" placeholder="Što želiš istaknuti nakon čitanja rada?">${h(d.body)}</textarea></label>
 <div class="fr-fine" id="auto">${mem?'Nacrt je samo u ovoj kartici.':finalDone()?'Pregled je zaključen na ovom uređaju.':'Nacrt ostaje na ovom uređaju do potvrde pregleda.'}</div>
 <div class="fr-between"><strong>Uz tekst, ${packet.items.length}</strong>${B('new','Dodaj','Plus','quiet')}</div>
 ${d.notes.filter(n=>n.type!=='personal').map(noteBox).join('')}
 <div class="fr-fine">${I('LockKeyhole',15)} Privatne bilješke (${priv}) ostaju izvan osvrta. Ocjena se vodi u Merlinu ili Studomatu.</div></div>`,
 B('dismiss','Natrag na rad','','soft')+B('check','Pregledaj kao student','Eye','primary'),'fr-modalwide')
}
function preview(draft=false){
 const packet=draft?M.publicPreview(d,version):d.published;
 const ready=!!(packet&&(packet.body||packet.items.length));
 dlg(draft?'Provjera osvrta':'Prikaz studenta',`<div class="fr-stack">
 <div class="fr-proofread"><div class="fr-eyebrow"><em></em> ${draft?'Nacrt za studenticu':'Predana verzija '+version}</div><h3>${h(title)}</h3><span>${h(student)}, V${version}</span></div>
 <div class="fr-fine">${draft?'Ovako će se osvrt prikazati u primjeru. Potvrda ostaje na ovom uređaju. Nema slanja.':'Studentica vidi isti zaključani tekst, podatke o predaji i dosadašnje razgovore.'}</div>
 ${ready?`<h3>Završni osvrt, ${h(teacher)}</h3><p class="fr-letter">${M.escaped(packet.body)}</p>${packet.items.map(n=>`<div class="fr-record"><b>${M.types[n.type]}, ${h(chapterName(n.block))}</b><blockquote class="fr-quote">${h(n.quote)}</blockquote><p>${M.escaped(n.text)}</p></div>`).join('')}`:`<p>${draft?'Dodaj poruku, osvrt uz tekst ili pitanje za obranu.':'Završni osvrt još nije dostupan studentici.'}</p>`}
 ${draft?'':B('student','Pročitaj kao studentica','BookOpen','secondary')}</div>`,
 draft?B('review','Uredi','','soft')+(finalDone()?B('dismiss','Gotovo','Check','primary'):B('finish',d.published?'Ažuriraj osvrt':'Zaključi pregled','Check','primary',ready?'':'disabled')):(ready?B('shared','Preuzmi osvrt','FileDown','secondary'):'')+B('dismiss','Zatvori','','soft'),'fr-modalwide')
}
function finish(){
 if(read(storageName)?.edited>d.edited){
 dlg('Druga je kartica ažurirala pregled','<p>Prethodno potvrđeni osvrt ostaje neizmijenjen. Sačuvaj svoj tekst prije ponovnog otvaranja rada.</p><textarea aria-label="Nacrt" rows="5" readonly>'+h(d.body)+'</textarea>',B('dismiss','Natrag na rad','','soft'));return
 }
 if(!M.complete(d,version,new Date().toISOString()))return;
 const ok=save();mast();renderSide();
 dlg('Pregled zaključen',`<div class="fr-stack"><div class="fr-summarybadge">${I('CircleCheck',26)}<span><b>Osvrt za studenticu</b><small>${ok?'Dostupan u studentskom prikazu na ovom uređaju.':'Dostupan u ovoj kartici.'}</small></span></div><p>Predani rad ostaje zaključan. U ovom prototipu nitko ne prima poruku.</p>
 ${B('preview','Pogledaj prikaz studenta','Eye','secondary')}<a class="secondary fr-linkbtn" href="../index.html?studio=live&pair=teacher&edition=${version}">${I('Speech')} Otvori obranu uživo</a></div>`,B('shared','Preuzmi osvrt','FileDown','soft')+B('dismiss','Gotovo','Check','primary'))
}

function studentCopy(){
 dlg('Predani rad, Studentica',`<article class="fr-sheet fr-student">${cover()}<div class="fr-blocks">${chapters.map((c,i)=>`<section class="fr-chapter"><h2>${label(i)}</h2>${c.blocks.filter(([id])=>content(id,version)).map(([id])=>`<p style="margin-top:1em">${h(content(id,version))}</p>${comments().filter(x=>x.block===id).map(x=>`<details><summary>${h(x.resolved?'Riješeni komentar':'Komentar')}, ${h(x.quote)}</summary><p>${h(x.body)}</p>${(x.replies||[]).map(r=>'<p>'+h(r.text)+'</p>').join('')}</details>`).join('')}`).join('')}</section>`).join('')}</div></article>`,B('preview','Prikaz osvrta','Eye','secondary')+B('dismiss','Zatvori','','soft'),'fr-wider')
}
const remoteLink=(href,icon,name,sub)=>`<a href="${href}" class="fr-navrow">${I(icon,21)}<span><b>${name}</b><small>${sub}</small></span></a>`;
const option=(id,icon,name,sub)=>btn(id,I(icon,21)+'<span><b>'+name+'</b><small>'+sub+'</small></span>','fr-navrow');
function menu(){
 dlg('Predani rad',`<div class="fr-stack fr-list">
 ${option('view:read','BookOpen','Cijeli rad','Zaključana verzija V'+version)}
 ${option('view:diff','Columns2','Usporedba','Razlike između poslanih verzija')}
 ${option('view:receipt','FileCheck2','O predaji','Podaci, potvrda i prethodne verzije')}
 ${option('preview','Eye','Prikaz studenta','Rad i potvrđeni osvrt')}
 ${option('exports','Download','Preuzmi ili ispiši','Tekst rada i potvrda predaje')}
 ${option('appearance','SunMoon','Postavke čitanja','Sučelje, list i veličina slova')}
 <div class="fr-fine">Drugi prikazi</div>
 ${remoteLink('../index.html?v='+version,'MessagesSquare','Mentorski prikaz','Razgovori i dorade uz rad')}
 ${version===3?remoteLink('../index.html?prikaz=reprodukcija','CirclePlay','Reprodukcija','Odvojeni prikaz nastanka teksta'):''}
 ${remoteLink('../index.html?studio=live&pair=teacher&edition='+version,'Speech','Obrana uživo','Pitanja i dokazi iz ove verzije')}
 ${remoteLink('../index.html?studio=home','LayoutGrid','Studio','Svi alati nastavničkog editora')}
 <p class="fr-fine">Ogledni rad i podaci. Osvrt i osobne bilješke ostaju u ovom pregledniku.</p></div>`)
}
function downloads(){
 dlg('Preuzmi ili ispiši',`<div class="fr-stack fr-list">
 ${option('text','BookOpen','Predani rad','HTML, tekst V'+version+' bez bilježaka')}
 ${option('proof','FileCheck2','Potvrda predaje','HTML, ogledna potvrda')}
 ${d.published?option('shared','Feather','Završni osvrt','HTML, posljednji potvrđeni osvrt'):''}
 ${option('print','Printer','Ispiši rad ili spremi kao PDF','Otvara ispis predane verzije u pregledniku')}
 <p class="fr-fine">Privatne bilješke i oznake čitanja ostaju na uređaju.</p></div>`)
}
function download(k){
 const file=M.extract(version,k,d.published);
 const url=URL.createObjectURL(new Blob([file],{type:'text/html;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download='Ductura_'+({review:'Osvrt',text:'Rad',proof:'Potvrda'})[k]+'_V'+version+'.html';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),12000);
 popup.close()
}
function print(){
 popup.close();preparePrint();window.print()
}
function preparePrint(){
 if($('#fr-print'))return;
 const out=document.createElement('div');out.id='fr-print';out.classList.add('fr-sheet');
 out.innerHTML=cover()+chapters.map((c,i)=>`<section><h2>${label(i)}</h2>${c.blocks.filter(([id])=>content(id,version)).map(([id])=>'<p>'+h(content(id,version))+'</p>').join('')}</section>`).join('');
 document.body.append(out)
}
window.addEventListener('beforeprint',preparePrint);
window.addEventListener('afterprint',()=>$('#fr-print')?.remove());
function appearance(){
 const pair=(k,options)=>`<div class="fr-settings">${options.map(([v,name,icon])=>B('set:'+k+':'+v,name,icon,'fr-type','aria-pressed="'+(String(look[k])===v)+'"')).join('')}</div>`;
 dlg('Postavke čitanja',`<div class="fr-stack">
 <div>Sučelje</div>${pair('theme',[['dark','Grafitno','Moon'],['light','Svijetlo','Sun']])}
 <div>List</div>${pair('paper',[['light','Svijetli','FileText'],['dark','Tamni','Moon']])}
 <div>Pismo</div>${pair('sans',[['false','Newsreader','BookOpen'],['true','Instrument','Type']])}
 <div class="fr-between"><span>Veličina teksta</span><div class="fr-row">${IB('size:-10','Minus','Smanji tekst')}<b>${look.size} %</b>${IB('size:10','Plus','Povećaj tekst')}</div></div></div>`,
 B('normal','Zadani prikaz','','soft')+B('dismiss','Gotovo','Check','primary'))
}
function search(){
 hideAside();
 dlg('Pronađi u radu',`<div class="fr-stack"><input type="search" data-first aria-label="Pronađi u radu" id="query" placeholder="Riječ ili dio rečenice" value="${h(query)}"><div id="fr-results"></div></div>`);
 results()
}
let found=[];
function results(){
 found=[];const q=query.trim().toLocaleLowerCase('hr');
 if(q)for(const b of blocks){const t=content(b.id,version).toLocaleLowerCase('hr');let i=t.indexOf(q);while(i>=0&&found.length<150){let a=M.quoted(b.id,version,i,i+q.length);if(a)found.push(a);i=t.indexOf(q,i+q.length)}}
 $('#fr-results').innerHTML=!q?'<p class="fr-fine">Pretraži cijelu predanu verziju, uključujući literaturu.</p>':`<div class="fr-fine" role="status">${found.length?'Rezultati: '+found.length:'Nema rezultata za ovaj upit.'}</div><div class="fr-picker">${found.map((a,i)=>{
 const t=content(a.block,version);
 return btn('result:'+i,'<strong>'+h(chapterName(a.block))+'</strong><span>…'+h(t.slice(Math.max(0,a.start-45),a.start))+'<mark>'+h(a.quote)+'</mark>'+h(t.slice(a.end,a.end+55))+'…</span>','fr-pick')
 }).join('')}</div>`
}
let captured=null;
function selection(){
 if(popup.open||mode!=='read')return;
 const s=getSelection();if(!s?.rangeCount||s.isCollapsed)return;
 const range=s.getRangeAt(0),start=range.startContainer,end=range.endContainer;
 let node=(start.nodeType===1?start:start.parentElement)?.closest('[data-p]');
 if(!node||!node.contains(end))return;
 let prefix=range.cloneRange();prefix.selectNodeContents(node);prefix.setEnd(start,range.startOffset);
 const t=range.toString();let off=prefix.toString().length;
 captured=M.quoted(node.dataset.p,version,off,off+t.length);
 if(!captured||t!==captured.quote)return;
 const rect=range.getBoundingClientRect();
 float.innerHTML=B('sel:personal','Bilješka','LockKeyhole','soft')+B('sel:feedback','Osvrt','Feather','soft')+B('sel:question','Pitanje','Speech','soft');
 float.hidden=false;
 const top=rect.top-float.offsetHeight-9;
 float.style.top=(top<58?Math.min(rect.bottom+8,innerHeight-float.offsetHeight-12):top)+'px';
 float.style.left=Math.max(6,Math.min(innerWidth-float.offsetWidth-6,(rect.left+rect.right-float.offsetWidth)/2))+'px'
}
function perform(command){
 const [a,k,val]=command.split(':'),i=Number(k),pick=n=>d.notes.find(z=>z.id===n);
 if(a!=='sel')float.hidden=true;
 if(a==='view')view(k);
 if(a==='menu')menu();
 if(a==='bookmark')bookmark();
 if(a==='resume'&&d.place){locateAnchor(paragraph(d.place))}
 if(a==='backTo'){const el=$('#para-'+k);if(el)jump(el);$('#return-spot').replaceChildren();prevMark=null}
 if(a==='mark'||a==='unmark'){
 d.place=a==='mark'?k:null;bar();popup.close();
 if(save())message(d.place?'Mjesto za nastavak označeno.':'Oznaka je uklonjena.')
 }
 if(a==='exports')downloads();
 if(a==='appearance')appearance();
 if(a==='set'||a==='size'||a==='normal'){
 if(a==='size')look.size=Math.max(80,Math.min(150,look.size+i));
 if(a==='set')look[k]=k==='sans'?val==='true':val;
 if(a==='normal')look={theme:'dark',paper:'light',sans:false,size:100};
 theme();save(true);appearance();popup.querySelector('[data-act="'+command+'"]')?.focus()
 }
 if(a==='focus'){
 const here=closestPassage(),place=here&&$('#para-'+here),y=place?.getBoundingClientRect().top-flow.getBoundingClientRect().top,atTop=flow.scrollTop<3;
 document.body.classList.toggle('fr-full');bar();
 if(place&&!atTop)jump(place,y)
 }
 if(a==='compare'){from=i;view('diff')}
 if(a==='filterdiff'){diffOnly=!diffOnly;difference();flow.scrollTop=0}
 if(a==='jump')goChapter(i);
 if(a==='panel')showPanel(k);
 if(a==='hideAside')hideAside();
 if(a==='read'){
 const inToc=document.activeElement?.classList.contains('fr-check');
 readChapter(i);
 if(inToc)side.querySelector('[data-act="read:'+i+'"]')?.focus({preventScroll:true})
 }
 if(a==='search')search();
 if(a==='result')locateAnchor(found[i]);
 if(a==='passage')locateAnchor(paragraph(k));
 if(a==='filter'){filter=k;renderSide()}
 if(a==='remark'){const c=comments().find(x=>x.id===i);if(c)locateAnchor(anchors(c).find(validAnchor))}
 if(a==='at')atBlock(k);
 if(a==='sel'&&captured){edit(captured,k);getSelection()?.removeAllRanges()}
 if(a==='note')edit(paragraph(k));
 if(a==='new')newNote();
 if(a==='edit'){let n=pick(i);if(n)edit(n,n.type,n)}
 if(a==='locate'){const n=pick(i);if(n)locateAnchor(n)}
 if(a==='type')edit(anchor,k,editing,$('#entry').value);
 if(a==='keep')keep();
 if(a==='erase'){
 oldText=$('#entry').value;
 dlg('Izbrisati bilješku?','<p>Odabrana bilješka uklonit će se iz ovog pregleda. Predana verzija i prethodno potvrđeni osvrt ostaju sačuvani.</p>',B('cancelErase','Odustani','','soft')+B('eraseNow','Izbriši','Trash2','primary'))
 }
 if(a==='cancelErase')edit(anchor,draftType,editing,oldText);
 if(a==='eraseNow'&&editing){d.notes=d.notes.filter(n=>n.id!==editing.id);popup.close();save();highlight=null;if(mode==='read')manuscript();mast();renderSide()}
 if(a==='dismiss')popup.close();
 if(a==='review')showReview();
 if(a==='check')preview(true);
 if(a==='preview')preview(false);
 if(a==='student')studentCopy();
 if(a==='finish')finish();
 if(a==='proof'||a==='text'||a==='shared')download(a==='shared'?'review':a);
 if(a==='print')print()
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-act]');if(button){perform(button.dataset.act);return}
 const note=e.target.closest('[data-note]');if(note&&getSelection().isCollapsed)perform('edit:'+note.dataset.note)
});
document.addEventListener('input',e=>{
 if(e.target.id==='entry')popup.querySelector('[data-act="keep"]').disabled=!e.target.value.trim();
 if(e.target.id==='reflection'){d.body=e.target.value;const ok=save();$('#auto').textContent=ok?'Nacrt je na ovom uređaju.':'Nacrt je samo u ovoj kartici.';mast()}
 if(e.target.id==='query'){query=e.target.value;results()}
});
document.addEventListener('keydown',e=>{
 if(popup.open){
 if(e.key==='Enter'&&e.target.id==='query'&&found.length){e.preventDefault();locateAnchor(found[0])}
 if(e.key==='Enter'&&e.target.id==='entry'&&(e.ctrlKey||e.metaKey)){e.preventDefault();keep()}
 return
 }
 if(e.key==='Escape'){
 if(!float.hidden){float.hidden=true;getSelection().removeAllRanges();return}
 if(side.classList.contains('shown'))hideAside();else if(document.body.classList.contains('fr-full'))perform('focus')
 }
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search();return}
 if(e.ctrlKey||e.altKey||e.metaKey)return;
 if(side.classList.contains('shown'))return;
 if(e.key.toLowerCase()==='f'){e.preventDefault();perform('focus')}
 if(['ArrowRight','ArrowLeft'].includes(e.key)&&mode==='read'&&getSelection().isCollapsed){e.preventDefault();goChapter(Math.min(6,Math.max(0,active+(e.key==='ArrowRight'?1:-1))))}
});
let st;
document.addEventListener('selectionchange',()=>{clearTimeout(st);if(getSelection().isCollapsed)float.hidden=true;else st=setTimeout(selection,180)});
float.addEventListener('pointerdown',e=>e.preventDefault());
article.addEventListener('pointerup',()=>requestAnimationFrame(selection));
let frame=0;
flow.addEventListener('scroll',()=>{float.hidden=true;if(!frame)frame=requestAnimationFrame(()=>{frame=0;syncChapter()})},{passive:true});
window.addEventListener('resize',()=>{if(!small()){hideAside();if(panel==='info'){panel='contents';renderSide()}}float.hidden=true;syncChapter()});
window.addEventListener('storage',e=>{
 if(e.key===storageName&&!popup.open&&e.newValue){
 const n=read(storageName);
 if(n&&n.edited>d.edited){Object.assign(d,n);highlight=null;if(mode==='read')manuscript();mast();bar();renderSide();message('Pregled je ažuriran iz druge kartice.')}
 }
});

// ---- studentski prikaz ----
const STANJE=['ceka','osvrt','dorada'].includes(urlParams.get('stanje'))?urlParams.get('stanje'):'ceka';
const kad='18. prosinca 2026.';
const recenica=(id,poc)=>{const t=content(id,version),e=t.indexOf('.',poc);return M.quoted(id,version,poc,e<0?t.length:e+1)};
if(STANJE==='osvrt')d.published={version,at:kad,body:'Rad je jasno postavljen i lijepo vodi od pitanja do zaključka. Najviše cijenim to što si povezanost odvojila od uzroka.\n\nZa obranu pripremi kratko objašnjenje uzorka i razloga zbog kojih zaključci vrijede samo za ispitane studente.',
 items:[['i','feedback','Ograničenje uzorka opisala si pošteno i na pravom mjestu.'],['k','question','Kako bi provjerila je li poziv prijatelja doista potaknuo odlazak na raspravu?'],['m','question','Koliko bi mjerenja tijekom semestra bilo dovoljno i zašto?']].map(([b,type,text])=>({...recenica(b,0),type,text}))};
else d.published=null;
d.notes=[];d.read=[];
if(STANJE==='dorada')panel='fixes';if(STANJE==='osvrt')panel='letter';
const zaDoradu=()=>unresolved().filter(c=>c.task);
const nacrti={};
const NASLOV={ceka:'Rad je predan',osvrt:'Osvrt je stigao',dorada:'Zatražena je dorada'};
const OPIS={ceka:'Nastavnik ga čita. Osvrt će se pojaviti ovdje kad zaključi pregled.',osvrt:'Nastavnik je zaključio pregled '+kad,dorada:'Nastavnik je '+kad+' vratio rad na doradu. Predana verzija ostaje spremljena.'};
const glavno=()=>STANJE==='osvrt'?B('panel:letter','Pročitaj osvrt','Feather','primary fr-mainact'):STANJE==='dorada'?B('nastavi','Nastavi pisati','SquarePen','primary fr-mainact'):B('view:receipt','Potvrda predaje','FileCheck2','primary fr-mainact');
function mast(){
 $('#mast').innerHTML=`<div class="fr-brand">${btn('menu','<img width="34" height="31" alt="" src="../swallow.svg"><span>Ductura</span>','fr-logo','Izbornik Ducture')}<i></i><span>Predani rad</span></div>
 <nav aria-label="Prikazi rada">${[['read','Cijeli rad','BookOpen'],['diff','Usporedba','Columns2'],['receipt','O predaji','FileCheck2']].map(([m,t,i])=>B('view:'+m,t,i,'fr-nav',m===mode?'aria-current="page"':'')).join('')}</nav>
 <div class="fr-actions">${IB('exports','Download','Preuzmi ili ispiši',19)}${glavno()}${IB('menu','Menu','Više mogućnosti',21,'fr-phone')}</div>`;
 const p=[['contents','Sadržaj','ListTree'],['remarks','Komentari','MessagesSquare']];
 if(STANJE==='osvrt')p.push(['letter','Osvrt','Feather']);if(STANJE==='dorada')p.push(['fixes','Dorada','SquarePen']);
 p.push(['info','Predaja','FileCheck2']);
 const el=$('#pocket');el.style.setProperty('--stupaca',p.length);el.innerHTML=p.map(([a,t,i])=>B('panel:'+a,t,i,'fr-navitem')).join('')
}
function para(id){
 const voices=linked(id),sel=highlight?.block===id;
 return `<div class="fr-para${sel?' targeted':''}" id="para-${id}"><p data-p="${id}">${markText(id)}</p>${voices.length?`<div class="fr-margin">${btn('at:'+id,I('MessageSquareText',16)+(voices.length>1?'<span>'+voices.length+'</span>':''),'fr-pin is-voice','Komentari, '+blockName(id).replace(' · ',', odlomak '))}</div>`:''}</div>`
}
function endChapter(){return ''}
function manuscript(){
 article.className='fr-sheet';
 article.innerHTML=`<div class="st-vrh"><div><b>${NASLOV[STANJE]}</b><span>${h(M.timeOf(version))}, verzija ${version}</span></div>${STANJE==='ceka'?'':B('view:receipt','Potvrda predaje','FileCheck2','fr-endmark')}</div>`+cover()+`<div class="fr-blocks">${chapters.map((c,i)=>`<section class="fr-chapter" id="part-${i}" data-ch="${i}"><header><h2>${label(i)}</h2></header>
 ${c.blocks.filter(([id])=>content(id,version)).map(([id])=>para(id)).join('')}</section>`).join('')}
 <footer class="fr-colophon"><img src="../swallow.svg" width="23" alt="">Kraj rada</footer></div>`
}
function receiptCard(){
 return `<section class="fr-proof"><div class="fr-between"><h2>${NASLOV[STANJE]}</h2><span class="fr-status">${I('LockKeyhole',15)} Zaključano</span></div>
 <div class="fr-dateline">${I('CalendarDays',16)} ${h(M.timeOf(version))}</div>
 <p class="st-opis">${OPIS[STANJE]}</p>
 <div class="fr-timeline">${[version-2,version-1,version].map((n,j)=>btn(j===2?'view:receipt':'compare:'+n,`<b>V${n}</b><i></i><small>${h(shortDates[n-1])}</small>`,j===2?'final':'',j===2?'Otvori potvrdu predaje':'Usporedi V'+n+' s predanom verzijom')).join('')}</div>
 <div class="fr-row st-potvrda">${B('proof','Preuzmi potvrdu','FileDown','secondary')}${B('view:receipt','Podaci o predaji','','quiet')}</div></section>`
}
function toc(){
 return `<div class="fr-toc">${chapters.map((c,i)=>`<div class="fr-tocrow${i===active?' is-current':''}">${btn('jump:'+i,`<span class="fr-num">${i===6?I('BookMarked',15):short(i+1)}</span><span>${c.title}</span>`,'fr-chlink','',i===active?'aria-current="location"':'')}</div>`).join('')}</div>`
}
function commentBox(c){
 const a=anchors(c).find(validAnchor),t=nacrti[c.id];
 return `<section class="fr-record" data-kom="${c.id}"><span class="fr-tag">${I(c.resolved?'CheckCheck':'MessagesSquare',15)} ${h(chapterName(c.block))}, ${c.resolved?'riješeno':'otvoreno'}</span>
 ${a?btn('remark:'+c.id,h(a.quote),'fr-quote'):''}<p>${h(c.body)}</p>
 ${(c.replies||[]).map(r=>`<p class="fr-reply"><strong>${r.role==='student'?'Ti':h(teacher)}</strong> ${h(r.text)}</p>`).join('')}
 ${t!==undefined?`<label class="fr-field">Tvoj odgovor<textarea rows="3" data-odgovor="${c.id}" maxlength="3200">${h(t)}</textarea></label><div class="fr-row">${B('salji:'+c.id,'Pošalji odgovor','Check','primary',t.trim()?'':'disabled')}${B('odustani:'+c.id,'Odustani','','quiet')}</div>`
 :`<div class="fr-row">${c.resolved?'':B('odgovori:'+c.id,'Odgovori','MessageSquareText','quiet')}${a?B('remark:'+c.id,'U radu','ScanText','quiet'):''}</div>`}</section>`
}
function osvrtTijelo(){
 const p=d.published;
 return `<div class="fr-stack"><div class="st-pismo"><b>${h(teacher)}</b><small>${kad}</small><p class="fr-letter">${M.escaped(p.body)}</p></div>
 ${p.items.map((n,i)=>`<section class="fr-record"><span class="fr-tag">${I(n.type==='question'?'Speech':'Feather',15)} ${M.types[n.type]}</span>${btn('osvrt:'+i,h(n.quote),'fr-quote')}<p>${M.escaped(n.text)}</p><div class="fr-between"><small>${h(chapterName(n.block))}</small>${B('osvrt:'+i,'U radu','ScanText','quiet')}</div></section>`).join('')}
 ${B('shared','Preuzmi osvrt','FileDown','secondary fr-w100')}</div>`
}
function doradaTijelo(){
 const l=zaDoradu();
 return `<div class="fr-stack"><p class="fr-fine">Nastavnik traži ${l.length} izmjene. Odaberi stavku i otvorit će se mjesto u radu.</p><ol class="st-popis">${l.map((c,i)=>`<li>${btn('remark:'+c.id,`<span class="fr-num">${i+1}.</span><span><b>${h(c.task)}</b><small>${h(chapterName(c.block))}</small></span>`,'st-stavka')}</li>`).join('')}</ol>
 ${B('nastavi','Nastavi pisati','SquarePen','secondary fr-w100')}</div>`
}
function panelBody(){
 if(panel==='contents')return toc();
 if(panel==='letter')return osvrtTijelo();
 if(panel==='fixes')return doradaTijelo();
 if(panel==='remarks'){
 const rows=comments().filter(c=>filter==='all'||!c.resolved);
 return `<div class="fr-stack"><div class="fr-between">${B('filter:open','Otvoreni: '+unresolved().length,'','quiet '+(filter==='open'?'gold':''),'aria-pressed="'+(filter==='open')+'"')}${B('filter:all','Svi: '+comments().length,'','quiet '+(filter==='all'?'gold':''),'aria-pressed="'+(filter==='all')+'"')}</div>${rows.map(commentBox).join('')||'<p class="fr-fine">Nema otvorenih komentara za ovu verziju.</p>'}</div>`
 }
 return receiptCard()
}
function renderSide(){
 const pills=[['contents','Sadržaj'],['remarks','Komentari',unresolved().length]];
 if(STANJE==='osvrt')pills.push(['letter','Osvrt']);if(STANJE==='dorada')pills.push(['fixes','Za doradu',zaDoradu().length]);
 side.innerHTML=`<div class="fr-phone fr-dhead"><b>${panel==='info'?'O predaji':'Moj rad'}</b>${IB('hideAside','X','Zatvori pregled')}</div>
 <div class="fr-wide">${receiptCard()}</div>
 ${panel==='info'?'':`<nav class="fr-side-tabs" aria-label="Pregled rada">${pills.map(([a,l,n])=>B('panel:'+a,l+(n?`<span>${n}</span>`:''),'','','aria-pressed="'+(a===panel)+'"')).join('')}</nav>`}
 <div class="fr-sidebody">${panelBody()}</div>
 <div class="fr-last">${version===3?'<a class="soft st-link" href="../index.html?prikaz=reprodukcija">'+I('CirclePlay')+'Reprodukcija</a>':''}${IB('menu','Ellipsis','Ostali alati')}</div>`;
}
function atBlock(id){
 const t=linked(id);if(!t.length)return;
 dlg(h(chapterName(id))+', komentari',`<div class="fr-stack">${t.map(commentBox).join('')}</div>`,B('dismiss','Zatvori','','soft'))
}
function selection(){}
function menu(){
 dlg('Predani rad',`<div class="fr-stack fr-list">
 ${option('view:read','BookOpen','Cijeli rad','Zaključana verzija V'+version)}
 ${option('view:diff','Columns2','Usporedba','Razlike između poslanih verzija')}
 ${option('view:receipt','FileCheck2','O predaji','Podaci, potvrda i prethodne verzije')}
 ${option('exports','Download','Preuzmi ili ispiši','Tekst rada i potvrda predaje')}
 ${option('appearance','SunMoon','Postavke čitanja','Sučelje, list i veličina slova')}
 ${version===3?remoteLink('../index.html?prikaz=reprodukcija','CirclePlay','Reprodukcija','Kako je tekst nastajao'):''}</div>`)
}
function downloads(){
 dlg('Preuzmi ili ispiši',`<div class="fr-stack fr-list">
 ${option('text','BookOpen','Predani rad','Tekst verzije '+version)}
 ${option('proof','FileCheck2','Potvrda predaje','Datum, oznaka i podaci o radu')}
 ${d.published?option('shared','Feather','Završni osvrt','Osvrt nastavnika'):''}
 ${option('print','Printer','Ispiši rad ili spremi kao PDF','Otvara ispis predane verzije')}</div>`)
}
function osvjezi(id){renderSide();if(popup.open){const b=comments().find(c=>c.id===id)?.block;if(b)atBlock(b)}
 (popup.open?popup:side).querySelector('[data-odgovor="'+id+'"]')?.focus()}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b)return;const [a,k]=b.dataset.act.split(':'),id=+k,c=comments().find(x=>x.id===id);
 if(a==='odgovori'){nacrti[id]='';osvjezi(id)}
 if(a==='odustani'){delete nacrti[id];osvjezi(id)}
 if(a==='salji'&&c&&nacrti[id]?.trim()){c.replies=[...(c.replies||[]),{role:'student',text:nacrti[id].trim()}];delete nacrti[id];osvjezi(id);message('Odgovor je dodan uz komentar.')}
 if(a==='osvrt')locateAnchor(d.published.items[id]);
 if(a==='nastavi')dlg('Nastavi pisati','<div class="fr-stack"><p>Otvara se editor s tekstom verzije '+version+' i popisom izmjena uz njega.</p><p class="fr-fine">Predana verzija '+version+' ostaje zaključana. Kad završiš, predaješ verziju '+(version+1)+'.</p></div>',B('dismiss','Odustani','','soft')+B('dismiss','Otvori editor','SquarePen','primary'))
});
document.addEventListener('input',e=>{const id=e.target.dataset?.odgovor;if(!id)return;nacrti[id]=e.target.value;e.target.closest('.fr-record').querySelector('[data-act^="salji"]').disabled=!e.target.value.trim()});

theme();view('read');
if(mem)message('Promjene ostaju samo u otvorenoj kartici.',true)
})();

