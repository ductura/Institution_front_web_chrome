"use strict";
// The demo's posted revisions are immutable. Subsequent exercises append a single-paragraph delta.
Object.assign(paths,{
 link:'M10 13a5 5 0 0 0 7 .3l3-3a5 5 0 0 0-7-7L11 5M14 11a5 5 0 0 0-7-.3l-3 3a5 5 0 0 0 7 7l2-2',
 pulse:'M2 12h5l3-8 4 16 3-8h5',
 map:'M4 5h16M4 10h10M4 15h13M4 20h8M20 9v11',
 download:'M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5',
 feather:'m3 21 11-11M5 19l1-8 7-7a5 5 0 0 1 7 7l-4 4h-5l2 2-2 2z',
});
const originals=blocks.map(b=>b.versions.slice(0,3));
const seq=()=>counts.map((_,i)=>i+1);
const latest=()=>counts.length;
const localDay=()=>new Intl.DateTimeFormat('hr-HR',{day:'numeric',month:'long',year:'numeric'}).format(new Date());
const chapterName=id=>block(id)?chapters[block(id).section].title:'Cijeli rad';
const indexOfBlock=id=>blocks.findIndex(b=>b.id===id)+1;
const blockName=id=>chapterName(id)+' · '+indexOfBlock(id);
const anchors=c=>c?.block?[c,...(c.links||[])]:[];
const validAnchor=a=>!!a&&!!block(a.block)&&a.start>=0&&a.end>a.start&&content(a.block,a.version).slice(a.start,a.end)===a.quote;
const completeAnchor=(id,v,phrase)=>{
 const txt=content(id,v),quote=phrase||txt,start=txt.indexOf(quote);
 return {block:id,version:v,start,end:start+quote.length,quote}
};
const latestProof=c=>c?.proofs?.at(-1);
const pending=c=>latestProof(c)?.status==='pending';
const proofLabels={pending:'Čeka pregled',accepted:'Prihvaćeno',returned:'Vrati se na doradu'};
function appendVersion(entry){
 const n=counts.length;
 for(const b of blocks)b.versions[n]=b.id===entry.block?entry.after:b.versions[n-1];
 counts.push(blocks.map(b=>b.versions[n]).join(' ').trim().split(/\s+/).length);
 dates.push(entry.day);shortDates.push(entry.short);
}
function prepareDemo(s,restored=false){
 counts.length=shortDates.length=dates.length=3;
 blocks.forEach((b,i)=>b.versions=originals[i].slice());
 if(!s.edition){
  s.edition=2;s.submissions=[];s.baseline=2;s.reviewedEvents=0;s.eventNo=0;s.minutes=[];s.consultations={};s.questions={};
  s.banks={fpzg:[
   ['Navedi izvor','Navedi izvor za ovu tvrdnju i označi stranicu na kojoj si pronašla podatak.','source',9],
   ['Pojasni pojam','Kako definiraš ovaj pojam i kako ga mjeriš u istraživanju?','ask',7],
   ['Uzročnost','Razlikuj povezanost i uzročnost. Što se može zaključiti iz ovih podataka?','ask',5],
   ['Teorija','Poveži nalaz s polazištem iz teorijskog okvira.','note',4],
   ['Odlično','Ovo je dobro argumentirano. Zadrži primjer i za obranu.','good',3]
  ].map(([label,body,kind,count],i)=>({id:i+1,label,body,kind,count}))};s.bankSeq=5;
  const multi=s.comments.find(x=>x.id===2&&x.block==='b');
  if(multi)multi.links=[completeAnchor('h',3,'koje su aktivnosti poduzeli u proteklih dvanaest mjeseci'),completeAnchor('n',3,'iskustvo sudjelovanja izvan mreže')];
  let third=s.comments.find(x=>x.id===3);
  if(third&&!third.resolved&&!third.replies.length)third.replies.push({text:'Mogu li se ovdje pozvati na van Detha i zatim objasniti kako pojam koristim u anketi?',role:'student',event:++s.eventNo});
  const id=Math.max(0,...s.comments.map(x=>x.id))+1;
  const evidence={status:'pending',block:'j',from:2,to:3,before:content('j',2),after:content('j',3),excerpt:'njih 38 navelo je barem jednu aktivnost izvan mreže',why:'Umjesto općenite usporedbe dodala sam veličine skupina i broj odgovora u svakoj skupini.',day:'11. prosinca 2026.',event:++s.eventNo};
  const task='Uz usporedbu skupina navedi koliko se studenata uključilo u svakoj od njih.';
  s.comments.push({...completeAnchor('j',3,'njih 38 navelo je barem jednu aktivnost izvan mreže'),id,kind:'edit',task,body:task,author:'teacher',resolved:false,replies:[],proofs:[evidence]});
  if(!restored)s.plan.push(id);
  if(!restored)s.shared={note:s.planText,due:s.due,items:s.plan.map(k=>({id:k,task:s.comments.find(x=>x.id===k).task}))};
 }
 for(const change of s.submissions)appendVersion(change);
 return s
}
const courseLibrary=()=>state.banks.fpzg;
const sortedLibrary=()=>[...courseLibrary()].sort((a,b)=>b.count-a.count||a.id-b.id);
const bankItem=k=>courseLibrary().find(x=>x.id===Number(k));
const valuesOf=a=>[a.block,a.start,a.end].join('.');
const anchorKey=(a,r=role)=>[r,a.version,a.block||'w',a.start,a.end,...(a.links||[]).map(valuesOf)].join('-');

