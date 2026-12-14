"use strict";
const storageKey='ductura-review-demo-2026.12.v1';
let storedDemo=false,state=seed(),memoryOnly=false,compareStack=false,pendingAnchor=null;
try{const saved=JSON.parse(localStorage.getItem(storageKey));if(saved&&saved.comments&&saved.plan&&saved.drafts){state=saved;storedDemo=true}}catch{memoryOnly=true}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(state));memoryOnly=false}catch{memoryOnly=true}}
prepareDemo(state,storedDemo);save();
let mode='read',role='teacher',chapter=0,version=latest(),fromVersion=latest()-1,filter='open',selected=state.comments.find(c=>c.version===latest()&&!c.resolved)?.id||null,replyTo=null,collapsed=false,focusMode=false;
let replayId='a',compId='a',frame=6,replaySteps=[],playing=false,speed=1,timer,toastTimer,rangeDraft=null,formAnchor=null,draftKey='',planPreview=false,scrollFrame=0,resizeFrame=0,originFocus=null;
const narrow=()=>window.matchMedia('(max-width:1050px)').matches;
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const get=id=>state.comments.find(c=>c.id===Number(id));
const visibleComments=(which=filter)=>state.comments.filter(c=>c.version===version&&(which==='all'||(which==='done')===!!c.resolved)).sort((a,b)=>(a.block?blocks.indexOf(block(a.block)):999)-(b.block?blocks.indexOf(block(b.block)):999)||a.start-b.start||a.id-b.id);
const planList=()=>role==='teacher'?state.plan.map(get).filter(Boolean):state.shared?.items||[];
const activeBlock=()=>{const p=block(get(selected)?.block);return p&&p.section===chapter?p.id:chapters[chapter].blocks[0][0]};
const say=(t)=>{$('#announce').textContent=t};
function toast(t){
 $('#toast').innerHTML=ic('info',17)+esc(t);clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>{$('#toast').innerHTML=''},3100);
}
function setLook(){
 const doc=document.documentElement;
 doc.dataset.theme=state.theme;doc.dataset.paper=state.paper;
 $('meta[name=theme-color]').content=state.theme==='light'?'#faf9f6':'#222323';
 $('#app').dataset.role=role;$('#app').classList.toggle('collapsed',collapsed);$('#app').classList.toggle('focus',focusMode);$('#paper').style.setProperty('--scale',state.scale/100);
}
function refresh(opts={}){
 const scr=$('#scroll'),previous=scr.scrollTop;
 setLook();header();left();toolbar();if(mode!=='replay')$('#player').innerHTML='';
 hideSelection();documentView();panelView();dock();scr.scrollTop=opts.top?0:previous;
 if(opts.top){chapter=0;updateChapter()}
 if(mode==='read'){positionPins();if(opts.reveal)revealCard()}
 if(opts.focus&&$(opts.focus))$(opts.focus).focus({preventScroll:true});
}
function recolor(){
 const s=$('#scroll');const y=s.scrollTop;
 documentView();s.scrollTop=y;positionPins();
}
function updateChapter(){
 let next=mode==='replay'?block(replayId).section:0;
 const sc=$('#scroll'),marker=sc.getBoundingClientRect().top+Math.min(135,sc.clientHeight*.25);
 $$('[data-sec]').forEach(x=>{if(x.getBoundingClientRect().top<=marker)next=+x.dataset.sec});
 if(mode!=='replay'&&sc.scrollTop>0&&sc.scrollHeight-sc.scrollTop<sc.clientHeight+3)next=6;
 chapter=next;
 $$('.outline .row').forEach((el,i)=>{el.classList.toggle('current',i===chapter);if(i===chapter)el.setAttribute('aria-current','location');else el.removeAttribute('aria-current')});
}
function goTo(el,where='anchor',smooth=true){
 if(!el)return;
 const sc=$('#scroll'),sr=sc.getBoundingClientRect(),r=el.getBoundingClientRect(),panel=$('#panel');
 const open=narrow()&&panel.classList.contains('shown');
 const h=open?Math.max(60,panel.getBoundingClientRect().top-sr.top):sr.height;
 const offset=where==='chapter'?26:where==='block'?Math.min(76,h*.2):Math.max(16,(h-Math.min(h,r.height))*.42);
 if(where==='anchor'&&!open&&r.top>sr.top+20&&r.bottom<sr.bottom-25)return;
 sc.scrollTo({top:sc.scrollTop+r.top-sr.top-offset,behavior:reduce()||!smooth?'instant':'smooth'});
}
function flashBlock(id){
 const p=$('[data-block="'+id+'"]');if(!p)return;
 p.classList.remove('spotlight');void p.offsetWidth;p.classList.add('spotlight');
}
function jumpBlock(id,show=true){
 const p=$('[data-block="'+id+'"]');if(p){goTo(p,'block');if(show)flashBlock(id)}
}
function revealCard(){
 const c=$('#card'+selected),list=$('#panel .card-list');if(!c||!list)return;
 const r=c.getBoundingClientRect(),sr=list.getBoundingClientRect();
 if(r.top<sr.top+5||r.bottom>sr.bottom-7)list.scrollTop+=r.top-sr.top-12;
}
function hidePanel(){
 $$('#panel,#left,#shade').forEach(x=>x.classList.remove('shown'));
 $('#stage').inert=false;$('#panel').removeAttribute('aria-modal');
}
function showPanel(side='panel'){
 if(!narrow())return;
 hidePanel();$('#'+side).classList.add('shown');$('#shade').classList.add('shown');$('#stage').inert=true;
 if(side==='panel'){revealCard();$('#panel .hidepanel')?.focus({preventScroll:true})}
 else $('#left .profile')?.focus({preventScroll:true});
}
function selectComment(id,open=true,target=null){
 const c=get(id);if(!c)return;
 if(mode!=='read')stop();
 if(selected!==c.id)replyTo=null;
 selected=c.id;mode='read';version=c.version;focusMode=false;
 if(filter!=='all')filter=c.resolved?'done':'open';
 refresh();if(open)showPanel();
 revealCard();
 const parent=$('[data-block="'+(target||c.block)+'"]');
 const el=parent?.querySelector('[data-mark="'+c.id+'"]')||parent;
 if(el)goTo(el);else if(!c.block)$('#scroll').scrollTop=0;
 say(types[c.kind].label+' '+c.id+' · '+c.body);
}
function step(n){
 let list=visibleComments();if(!list.length){if(visibleComments('all').length){filter='all';list=visibleComments()}else{showPanel();return}}
 const current=list.findIndex(c=>c.id===selected);
 selectComment(list[(current<0?(n<0?list.length-1:0):(current+n+list.length)%list.length)].id);
}
function toChapter(i){
 close();hidePanel();chapter=i;
 const id=chapters[i].blocks.find(([id])=>content(id,version))?.[0]||chapters[i].blocks[0][0];
 if(mode==='replay'){playFor(content(id,3)?id:chapters[i].blocks.find(([b])=>content(b,3))[0]);return}
 const el=$('#ch'+i);goTo(el,'chapter');say(chapters[i].title);
 if(mode==='read'){
  const c=visibleComments().find(c=>anchors(c).some(a=>block(a.block)?.section===i));
  if(c){selected=c.id;replyTo=null;panelView();revealCard();recolor();goTo($('#ch'+i),'chapter')}
 }
}
function setMode(m,opts={}){
 const prev=mode, id=opts.id||(mode==='replay'?replayId:mode==='compare'?compId:activeBlock());
 stop();hidePanel();close();replyTo=null;
 if(m==='replay'){playFor(id);return}
 if(prev===m&&!opts.force)return;
 mode=m;
 if(mode==='compare'){
  if(version<2)version=3;
  if(fromVersion>=version)fromVersion=version-1;
  compId=id;
 }else if(get(selected)?.version!==version){filter='open';selected=visibleComments()[0]?.id||null}
 refresh({top:true,reveal:true});
 if(id!=='a'&&block(id))jumpBlock(id,false);
 say(mode==='read'?'Pregled rada':'Usporedba verzija '+fromVersion+' i '+version);
}
function openVersion(n){
 if(n>latest()||n<1)return;
 close();stop();hidePanel();version=n;mode='read';filter='open';replyTo=null;selected=visibleComments()[0]?.id||null;
 refresh({top:true,reveal:true});say('Otvorena verzija '+n);
}
function playFor(id){
 close();hidePanel();stop();mode='replay';version=3;replayId=content(id,3)?id:'a';frame=0;chapter=block(replayId).section;
 refresh({top:true});play();
}
function stop(){playing=false;clearInterval(timer);if(mode==='replay'&&replaySteps.length)updateFrame()}
function seekAt(n){frame=Math.max(0,Math.min(n,replaySteps.length-1));updateFrame();if(frame===replaySteps.length-1)stop()}
function play(){if(playing)return;if(frame===replaySteps.length-1)frame=0;playing=true;updateFrame();timer=setInterval(()=>seekAt(frame+1),Math.max(45,305/speed))}
function adjustZoom(v){
 const old=$('#scroll'), fraction=old.scrollTop/Math.max(1,old.scrollHeight);
 state.scale=v==='reset'?100:Math.max(80,Math.min(160,state.scale+Number(v)));save();setLook();toolbar();positionPins();
 old.scrollTop=old.scrollHeight*fraction;
}
function switchRole(){
 stop();close();hidePanel();replyTo=null;focusMode=false;role=role==='teacher'?'student':'teacher';rangeDraft=null;formAnchor=null;
 refresh({reveal:true});
 if(role==='student')toast('Prikaz studentice · privatne bilješke su skrivene');
 else toast('Nastavnički prikaz');
}
function pin(id){
 const c=get(id);if(!c||role!=='teacher'||c.resolved)return;
 const was=state.plan.includes(c.id);
 if(was)state.plan=state.plan.filter(v=>v!==c.id);else state.plan.push(c.id);
 save();panelView();header();toast(was?'Uklonjeno iz nacrta plana':'Dodano u nacrt plana dorade');
}
function resolve(id){
 if(role!=='teacher')return;
 const c=get(id);if(!c)return;
 if(pending(c)){showProof(c.id);return}
 const nextIndex=visibleComments().findIndex(x=>x.id===c.id);
 c.resolved=!c.resolved;
 if(c.resolved)state.plan=state.plan.filter(x=>x!==c.id);
 replyTo=null;save();
 const rows=visibleComments();selected=(rows[Math.min(nextIndex,rows.length-1)]||rows[0])?.id||null;
 refresh({reveal:true});if(selected)goTo($('[data-mark="'+selected+'"]'));
 toast(c.resolved?'Riješeno · komentar je u kartici Riješeni':'Komentar je ponovno otvoren');
}
function hideSelection(){$('#float').innerHTML=''}
function capture(){
 const sel=window.getSelection();
 if(mode!=='read'||$('#dialog').open||!sel||sel.isCollapsed||!sel.rangeCount){hideSelection();return}
 const r=sel.getRangeAt(0),find=n=>(n.nodeType===1?n:n.parentElement)?.closest('[data-text]');
 const p=find(r.startContainer);if(!p||find(r.endContainer)!==p){hideSelection();return}
 const raw=sel.toString(),quote=raw.trim();if(!quote)return;
 const before=document.createRange();before.selectNodeContents(p);before.setEnd(r.startContainer,r.startOffset);
 const start=before.toString().length+raw.indexOf(quote);
 const item={block:p.dataset.text,start,end:start+quote.length,quote,version};
 if(content(item.block,version).slice(item.start,item.end)!==quote)return;
 rangeDraft=item;
 const rect=r.getBoundingClientRect(),sr=$('#stage').getBoundingClientRect(),f=$('#float');
 f.innerHTML='<div class="x-float">'+btn('selectedComment',ic('chat',16)+(role==='teacher'?'Komentiraj':'Pitaj'),'primary')+(role==='teacher'?btn('join',ic('link',16)+'Poveži','quiet'):'')+btn('sentenceHere',ic('play',16)+'Nastanak','quiet')+ib('trail:'+item.block,'clock','Razvoj odlomka','small')+(window.D30?.shortcut()||'')+'</div>'+(role==='teacher'?'<div class="quick-stack">'+quickButtons()+ib('bank','feather','Moji komentari','small')+'</div>':'');
 f.style.left=Math.max(f.offsetWidth/2+6,Math.min(sr.width-f.offsetWidth/2-6,rect.left+rect.width/2-sr.left))+'px';
 const above=rect.top-sr.top-f.offsetHeight-9,below=rect.bottom-sr.top+9;
 const bottom=sr.height-f.offsetHeight-6;
 f.style.top=Math.max(6,Math.min(bottom,above>=6?above:below))+'px';
}
function readDraft(){
 if(!draftKey||!$('#newBody'))return;
 const value={body:$('#newBody').value,kind:$('#kind')?.value||'ask',proposal:$('#suggestion')?.value||'',inPlan:$('#addPlan')?.checked||false,anchor:formAnchor,quick:chosenQuick};
 if(value.body.trim()||value.proposal.trim())state.drafts[draftKey]=value;else delete state.drafts[draftKey];
 save()
}
const dialog=$('#dialog');
function modal(heading,body,wide=false,focus=''){
 releasePeek();pauseLine();if(!dialog.open){originFocus=document.activeElement;stop()}
 dialog.className=wide?'wide':'';
 dialog.innerHTML='<header class="modal-title"><h2 id="modalHeading">'+esc(heading)+'</h2>'+closeBtn()+'</header><div class="modal-body">'+body+'</div>';
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
 if(focus)$(focus)?.focus();else $('.modal-title button')?.focus({preventScroll:true});
}
function close(){
 if(!dialog.open)return;
 releasePeek();readDraft();draftKey='';pendingAnchor=null;dialog.close();dialog.innerHTML='';
 if(originFocus?.isConnected)originFocus.focus({preventScroll:true});
 originFocus=null;
}
const note=(s)=>'<p class="note-line">'+ic('info',15)+esc(s)+'</p>';
const footer=(html)=>'<div class="modal-footer">'+html+'</div>';
const options=(id,rows,v)=>'<div class="sel"><select id="'+id+'">'+rows.map(([k,t])=>'<option value="'+esc(k)+'" '+(String(k)===String(v)?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>'+ic('down')+'</div>';
function chooseVersion(){
 const rows=seq().reverse().map(n=>[n,'Verzija '+n+' · '+dates[n-1]+(n<=3?' 2026.':'')]);
 if(mode==='compare'){
 modal('Usporedi predane verzije','<p class="muted">Razlike prikazujemo od starije prema novijoj verziji.</p><form id="pair"><div class="field"><label for="va">Starija verzija</label>'+options('va',rows.slice(1),fromVersion)+'</div><div class="field"><label for="vb">Novija verzija</label>'+options('vb',rows.slice(0,-1),version)+'</div><p id="err" class="form-error" role="alert"></p>'+footer('<button type="submit" class="primary">Usporedi</button>')+'</form>');return
 }
 modal('Predane verzije','<p class="muted">Svaka verzija ima svoje komentare. Broj riječi obuhvaća odlomke prikazanog izvatka.</p>'+rows.map(([n])=>btn('version:'+n,'<b class="vnum">V'+n+'</b><span>'+dates[n-1]+' 2026.<small>'+counts[n-1]+' riječi u odlomcima</small></span>'+(version===n?ic('check',18):ic('right',16)),'vrow '+(version===n?'chosen':''))).join('')+footer(btn('pickCompare',ic('compare')+'Usporedi verzije','primary')));
}
function passageMenu(id){
 const el=block(id),txt=content(id,version);
 modal('Odlomak '+(blocks.indexOf(el)+1)+' · '+chapters[el.section].title,
 '<div id="peekParagraph" data-id="'+id+'"><blockquote>'+esc(txt||'Uklonjeno iz ove verzije.')+'</blockquote></div>'+
 (mode==='read'?'<div class="x-tools">'+holdButton(id)+btn('sentence:'+id,ic('play',17)+'Nastanak rečenice','secondary')+'</div>'+
 btn('paragraphComment:'+id,ic('chat')+(role==='teacher'?'Komentiraj odlomak':'Postavi pitanje'),'jump')+
 (role==='teacher'?btn('joinBlock:'+id,ic('link')+'Poveži s drugim mjestom','jump'):''):'')+
 btn('trail:'+id,ic('clock')+'Razvoj odlomka','jump')+(content(id,3)?btn('playFor:'+id,ic('play')+'Reprodukcija do verzije 3','jump'):''));
}
function passages(forComment=false){
 const bb=forComment?paras(version):paras(3);
 modal(forComment?'Odaberi odlomak':'Reprodukcija odlomka','<p class="muted">'+(forComment?'Za kraći citat možeš označiti tekst izravno u radu.':'Odaberi odlomak iz treće verzije za oglednu reprodukciju.')+'</p>'+bb.map(b=>btn((forComment?'paragraphComment:':'playFor:')+b.id,'<span class="label">'+chapters[b.section].title+' · odlomak '+(blocks.indexOf(b)+1)+'</span><span>'+esc(short(content(b.id,forComment?version:3),90))+'</span>','search-result '+(!forComment&&b.id===replayId?'chosen':''))).join(''))
}
function trail(id,showDiff=false){
 if(!id)return;
 const b=block(id);
 modal('Razvoj odlomka','<p class="muted">'+esc(chapters[b.section].title)+' · Odlomak '+(blocks.indexOf(b)+1)+' kroz predane verzije</p><div class="optionbar">'+btn('trail:'+id,'Tekst po verzijama',!showDiff?'chosen':'')+btn('trailDiff:'+id,'Označi izmjene',showDiff?'chosen':'')+'</div><div class="trail-content">'+seq().map(n=>'<div class="trail-row"><b>V'+n+' · '+dates[n-1]+'</b><p>'+(content(id,n)?(showDiff&&n>1?wordDiff(content(id,n-1),content(id,n)):esc(content(id,n))):(n>1&&content(id,n-1)?'Odlomak je uklonjen.':'Odlomak još nije uključen.'))+'</p></div>').join('')+'</div>'+footer(btn('goBlock:'+id,'U radu','secondary')+(content(id,3)?btn('playFor:'+id,ic('play',17)+'Reproduciraj odlomak','primary'):'')),true)
}
function newComment(anchor=null,fromDraft=false){
 if(dialog.open)close();
 window.getSelection()?.removeAllRanges();hideSelection();rangeDraft=null;
 formAnchor=anchor||{block:null,start:0,end:0,version,quote:''};
 const a=formAnchor;
 draftKey=anchorKey(a);
 const d=state.drafts[draftKey]||{},staff=role==='teacher';chosenQuick=d.quick||0;
 const other=Object.entries(state.drafts).filter(([k])=>k.startsWith(role+'-')&&k!==draftKey);
 const body='<form id="commentForm"><p class="muted">Verzija '+a.version+' · '+(a.block?chapters[block(a.block).section].title:'Cijeli rad')+'</p>'+
 (a.block?'<blockquote>'+esc(a.quote)+'</blockquote>':btn('chooseAnchor',ic('list')+'Veži uz odlomak','secondary'))+
 (staff?'<div class="x-tools">'+(a.block?btn('addToComment',ic('link',16)+(a.links?.length?anchors(a).length+' povezana mjesta':'Poveži mjesta'),'quiet gold'):'')+btn('bankIn',ic('feather',16)+'Moji komentari','quiet')+'</div>':'')+
 (staff?'<div class="field"><label for="kind">Vrsta komentara</label>'+options('kind',Object.entries(types).map(([k,t])=>[k,t.label]),d.kind||'ask')+'</div>':'')+
 '<div class="field"><label for="newBody">'+(staff?'Komentar za studenticu':'Pitanje za nastavnika')+'</label><textarea id="newBody" placeholder="'+(staff?'Što bi trebalo pojasniti?':'Što želiš pitati?')+'" maxlength="2200" rows="4" required>'+esc(d.body)+'</textarea></div>'+
 (staff?'<div class="field" id="suggestField" '+(d.kind==='edit'?'':'style="display:none"')+'><label for="suggestion">Predložena zamjena (neobavezno)</label><textarea rows="2" maxlength="1600" id="suggestion">'+esc(d.proposal)+'</textarea></div><label class="checklabel"><input type="checkbox" id="addPlan" '+(d.inPlan?'checked':'')+'>Uvrsti u plan dorade</label>':'')+
 '<p class="note-line">'+(memoryOnly?'Skica vrijedi dok je stranica otvorena.':'Skica ostaje u ovom pregledniku.')+' Dodani komentar vidljiv je u oba prikaza.</p><p id="err" class="form-error" role="alert"></p>'+
 footer(btn('close','Sačuvaj skicu','soft')+'<button type="submit" class="primary">'+(staff?'Dodaj komentar':'Dodaj pitanje')+'</button>')+'</form>'+
 (other.length?'<hr><p class="muted">Druge skice</p>'+other.map(([k,v])=>btn('openDraft:'+k,'<small>V'+v.anchor.version+'</small>'+esc(short(v.body||v.proposal,52)),'jump')).join(''):'');
 modal(fromDraft?'Nastavi skicu':staff?'Novi komentar':'Novo pitanje',body,false,'#newBody');
}
function publishComment(){
 const body=$('#newBody').value.trim(),a=formAnchor;
 if(!body){$('#err').textContent='Upiši tekst komentara.';return}
 if(anchors(a).some(x=>!validAnchor(x)||x.version!==a.version)){$('#err').textContent='Odabrano mjesto nije dostupno. Skica je sačuvana.';return}
 const c={...a,id:Math.max(0,...state.comments.map(x=>x.id))+1,kind:$('#kind')?.value||'ask',author:role,body,task:body,resolved:false,replies:[]};
 if(c.kind==='edit')c.proposal=$('#suggestion').value.trim();
 if(role==='teacher'&&bankItem(chosenQuick))bankItem(chosenQuick).count++;chosenQuick=0;
 state.comments.push(c);if($('#addPlan')?.checked)state.plan.push(c.id);
 delete state.drafts[draftKey];draftKey='';save();close();selectComment(c.id);toast('Komentar dodan u prototip')
}

function plan(preview=false){
 planPreview=preview;
 const staff=role==='teacher',edit=staff&&!preview;
 const data=staff?{note:state.planText,due:state.due,items:planList()}:state.shared;
 const rows=data?.items||[],done=rows.filter(c=>get(c.id)?.resolved).length;
 const when=data?.due?new Date(data.due+'T12:00:00').toLocaleDateString('hr-HR'):'';
 const summary=edit?'<p class="muted">Izdvoji komentare knjižnom oznakom i složi redoslijed dorade. Studentica vidi samo plan koji potvrdiš.</p>':(rows.length?'<p class="muted">'+done+' od '+rows.length+' riješeno'+(when?' · Rok '+esc(when):'')+'</p>':'');
 const intro=edit?'<div class="field"><label for="planNote">Poruka uz plan</label><textarea rows="2" id="planNote" maxlength="1600">'+esc(data.note)+'</textarea></div>':data?.note?'<p class="plan-copy">'+esc(data.note)+'</p>':'';
 let output=rows.map((entry,i)=>{
  const c=get(entry.id);
  if(!c)return '';
  const review=pending(c)||c.replies.some(r=>r.review&&!r.seen);
  const title='<div class="task-title">'+tag(c)+(edit?'<div class="flex">'+ib('planUp:'+i,'up','Pomakni stavku gore','small',i===0?'disabled':'')+ib('planDown:'+i,'down','Pomakni stavku dolje','small',i===rows.length-1?'disabled':'')+ib('planRemove:'+c.id,'close','Ukloni iz nacrta','small')+'</div>':'<small>'+(c.resolved?'Riješeno':review?'Čeka pregled':'Za doradu')+'</small>')+'</div>';
  return '<div class="task '+(c.resolved?'complete':'')+'">'+title+(edit?'<label class="sr" for="task'+c.id+'">Uputa '+(i+1)+'</label><textarea id="task'+c.id+'" class="task-edit" data-task="'+c.id+'" rows="2" maxlength="2200">'+esc(entry.task||entry.body)+'</textarea>':'<p class="task-desc">'+esc(entry.task||entry.body)+'</p>')+
  '<div class="flex between">'+btn('follow:'+c.id,ic('file',15)+'V'+c.version+' · '+(c.block?chapters[block(c.block).section].title:'Općenito'),'quiet gold')+(!staff&&!c.resolved&&!review?btn('review:'+c.id,'Postavi pitanje','quiet'):'')+'</div>'+revisionActions(c,staff,preview)+'</div>'
 }).join('');
 const addable=state.comments.filter(c=>c.author==='teacher'&&!c.resolved&&!state.plan.includes(c.id));
 if(!rows.length)output='<div class="empty">'+ic('plan',26)+'<h3>'+(edit?'Odaberi komentare za plan':'Plan još nije podijeljen')+'</h3><p>'+(edit?'U plan možeš uključiti otvorene komentare.':'Nastavnik u svom prikazu može pripremiti plan i pokazati ti ga.')+'</p></div>';
 const more=edit&&addable.length?'<details><summary>Dodaj iz otvorenih komentara ('+addable.length+')</summary>'+addable.map(c=>btn('planAdd:'+c.id,ic('plus',17)+esc(short(c.body,70)),'jump')).join('')+'</details>':'';
 const due=edit?'<div class="field"><label for="planDue">Rok za doradu (neobavezno)</label><input id="planDue" type="date" value="'+esc(state.due)+'"></div>':'';
 const foot=staff?footer((preview?btn('plan','Uredi','secondary'):btn('previewPlan',ic('eye',17)+'Pregled za studenta','secondary','',!rows.length?'disabled':''))+btn('sharePlan',ic('check',17)+'Potvrdi plan','primary','',!rows.length?'disabled':'')):footer(btn('close','Zatvori','secondary'));
 modal(edit?'Plan dorade':staff?'Kako će studentica vidjeti plan':'Moj plan dorade',summary+intro+output+more+due+note(staff?'Potvrda mijenja samo studentski prikaz u ovom prototipu. Ništa se ne šalje.':'Ovo je simulacija. Sve radnje ostaju u ovom pregledniku.')+foot,true);
}
function sharePlan(){
 if(role!=='teacher'||!state.plan.length)return;
 state.shared={note:state.planText,due:state.due,items:state.plan.map(id=>({id,task:get(id).task||get(id).body}))};save();header();
 modal('Plan je spreman','<p>Plan dorade sada je vidljiv i u studentskom prikazu prototipa.</p>'+note('Nije poslana stvarna poruka.')+footer(btn('close','Ostani u pregledu','soft')+btn('openStudentPlan',ic('eye',17)+'Pogledaj kao student','primary')));
}
function appearance(){
 const pair=(a,act,v)=>'<div class="optionbar">'+[['dark',a[0]],['light',a[1]]].map(([key,t])=>btn(act+':'+key,(key===v?ic('check',15):'')+t,key===v?'chosen':'','','aria-pressed="'+(v===key)+'"')).join('')+'</div>';
 modal('Prikaz rada','<div class="field-label">Sučelje</div>'+pair(['Grafitno','Svijetlo'],'uiTheme',state.theme)+'<div class="field-label">List</div>'+pair(['Tamni','Svijetli'],'paperTheme',state.paper)+'<div class="flex between"><b>Veličina teksta</b><div class="flex">'+ib('zoom:-10','minus','Smanji tekst','',state.scale<=80?'disabled':'')+btn('zoom:reset',state.scale+' %','sizebtn','Vrati na 100 %')+ib('zoom:10','plus','Povećaj tekst','',state.scale>=160?'disabled':'')+'</div></div>'+footer(btn('focus',ic(focusMode?'shrink':'focus')+(focusMode?'Izađi iz čitanja':'Čitaj bez ometanja'),'secondary')+btn('close','Gotovo','primary')));
}
function facts(){
 modal('Podaci o radu','<h3>'+esc(title)+'</h3>'+[['Studentica',student],['Mentor',teacher],['Vrsta rada','Diplomski rad'],['Ustanova','Fakultet političkih znanosti'],['Verzija',mode==='replay'?'3':version],['Predano',dates[(mode==='replay'?3:version)-1]+' 2026.'],['Prikaz','Samo za čitanje']].map(([a,b])=>'<div class="info-row"><span>'+a+'</span><b>'+b+'</b></div>').join('')+note('Izmišljeni primjer. Komentari i prijedlozi ne mijenjaju predani tekst.')+footer(btn('versions','Pogledaj verzije','secondary')+btn('close','Gotovo','primary')))
}
function keyboard(){
 modal('Kako pregledati rad','<p class="muted">Odaberi obojeni dio teksta ili broj na rubu za komentar. Trotočje pokraj odlomka otvara njegove alate. Na mobitelu se do odlomka dolazi i preko gumba za novi komentar.</p>'+[['Traži u radu','Ctrl / ⌘ K'],['Prethodni i sljedeći komentar','K / J'],['Privremeni prikaz prethodnog odlomka','Drži V'],['Čitanje bez ometanja','F'],['Reprodukcija ili stanka','Razmak'],['Korak u reprodukciji','← / →'],['Zatvori prikaz','Esc']].map(([a,b])=>'<div class="info-row"><span>'+a+'</span><kbd>'+b+'</kbd></div>').join('')+footer(btn('about','O prototipu','secondary')+btn('close','Gotovo','primary')))
}
function search(){
 hidePanel();
 modal('Pronađi u radu','<label class="sr" for="query">Traži u tekstu</label><input id="query" type="search" autocomplete="off" placeholder="Riječ ili izraz u verziji '+version+'…"><div id="searchResults"></div>',false,'#query');searchResults('')
}
function searchResults(q){
 const s=q.trim().toLocaleLowerCase('hr'),res=paras(version).filter(b=>content(b.id,version).toLocaleLowerCase('hr').includes(s));
 $('#searchResults').innerHTML=!s?'<p class="muted">Pretraži odlomke rada ili se pomakni na poglavlje.</p>'+chapters.map((c,i)=>btn('chapter:'+i,ic('book2',16)+c.title,'jump')).join(''):
 res.length?'<p class="muted" role="status">Pronađeno u '+res.length+' '+countWord(res.length,'odlomku','odlomka','odlomaka')+'.</p>'+res.map(b=>{
 const txt=content(b.id,version),index=txt.toLocaleLowerCase('hr').indexOf(s);
 return btn('goBlock:'+b.id,'<span class="label">'+chapters[b.section].title+'</span><span>'+(index>36?'…':'')+esc(txt.slice(Math.max(index-36,0),index))+'<span class="search-hit">'+esc(txt.slice(index,index+s.length))+'</span>'+esc(short(txt.slice(index+s.length),68))+'</span>','search-result')
 }).join(''):'<p class="muted" role="status">Nema rezultata za ovaj izraz.</p>';
}
function asRead(id){
 close();hidePanel();if(mode!=='read')setMode('read',{id});if(!content(id,version))openVersion(seq().reverse().find(v=>content(id,v))||3);jumpBlock(id)
}
function handle(act){
 const [key,v]=act.split(':'),n=Number(v);
 switch(key){
 case 'together':together(Math.max(0,visibleComments().findIndex(c=>c.id===selected)));break;
 case 'discuss':together(n);break;
 case 'diffInline':case 'diffStack':compareStack=key==='diffStack';documentView();panelView();if(compId!=='a')jumpBlock(compId,false);else $('#scroll').scrollTop=0;break;
 case 'menu':if($('#left').classList.contains('shown'))hidePanel();else showPanel('left');break;
 case 'collapse':collapsed=!collapsed;setLook();toolbar();break;
 case 'focus':close();hidePanel();focusMode=!focusMode;setLook();toolbar();ribbon();positionPins();if(focusMode)toast('Čitanje bez ometanja · dodirni ikonu za povratak');break;
 case 'mode':setMode(v);break;
 case 'chapter':toChapter(n);break;
 case 'select':{const [key,id]=v.split('_');selectComment(+key,true,id);break}
 case 'filter':filter=v;selected=visibleComments()[0]?.id||null;replyTo=null;panelView();recolor();revealCard();if(selected)goTo($('[data-mark="'+selected+'"]'));break;
 case 'step':step(n);break;
 case 'pin':pin(n);break;
 case 'resolve':resolve(n);break;
 case 'reply':replyTo=n;panelView();$('#replyInput')?.focus();$('#replyform')?.scrollIntoView({block:'nearest'});break;
 case 'replyCancel':replyTo=null;panelView();revealCard();break;
 case 'new':newComment();break;
 case 'chooseAnchor':{
 readDraft();pendingAnchor={key:draftKey,data:state.drafts[draftKey]};draftKey='';passages(true);break
 }
 case 'paragraphComment':{
 const txt=content(v,version),a={block:v,start:0,end:txt.length,quote:txt,version},k=[role,version,v,0,txt.length].join('-');
 if(pendingAnchor?.data&&!state.drafts[k]){
    state.drafts[k]={...pendingAnchor.data,anchor:a};delete state.drafts[pendingAnchor.key];save()
 }
 pendingAnchor=null;newComment(a);break
 }
 case 'selectedComment':if(rangeDraft)newComment(rangeDraft);break;
 case 'openDraft':{let d=state.drafts[v];if(d&&v.startsWith(role+'-'))newComment(d.anchor,true);break}
 case 'trail':trail(v);break;
 case 'trailDiff':trail(v,true);break;
 case 'passage':passageMenu(v);break;
 case 'passages':passages();break;
 case 'goBlock':asRead(v);break;
 case 'backToBlock':openVersion(3);jumpBlock(replayId);break;
 case 'diffBlock':compId=v;hidePanel();documentView();panelView();jumpBlock(v,false);break;
 case 'diffStep':{const ids=blocks.filter(b=>content(b.id,fromVersion)!==content(b.id,version)).map(b=>b.id);if(ids.length)handle('diffBlock:'+ids[(ids.indexOf(compId)+1)%ids.length]);break}
 case 'version':openVersion(n);break;
 case 'versions':chooseVersion();break;
 case 'pickCompare':setMode('compare');chooseVersion();break;
 case 'playFor':playFor(v);break;
 case 'play':if(playing)stop();else play();break;
 case 'seek':stop();seekAt(n);hidePanel();break;
 case 'back':case 'forward':stop();seekAt(frame+(key==='back'?-1:1));break;
 case 'speed':{let go=playing;stop();speed=({1:2,2:4,4:0.5,0.5:1})[speed];$('.speed').textContent=String(speed).replace('.',',')+'×';if(go)play();break}
 case 'showPanel':showPanel();if(mode==='read'&&selected)goTo($('[data-mark="'+selected+'"]'));break;
 case 'hidePanel':hidePanel();break;
 case 'role':switchRole();break;
 case 'zoom':adjustZoom(v);if(dialog.open)appearance();break;
 case 'appearance':appearance();break;
 case 'uiTheme':case 'paperTheme':state[key==='uiTheme'?'theme':'paper']=v;save();setLook();appearance();break;
 case 'notes':if(role==='teacher')modal('Moje bilješke','<p class="muted">'+ic('lock',15)+' Samo u nastavničkom prikazu. Ne ulaze u plan dorade.</p><label for="private">Bilješke za konzultacije</label><div class="field"><textarea rows="7" id="private" maxlength="5000">'+esc(state.privateText)+'</textarea></div>'+note(memoryOnly?'Ostaje do zatvaranja stranice.':'Sprema se samo u ovom pregledniku.')+footer(btn('close','Gotovo','primary')),false,'#private');break;
 case 'plan':plan();break;
 case 'previewPlan':plan(true);break;
 case 'planUp':case 'planDown':{let to=n+(key==='planUp'?-1:1);if(to>=0&&to<state.plan.length){[state.plan[n],state.plan[to]]=[state.plan[to],state.plan[n]];save();plan()}break}
 case 'planRemove':case 'planAdd':{pin(n);plan();break}
 case 'sharePlan':sharePlan();break;
 case 'openStudentPlan':switchRole();plan();break;
 case 'follow':close();selectComment(n);break;
 case 'review':{
  if(role!=='student')break;
  const c=get(n);modal('Postavi pitanje','<blockquote>'+esc(c.quote||'Cijeli rad')+'</blockquote><form id="reviewForm" data-id="'+n+'"><div class="field"><label for="reviewText">Što želiš provjeriti s nastavnikom?</label><textarea id="reviewText" rows="3" required maxlength="1600"></textarea></div>'+note('Poruka se dodaje u razgovor. Predani tekst ostaje isti.')+footer(btn('plan','Natrag','secondary')+'<button type="submit" class="primary">Dodaj pitanje</button>')+'</form>');break}
 case 'search':search();break;
 case 'about':tour();break;
 case 'keys':keyboard();break;
 case 'facts':facts();break;
 case 'resetAsk':modal('Vratiti početni primjer?','<p>Uklonit će se tvoji lokalni komentari, skice, bilješke, nove predaje, plan, predlošci i zapisnici iz ovog prototipa.</p>'+footer(btn('close','Odustani','soft')+btn('reset','Vrati primjer','primary')));break;
 case 'reset':close();replyTo=null;compareStack=false;fromVersion=2;state=prepareDemo(seed());save();role='teacher';collapsed=false;focusMode=false;openVersion(3);toast('Početni je primjer vraćen');break;
 case 'close':close();break;
 default:reviewAction(key,v,n);
 }
}
document.addEventListener('click',e=>{
 if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();return}
 const el=e.target.closest('[data-act]');
 if(el&&!el.disabled&&!el.closest('[inert]')){
 if(el.matches('mark')&&!window.getSelection().isCollapsed)return;
 const hadKey=e.detail===0,act=el.dataset.act;
 handle(act);
 if(hadKey&&!el.isConnected&&!dialog.open){
 const same=$$('[data-act]').find(b=>b.dataset.act===act&&b.getClientRects().length&&!b.closest('[inert]'));
 if(document.activeElement===document.body)(same||$('#card'+selected+' .card-click')||$('#scroll')).focus({preventScroll:true});
 }
 }
});
$('#float').addEventListener('pointerdown',e=>e.preventDefault());
document.addEventListener('submit',e=>{
 e.preventDefault();const f=e.target;
 if(f.id==='commentForm'){publishComment();return}
 if(f.id==='pair'){
  if(+$('#va').value>=+$('#vb').value){$('#err').textContent='Prva verzija mora biti starija od druge.';return}
  fromVersion=+$('#va').value;version=+$('#vb').value;close();mode='compare';compId='a';refresh({top:true});return
 }
 if(f.id==='replyform'||f.id==='reviewForm'){
 const c=get(f.dataset.id),review=f.id==='reviewForm',text=$(review?'#reviewText':'#replyInput').value.trim();if(!text||!c)return;
 if(role==='teacher')c.replies.forEach(r=>{if(r.review)r.seen=true});
 c.replies.push({text,role,review,event:role==='student'?++state.eventNo:0});delete state.replies[role+c.id];replyTo=null;save();close();selectComment(c.id);toast('Odgovor je u razgovoru');
 }
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.id==='seek'){stop();seekAt(+el.value);return}
 if(el.id==='query'){searchResults(el.value);return}
 if(el.closest('#commentForm')){
 if(el.id==='kind')$('#suggestField').style.display=el.value==='edit'?'':'none';
 readDraft();return
 }
 if(el.id==='replyInput')state.replies[role+selected]=el.value;
 else if(el.id==='private'&&role==='teacher')state.privateText=el.value;
 else if(el.id==='planNote')state.planText=el.value;
 else if(el.id==='planDue')state.due=el.value;
 else if(el.dataset.task)get(el.dataset.task).task=el.value;
 else return;
 save()
});
dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
document.addEventListener('keydown',e=>{
 const k=e.key.toLowerCase(),el=e.target;
 if(dialog.open){
 if(!el.matches('select,textarea,input')&&$('.consult')&&(k==='arrowleft'||k==='arrowright')){
   e.preventDefault();const ix=$$('.meet-progress button').indexOf($('.meet-progress .here'));together(ix+(k==='arrowright'?1:-1));return
 }
 if(k==='enter'&&el.id==='query'){e.preventDefault();$('#searchResults button')?.click()}
 if((e.metaKey||e.ctrlKey)&&k==='enter'&&el.closest('form'))el.closest('form').querySelector('[type=submit]')?.click();
 return
 }
 if(k==='escape'){
 if($('#shade').classList.contains('shown')){hidePanel();$('#scroll').focus({preventScroll:true})}
 else if($('#float').innerHTML){hideSelection();window.getSelection().removeAllRanges()}
 else if(focusMode)handle('focus');else if(replyTo)handle('replyCancel');return
 }
 if(el.matches('input,textarea,select')){if((e.metaKey||e.ctrlKey)&&k==='enter')el.closest('form')?.querySelector('[type=submit]')?.click();return}
 if(el.matches('[role=button]')&&(k==='enter'||k===' ')){e.preventDefault();handle(el.dataset.act);return}
 if(k==='k'&&(e.metaKey||e.ctrlKey)){e.preventDefault();search();return}
 if(e.altKey||e.metaKey||e.ctrlKey)return;
 if(k==='f'){e.preventDefault();handle('focus')}
 if(mode==='read'&&(k==='j'||k==='k')){e.preventDefault();step(k==='j'?1:-1)}
 if(mode==='replay'&&[' ','arrowleft','arrowright'].includes(k)&&!(el.matches('button')&&k===' ')){e.preventDefault();handle(k===' '?'play':k==='arrowleft'?'back':'forward')}
});
let selectTimer;
document.addEventListener('selectionchange',()=>{clearTimeout(selectTimer);selectTimer=setTimeout(capture,70)});
$('#scroll').addEventListener('scroll',()=>{hideSelection();if(!scrollFrame)scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;updateChapter();updateThumb()})},{passive:true});
new ResizeObserver(()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(()=>{positionPins();updateChapter()})}).observe($('#scroll'));
window.addEventListener('resize',()=>{if(!narrow())hidePanel()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
document.fonts.ready.then(()=>{positionPins();updateChapter()});
refresh({top:true,reveal:true});
workshopEvents();
