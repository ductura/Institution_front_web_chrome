"use strict";
let pendingAnchors=[],pendingComment=0,replayVersions=[],frame=0;
function stopPlayback(){clearInterval(playing);playing=null}
function pauseReplay(){if(playing){stopPlayback();replayLabel()}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseReplay()});
window.addEventListener('pagehide',pauseReplay);
function showThread(id,i=0,reveal=false){
 const c=thread(id);if(!c)return;
 selected=c.id;const a=c.anchors[i];closeModal(false);hide();
 if(reveal){
  if(!scopeThreads().includes(c)&&a){const ix=displayHeads.findIndex(h=>h.n===headingOf(resolve(a.pid)));if(ix>=0)setActive(ix)}
  if(!sortedThreads().includes(c))filter='all';openRight('mentor')
 }else renderRight(true);
 schedulePins();
 if(a){let n=anchorRange(a);if(n)scrollToNode(n,scrollBox.clientHeight*.31);else toast('Označeni tekst više nije jednoznačan. Otvori razgovor.')}
 if(!a&&!reveal)return talk(c);
 const el=$('[data-thread="'+selected+'"]');if(el){let s=$('.rightScroll');s.scrollTop+=el.getBoundingClientRect().top-s.getBoundingClientRect().top-10}
}
function composeComment(extra=0){
 pendingComment=extra;pendingAnchors=getAnchors();
 let b=currentBlock();let options={general:'Cijeli rad',title:'Naslov rada'};
 if(pendingAnchors.length)options.selection='Označeni tekst';
 if(b)options.para='Trenutačni odlomak ili objekt';
 for(const n of ed.children)if(n.matches('figure,table')||n.textContent.trim())options['node-'+n.id]=short(n.textContent.trim()||n.querySelector('img')?.alt||'Slika ili tablica',62);
 let scope=pendingAnchors.length?'selection':selection&&b?.textContent.trim()?'para':'general';
 show(extra?'Poveži novo mjesto':mentor?'Novi komentar':'Pitaj mentora',
 select('where','Mjesto',options,scope)+'<div id="excerpt"></div>'+
 (extra?'':(mentor?select('commentType','Vrsta komentara',labels,'note')+select('template','Brzi odgovori',opt('','Vlastiti komentar','')+state.phrases.map(([t],i)=>opt(String(i),t,'')).join('')):'')+
 field('msg',mentor?'Komentar':'Pitanje','','Napiši poruku…','area')+(mentor?field('proposal','Prijedlog zamjene označenog teksta (neobvezno)')+checkbox('inplan','Dodaj u moj plan dorade'):''))+
 note('Ogledna razmjena. Vidljivo u obje uloge u ovom pregledniku.')+
 footer('postComment',extra?'Poveži':'Dodaj','MessageSquareText'),'','#msg');commentPreview()
}
function commentAnchors(){
 let b=currentBlock();
 if(val('where').startsWith('node-')){const n=resolve(val('where').slice(5));return [{pid:n.id,quote:n.textContent.trim()}]}
 return val('where')==='general'?[]:val('where')==='title'?[{pid:'paperTitle',quote:work.name}]:val('where')==='para'&&b?[{pid:b.id,quote:b.textContent.trim()}]:pendingAnchors
}
function excerpts(c){
 return c.anchors.map((a,i)=>'<blockquote>'+esc(a.quote||'Slika ili tablica')+'</blockquote>'+(anchorRange(a)?quiet('gotoAnchor:'+c.id+':'+i,'Pokaži u radu','ArrowUpRight'):'<small class="amber">Tekst je izmijenjen ili se ponavlja.</small>')).join('')
}
function commentPreview(){
 $('#excerpt').innerHTML=commentAnchors().map(a=>'<blockquote>'+esc(a.quote||'Slika ili tablica')+'</blockquote>').join('')
}
function postComment(){
 const anchors=commentAnchors();
 if(anchors.some(a=>!anchorRange(a)))return warn('Odaberi jedinstven, neprazan dio teksta ili cijeli rad.');
 if(pendingComment){
  if(!anchors.length)return warn('Odaberi mjesto za povezivanje.');
  let c=thread(pendingComment);c.anchors.push(...anchors);save();repaint();return talk(c)
 }
 if(!val('msg'))return warn('Upiši poruku.');
 const id=Math.max(0,...work.threads.map(t=>t.id))+1;
 const c={id,anchors,body:val('msg'),kind:mentor?val('commentType'):'ask',replies:[],state:'open',by:mentor?'mentor':'student',date:now(),proposal:val('proposal'),base:anchors.map(a=>currentText(a.pid))};
 if($('#inplan')?.checked)work.plan.push(id);
 work.threads.unshift(c);save();renderLeft();filter='open';showThread(id,0,true);toast('Komentar je dodan.')
}
function talk(c){
 if(!c)return;selected=c.id;schedulePins();
 const who=role=>role==='student'?work.author:work.mentor;
 const a=c.anchors[0],editableProposal=c.proposal&&a&&a.pid!=='paperTitle'&&anchorRange(a) instanceof Range&&editable()&&!c.decision;
 show('Razgovor '+c.id+' · '+labels[c.kind],'<div class="flex between"><b>'+esc(who(c.by))+'</b><small>'+taskLabel[c.state]+'</small></div>'+excerpts(c)+
 '<div class="chat '+c.by+'">'+esc(c.body)+'</div>'+
 (c.proposal?infoBox('Prijedlog mentora',c.proposal)+(editableProposal?'<div class="flex wrap">'+soft('accept:'+c.id,'Primijeni','Check')+quiet('decline:'+c.id,'Odbij prijedlog','X')+'</div>':c.decision?note(c.decision):''):'')+
 c.replies.map(r=>'<div class="chat '+r.role+'"><small>'+esc(who(r.role))+' · '+esc(r.date||'')+'</small><br>'+esc(r.text)+'</div>').join('')+
 '<div class="flex wrap">'+(mentor?quiet('attach:'+c.id,'Poveži s odabirom','Link2')+quiet('pin:'+c.id,work.plan.includes(c.id)?'Ukloni iz plana':'U plan dorade','Bookmark')+quiet('resolve:'+c.id,c.state==='done'?'Ponovno otvori':'Riješi','CircleCheck'):editable()&&c.state!=='done'?soft('revise:'+c.id,'Doradi tekst','PenLine'):'')+
 (c.state!=='done'&&(c.state==='review'||!mentor)?soft('proof:'+c.id,c.state==='review'?'Pregled dorade':'Pošalji doradu','ClipboardCheck'):'')+'</div>'+field('reply','Odgovor','','Dodaj odgovor…','area')+footer('reply:'+c.id,'Odgovori','Send'))
}
function respond(c,t){
 c.replies.push({text:t,role:mentor?'mentor':'student',date:now()});save();renderRight(true)
}
function revise(c){
 if(!editable())return toast('Prijeđi u način pisanja.');
 const a=c.anchors[0];c.base??=c.anchors.map(a=>currentText(a.pid));work.revising=c.id;save();closeModal(false);hide();
 if(a&&a.pid!=='paperTitle'&&ed.contains(resolve(a.pid)))jump(a.pid,true);
 else if(a?.pid==='paperTitle')return newWorkDialog(true);
 else restoreRange();
 selected=c.id;renderRight(true);schedulePins();toast('Uredi rad pa u razgovoru odaberi „Pošalji doradu”.')
}
function proof(c){
 const v=work.versions.find(x=>x.n===c.version)||work.versions.at(-1),old=htmlNode(v?.html||'');
 let pairs=c.proof||c.anchors.map((a,i)=>[c.base?.[i]??[...old.children].find(n=>n.id===a.pid)?.textContent??a.quote,currentText(a.pid)]);
 if(!pairs.length)pairs=[[c.body,work.name]];
 show('Dorada · '+c.id,infoBox('Zadatak',c.task||c.body)+pairs.map(([x,y])=>'<div class="preview">'+compareWords(x,y)+'</div>').join('')+note(c.proof?'Usporedba u trenutku slanja.':'Usporedba s dostupnim početnim odlomkom. Ako je mjesto izmijenjeno, provjeri cijeli kontekst.')+
 (c.replies.length?infoBox('Zadnja poruka',c.replies.at(-1).text):'')+
 (mentor?field('reason','Povratna informacija','','Što još treba doraditi?','area')+footer('resolve:'+c.id,'Prihvati doradu','Check','return:'+c.id,'Vrati na doradu'):c.state==='review'?soft('talk:'+c.id,'Otvori razgovor','MessageCircle'):field('reason','Opiši što se promijenilo','','Sažmi doradu za mentora.','area')+footer('sendProof:'+c.id,'Pošalji doradu','Send')),'wide')
}
function plan(){
 const ids=mentor?work.plan:work.shared,items=ids.map(thread).filter(Boolean);
 show('Plan dorade',infoBox(mentor?'Tvoj odabir za studenta':'Dogovor s mentorom',items.filter(c=>c.state==='done').length+' od '+items.length+' riješeno')+
 (items.map((c,i)=>'<div class="flex">'+entry('talk:'+c.id,c.state==='done'?'CircleCheck':'CircleDashed',c.task||c.body,taskLabel[c.state])+(mentor?(i?icon('prioritize:'+i,'ArrowUp','Podigni prioritet'):'')+icon('pin:'+c.id,'X','Ukloni iz plana'):'')+'</div>').join('')||empty('Nema odabranih zadataka.'))+
 (mentor?'<details><summary>Dodaj iz razgovora</summary>'+work.threads.filter(c=>!ids.includes(c.id)).map(c=>entry('pin:'+c.id,'Plus',c.body)).join('')+'</details>'+field('message','Poruka uz plan',work.teacherMsg,'','area')+footer('sharePlan','Podijeli u primjeru','Share2'):work.teacherMsg?infoBox('Mentor',work.teacherMsg):''))
}
function consultation(add=false){
 show(add?'Zapisnik konzultacija':'Konzultacije',add?
 field('meetDate','Datum',iso(),'','date')+field('meet','Dogovorene izmjene','','Sažmi dogovor…','area')+field('nextDate','Sljedeći rok','','','date')+footer('saveMinutes','Podijeli zapisnik','Check'):
 (mentor?primary('consult','Dodaj zapisnik','Plus'):soft('newComment','Pitaj za termin','MessageCircle'))+
 (work.minutes.map(n=>infoBox(n.date+(n.due?' · rok '+n.due:''),n.body)).join('')||empty('Još nema dogovorenih izmjena.'))+commandRow('plan'))
}
function showVersionHistory(){
 let list=work.versions.map((x,i)=>entry('version:'+i,'FileCheck2',x.label+' · '+x.kind,x.date)).reverse().join('');
 show('Povijest rada','<div class="flex wrap">'+soft('compare','Usporedi verzije','Columns2')+soft('replay','Reprodukcija','CirclePlay')+'</div><h3>Poslane verzije</h3>'+(list||empty('Nema poslanih verzija.'))+(mentor?'':'<h3>Osobne kopije</h3>'+field('snapName','Naziv kopije','','Primjerice, prije prerade uvoda')+soft('snapshot','Spremi kopiju','Save')+work.snapshots.map((x,i)=>entry('snapshotView:'+i,'FileClock',x.label,x.date)).join('')+note('Čuva se zadnjih 12 osobnih kopija u pregledniku. Oporavak vraća tekst dokumenta. Izvori i komentari ostaju sačuvani.')))
}
function compare(){
 const a=work.versions;
 if(a.length<2)return show('Usporedba',empty('Za usporedbu su potrebne dvije poslane verzije.')+commandRow('history'));
 const opts=Object.fromEntries(a.map((x,i)=>[i,x.label+' · '+x.date]));
 show('Usporedba predaja','<div class="grid2">'+select('from','Prije',opts,String(a.length-2))+select('to','Poslije',opts,String(a.length-1))+'</div><div id="diff"></div>','wide');showDiff()
}
function showDiff(){
 const get=id=>[...htmlNode(work.versions[+val(id)].html).children].map(n=>({id:n.id,s:n.textContent}));
 const a=get('from'),b=get('to');let out='';
 for(const id of new Set([...b,...a].map(x=>x.id))){
  const l=a.find(n=>n.id===id)?.s||'',r=b.find(n=>n.id===id)?.s||'';
  if(l!==r)out+='<div class="preview">'+compareWords(l,r)+'</div>'
 }
 $('#diff').innerHTML=out||empty('Nema razlika u tekstu odlomaka.')
}
function replay(){
 replayVersions=work.versions;frame=0;
 const controls=replayVersions.length>1?'<div class="flex between">'+icon('previous','SkipBack','Prethodna verzija')+soft('play','Pokreni','Play')+icon('next','SkipForward','Sljedeća verzija')+'</div>':'';
 show('Reprodukcija verzija',note('Slijed poslanih kopija. Nema pojedinačnih pritisaka tipki ili podataka o tempu pisanja.')+(replayVersions.length?controls+'<div id="replayVersions"></div>':empty('Nema poslanih kopija.')),'wide');
 drawFrame()
}
function replayLabel(){
 const b=$('#modal [data-act=play]');
 if(b)b.textContent=playing?'Pauza':frame===replayVersions.length-1?'Ponovi':frame===0?'Pokreni':'Nastavi'
}
function drawFrame(){if(!replayVersions.length)return;let v=replayVersions[frame];$('#replayVersions').innerHTML='<h3>'+esc(v.label+' · '+v.date)+'</h3><div class="preview">'+esc(asText(v.html))+'</div>'}
function submit(rehearsal=false){
 if(mentor||work.frozen)return receipt();
 let list=checks();show(rehearsal?'Proba predaje':'Predaj rad',infoBox(work.name,work.mentor+' · '+fmt(totalWords())+' riječi'+(work.due?' · rok '+work.due:''))+list.map(x=>entry(x.act,x.ok?'Check':x.ok===false?'CircleAlert':'Info',x.title,x.desc)).join('')+
 note('Lokalna simulacija. Nijedna poruka ili datoteka neće biti poslana izvan ovog preglednika.')+
 (rehearsal?primary('export','Pregledaj izvoz','FileDown'):select('submitType','Vrsta predaje',{review:'Pošalji kopiju na pregled i nastavi pisati',final:'Zaključi rad i predaj završnu kopiju'},'review')+field('delivery','Poruka mentoru','','','area')+checkbox('confirm','Pregledao/la sam ovu verziju i razumijem odabranu vrstu predaje.')+footer('deliver','Potvrdi predaju','Send')),'wide')
}
function receipt(){
 const v=work.versions.at(-1);show('Potvrda predaje',infoBox(work.name,v? v.kind+' · '+v.label+' · '+v.date:'Još nema predaje.')+note(work.frozen?'Rad je zaključan u ovom primjeru. Za daljnje pisanje napravi kopiju.':'Ogledna kopija je dostupna mentoru u ovoj kartici. Možeš nastaviti pisati.')+commandRow('history')+commandRow('export')+(work.frozen&&!mentor?commandRow('duplicate'):''))
}
function reviewAction(a,id,more){
 const c=thread(id);
 switch(a){
 case 'marker':showThread(id,0,true);break;
 case 'jump':case 'gotoAnchor':showThread(id,+more||0);break;
 case 'step':{const seq=sortedThreads();if(!seq.length)return toast('Nema komentara.');const j=seq.findIndex(x=>x.id===selected);showThread(seq[(j+Number(id)+seq.length)%seq.length].id);break}
 case 'filter':filter=id;renderRight();break;
 case 'newComment':composeComment();break;
 case 'attach':composeComment(+id);break;
 case 'postComment':postComment();break;
 case 'talk':case 'links':talk(c);break;
 case 'reply':if(!val('reply'))return warn('Upiši odgovor.');respond(c,val('reply'));talk(c);break;
 case 'revise':revise(c);break;
 case 'proof':proof(c);break;
 case 'accept':case 'decline':{
  const r=anchorRange(c.anchors[0]);if(!(r instanceof Range)||!editable())return warn('Mjesto više nije jednoznačno.');
  if(a==='accept'){c.base??=c.anchors.map(a=>currentText(a.pid));selection=r;insertText(c.proposal,'Prihvaćen prijedlog mentora');c.anchors[0].quote=c.proposal}
  c.decision=a==='accept'?'Prijedlog je primijenjen.':'Prijedlog je odbijen.';respond(c,c.decision);talk(c);break}
 case 'sendProof':if(!val('reason'))return warn('Dodaj kratak opis izmjene.');
  c.proof=c.anchors.map((a,i)=>[c.base?.[i]??a.quote,currentText(a.pid)]);c.state='review';work.revising=0;respond(c,val('reason'));closeModal(false);repaint();toast('Dorada čeka pregled mentora.');break;
 case 'resolve':case 'return':if(!mentor)return;
  c.state=a==='return'||c.state==='done'?'open':'done';if(c.state==='open'){delete c.proof;c.base=c.anchors.map(a=>currentText(a.pid))}
  respond(c,val('reason')||(c.state==='done'?'Dorada je prihvaćena.':'Tema je ponovno otvorena.'));closeModal(false);repaint();break;
 case 'plan':plan();break;
 case 'pin':if(mentor){let arr=work.plan;if(arr.includes(+id))arr.splice(arr.indexOf(+id),1);else arr.push(+id);save();renderRight(true);if(modal.open)plan()}break;
 case 'prioritize':if(mentor){let arr=work.plan;arr.splice(+id-1,0,arr.splice(+id,1)[0]);save();plan()}break;
 case 'sharePlan':if(mentor){work.shared=work.plan.slice();work.teacherMsg=val('message');save();closeModal();renderRight();toast('Plan je vidljiv studentu.')}break;
 case 'consult':case 'minutes':consultation(mentor&&a==='consult');break;
 case 'saveMinutes':if(!val('meet'))return warn('Dodaj dogovor.');work.minutes.unshift({date:val('meetDate'),body:val('meet'),due:val('nextDate')});save();consultation();break;
 case 'history':showVersionHistory();break;
 case 'snapshot':saveSnapshot(val('snapName'));showVersionHistory();break;
 case 'version':case 'snapshotView':{
  const sent=a==='version',v=(sent?work.versions:work.snapshots)[+id];
  show(v.label+' · '+v.date,(v.msg?infoBox('Poruka',v.msg):'')+'<div class="preview">'+esc(asText(v.html))+'</div>'+(!sent&&editable()?footer('restore:'+id,'Vrati tekst','History','history','Natrag'):quiet('history','Sve verzije','History')),'wide');break}
 case 'restore':{if(!editable())return;const html=work.snapshots[+id].html;saveSnapshot('Prije obnove');closeModal(false);beforeAction();ed.innerHTML=html;selection=null;changed('Obnovljena osobna kopija',true);toast('Tekst je obnovljen.');break}
 case 'compare':compare();break;
 case 'replay':replay();break;
 case 'previous':case 'next':
  if(replayVersions.length<2)break;
  stopPlayback();frame=(frame+(a==='next'?1:-1)+replayVersions.length)%replayVersions.length;
  drawFrame();replayLabel();break;
 case 'play':
  if(replayVersions.length<2)break;
  if(playing){stopPlayback();replayLabel();break}
  if(frame===replayVersions.length-1)frame=0;
  drawFrame();playing=setInterval(()=>{
   frame++;
   if(frame===replayVersions.length-1)stopPlayback();
   drawFrame();replayLabel()
  },2000);replayLabel();break;
 case 'submit':case 'rehearsal':submit(a==='rehearsal');break;
 case 'receipt':receipt();break;
 case 'deliver':{
  if(mentor||work.frozen)return;if(!$('#confirm').checked)return warn('Potvrdi da si pregledao/la verziju.');
  const n=work.versions.length+1;work.frozen=val('submitType')==='final';work.versions.push({n,html:work.html,title:work.name,label:'V'+n,date:now(),kind:work.frozen?'Završna predaja':'Pregled',msg:val('delivery')});
  if(!save()){work.versions.pop();work.frozen=false;return warn('Predaja nije spremljena. Izvezi dokument i provjeri lokalnu pohranu.')}
  mode='write';refresh();receipt();break}
 default:return false
 }
 return true
}

