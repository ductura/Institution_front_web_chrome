"use strict";
// Student sends a new local snapshot. Teacher decisions belong to that specific request.
function revisionActions(c,staff,preview){
 const p=latestProof(c);
 let out=p?btn('proof:'+c.id,ic('plan',16)+proofLabels[p.status],'quiet gold'):'';
 if(!staff&&!preview&&!c.resolved&&!pending(c))out+=btn('revise:'+c.id,ic('pen',15)+'Prikaži doradu','secondary');
 return out?'<div class="flex between wrap proof-actions">'+out+'</div>':''
}
const sharedItem=id=>state.shared?.items.find(i=>i.id===id);
function beginRevision(id,which='edit',chosen=null){
 const c=get(id),item=sharedItem(id);
 if(!c||!item||c.resolved||pending(c)||role!=='student')return;
 const prev=state.questions[id]||{};
 const b=chosen||prev.block||latestProof(c)?.block||c.block||'a',v=latest();
 const target=content(b,v)?b:'a';
 const kind=chosen?which:prev.kind||which;
 const before=content(target,v);
 const after=prev.block===target&&prev.v===v?prev.after:before;
 const list=paras(v).map(el=>[el.id,(anchors(c).some(a=>a.block===el.id)?'★ ':'')+blockName(el.id)+' · '+short(content(el.id,v),32)]);
 modal('Prikaži doradu',`<p class="x-prompt">${esc(item.task)}</p>
 <form id="revisionForm" data-id="${id}" data-kind="${kind}" data-v="${v}" data-block="${target}">
 <div class="x-pills"><button type="button" class="${kind==='edit'?'on':''}" data-act="revKind:edit">Predloži izmjenu</button><button type="button" class="${kind==='keep'?'on':''}" data-act="revKind:keep">Zadrži tekst</button></div>
 <div class="field"><label for="revBlock">Mjesto u radu · V${v}</label>${options('revBlock',list,target)}</div>
 <details class="original" ${kind==='keep'?'open':''}><summary>Izvorni odlomak</summary><blockquote>${esc(before)}</blockquote></details>
 <div class="field" ${kind==='keep'?'hidden':''}><label for="revNew">Dorađeni odlomak</label><textarea rows="6" maxlength="4000" id="revNew">${esc(after)}</textarea>
 <div class="flex between wrap">${(c.id===2&&target==='b'&&before.includes('spremnosti mladih da se uključe'))?btn('sampleRevision','Isprobaj primjer','quiet gold'):c.id===1&&target==='a'?btn('sampleRevision','Isprobaj primjer','quiet gold'):''}${btn('excerpt','Izdvoji označeni dio','quiet')}</div>
 <div id="pickedCopy" class="tiny"></div></div>
 <div class="field"><label for="revWhy">${kind==='edit'?'Što si promijenila i zašto?':'Zašto želiš zadržati tekst?'}</label><textarea id="revWhy" rows="3" maxlength="1600" required>${esc(prev.why||'')}</textarea></div>
 <p class="form-error" id="revErr" role="alert"></p>${note(kind==='edit'?'Nastat će lokalna verzija V'+(v+1)+'. Ranije predaje ostaju sačuvane.':'Obrazloženje ostaje uz postojeću verziju.')}
 ${footer(btn('plan','Natrag','soft')+'<button type="submit" class="primary">Zatraži pregled</button>')}</form>`,true);
 saveRevisionDraft()
}
function saveRevisionDraft(){
 const f=$('#revisionForm');if(!f)return;
 const {id,kind,block,v}=f.dataset;
 const prev=state.questions[id],after=$('#revNew').value;
 const clip=prev?.block===block&&prev?.after===after?prev.excerpt:'';
 state.questions[id]={v:+v,kind,block,after,why:$('#revWhy').value,excerpt:clip||''};
 $('#pickedCopy').textContent=clip?'Istaknuto · '+short(clip,120):'Možeš izdvojiti izmijenjeni dio odlomka.';
 save()
}
function sendRevision(c,d){
 const from=latest(),b=d.block,before=content(b,from),why=d.why.trim();
 if(role!=='student'||!sharedItem(c.id)||pending(c)||c.resolved||d.v!==from||!before)return 'Ponovno otvori aktualnu stavku plana.';
 if(!why)return 'Dodaj kratko obrazloženje.';
 const keep=d.kind==='keep',after=keep?before:d.after.trim();
 if(!keep&&(!after||after===before))return 'Unesi izmjenu ili odaberi „Zadrži tekst”.';
 const entry={from,to:from+(keep?0:1),day:localDay(),short:new Intl.DateTimeFormat('hr-HR',{day:'numeric',month:'numeric'}).format(new Date()),why,before,after,block:b,keep,excerpt:!keep&&after.includes(d.excerpt)?d.excerpt:'',status:'pending',event:++state.eventNo,task:sharedItem(c.id).task};
 if(!keep){state.submissions.push({block:b,after,day:entry.day,short:entry.short});appendVersion(entry)}
 (c.proofs??=[]).push(entry);delete state.questions[c.id];save();return ''
}
function proofBody(p){
 const excerpt=p.excerpt?`<blockquote>${esc(p.excerpt)}</blockquote>`:'';
 return `<div class="flex between wrap x-meta"><b>${chapterName(p.block)} · V${p.from}${p.keep?'':' / V'+p.to}</b><span>${esc(p.day)}</span></div>`+
 (p.keep?'<p class="muted">Studentica želi zadržati tekst.</p><blockquote>'+esc(p.before)+'</blockquote>':paired(p.before,p.after,p.from,p.to))+
 (excerpt?'<div class="tiny inset-top">Studentica je označila</div>'+excerpt:'')+
 `<div class="reply x-why"><b>${esc(student)}</b><p>${esc(p.why)}</p></div>`+
 (p.reason?`<div class="reply x-why"><b>${teacher} · ${esc(p.reviewDay)}</b><p>${esc(p.reason)}</p></div>`:'')
}
function showProof(id){
 const c=get(id),p=latestProof(c);if(!p)return;
 const staff=role==='teacher';
 const title=p.status==='pending'?(staff?'Provjeri doradu':'Čeka pregled'):p.status==='accepted'?'Prihvaćeno':'Vraćeno na doradu';
 const past=c.proofs.slice(0,-1).reverse().map(x=>'<details class="x-chapter"><summary>'+esc(x.day)+' · '+(x.status==='returned'?'Vraćeno':'Prihvaćeno')+'</summary>'+proofBody(x)+'</details>').join('');
 let actions=btn('proofSpot:'+id,'V'+p.to+' u radu','soft');
 if(staff&&pending(c))actions+=btn('giveBack:'+id,'Vrati na doradu','secondary')+btn('approve:'+id,ic('check',16)+(p.keep?'Prihvati obrazloženje':'Prihvati doradu'),'primary');
 if(!staff&&!pending(c)&&!c.resolved&&sharedItem(id))actions+=btn('revise:'+id,'Nova dorada','primary');
 modal(title,`<p class="x-prompt">${esc(p.task||sharedItem(id)?.task||c.body)}</p>`+proofBody(p)+past+
 (staff&&pending(c)?'<div class="field"><label for="decision">Poruka uz odluku</label><textarea id="decision" rows="2" maxlength="1600" placeholder="Pri vraćanju napiši što još treba doraditi."></textarea></div><p class="form-error" role="alert" id="decisionErr"></p>':'')+footer(actions),true)
}
function decide(c,accept,msg){
 if(role!=='teacher'||!pending(c))return false;
 if(!accept&&!msg.trim())return false;
 const p=latestProof(c);
 p.status=accept?'accepted':'returned';p.reason=msg.trim()||(p.keep?'Prihvaćam obrazloženje.':'Prihvaćam doradu.');p.reviewDay=localDay();
 c.resolved=accept;
 if(accept)state.plan=state.plan.filter(id=>id!==c.id);
 else if(!state.plan.includes(c.id))state.plan.push(c.id);
 c.replies.push({text:p.reason,role:'teacher'});save();return true
}
function decision(id,yes){
 const c=get(id);
 if(!decide(c,yes,$('#decision')?.value||'')){if($('#decisionErr'))$('#decisionErr').textContent='Napiši što još treba doraditi.';return}
 close();hidePanel();if(selected===id)selected=visibleComments()[0]?.id||null;
 refresh();toast(yes?'Prihvaćeno · stavka je riješena':'Studentica može doraditi stavku')
}