let chosenQuick=0,linkWork=null,remembered=null,linkExcerpt='',linkBase=null,returnFromBank=false;
function cardsForLink(c,go=false){
 const list=anchors(c);
 return '<div class="connections">'+list.map((a,i)=>{
  const t=content(a.block,a.version);
  return `<section class="connection"><div class="flex between"><b>${i+1} · ${esc(chapterName(a.block))}</b>${go?btn('where:'+c.id+'_'+i,'U radu '+ic('right',14),'quiet gold'):i?ib('untie:'+i,'close','Ukloni mjesto '+(i+1),'small'):''}</div><p>${go?esc(t.slice(0,a.start))+'<span class="inked">'+esc(a.quote)+'</span>'+esc(t.slice(a.end)):esc(a.quote)}</p></section>`
 }).join('')+'</div>';
}
function showLinked(c){
 modal('Povezana mjesta',`<p class="muted">Komentar ${c.id} · V${c.version} · ${anchors(c).length} mjesta u radu</p><p class="x-prompt">${esc(c.body)}</p>`+cardsForLink(c,true)+footer(btn('follow:'+c.id,'Otvori razgovor','primary')),true)
}
function connect(a,editing=false){
 if(!a?.block||role!=='teacher')return;
 window.getSelection()?.removeAllRanges();hideSelection();
 if(editing)readDraft();
 linkBase=editing?{key:draftKey,data:{...state.drafts[draftKey]},quick:chosenQuick}:null;
 linkWork={...a,links:[...(a.links||[])]};draftKey='';
 linkOverview();
}
function linkOverview(){
 const total=anchors(linkWork).length;
 modal('Poveži dijelove rada',`<p class="muted">V${linkWork.version} · Jedan komentar pojavit će se uz sva odabrana mjesta.</p>`+
 cardsForLink(linkWork)+btn('addPlace',ic('plus')+'Odaberi još jedno mjesto','jump gold')+
 footer(btn('cancelLink','Natrag','soft')+btn('finishLink',ic('link',16)+'Nastavi s komentarom','primary','',total<2&&!linkBase?'disabled':'')),true)
}
function finishLink(cancel=false){
 const base=linkBase;let a=cancel&&base?formAnchor:linkWork;
 if(cancel&&!base){close();return}
 const key=anchorKey(a);
 if(base?.data?.anchor&&key!==base.key){
  if(state.drafts[key]){toast('Na ovom mjestu već postoji skica. Prvo je otvori.');return}
  state.drafts[key]={...base.data,anchor:a};delete state.drafts[base.key];save()
 }
 linkBase=null;newComment(a,!!base);chosenQuick=base?.quick||0;
}
function choosePlace(){
 modal('Odaberi odlomak','<p class="muted">Otvori poglavlje i odaberi odlomak ili njegov dio.</p>'+chapters.map((ch,i)=>`<details class="x-chapter" ${i===0?'open':''}><summary>${esc(ch.title)}</summary>${ch.blocks.map(([id])=>content(id,linkWork.version)?btn('clip:'+id,esc(short(content(id,linkWork.version),112)),'search-result'):'').join('')}</details>`).join('')+footer(btn('places','Natrag','secondary')),true)
}
function clipPlace(id){
 linkExcerpt=id;
 const t=content(id,linkWork.version);
 modal('Odaberi citat',`<p class="muted">${blockName(id)} · Označi dio teksta ili zadrži cijeli odlomak.</p><textarea id="exactWords" readonly rows="6">${esc(t)}</textarea><div class="clip-choices">${sentences(t).map((s,i)=>btn('pickSentence:'+i,'Rečenica '+(i+1),'soft')).join('')}</div><blockquote id="previewWords">${esc(t)}</blockquote><p class="form-error" id="clipErr" role="alert"></p>`+footer(btn('addPlace','Natrag','soft')+btn('keepClip','Dodaj mjesto','primary')),true);
 remembered=completeAnchor(id,linkWork.version);
 const el=$('#exactWords');
 const select=()=>{
  const text=el.value.slice(el.selectionStart,el.selectionEnd).trim();
  if(!text)return;
  remembered=completeAnchor(id,linkWork.version,text);
  remembered.start=t.indexOf(text,el.selectionStart);remembered.end=remembered.start+text.length;
  $('#previewWords').textContent=text;$('#clipErr').textContent='';
 };
 el.addEventListener('select',select);el.addEventListener('keyup',select);el.addEventListener('pointerup',select);
}
function saveClip(){
 if(!validAnchor(remembered)||anchors(linkWork).some(a=>valuesOf(a)===valuesOf(remembered))){$('#clipErr').textContent='Ovo je mjesto već odabrano ili nije dostupno.';return}
 linkWork.links.push(remembered);linkOverview()
}
function quickButtons(){
 return sortedLibrary().slice(0,5).map((item,i)=>btn('quick:'+item.id,esc(item.label),'quickPick',item.body)).join('')
}
function showBank(inForm=false){
 if(role!=='teacher')return;
 if(inForm){readDraft();draftKey=''}
 returnFromBank=inForm;
 bankPage()
}
function bankPage(){
 modal('Moji komentari',`<p class="muted">FPZG · Politička participacija<br>Pet najčešće korištenih predložaka pojavljuje se pri označavanju teksta.</p>`+
 sortedLibrary().map((item,i)=>`<section class="lib-row"><div class="flex between"><b>${esc(item.label)}</b><div class="flex"><span class="tiny">${item.count} ×</span>${ib('editQuick:'+item.id,'pen','Uredi predložak '+item.label,'small')}</div></div><p>${esc(item.body)}</p>${returnFromBank?btn('insertQuick:'+item.id,'Umetni u komentar','quiet gold'):''}</section>`).join('')+
 footer(btn('bankBack',returnFromBank?'Natrag na komentar':'Gotovo','soft')+btn('editQuick:0',ic('plus',16)+'Novi predložak','primary')),true);
}
function editQuick(id){
 const q=bankItem(id)||{id:0,label:'',body:'',kind:'note'};
 modal(id?'Uredi predložak':'Novi predložak',`<form id="bankForm" data-id="${q.id}"><div class="field"><label for="quickName">Kratki naziv</label><input id="quickName" required maxlength="26" value="${esc(q.label)}"></div><div class="field"><label for="quickType">Vrsta</label>${options('quickType',Object.entries(types).map(([k,t])=>[k,t.label]),q.kind)}</div><div class="field"><label for="quickText">Tekst komentara</label><textarea id="quickText" required maxlength="1600" rows="4">${esc(q.body)}</textarea></div><p class="form-error" id="libErr" role="alert"></p>${footer((id?btn('trashQuick:'+id,'Ukloni','soft danger'):'')+btn('bankList','Odustani','soft')+'<button class="primary" type="submit">Spremi</button>')}</form>`)
}
function saveQuick(id){
 if(role!=='teacher')return;
 const label=$('#quickName').value.trim(),body=$('#quickText').value.trim(),kind=$('#quickType').value;
 if(!label||!body||courseLibrary().some(q=>q.id!==id&&q.label.toLowerCase()===label.toLowerCase())){$('#libErr').textContent='Unesi jedinstven naziv i tekst.';return}
 if(id)Object.assign(bankItem(id),{label,body,kind});
 else courseLibrary().push({id:++state.bankSeq,label,body,kind,count:0});
 save();bankPage()
}
function insertQuick(id,fromForm){
 const q=bankItem(id);if(!q||role!=='teacher')return;
 const a=fromForm?formAnchor:rangeDraft;
 newComment(a,true);
 const input=$('#newBody');
 if(input.value&&input.value.length+q.body.length+1>2200){toast('Za ovaj predložak nema dovoljno mjesta.');return}
 input.value=input.value?input.value+'\n'+q.body:q.body;
 $('#kind').value=q.kind;$('#suggestField').style.display=q.kind==='edit'?'':'none';
 chosenQuick=q.id;readDraft();input.focus()
}