// Only explicitly recorded public meeting decisions enter the shared minutes.
let meetingIndex=0;
const outcomes={talk:'Razmotreno',agreed:'Dogovoreno',question:'Otvoreno pitanje',task:'Zadatak'};
function meetingDraft(){
 const k=String(version);
 return state.consultations[k]??={entries:{},due:''}
}
function recordMeeting(c){
 const m=meetingDraft();
 if(!m.entries[c.id])m.entries[c.id]={kind:'talk',text:''};
 return m.entries[c.id]
}
function together(index=0){
 const rows=visibleComments();if(!rows.length){meetingBook();return}
 const at=meetingIndex=Math.min(rows.length-1,Math.max(0,index)),c=rows[at],text=c.block?content(c.block,c.version):'';
 const quote=validAnchor(c)?esc(text.slice(0,c.start))+'<span class="inked">'+esc(c.quote)+'</span>'+esc(text.slice(c.end)):esc(c.quote||'Komentar se odnosi na cijeli rad.');
 const steps=rows.map((entry,i)=>btn('discuss:'+i,'<i></i>',i===at?'here':i<at?'before':'','Stavka '+(i+1))).join('');
 const replies=c.replies.map(r=>'<div class="reply"><b>'+esc(r.role==='student'?student:teacher)+'</b><p>'+esc(r.text)+'</p></div>').join('');
 const entry=role==='teacher'?recordMeeting(c):null;if(entry)save();
 const field=role==='teacher'?`<div class="meeting-editor"><div class="flex between wrap"><label for="meetKind">Za zapisnik</label>${options('meetKind',Object.entries(outcomes),entry.kind)}</div><textarea id="meetText" data-id="${c.id}" rows="2" maxlength="1600" placeholder="Dodaj dogovor ili pitanje za sljedeći susret…">${esc(entry.text)}</textarea></div>`:'';
 modal('Konzultacije',`<div class="consult ${classNameFor(c)}"><div class="flex between"><b>${esc(chapterName(c.block))} · V${c.version}</b><span class="muted">${at+1} od ${rows.length}</span></div><div class="meet-progress">${steps}</div>`+
 (c.links?.length?cardsForLink(c,true):'<div class="passage">'+quote+'</div>')+
 `<div class="flex between">${tag(c)}<span class="location">${esc(c.author==='student'?student:teacher)}</span></div><p class="prompt">${esc(c.body)}</p>`+
 (c.proposal?'<div class="proposed"><span>Prijedlog</span>'+esc(c.proposal)+'</div>':'')+replies+field+
 '<div class="flex between wrap meeting-nav">'+ib('discuss:'+(at-1),'left','Prethodna stavka','secondary',at?'':'disabled')+btn('minutes',ic('file',16)+'Zapisnik','quiet gold')+(at<rows.length-1?btn('discuss:'+(at+1),'Sljedeća stavka','primary'):btn('minutes','Završi','primary'))+'</div></div>',true)
}
function makeMinutes(v,day=localDay()){
 const draft=state.consultations[v];
 if(!draft)return null;
 const items=Object.entries(draft.entries).map(([k,row])=>{
  const c=get(k);if(!c||c.version!==+v)return null;
  return {id:c.id,kind:row.kind,parts:anchors(c).map(a=>({place:chapterName(a.block),quote:a.quote})),question:c.body,text:row.text.trim()}
 }).filter(Boolean);
 if(!items.length)return null;
 return {v:+v,day,due:draft.due,items,confirmed:{},number:state.minutes.length+1}
}
const userDay=d=>d?new Date(d+'T12:00:00').toLocaleDateString('hr-HR'):'Nije dogovoren';
function minutesBody(doc,preview=false){
 let out=`<div class="minute-meta"><span>${esc(doc.day)} · Predaja V${doc.v}</span><b>${esc(title)}</b><span>${teacher} · ${student}</span></div>`;
 for(const [kind,label] of Object.entries(outcomes)){
  const group=doc.items.filter(i=>i.kind===kind);if(!group.length)continue;
  out+='<h3>'+({talk:'Razmotrene teme',agreed:'Dogovorene izmjene',question:'Otvorena pitanja',task:'Dogovoreni zadaci'})[kind]+'</h3>';
  out+=group.map(item=>`<article class="meeting-line"><small>${item.parts.map(p=>esc(p.place)).join(' · ')||'Cijeli rad'} · Komentar ${item.id}</small><p>${esc(item.text||item.question)}</p>${item.parts.map(p=>'<blockquote>'+esc(p.quote)+'</blockquote>').join('')}${item.text?'<small>Polazište · '+esc(item.question)+'</small>':''}</article>`).join('')
 }
 out+=preview?`<div class="field"><label for="meetingDue">Rok sljedeće predaje</label><input id="meetingDue" type="date" value="${esc(doc.due)}"></div>`:'<p class="due-line">Rok sljedeće predaje · '+userDay(doc.due)+'</p>';
 if(!preview)out+='<div class="signs">'+[['teacher',teacher],['student',student]].map(([k,name])=>'<div><b>'+name+'</b><small>'+(doc.confirmed[k]?'Potvrđeno · '+esc(doc.confirmed[k]):'Čeka potvrdu')+'</small></div>').join('')+'</div>';
 return out
}
function minutesPreview(){
 if(role!=='teacher'){meetingBook();return}
 const d=makeMinutes(version);if(!d){meetingBook();return}
 modal('Prijedlog zapisnika',minutesBody(d,true)+note('Zapisnik obuhvaća otvorene teme ovih konzultacija i ručno označene odluke. Potvrđena kopija ostaje u prototipu.')+
 footer(btn('discuss:'+meetingIndex,'Natrag','soft')+btn('createMinutes',ic('check',16)+'Spremi i potvrdi','primary')),true)
}
function commitMinutes(){
 if(role!=='teacher')return;
 const doc=makeMinutes(version);if(!doc)return;
 doc.confirmed.teacher=localDay();state.minutes.push(doc);delete state.consultations[version];save();
 minuteRecord(doc.number)
}
function meetingBook(){
 let draft=role==='teacher'?Object.keys(state.consultations).filter(k=>Object.keys(state.consultations[k].entries).length):[];
 modal('Zapisnici konzultacija',draft.map(v=>btn('draftMeeting:'+v,ic('pen')+'Nastavi nacrt · V'+v,'jump')).join('')+
 (state.minutes.length?[...state.minutes].reverse().map(d=>btn('record:'+d.number,ic('file')+'<span><b>Susret '+d.number+' · V'+d.v+'</b><small>'+esc(d.day)+' · '+(d.confirmed.student?'Obje potvrde':'Čeka studenticu')+'</small></span>'+ic('right'),'x-li')).join(''):'<p class="muted">Još nema spremljenih zapisnika. Otvori konzultacije uz komentar i prođi kroz teme.</p>')+
 footer(btn('close','Zatvori','soft')+(visibleComments().length?btn('together',ic('team',16)+'Konzultacije','primary'):'')),true)
}
function minuteRecord(n){
 const d=state.minutes[n-1];if(!d)return;
 const prompt=!d.confirmed.student?(role==='teacher'?btn('switchFor:'+n,ic('eye',16)+'Prikaz studentice','primary'):btn('ack:'+n,ic('check',16)+'Potvrdi zapisnik','primary')):'';
 modal('Zapisnik konzultacija · '+n,minutesBody(d)+note('Potvrde su simulirane na ovom uređaju.')+
 footer(btn('records','Svi zapisnici','soft')+btn('printMinutes:'+n,ic('download',16)+'Preuzmi','secondary')+prompt),true)
}
function downloadMinutes(n){
 const d=state.minutes[n-1];if(!d)return;
 const data=`<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Zapisnik · Ductura</title><style>body{max-width:680px;margin:6vw auto;padding:0 6vw;color:#272922;font:16px/1.6 system-ui;overflow-wrap:anywhere}h1,h3{font-family:Georgia,serif}h3{margin-top:32px}span,b,small{display:block}small{color:#615e51}blockquote{margin:8px 0;padding-left:14px;border-left:2px solid #bd995e;font-family:Georgia,serif}.meeting-line,.signs,.due-line{padding:10px 0;border-top:1px solid #ccc;break-inside:avoid}.signs{display:flex;gap:24px}p{white-space:pre-wrap}</style><main><small>DUCTURA · PRIVATNI PROTOTIP · SIMULACIJA</small><h1>Zapisnik konzultacija · ${d.number}</h1>${minutesBody(d)}</main></html>`;
 D30.download(new Blob([data],{type:'text/html;charset=utf-8'}),'Ductura_zapisnik_'+n+'.html');
}


// The example maps sentences by hand where the relationship is clear. No guessed attribution.
function sentences(text){
 if(!text)return [];
 if(/^(Verba,|van Deth,)/.test(text))return [text];
 if(typeof Intl.Segmenter==='function')return [...new Intl.Segmenter('hr',{granularity:'sentence'}).segment(text)].map(s=>s.segment.trim()).filter(Boolean);
 return text.split(/(?<=[.!?])\s+/).filter(Boolean)
}
const correspond={
 a:[[1,0,0],[null,1,1]],b:[[null,0,0],[0,1,1]],c:[[0,0,0],[null,1,1]],
 d:[[0,0,0],[null,null,1]],e:[[null,null,0],[null,null,1]],f:[[null,0,0],[0,null,1]],
 g:[[0,0,0],[null,1,1]],h:[[0,0,0],[null,1,1]],i:[[null,0,0],[null,null,1]],
 j:[[0,0,0],[null,null,1]],k:[[0,0,0],[null,null,1]],l:[[null,0,0],[0,1,1]],
 m:[[null,null,0],[0,0,1]],n:[[0,0,0],[null,null,1]],o:[[null,null,0],[null,0,1]],p:[[0,0,0]],q:[[null,0,0]],s:[[null,null,0]],r:[[null,0,null]]
};
function sentenceHistory(id,number,v){
 const source=sentences(content(id,v))[number];
 if(!source)return [];
 let row=correspond[id]?.find(item=>item[Math.min(v,3)-1]===number);
 const base=sentences(content(id,3));
 if(v>3)row=correspond[id]?.find(item=>item[2]===base.indexOf(source));
 const timeline=[];
 for(let n=1;n<=v;n++){
  let data=sentences(content(id,n));
  let part=n===v?source:n<=3&&row?data[row[n-1]??-1]:data.find(x=>x===source);
  if(!part&&n<v&&n>=3&&data.length===sentences(content(id,v)).length&&data.every((x,j)=>j===number||x===sentences(content(id,v))[j]))part=data[number];
  if(part)timeline.push({n,part})
 }
 return timeline
}
function lineFrames(id,number,v){
 const rows=sentenceHistory(id,number,v),steps=[];let last='';
 for(const {n,part} of rows){
  const words=part.match(/\S+\s*/g)||[];
  let first=0,old=last.match(/\S+\s*/g)||[];
  while(first<words.length&&words[first]===old[first])first++;
  if(last===part){steps.push({n,part,label:'Bez promjene'});continue}
  if(last&&first<old.length)steps.push({n,part:old.slice(0,first).join(''),removed:old.slice(first).join(''),label:'Uklonjeni dio'});
  for(let i=first;i<words.length;i++){
   const fragment=words.slice(0,i+1).join('');
   steps.push({n,part:fragment,label:/\(\d{4}\)|, \d{4}\)/.test(fragment)&&i===words.length-1?'Naveden izvor':last?'Preoblikovanje':'Prva formulacija'})
  }
  steps.push({n,part,label:'Predana rečenica'});last=part
 }
 return steps
}
let reel=null;
function pauseLine(){
 if(!reel)return;
 clearInterval(reel.interval);reel.interval=null
}
function clearLine(){
 pauseLine();reel=null;$('#lineReel')?.remove()
}
function sentenceMenu(id){
 const list=sentences(content(id,version));
 modal('Nastanak rečenice','<p class="muted">'+blockName(id)+' · Odaberi rečenicu za oglednu reprodukciju.</p>'+list.map((t,i)=>btn('line:'+id+'_'+i,'<span class="label">Rečenica '+(i+1)+'</span><span>'+esc(t)+'</span>','search-result')).join('')+footer(btn('passage:'+id,'Natrag','soft')),true)
}
function sentenceFromSelection(a){
 if(!a)return;
 const t=content(a.block,a.version),parts=sentences(t);
 let start=0,number=parts.findIndex(x=>{const off=t.indexOf(x,start);start=off+x.length;return a.start<start&&a.end>off});
 openLine(a.block,Math.max(0,number))
}
function openLine(id,number=0){
 const steps=lineFrames(id,number,version);if(!steps.length||mode!=='read')return;
 close();hidePanel();hideSelection();clearLine();window.getSelection()?.removeAllRanges();
 const host=$('[data-block="'+id+'"]');if(!host)return;
 reel={id,number,steps,at:0,interval:null};
 host.insertAdjacentHTML('beforeend',`<aside id="lineReel" aria-label="Nastanak rečenice"><div class="flex between"><b>Nastanak rečenice</b><div class="flex">${btn('sentence:'+id,'Odaberi','quiet gold')+ib('lineClose','close','Zatvori nastanak rečenice','small')}</div></div><div class="flex between"><small>Simulacija · rečenica ${number+1}</small><small id="lineTime"></small></div><div id="lineGlyphs"></div><div class="line-controls">${ib('linePlay','triangle','Pokreni ili pauziraj','')}<input id="lineSeek" type="range" min="0" max="${steps.length-1}" value="0" aria-label="Tijek nastanka rečenice">${ib('lineBack','prior','Prethodna faza','small')+ib('lineNext','next','Sljedeća faza','small')}</div><div class="line-versions">${sentenceHistory(id,number,version).map(x=>btn('lineTo:'+x.n,'V'+x.n,'')).join('')}</div></aside>`);
 layoutMap();goTo($('#lineReel'),'anchor');paintLine();
 if(!reduce())toggleLine()
}
function paintLine(){
 const el=$('#lineGlyphs');if(!el||!reel){pauseLine();return}
 const {steps,at,interval}=reel,x=steps[at];
 $('#lineTime').textContent='V'+x.n+' · '+x.label;
 el.innerHTML=esc(x.part)+(x.removed?'<del>'+esc(x.removed)+'</del>':'')+'<i></i>';el.scrollTop=el.scrollHeight;
 $('#lineSeek').value=at;$('#lineSeek').setAttribute('aria-valuetext','V'+x.n+' · '+x.label);
 $('#lineReel [data-act="linePlay"]').innerHTML=ic(interval?'pause':at===steps.length-1?'reset':'triangle',16);
 $$('.line-versions button').forEach(b=>b.classList.toggle('on',b.dataset.act==='lineTo:'+x.n))
}
function toggleLine(){
 if(!reel)return;
 if(reel.interval)pauseLine();
 else {
  if(reel.at>=reel.steps.length-1)reel.at=0;
  let delay=0;
  reel.interval=setInterval(()=>{
   if(!reel||delay-- > 0)return;
   reel.at++;const s=reel.steps[reel.at];
   if(s.removed||s.label.startsWith('Predana'))delay=5;
   if(reel.at===reel.steps.length-1)pauseLine();
   paintLine()
  },180)
 }
 paintLine()
}
function lineMove(dir){
 if(!reel)return;
 const {at,steps}=reel;
 const positions=[0,...steps.flatMap((x,i)=>i>0&&(x.removed||x.label.startsWith('Predana')||x.label==='Bez promjene')?[i]:[])];
 const target=dir===1?positions.find(i=>i>at):positions.reverse().find(i=>i<at);
 seekLine(target??at)
}
function seekLine(i){if(!reel)return;pauseLine();reel.at=i;paintLine()}