// Comparing exact text snapshots keeps unseen changes independent of navigation.
function newReplies(c){return c.replies.filter(r=>r.role==='student'&&(r.event||0)>state.reviewedEvents)}
function diffList(v=latest(),base=state.baseline){
 return blocks.flatMap(b=>{
  const before=content(b.id,base),after=content(b.id,v);
  if(before===after)return [];
  const related=state.comments.filter(c=>c.author==='teacher'&&c.version>=base&&c.version<=v&&anchors(c).some(a=>a.block===b.id));
  return [{id:b.id,before,after,related,kind:!after?'removed':!before?'added':'modified'}]
 })
}
const kindNames={modified:'Izmijenjeno',added:'Dodano',removed:'Uklonjeno'};
function activity(){
 const all=diffList(),related=all.filter(x=>x.related.length),added=all.filter(x=>x.kind==='added'),removed=all.filter(x=>x.kind==='removed');
 const incoming=state.comments.flatMap(c=>newReplies(c).map(r=>({c,r}))).sort((a,b)=>b.r.event-a.r.event);
 const tasks=state.comments.filter(pending);
 return {all,related,added,removed,incoming,tasks}
}
function ribbon(){
 const area=$('#ribbon');
 if(role!=='teacher'||mode!=='read'||version!==latest()||focusMode){area.innerHTML='';return}
 const {all,incoming,tasks}=activity();
 if(!all.length&&!incoming.length&&!tasks.length){area.innerHTML='';return}
 const details=[all.length?all.length+' '+countWord(all.length,'izmjena','izmjene','izmjena'):'',incoming.length?incoming.length+' '+countWord(incoming.length,'odgovor','odgovora','odgovora'):'',tasks.length?tasks.length+' '+countWord(tasks.length,'dorada','dorade','dorada'):''].filter(Boolean).join(' · ');
 area.innerHTML=btn('updates',ic('pulse',19)+'<span><b>Od zadnjeg pregleda</b><small>'+details+'</small></span><i>Pregledaj '+ic('right',15)+'</i>','ribbon-btn','Od zadnjeg pregleda · '+details)
}
let changesFilter='all',changeAt=0;
function updates(f='all',at=0){
 if(role!=='teacher')return;
 changesFilter=f;const list=activity(),rows=list[f],x=rows[at];
 const opts=[['all','Sve izmjene'],['related','Uz komentare'],['added','Dodano'],['removed','Uklonjeno'],['incoming','Odgovori'],['tasks','Za provjeru']];
 let html=`<div class="flex between x-meta"><span>V${state.baseline} · V${latest()}</span><span>${state.checkedDay?'Pregledano '+esc(state.checkedDay):'Prethodni pregled · 28. 11. 2026.'}</span></div><div class="x-pills">${opts.map(([k,t])=>btn('uf:'+k,t+' <b>'+list[k].length+'</b>',k===f?'on':'','','aria-pressed="'+(k===f)+'"')).join('')}</div>`;
 changeAt=at;
 if(f==='tasks'){
  html+=rows.map(c=>btn('proof:'+c.id,ic('plan')+'<span><b>'+chapterName(c.block)+'</b><small>'+esc(short(latestProof(c).why,120))+'</small></span>'+ic('right'),'x-li')).join('')
 }else if(f==='incoming'){
  html+=rows.map(({c,r})=>btn('follow:'+c.id,ic('chat')+'<span><b>'+chapterName(c.block)+' · V'+c.version+'</b><small>'+esc(r.text)+'</small></span>'+ic('right'),'x-li')).join('')
 }else if(x){
  const pos=at+1;
  html+=`<div class="flex between x-step"><span>${esc(blockName(x.id))}</span><div class="flex">${ib('us:-1','left','Prethodna izmjena','small',at?'':'disabled')}<small>${pos} / ${rows.length}</small>${ib('us:1','right','Sljedeća izmjena','small',pos<rows.length?'':'disabled')}</div></div>`+
   paired(x.before,x.after,state.baseline,latest())+
   `<div class="flex between wrap">${btn('atChange:'+x.id,ic('file',16)+'Otvori u radu','quiet gold')}${x.related.slice(0,3).map(c=>btn('follow:'+c.id,ic('chat',15)+'Komentar '+c.id,'quiet')).join('')}</div>`+
   (rows.length>1?'<details class="x-chapter"><summary>Popis izmjena ('+rows.length+')</summary>'+rows.map((entry,i)=>btn('uj:'+i,'<span class="label">'+chapterName(entry.id)+' · '+kindNames[entry.kind]+'</span><span>'+esc(short(entry.after||entry.before))+'</span>','search-result '+(i===at?'chosen':''))).join('')+'</details>':'');
 }
 if(!rows.length)html+='<p class="x-blank">Nema stavki u ovom prikazu.</p>';
 html+=footer(btn('close','Zatvori','soft')+((list.all.length||list.incoming.length)?btn('readAll',ic('check',16)+'Označi pregledanim','primary'):''));
 modal('Od zadnjeg pregleda',html,true)
}
function paired(before,after,from,to){
 return `<div class="pair-box"><section><b>V${from} · Prije</b><p>${before?esc(before):'Odlomka još nema u radu.'}</p></section><section><b>V${to} · Poslije</b><p>${after?wordDiff(before,after).replace(/<del>.*?<\/del>/gs,'').replace(/  +/g,' '):'Odlomak je uklonjen.'}</p></section></div>`
}
const marksLegend={review:'Doradu treba pregledati',reply:'Novi odgovor',comment:'Otvoreni komentar',modified:'Promjena u tekstu'};
// Keep marker styles separate from the conversation and reply elements.
const mapSymbol=key=>`<i class="mk mk-${key}" aria-hidden="true"></i>`;
function mapRows(){
 const changed=diffList(version,version===latest()&&state.baseline<version?state.baseline:Math.max(1,version-1));
 return blocks.flatMap(b=>{
  if(!content(b.id,version))return [];
  const tied=state.comments.filter(c=>anchors(c).some(a=>a.block===b.id)&&c.version===version);
  const proof=state.comments.find(c=>pending(c)&&latestProof(c).block===b.id&&latestProof(c).to===version);
  const reply=role==='teacher'&&tied.find(c=>newReplies(c).length),comment=tied.find(c=>!c.resolved);
  const key=proof?'review':reply?'reply':comment?'comment':changed.some(k=>k.id===b.id)?'modified':'';
  return key?[{id:b.id,key,c:proof||reply||comment}]:[];
 })
}
let mapQueue=0;
function layoutMap(){
 cancelAnimationFrame(mapQueue);
 mapQueue=requestAnimationFrame(()=>{
  const map=$('#marginMap'),scroll=$('#scroll');
  if(!map)return;
  if(mode!=='read'||focusMode){map.innerHTML='';return}
  const rows=mapRows(),ref=scroll.getBoundingClientRect();
  if(!rows.length){map.innerHTML='';return}
  const space=Math.max(1,ref.height-36);
  const natural=rows.map(({id})=>{const el=$('[data-block="'+id+'"]'),r=el?.getBoundingClientRect();return r?(r.top-ref.top+scroll.scrollTop+r.height*.33)/scroll.scrollHeight:0});
  const gap=Math.min(26,space/Math.max(1,rows.length));
  let prev=-gap;
  map.style.top=scroll.offsetTop+'px';map.style.height=ref.height+'px';
  map.innerHTML='<i class="map-thumb"></i>'+rows.map(({id,key},i)=>{
   const y=Math.min(space-(rows.length-i-1)*gap,Math.max(prev+gap,natural[i]*space));prev=y;
   const tip=blockName(id)+' · '+marksLegend[key];
   return btn('mapPin:'+id,`${mapSymbol(key)}<span class="map-tip"><b>${esc(tip)}</b>${esc(short(content(id,version),105))}</span>`,'map-tick',tip,`style="top:${y+16}px;height:${gap}px"`)
  }).join('');updateThumb()
 })
}
function updateThumb(){
 const thumb=$('.map-thumb'),s=$('#scroll');
 if(!thumb||!s.scrollHeight)return;
 thumb.style.height=(s.clientHeight/s.scrollHeight*100)+'%';
 thumb.style.top=(s.scrollTop/s.scrollHeight*100)+'%'
}
function openMap(){
 const rows=mapRows();
 modal('Karta rada',`<p class="muted">V${version} · Najvažnija oznaka za svaki odlomak</p><div class="legend-x">${Object.entries(marksLegend).filter(([k])=>k!=='reply'||role==='teacher').map(([k,t])=>`<span>${mapSymbol(k)}${t}</span>`).join('')}</div>`+
  rows.map(({id,key})=>btn('mapPin:'+id,`${mapSymbol(key)}<span><b>${blockName(id)}</b><small>${esc(short(content(id,version),85))}</small></span>${ic('right',16)}`,'x-li',blockName(id)+' · '+marksLegend[key]+' · '+short(content(id,version),85))).join('')+(!rows.length?note('Ova verzija nema oznaka.'):'')+footer(btn('close','Natrag na rad','secondary')),true)
}
function mapGo(id){
 const row=mapRows().find(x=>x.id===id);if(!row)return;
 close();hidePanel();
 if(row.key==='review'){jumpBlock(id);showProof(row.c.id);return}
 if(row.c){selectComment(row.c.id,true,id);return}
 jumpBlock(id);
}