let held=null,hoverTarget='';
function currentForPeek(){
 const sc=$('#scroll').getBoundingClientRect();
 const visible=id=>{const r=$('[data-block="'+id+'"]')?.getBoundingClientRect();return r&&r.top>sc.top-20&&r.top<sc.bottom-42};
 const id=[hoverTarget,reel?.id,get(selected)?.block].find(x=>x&&visible(x));
 if(id)return id;
 const rows=$$('[data-block]');
 return (rows.find(n=>visible(n.dataset.block))||rows.find(n=>n.getBoundingClientRect().bottom>sc.top))?.dataset.block
}
function holdPrevious(id){
 if(mode!=='read'||version<=1||held)return;
 let host=id?$('#peekParagraph'):$('[data-block="'+currentForPeek()+'"]');
 if(!host)return;
 const b=id||host.dataset.block,txt=content(b,version-1);
 const el=document.createElement('div');el.className='ghost-copy';
 el.innerHTML='<b>V'+(version-1)+' · '+(txt===content(b,version)?'Bez promjene':'Prije')+'</b><span>'+esc(txt||'U ovoj predaji odlomka još nema.')+'</span>';
 host.append(el);host.classList.add('under-peek');held={el,host};
 const bounds=(id?$('.modal-body'):$('#scroll')).getBoundingClientRect(),r=el.getBoundingClientRect();
 const shift=Math.max(bounds.top+8-r.top,Math.min(0,bounds.bottom-r.bottom-8));
 el.style.translate='0 '+shift+'px'
}
function releasePeek(){if(held){held.host.classList.remove('under-peek');held.el.remove();held=null}}
function holdButton(id=''){
 return version<2?'':btn('hold',ic('layers',17)+'<span>Drži za V'+(version-1)+'</span>','hold-before','Drži za prethodnu verziju · V'+(version-1),'data-peek="'+id+'"')
}
function setupPeek(){
 document.addEventListener('pointerover',e=>{const id=e.target.closest('[data-block]')?.dataset.block;if(id)hoverTarget=id});
 document.addEventListener('pointerdown',e=>{
  const b=e.target.closest('[data-peek]');if(!b||e.button!==0)return;
  e.preventDefault();b.setPointerCapture?.(e.pointerId);holdPrevious(b.dataset.peek)
 });
 document.addEventListener('contextmenu',e=>{if(e.target.closest('[data-peek]'))e.preventDefault()});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,releasePeek,true);
 window.addEventListener('blur',releasePeek);
 document.addEventListener('visibilitychange',()=>{releasePeek();if(document.hidden)pauseLine()});
 document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.target.matches('input,textarea,select'))return;
  if(e.key.toLowerCase()==='v'&&(!dialog.open||$('#peekParagraph'))){e.preventDefault();holdPrevious($('#peekParagraph')?.dataset.id)}
  if(e.target.matches('[data-peek]')&&[' ','Enter'].includes(e.key)){e.preventDefault();holdPrevious(e.target.dataset.peek)}
 });
 document.addEventListener('keyup',e=>{if(['v',' ','enter'].includes(e.key.toLowerCase()))releasePeek()})
}


function tour(){
 const id=state.comments.find(c=>c.links?.length)?.id;
 const picked=state.comments.filter(pending).sort((a,b)=>latestProof(b).event-latestProof(a).event)[0]||state.comments.find(c=>latestProof(c));
 const rows=[
 [role==='teacher'?'updates':'versions','pulse',role==='teacher'?'Od zadnjeg pregleda':'Predane verzije','Usporedi promjene i otvori pripadajući odlomak.'],
 [id?'links:'+id:'passage:a','link','Jedan komentar na više mjesta','U novom komentaru poveži odlomke iz različitih poglavlja.'],
 ['map','map','Karta rada','Oznake uz rub vode do odgovora, dorada i izmjena.'],
 ['tourLine','play','Nastanak rečenice','Prati oglednu izmjenu izravno u tekstu rada.'],
 ['tourPeek','layers','Brza usporedba','Zadrži tipku V ili gumb za prethodnu verziju.'],
 [picked?'proof:'+picked.id:'plan','plan','Provjera dorade','U studentskom planu otvori „Prikaži doradu”. Nastavnik odlučuje o prijedlogu.'],
 ...(role==='teacher'?[['bank','feather','Moji komentari','Uredi predloške za kolegij. Najčešćih pet prati označeni tekst.']]:[]),
 ['tourMeet','team','Konzultacije i zapisnik','Odaberi dogovor, pitanje ili zadatak i spremi zajednički zapisnik.']
 ];
 modal('Mentorski pregled',`<p class="muted">Ductura · Izdanje 2.1 · Odaberi što želiš isprobati.</p>`+
 rows.map(([act,icon,name,copy])=>btn(act,ic(icon,20)+'<span><b>'+name+'</b><small>'+copy+'</small></span>'+ic('right',16),'x-li')).join('')+
 note('Izmišljeni primjer. Uloge, predaje i reprodukcija su simulirane. Promjene se čuvaju '+(memoryOnly?'do zatvaranja stranice.':'u ovom pregledniku.')+' Ne unosi stvarne studentske podatke.')+
 footer(btn('keys','Prečaci','soft')+btn('resetAsk','Vrati početni primjer','soft danger')+btn('close','Zatvori','primary')),true)
}
function jumpLinked(id,i){
 const c=get(id),a=anchors(c)[i];if(!validAnchor(a))return;
 close();hidePanel();selectComment(id,false,a.block)
}
function reviewAction(key,v,n){
 const [first,second]=(v||'').split('_');
 switch(key){
 case 'links':showLinked(get(n));break;
 case 'where':jumpLinked(+first,+second);break;
 case 'addToComment':connect(formAnchor,true);break;
 case 'join':connect(rangeDraft);break;
 case 'joinBlock':connect(completeAnchor(v,version));break;
 case 'places':linkOverview();break;
 case 'finishLink':finishLink();break;
 case 'cancelLink':finishLink(true);break;
 case 'untie':linkWork.links.splice(n-1,1);linkOverview();break;
 case 'addPlace':choosePlace();break;
 case 'clip':clipPlace(v);break;
 case 'pickSentence':{
  const a=completeAnchor(linkExcerpt,linkWork.version,sentences(content(linkExcerpt,linkWork.version))[n]);
  remembered=a;$('#previewWords').textContent=a.quote;
  $('#exactWords').setSelectionRange(a.start,a.end);$('#clipErr').textContent='';break}
 case 'keepClip':saveClip();break;
 case 'bank':showBank();break;
 case 'bankIn':showBank(true);break;
 case 'bankList':bankPage();break;
 case 'bankBack':if(returnFromBank)newComment(formAnchor,true);else close();break;
 case 'editQuick':editQuick(n);break;
 case 'quick':insertQuick(n,false);break;
 case 'insertQuick':insertQuick(n,true);break;
 case 'trashQuick':modal('Ukloni predložak','<p>'+esc(bankItem(n).label)+' · Već objavljeni komentari ostaju sačuvani.</p>'+footer(btn('bankList','Odustani','soft')+btn('deleteQuick:'+n,'Ukloni','primary')));break;
 case 'deleteQuick':if(role==='teacher'){state.banks.fpzg=courseLibrary().filter(x=>x.id!==n);save();bankPage()}break;
 case 'mapPin':mapGo(v);break;
 case 'map':openMap();break;
 case 'updates':{const a=activity();updates(!a.all.length&&a.tasks.length?'tasks':!a.all.length&&a.incoming.length?'incoming':'all');break}
 case 'uf':updates(v);break;
 case 'us':updates(changesFilter,changeAt+n);break;
 case 'uj':updates(changesFilter,n);break;
 case 'atChange':{const x=diffList().find(c=>c.id===v);if(x){openVersion(x.after?latest():state.baseline);jumpBlock(v)}break}
 case 'readAll':modal('Zabilježi pregled','<p>Verzija V'+latest()+' postat će novo polazište za izmjene i odgovore. Zahtjevi za pregled ostaju otvoreni do odluke.</p>'+footer(btn('updates','Natrag','soft')+btn('confirmRead','Označi pregledanim','primary')));break;
 case 'confirmRead':if(role==='teacher'){state.baseline=latest();state.reviewedEvents=state.eventNo;state.checkedDay=localDay();save();close();hidePanel();refresh();toast('Pregled zabilježen · V'+latest())}break;
 case 'revise':beginRevision(n);break;
 case 'revKind':{const f=$('#revisionForm'),id=+f.dataset.id;saveRevisionDraft();beginRevision(id,v,f.dataset.block);break}
 case 'sampleRevision':{
  const f=$('#revisionForm'),b=f.dataset.block,txt=content(b,latest());
  $('#revNew').value=b==='b'?txt.replace('spremnosti mladih da se uključe u politički život izvan mreže','stvarnog sudjelovanja mladih u političkom životu izvan mreže'):txt+' Prvim susretom smatram prvo uočavanje političke poruke, bez obzira na kasniju reakciju.';
  $('#revWhy').value=b==='b'?'Pitanje sam uskladila s podacima o aktivnostima iz posljednjih dvanaest mjeseci.':'Odvojila sam uočavanje objave od reagiranja na nju.';saveRevisionDraft();break}
 case 'excerpt':{
  const e=$('#revNew'),text=e.value.slice(e.selectionStart,e.selectionEnd).trim();
  if(!text){$('#pickedCopy').textContent='Najprije označi dio dorađenog odlomka.';break}
  state.questions[$('#revisionForm').dataset.id].excerpt=text;saveRevisionDraft();break}
 case 'proof':showProof(n);break;
 case 'proofSpot':{const p=latestProof(get(n));openVersion(p.to);jumpBlock(p.block);break}
 case 'approve':decision(n,true);break;
 case 'giveBack':decision(n,false);break;
 case 'previewAsTeacher':switchRole();showProof(n);break;
 case 'minutes':minutesPreview();break;
 case 'records':meetingBook();break;
 case 'draftMeeting':openVersion(n);minutesPreview();break;
 case 'createMinutes':commitMinutes();break;
 case 'record':minuteRecord(n);break;
 case 'switchFor':switchRole();minuteRecord(n);break;
 case 'ack':if(role==='student'&&!state.minutes[n-1].confirmed.student){state.minutes[n-1].confirmed.student=localDay();save();minuteRecord(n)}break;
 case 'printMinutes':downloadMinutes(n);break;
 case 'sentence':sentenceMenu(v);break;
 case 'sentenceHere':sentenceFromSelection(rangeDraft);break;
 case 'line':openLine(first,+second);break;
 case 'lineClose':clearLine();layoutMap();break;
 case 'linePlay':toggleLine();break;
 case 'lineBack':lineMove(-1);break;
 case 'lineNext':lineMove(1);break;
 case 'lineTo':if(reel)seekLine(reel.steps.findLastIndex(s=>s.n===n));break;
 case 'tourPeek':openVersion(3);jumpBlock('a');passageMenu('a');break;
 case 'tourLine':openVersion(3);openLine('a',0);break;
 case 'tourMeet':openVersion(3);filter='all';refresh();together(0);break;
 case 'tour':tour();break;
 }
}
function workshopEvents(){
 setupPeek();
 document.addEventListener('submit',e=>{
  const f=e.target;
  if(f.id==='bankForm'){e.preventDefault();saveQuick(+f.dataset.id)}
  if(f.id==='revisionForm'){
   e.preventDefault();saveRevisionDraft();const id=+f.dataset.id,d=state.questions[id];
   const error=sendRevision(get(id),d);
   if(error){$('#revErr').textContent=error;return}
   const p=latestProof(get(id));openVersion(p.to);jumpBlock(p.block);
   modal('Zahtjev je spreman','<p>'+esc(p.keep?'Obrazloženje je uz verziju V'+p.to+'.':'Dorada je spremljena u lokalnu verziju V'+p.to+'.')+' Otvori nastavnički prikaz za provjeru.</p>'+footer(btn('close','Zatvori','soft')+btn('previewAsTeacher:'+id,'Provjeri kao nastavnik','primary')))
  }
 });
 document.addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='revBlock'){
   const f=$('#revisionForm');const d=state.questions[f.dataset.id];
   if(d.kind==='edit'&&d.after!==content(d.block,d.v)){
    const chosen=el.value;el.value=d.block;
    const err=$('#revErr');err.innerHTML='Nova lokacija zamijenit će tekst nacrta. '+btn('moveDraft:'+chosen,'Promijeni odlomak','quiet gold');
    err.querySelector('button').onclick=()=>beginRevision(+f.dataset.id,f.dataset.kind,chosen);return
   }
   beginRevision(+f.dataset.id,f.dataset.kind,el.value)
  }
  if(el.id==='meetKind'){recordMeeting(get($('#meetText').dataset.id)).kind=el.value;save()}
 });
 document.addEventListener('input',e=>{
  const el=e.target;
  if(el.id==='meetText'){recordMeeting(get(el.dataset.id)).text=el.value;save()}
  if(el.id==='meetingDue'){meetingDraft().due=el.value;save()}
  if(el.id==='revNew'||el.id==='revWhy')saveRevisionDraft();
  if(el.id==='lineSeek')seekLine(+el.value);
 })
}
