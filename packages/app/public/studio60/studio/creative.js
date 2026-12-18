/* Ductura • 16, 17, 29 · all media and geometry stay in the local demo. */
(()=>{
'use strict';
const {register,h,icon,button,field,select}=window.D30;
const q=(c,s)=>c.root.querySelector(s), val=(c,s)=>q(c,s)?.value.trim()||'';
const one=s=>String(s||'').trim().replace(/\s+/g,' '), cut=(s,n)=>s.length>n?s.slice(0,n-1).trimEnd()+'…':s;
const bound=(n,min,max)=>Math.max(min,Math.min(max,Number(n)||0));
const user=c=>c.teacher?(c.mentor||'Nastavnik'):(c.author||'Student');
const paragraphs=c=>c.blocks.filter(b=>b.kind==='p'&&one(b.text));
const find=(c,pid)=>c.blocks.find(b=>b.id===pid);
const prefs=c=>c.ui.creative??={};
const author=c=>c.teacher?'mentor':'student';
const palette=['#a24a3b','#286d72','#977128','#3f587e'];
const pigment=i=>palette[Number(i)]||palette[0];
function createBoard(c){
 const cards=[],edges=[];
 if(c.demo){
  const row=(id,head,body,x,y,t)=>{if(find(c,id))cards.push({id,pid:id,head,body,x,y,t,by:'Ogledni primjer'})};
  row('b','Pitanje','Kako razlikovati namjeru od aktivnosti?',34,54,0);
  row('j','Rezultati','Usporediti dvije skupine i broj odgovora.',316,191,1);
  row('i','Uzorak','Objasniti ograničenja odabira sudionika.',603,56,2);
  row('n','Zaključak','Što nalazi dopuštaju zaključiti?',599,338,3);
  for(const [a,b] of [['b','j'],['i','j'],['j','n']])if(cards.some(x=>x.id===a)&&cards.some(x=>x.id===b))edges.push([a,b])
 }
 return {cards,edges,paths:[]}
}
function db(c){
 let d=c.data.creative??={};
 d.voice??=[];d.ink??=[];d.board??=createBoard(c);
 return d
}
function focus(c){
 const rows=paragraphs(c);
 return rows.find(p=>p.id===c.selected)||rows.find(p=>p.id===c.args?.block)||rows[0]
}
function options(c,blank=false){
 const rows=paragraphs(c).map((b,i)=>[b.id,`${i+1} · ${b.heading||'Rad'} · ${cut(one(b.text),48)}`]);
 if(blank)rows.unshift(['','Bez poveznice']);
 return Object.fromEntries(rows)
}
function where(c,b){
 return `<div class="d-between dc-where"><div>${select('dcParagraph','Odlomak rada',options(c),b.id)}</div>${button('jump','U radu','ArrowUpRight','soft',`data-id="${h(b.id)}"`)}</div>`
}
function none(c){
 const waiting=c.privateReview&&c.teacher&&!c.imported;
 return `<div class="d-empty"${waiting?' data-await-first-text':''}>${waiting?'Kad student napiše prvi odlomak, uz njega možeš dodati bilješku.':'Prvo napiši odlomak u radu.'}</div>`;
}
function picker(c){
 q(c,'#dcParagraph')?.addEventListener('change',e=>{
  const focused=c.privateReview&&e.target===document.activeElement;
  c.pick(e.target.value);prefs(c).inkId=null;c.refresh();
  if(focused)q(c,'#dcParagraph')?.focus({preventScroll:true})
 })
}
function hop(c,el){const id=el.dataset.id;if(find(c,id))c.jump(id);else c.toast('Odlomak više nije dostupan.')}
const audioMax=310000,totalAudio=800000,maxSeconds=35;
const safeAudio=s=>/^data:audio\/(?:mpeg|mp4|aac|ogg|webm|wav|x-wav|x-m4a|m4a|mp3|flac);base64,[A-Za-z0-9+/]+=*$/i.test(s||'')&&s.length<440000;
const audioState=new WeakMap();
function shareableTranscript(c,a,b){
 return !!(c.privateReview&&c.teacher&&!c.imported&&c.comment&&a&&a.role===author(c)&&a.note&&
   typeof a.note==='string'&&a.note.trim()&&b&&b.text===a.text);
}
function shareableAudio(c,a,b){
 return !!(c.privateReview&&c.teacher&&!c.imported&&D30.host.audio&&a&&a.role===author(c)&&safeAudio(a.clip)&&b&&b.text===a.text);
}
function voiceActions(trigger,open){
 const card=trigger.closest('.dc-message'),panel=card.querySelector('.dc-sharing');
 trigger.setAttribute('aria-expanded',String(open));
 panel.hidden=!open;
 (open?panel.querySelector('button'):trigger).focus()
}
function soundCards(c){
 let list=db(c).voice;
 if(!list.length)return '<p class="d-empty">Ovdje će se pojaviti komentari uz odlomke rada.</p>';
 return list.map((a,i)=>{
  const b=find(c,a.pid);
  const transfer=shareableTranscript(c,a,b),audio=shareableAudio(c,a,b);
  const sharing=transfer||audio;
  const panelId='dc-sharing-'+i;
  const heading=b?.heading||'U radu';
  const jump=sharing
   ?`<button type="button" class="d-btn quiet" data-do="jump" data-id="${h(b.id)}" title="${h(heading)}">${icon('ArrowUpRight')}<span>${h(heading)}</span></button>`
   :b?button('jump',cut(heading,32),'ArrowUpRight','quiet',`data-id="${h(b.id)}"`):'<small>Odlomak uklonjen</small>';
  return `<section class="d-card d-stack dc-message"><div class="d-between"><b>${h(a.by)}</b><small class="d-note">${h(a.at)}</small></div>
  <div class="d-quote">${h(cut(a.text,145))}</div>
  ${!b||b.text!==a.text?'<small class="d-note">Izvorni je ulomak promijenjen. Provjeri kontekst.</small>':''}
  ${safeAudio(a.clip)?`<audio controls preload="metadata" aria-label="Glasovni komentar" src="${h(a.clip)}"></audio>`:''}
  ${a.note?`<div><div class="d-kicker">${a.clip?'Ručni prijepis':'Bilješka'}</div><p class="dc-pre">${h(a.note)}</p></div>`:''}
  <div class="d-between">${jump}
  ${sharing?button('voiceActions','Dijeljenje','ChevronDown','quiet',`aria-expanded="false" aria-controls="${panelId}" aria-label="Dijeljenje · ${h(heading)} · ${h(a.at)}"`):''}
  ${a.role===author(c)?button('removeVoice','Ukloni','Trash2','quiet',`data-i="${i}"`):''}</div>
  ${sharing?`<div class="dc-sharing d-stack" id="${panelId}" role="group" aria-label="Dijeljenje sa studentom" hidden>
   ${audio?button('shareVoice','Podijeli snimku','Send','soft',`data-i="${i}"`):''}
   ${transfer?button('prepareTranscript',a.clip?'Pripremi tekst za studenta':'U komentar','MessageSquareText','soft',`data-i="${i}" aria-description="Prije slanja pregledaj komentar za studenta."`):''}
   <small class="d-note">${transfer&&a.clip?'Prijenos teksta ne uključuje zvuk. ':''}Slanje potvrđuješ zasebno.</small>
  </div>`:''}</section>`
 }).join('')
}
function renderVoice(c){
 const b=focus(c);
 return `<div class="d-split dc-wrap"><div class="d-stack">${b?`${where(c,b)}
 <article class="d-paper dc-text">${h(b.text)}</article>
 <section class="d-card d-stack">
  <div class="d-between"><span class="d-kicker">Nova poruka</span><span class="d-note">${h(user(c))}</span></div>
  <div class="dc-rec">
   <div class="dc-meter"><div class="dc-mic">${icon('Mic',22)}</div><canvas id="dcLevel" width="520" height="62" aria-hidden="true"></canvas><output id="dcTime">00:00</output></div>
   <div id="dcMsg" role="status">Snimanje počinje tek kad ga pokreneš. Najviše 35 sekundi.</div>
   <div class="d-row">${button('record','Snimi','Mic','primary')+button('stopRec','Zaustavi','Square','primary','hidden')+button('uploadAudio','Dodaj zvuk','FileUp','soft')+button('clearAudio','Odbaci zvuk','X','quiet','hidden')}</div>
   <input type="file" id="dcFile" accept="audio/*" hidden>
   <audio id="dcAudio" aria-label="Pregled snimke" controls hidden></audio>
  </div>
  ${field('dcTranscript','Ručni prijepis ili bilješka','','Upiši poruku uz odlomak…','area','maxlength="1800"')}
  <div class="d-between">${button('sendAudio','Dodaj komentar','MessageSquareText','primary')+button('goInk','Označi rukom','PenLine','quiet')}</div>
  <p class="d-note" id="dcVoicePrivacy">${D30.host.nativeTools?'Zvuk ostaje u ovoj kartici dok ga izričito ne podijeliš. Tekst bilješke ostaje privatan dok ne potvrdiš slanje komentara studentu.':'Za vježbu koristi samo ogledni sadržaj. Komentar se sprema u ovaj preglednik za obje uloge. Možeš dodati i samu bilješku.'}</p>
 </section>`:none(c)}</div>
 <div class="d-stack dc-rail"><div class="d-between"><h3>Uz ovaj rad</h3><span class="d-tag">${db(c).voice.length}</span></div>
 ${soundCards(c)}</div></div>`
}
function mountVoice(c){
 picker(c);
 const b=focus(c);if(!b)return;
 const get=s=>q(c,s),msg=value=>get('#dcMsg').textContent=value;
 const audio=get('#dcAudio'),canvas=get('#dcLevel'),clock=get('#dcTime'),input=get('#dcFile'),paragraph=get('#dcParagraph');
 const control=cmd=>get('[data-do="'+cmd+'"]');
 const transcript=get('#dcTranscript');
 const notes=c.privateReview&&!c.imported?(prefs(c).transcripts??=new Map()):null;
 if(notes){
  for(const trigger of c.root.querySelectorAll('[data-do=voiceActions]')){
   trigger.closest('.dc-message').addEventListener('keydown',e=>{
    if(e.key==='Escape'&&trigger.getAttribute('aria-expanded')==='true'){
     e.preventDefault();voiceActions(trigger,false)
    }
   })
  }
  transcript.value=notes.get(b.id)||'';
  transcript.setAttribute('aria-describedby','dcMsg dcVoicePrivacy');
  control('sendAudio').setAttribute('aria-describedby','dcVoicePrivacy');
  transcript.addEventListener('input',()=>{
   if(transcript.value)notes.set(b.id,transcript.value);else notes.delete(b.id);
  });
 }
 // Unsent clips belong to the current review UI, never the serialized notebook.
 const clips=notes?(prefs(c).audioDrafts??=new Map()):null;
 const paint=canvas.getContext?.('2d');
 let live=true,draft='',stream,rec,context,analyser,watch,timer,frame,cancelled=false,busy=false;
 function meter(){
  if(!paint)return;
  paint.clearRect(0,0,canvas.width,canvas.height);
  const a=new Uint8Array(64);if(analyser)analyser.getByteFrequencyData(a);
  for(let i=0;i<52;i++){
   paint.fillStyle=analyser?'#e6c27c':'#bfa984';paint.globalAlpha=analyser?1:.45;
   const height=4+Math.round(52*a[i]/255);
   paint.fillRect(i*10+2,31-height/2,5,height)
  }
  if(analyser)frame=requestAnimationFrame(meter)
 }
 function cleanup(){
  clearInterval(watch);clearTimeout(timer);cancelAnimationFrame(frame);
  stream?.getTracks().forEach(t=>t.stop());stream=null;
  context?.close().catch(()=>{});context=null;analyser=null;
  if(live)meter()
 }
 function toggle(recording=false,working=false){
  busy=recording||working;
  control('record').hidden=recording;
  control('stopRec').hidden=!recording;
  control('record').disabled=busy||!!draft;
  control('uploadAudio').disabled=busy||!!draft;
  control('sendAudio').disabled=busy;
  control('goInk').disabled=busy;
  const shared=document.querySelector('#d-teacher [data-do=sharedVoice]');
  if(shared)shared.disabled=busy||!!draft;
  if(notes)for(const button of c.root.querySelectorAll('[data-do=voiceActions],[data-do="prepareTranscript"],[data-do="removeVoice"],[data-do="shareVoice"]'))button.disabled=busy||!!draft;
  control('clearAudio').hidden=!draft;
  paragraph.disabled=busy||(!clips&&!!draft);
  get('.dc-rec').classList.toggle('dc-on',recording)
 }
 function clear(){
  clips?.delete(b.id);
  draft='';audio.pause();audio.replaceChildren();audio.hidden=true;audio.load();
  clock.textContent='00:00';msg('Spremno za novu snimku.');toggle()
 }
 function preview(clip){
  draft=clip;
  audio.innerHTML='<source src="'+h(draft)+'">';audio.load();audio.hidden=false;toggle();
  msg('Poslušaj snimku pa dodaj komentar ili odbaci zvuk.')
 }
 function prepare(blob){
  if(!live)return;toggle(false,true);
  const type=blob.type.split(';')[0].toLowerCase();
  if(!blob.size||blob.size>audioMax||!/^audio\/(mpeg|mp4|aac|ogg|webm|wav|x-wav|x-m4a|m4a|mp3|flac)$/.test(type)){
   toggle();msg('Dodaj kraći zvuk do 310 kB u formatu MP3, M4A, OGG, WAV ili WebM.');return
  }
  const pending=clips?[...clips.values()].reduce((sum,item)=>sum+item.clip.length,0):0;
  if(db(c).voice.reduce((s,n)=>s+(n.clip?.length||0),pending)+Math.ceil(blob.size*4/3)+60>totalAudio){
   toggle();msg('Nema mjesta za još jednu snimku. Dodaj tekst ili ukloni svoju raniju snimku.');return
  }
  const reader=new FileReader();
  reader.onerror=()=>{if(live){toggle();msg('Zvuk nije moguće pročitati.')}};
  reader.onload=()=>{
   if(!live)return;
   if(!safeAudio(reader.result)){toggle();msg('Format nije podržan.');return}
   clips?.set(b.id,{text:b.text,clip:reader.result});
   preview(reader.result);
  };
  reader.readAsDataURL(blob.slice(0,blob.size,type))
 }
 let cancelHost;
 async function start(){
  if(busy||draft)return;
  if(D30.host.recordVoice){
   toggle(false,true);
   cancelHost=D30.host.recordVoice(clip=>{
    if(!live)return;
    if(clip instanceof Blob)prepare(clip);
    else{toggle();msg('Snimanje je otkazano.')}
    control('record').focus()
   });
   return
  }
  if(!window.MediaRecorder||!navigator.mediaDevices?.getUserMedia){msg('Preglednik ne podržava snimanje. Dodaj zvučnu datoteku ili upiši bilješku.');return}
  toggle(false,true);msg('Čekam dopuštenje za mikrofon…');
  try{
   const acquired=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!live){acquired.getTracks().forEach(t=>t.stop());return}
   stream=acquired;
   try{rec=new MediaRecorder(stream,{audioBitsPerSecond:32000})}catch{rec=new MediaRecorder(stream)}
   const pieces=[];let size=0;cancelled=false;
   rec.ondataavailable=e=>{if(e.data.size){pieces.push(e.data);size+=e.data.size;if(size>260000)stop()}};
   rec.onerror=()=>{cancelled=true;cleanup();if(live){toggle();msg('Snimanje je prekinuto. Dodaj zvuk ili bilješku.')}};
   rec.onstop=()=>{cleanup();if(live&&!cancelled)prepare(new Blob(pieces,{type:rec.mimeType||pieces[0]?.type||'audio/webm'}))};
   rec.start(500);toggle(true);msg('Snimanje je u tijeku. Zaustavi ga za preslušavanje.');
   const startAt=Date.now();clock.textContent='00:00';
   watch=setInterval(()=>{if(live)clock.textContent='00:'+String(Math.floor((Date.now()-startAt)/1000)).padStart(2,'0')},200);
   timer=setTimeout(stop,maxSeconds*1000);
   try{const Audio=window.AudioContext||window.webkitAudioContext;context=new Audio();analyser=context.createAnalyser();analyser.fftSize=128;context.createMediaStreamSource(stream).connect(analyser);meter()}catch{analyser=null}
  }catch{cleanup();if(live){toggle();msg('Mikrofon nije dostupan. Provjeri dopuštenje ili dodaj zvuk i bilješku.')}}
 }
 function stop(){
  if(rec?.state==='recording'){toggle(false,true);rec.stop();cleanup();msg('Pripremam zvuk za preslušavanje…')}
 }
 function close(){
  live=false;cancelled=true;cancelHost?.();
  if(rec?.state==='recording')rec.stop();
  audio.pause();cleanup();audioState.delete(c.root);
  document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',close)
 }
 function hide(){if(document.hidden)stop()}
 input.addEventListener('change',()=>{const f=input.files[0];input.value='';if(f)prepare(f)});
 audio.addEventListener('error',()=>{if(draft&&live)msg('Ovaj preglednik ne može reproducirati zvuk. Odbaci ga i odaberi drugi format.')});
 document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',close);
 audioState.set(c.root,{pending:()=>busy||!!draft,record:start,stopRec:stop,uploadAudio(){input.click()},clearAudio:clear,sendAudio(){
  if(busy)return;const note=val(c,'#dcTranscript');
  if(!draft&&!note){
   if(notes)transcript.focus();
   return msg('Prvo snimi poruku, dodaj zvuk ili upiši bilješku.');
  }
  const keyboard=notes&&control('sendAudio').matches(':focus-visible');
  notes?.delete(b.id);clips?.delete(b.id);
  db(c).voice.unshift({id:c.uid(),role:author(c),by:user(c),pid:b.id,text:b.text,clip:draft,note,at:c.now()});
  if(notes&&!note){
   c.redraw();c.toast('Zvuk je dodan samo u ovoj kartici.')
  }else c.refresh('Komentar je dodan uz odlomak.');
  if(keyboard)q(c,'#dcTranscript')?.focus()
 }});
 const saved=clips?.get(b.id);
 if(saved&&saved.text===b.text)preview(saved.clip);
 else if(saved)clips.delete(b.id);
 meter();toggle();if(!draft&&!D30.host.recordVoice&&(!window.MediaRecorder||!navigator.mediaDevices?.getUserMedia))msg('Ako preglednik ne može snimati, dodaj datoteku do 310 kB ili upiši bilješku.');
 return close
}
register('voice',{render:renderVoice,mount:mountVoice,action(c,cmd,el){
 if(cmd==='jump')return hop(c,el);
 if(cmd==='goInk')return c.go('ink');
 if(c.privateReview&&['voiceActions','prepareTranscript','shareVoice','removeVoice'].includes(cmd)&&audioState.get(c.root)?.pending())return;
 if(cmd==='voiceActions')return voiceActions(el,el.getAttribute('aria-expanded')!=='true');
 if(cmd==='shareVoice'||cmd==='prepareTranscript')voiceActions(el.closest('.dc-message').querySelector('[data-do=voiceActions]'),false);
 if(cmd==='sharedVoice'&&c.privateReview&&c.teacher&&!c.imported)return D30.host.audio();
 if(cmd==='shareVoice'){
  const a=db(c).voice[Number(el.dataset.i)],b=a&&find(c,a.pid);
  if(!shareableAudio(c,a,b))return c.toast('Provjeri snimku i odlomak prije dijeljenja.');
  return D30.host.audio(b.id,Array.from(b.text.trim()).slice(0,1800).join('').trimEnd(),a.note||'',a.clip)
 }
 if(cmd==='prepareTranscript'){
  const a=db(c).voice[Number(el.dataset.i)],b=a&&find(c,a.pid);
  if(!shareableTranscript(c,a,b))return c.toast('Provjeri bilješku i odlomak prije slanja.');
  return c.comment(b.id,a.note.trim())
 }
 if(cmd==='removeVoice'){
  const i=+el.dataset.i;if(db(c).voice[i]?.role!==author(c))return;
  if(!el.dataset.ask){el.dataset.ask='1';el.textContent='Potvrdi uklanjanje';return}
  const keyboard=c.privateReview&&el.matches(':focus-visible');
  const [removed]=db(c).voice.splice(i,1);
  if(c.privateReview&&!removed.note){
   c.redraw();c.toast('Zvuk je uklonjen iz ove kartice.')
  }else c.refresh('Komentar je uklonjen.');
  if(keyboard){
   const remaining=c.root.querySelectorAll('[data-do=removeVoice]');
   (remaining[i]||remaining[i-1]||q(c,'#dcTranscript'))?.focus()
  }
  return
 }
 audioState.get(c.root)?.[cmd]?.()
}});


// Pen, felt tip and numbered notes share a fixed, resolution-independent coordinate plane.
const drawState=new WeakMap(), boardW=854, boardH=502, cardW=218, cardH=124;
const drawingTools={
 move:['Pomakni','MousePointer2','Povuci karticu ili je odaberi za uređivanje. Strelice pomiču odabranu karticu.'],
 link:['Poveži','Link2','Odaberi dvije kartice. Ponovi za uklanjanje veze.'],
 pen:['Olovka','PenLine','Piši olovkom, prstom ili mišem. Potezi se spremaju odmah.'],
 high:['Marker','Highlighter','Povuci preko dijela koji želiš istaknuti.'],
 oval:['Elipsa','Circle','Povuci od jednog do drugog kuta područja koje želiš zaokružiti.'],
 arrow:['Strelica','ArrowUpRight','Povuci od početka prema vrhu strelice.'],
 pin:['Bilješka','MessageCircle','Upiši bilješku pa dotakni mjesto na odlomku.']
};
const swatches=['Terakota','Petrolej','Oker','Indigo'];
const num=x=>Math.round(Number(x)||0);
const wChar=x=>/[.·'’!;,:\-ilI1| ]/.test(x)?.275:/[MWm@—w]/.test(x)?.815:/\p{Lu}/u.test(x)?.657:.485;
const length=s=>Array.from(s).reduce((a,ch)=>a+wChar(ch),0);
function wrap(s,width){
 const lines=[];let line='';
 for(const word of one(s).split(' ')){
  if(line&&length(line+' '+word)>width){lines.push(line);line=''}
  for(const char of (line?' ':'')+word){
   if(length(line)+wChar(char)>width){lines.push(line);line=''}
   line+=char
  }
 }
 if(line)lines.push(line);return lines
}
function words(lines,x,y,size,step,color,limit=Infinity){
 return lines.slice(0,limit).map((v,i)=>{
  const t=i===limit-1&&lines.length>limit?v.slice(0,-1)+'…':v;
  return `<text x="${x}" y="${y+i*step}" fill="${color}" font-size="${size}" textLength="${num(length(t)*size)}" lengthAdjust="spacingAndGlyphs">${h(t)}</text>`
 }).join('')
}
function shape(s,i){
 const color=pigment(s.t),points=(s.pts||[]).map(([x,y])=>[num(x),num(y)]);if(!points.length)return '';
 const [x,y]=points[0],[u,v]=points[points.length-1],dx=u-x,dy=v-y;
 if(s.tool==='pin')return `<g><circle cx="${x}" cy="${y}" r="14" fill="${color}" stroke="#fff" stroke-width="2"/><text x="${x}" y="${y+5}" font-size="15" font-weight="700" fill="white" text-anchor="middle" font-family="sans-serif">${i}</text><title>${h(s.note)}</title></g>`;
 const style=`stroke="${color}" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="${s.tool==='high'?22:bound(s.width||3,2,6)}" opacity="${s.tool==='high'?'.26':'1'}"`;
 if(s.tool==='oval')return `<ellipse cx="${(u+x)/2}" cy="${(v+y)/2}" rx="${Math.max(Math.abs(dx)/2,4)}" ry="${Math.max(Math.abs(dy)/2,4)}" ${style}/>`;
 if(s.tool==='arrow'){
  const ang=Math.atan2(dy,dx),wing=d=>[num(u-15*Math.cos(ang+d)),num(v-15*Math.sin(ang+d))];
  return `<path d="M${x} ${y}L${u} ${v}M${wing(-.52)}L${u} ${v}L${wing(.52)}" ${style}/>`
 }
 return `<path d="M${points.join('L')}${points.length===1?'l.1 .1':''}" ${style}/>`
}
function marks(paths){
 let n=0;
 return paths.map(s=>shape(s,s.tool==='pin'?++n:null)).join('')
}
function mode(c,isBoard){
 const state=prefs(c);
 return state[isBoard?'mapTools':'inkTools']??={tool:isBoard?'move':'pen',t:0}
}
function tools(c,isBoard){
 const st=mode(c,isBoard);
 const group=isBoard?['move','link','pen','high','arrow']:['pen','high','oval','arrow','pin'];
 return `<div class="dc-tools d-row"><div class="dc-group">${group.map(t=>button('tool',drawingTools[t][0],drawingTools[t][1],'quiet',`data-tool="${t}" aria-pressed="${st.tool===t}"`)).join('')}</div>
 <div class="dc-colors" role="group" aria-label="Boja poteza">${palette.map((color,i)=>`<button type="button" class="dc-color" title="${swatches[i]}" aria-label="${swatches[i]}" data-do="paint" data-i="${i}" style="--pigment:${color}" aria-pressed="${st.t===i}"></button>`).join('')}</div></div>
 <div id="dcHint" class="d-note" role="status">${drawingTools[st.tool][2]}</div>`
}
function lower(paths){
 return `<div class="d-between dc-bottom"><div class="d-row">${button('undo','Poništi potez','Undo2','quiet',paths.length?'':'disabled')+button('zoom','Povećaj','Maximize','quiet','aria-pressed="false"')+button('pan','Pomakni prikaz','Grip','quiet','hidden aria-pressed="false"')}</div>${button('export','Preuzmi SVG','Download','soft')}</div>`
}
function mountSheet(c,isBoard,obj,changed,onCard){
 const svg=q(c,'.dc-sheet'),frame=q(c,'.dc-sheetbox');if(!svg)return;
 const [w,H]=[svg.viewBox.baseVal.width,svg.viewBox.baseVal.height],g=svg.querySelector('.dc-marks');
 const st=mode(c,isBoard),paths=obj.paths,hint=q(c,'#dcHint');
 const pin=q(c,'#dcPin');
 let pending=null,drag=null,from='',pointer=null,panning=false,shift=null;
 const pan=q(c,'[data-do="pan"]');
 function setPan(on){
  panning=on;svg.classList.toggle('dc-pan',on);pan.setAttribute('aria-pressed',String(on));
  hint.textContent=on?'Povuci list. Za nastavak odaberi alat.':drawingTools[st.tool][2]
 }
 const point=e=>{
  const r=svg.getBoundingClientRect();
  return [num(bound((e.clientX-r.left)*w/r.width,0,w)),num(bound((e.clientY-r.top)*H/r.height,0,H))]
 };
 const paint=()=>{
  svg.classList.toggle('dc-move',st.tool==='move'||st.tool==='link');
  q(c,'[data-do="undo"]').disabled=!paths.length;
  if(pin)pin.hidden=st.tool!=='pin';
  c.root.querySelectorAll('.dc-tools [data-tool]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.tool===st.tool)));
  c.root.querySelectorAll('.dc-color').forEach(x=>x.setAttribute('aria-pressed',String(+x.dataset.i===st.t)))
 };
 function choose(card,el){
  if(st.tool==='link'){
   if(!from){from=card.id;el.classList.add('dc-picked');hint.textContent='Spoji „'+cut(card.head,22)+'” s drugom karticom.';return}
   if(from===card.id){from='';el.classList.remove('dc-picked');hint.textContent=drawingTools.link[2];return}
   const idx=obj.edges.findIndex(a=>a.includes(from)&&a.includes(card.id));
   if(idx<0)obj.edges.push([from,card.id]);else obj.edges.splice(idx,1);
   from='';svg.querySelector('.dc-picked')?.classList.remove('dc-picked');
   q(c,'.dc-lines').innerHTML=edges(obj);c.save(idx<0?'Kartice su povezane.':'Veza je uklonjena.');hint.textContent=drawingTools.link[2];return
  }
  onCard(card)
 }
 function down(e){
  if(pointer!==null||e.button!==0||!e.isPrimary)return;
  if(panning){
   pointer=e.pointerId;shift={left:frame.scrollLeft,scrollY:frame.scrollTop,x:e.clientX,y:e.clientY};
   svg.setPointerCapture(pointer);e.preventDefault();return
  }
  const [x,y]=point(e);
  if(st.tool==='move'||st.tool==='link'){
   const el=e.target.closest('[data-card]'),card=el&&obj.cards.find(v=>v.id===el.dataset.card);if(!card)return;
   if(st.tool==='link')return choose(card,el);
   drag={el,card,origX:card.x,origY:card.y,x,y}
  }else{
   if(paths.length>=72)return c.toast('Na listu su 72 poteza. Ukloni jedan prije nastavka.');
   const note=pin&&st.tool==='pin'?val(c,'#dcPinText'):'';
   if(st.tool==='pin'&&!note){q(c,'#dcPinText').focus();return c.toast('Prvo upiši tekst bilješke.')}
   pending={pts:[[x,y]],tool:st.tool,t:st.t,by:user(c),width:e.pointerType==='pen'?2+num(e.pressure*4):3};
   if(note)pending.note=note;
   svg.querySelector('.dc-temp').innerHTML=shape(pending,paths.filter(p=>p.tool==='pin').length+1)
  }
  pointer=e.pointerId;svg.setPointerCapture(pointer);e.preventDefault()
 }
 function move(e){
  if(e.pointerId!==pointer)return;
  if(shift){frame.scrollLeft=shift.left+shift.x-e.clientX;frame.scrollTop=shift.scrollY+shift.y-e.clientY;return}
  const [x,y]=point(e);
  if(drag){
   drag.card.x=bound(drag.origX+x-drag.x,6,w-cardW-6);
   drag.card.y=bound(drag.origY+y-drag.y,6,H-cardH-6);
   drag.el.setAttribute('transform',`translate(${drag.card.x} ${drag.card.y})`);
   q(c,'.dc-lines').innerHTML=edges(obj);return
  }
  if(!pending||pending.tool==='pin')return;
  const pts=pending.pts,[a,b]=pts[pts.length-1];
  if(a===x&&b===y)return;
  if(st.tool==='pen'||st.tool==='high'){
   if(pts.length>450)pts.splice(0,pts.length,...pts.filter((_,i)=>!(i%2)));
   pts.push([x,y])
  }else pts[1]=[x,y];
  svg.querySelector('.dc-temp').innerHTML=shape(pending)
 }
 function finish(e){
  if(e.pointerId!==pointer)return;
  if(e.type==='pointerup')move(e);
  pointer=null;
  if(shift){shift=null;return}
  if(drag){
   const {card,el}=drag;drag=null;
   if(e.type!=='pointerup')return c.save();
   return choose(card,el)
  }
  if(!pending)return;
  const s=pending;pending=null;svg.querySelector('.dc-temp').innerHTML='';
  if(e.type!=='pointerup')return;
  if(s.tool==='arrow'&&s.pts.length<2)return;
  paths.push(s);g.innerHTML=marks(paths);
  if(s.note){
   q(c,'#dcPinText').value='';
   prefs(c).pinDrafts?.delete(obj.pid)
  }
  paint();changed()
 }
 svg.addEventListener('pointerdown',down);svg.addEventListener('pointermove',move);
 for(const name of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(name,finish);
 if(isBoard)svg.addEventListener('keydown',e=>{
  const el=e.target.closest('[data-card]'),card=el&&obj.cards.find(v=>v.id===el.dataset.card);if(!card)return;
  const delta={ArrowUp:[0,-10],ArrowDown:[0,10],ArrowLeft:[-10,0],ArrowRight:[10,0]}[e.key];
  if(delta){e.preventDefault();card.x=bound(card.x+delta[0],6,w-cardW-6);card.y=bound(card.y+delta[1],6,H-cardH-6);el.setAttribute('transform',`translate(${card.x} ${card.y})`);q(c,'.dc-lines').innerHTML=edges(obj);c.save()}
  if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(card,el)}
 });
 drawState.set(c.root,{
  tool(el){from='';svg.querySelector('.dc-picked')?.classList.remove('dc-picked');st.tool=el.dataset.tool;setPan(false);paint();if(st.tool==='pin')q(c,'#dcPinText').focus()},
  paint(el){st.t=+el.dataset.i;paint()},
  undo(){if(paths.length){paths.pop();g.innerHTML=marks(paths);paint();changed()}},
  zoom(el){const on=frame.classList.toggle('dc-big');el.innerHTML=icon(on?'Minimize':'Maximize',16)+(on?'Smanji':'Povećaj');el.setAttribute('aria-pressed',String(on));pan.hidden=!on;setPan(false)},
  pan(){setPan(!panning)},
  export(){
   const copy=svg.cloneNode(true);copy.setAttribute('width',w);copy.setAttribute('height',H);
   copy.querySelectorAll('[data-card]').forEach(n=>{n.removeAttribute('tabindex');n.removeAttribute('role');n.removeAttribute('data-card')});
   const file=new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'});
   D30.download(file,isBoard?'Ductura-ploča.svg':'Ductura-odlomak.svg')
  }
 });
 paint();return ()=>drawState.delete(c.root)
}

// Store the original paragraph so changing the document cannot move old marks over new words.
function inkSheet(c){
 const b=focus(c),sheets=db(c).ink,history=sheets.find(v=>v.id===prefs(c).inkId&&v.pid===b?.id);
 if(!b)return;
 const prior=history||sheets.find(v=>v.pid===b.id&&v.text===b.text);
 if(prior)return prior;
 const sheet={id:c.uid(),pid:b.id,text:b.text,heading:b.heading,paths:[]};
 if(c.demo&&b.id==='a'&&b.text.startsWith('Za mnoge mlade prvi susret s politikom')&&!sheets.some(s=>s.pid===b.id)){
  const start=num(34+length('Za mnoge mlade ')*24),end=start+num(length('prvi susret s politikom')*24);
  sheet.paths.push({tool:'high',t:2,by:'Ogledni primjer',pts:[[start,53],[end,53]]},{tool:'pin',t:0,by:'Ogledni primjer',pts:[[end,26]],note:'Što ovdje znači prvi susret?'});
  sheets.unshift(sheet)
 }
 return sheet
}
function inkList(c,sheet){
 const pins=sheet.paths.filter(p=>p.tool==='pin'),authors=[...new Set(sheet.paths.map(s=>s.by))];
 const history=db(c).ink.filter(s=>s.paths.length&&s.id!==sheet.id);
 return `<div class="d-stack">
 <div class="d-card d-stack"><div class="d-between"><h3>Uz odlomak</h3><span class="d-tag">${sheet.paths.length} / 72</span></div>
 ${pins.length?pins.map((s,i)=>`<div class="dc-pin"><b style="background:${pigment(s.t)}">${i+1}</b><div><p class="dc-pre">${h(s.note)}</p><small class="d-note">${h(s.by)}</small></div></div>`).join(''):'<p class="d-note">Za komentar na određenom mjestu odaberi Bilješka, upiši tekst i dotakni odlomak.</p>'}
 ${authors.length?`<div class="d-rule"></div><p class="d-note">Oznake · ${h(authors.join(' · '))}</p>`:''}
 ${button('goVoice','Glasovna bilješka','Mic','soft')}</div>
 ${history.length?`<div class="d-card d-stack"><h3>Ostale oznake</h3>${history.map(s=>`<div class="dc-history"><div class="d-note">${h(s.heading||'Odlomak')}${s.text!==find(c,s.pid)?.text?' · prethodni tekst':''}</div>
 ${button('revisit',cut(one(s.text),68),'PenLine','quiet',`data-id="${h(s.id)}"`)}</div>`).join('')}</div>`:''}</div>`
}
function renderInk(c){
 const b=focus(c),sheet=inkSheet(c);if(!sheet)return none(c);
 const lines=wrap(cut(one(sheet.text),1200),23.8),H=Math.max(210,lines.length*41+61);
 return `<div class="d-split dc-wrap dc-draw"><div class="d-stack">${where(c,b)}
 ${sheet.text!==b.text?`<div class="d-between"><span class="d-note">Oznake uz prethodni tekst.</span>${button('current','Otvori trenutačni tekst','RefreshCcw','soft')}</div>`:''}
 <div class="d-card d-stack dc-desk">${tools(c,false)}
 <div id="dcPin" hidden>${field('dcPinText','Bilješka','', 'Što želiš istaknuti?', 'text','maxlength="260"')}</div>
 <div class="dc-sheetbox">
 <svg class="dc-sheet" viewBox="0 0 640 ${H}" role="group" aria-label="Odlomak za označavanje">
 <rect width="640" height="${H}" fill="#fdfaf2"/>
 <g font-family="Georgia,serif">${words(lines,34,61,24,41,'#29271f')}</g>
 <g class="dc-marks">${marks(sheet.paths)}</g><g class="dc-temp"></g></svg></div>
 ${lower(sheet.paths)}</div><p class="d-note">${one(sheet.text).length>1200?'Prikazan je početak odlomka do 1200 znakova. ':''}Oznake ostaju na ovoj kopiji. Tekst rada ostaje nepromijenjen.</p>
 </div><aside class="dc-rail" id="dcInkList">${inkList(c,sheet)}</aside></div>`
}
register('ink',{render:renderInk,mount(c){
 picker(c);
 const sheet=inkSheet(c);if(!sheet)return;
 if(c.privateReview&&!c.imported){
  const drafts=prefs(c).pinDrafts??=new Map(),field=q(c,'#dcPinText');
  const pending=drafts.get(sheet.pid);
  if(pending?.text===sheet.text)field.value=pending.note;
  field.addEventListener('input',()=>{
   if(field.value)drafts.set(sheet.pid,{text:sheet.text,note:field.value});
   else drafts.delete(sheet.pid)
  })
 }
 return mountSheet(c,false,sheet,()=>{
  const sheets=db(c).ink;if(!sheets.includes(sheet))sheets.unshift(sheet);
  q(c,'#dcInkList').innerHTML=inkList(c,sheet);c.save()
 })
},action(c,cmd,el){
 if(cmd==='jump')return hop(c,el);
 if(cmd==='goVoice')return c.go('voice');
 if(cmd==='revisit'){
  const s=db(c).ink.find(x=>x.id===el.dataset.id);
  if(!s||!find(c,s.pid))return c.toast('Odlomak više nije u radu.');
  c.pick(s.pid);prefs(c).inkId=s.id;return c.refresh()
 }
 if(cmd==='current'){prefs(c).inkId=null;return c.refresh()}
 drawState.get(c.root)?.[cmd]?.(el)
}});

// A shared consultation surface, separate from the student's manuscript.
const washes=['#f5dfd4','#dbece8','#f4e9c2','#e1e6f4'];
function cardFooter(a,b){
 return words(wrap((b?'↗ '+(b.heading||'U radu'):'')+(b?'   ·   ':'')+a.by,15.2),15,110,12,16,pigment(a.t),1)
}
function cards(c,obj,active){
 return obj.cards.map(a=>{
  const color=pigment(a.t),b=find(c,a.pid);
  return `<g data-card="${h(a.id)}" tabindex="0" role="button" aria-label="${h(a.head)}" aria-pressed="${a.id===active}" transform="translate(${num(a.x)} ${num(a.y)})">
  <title>${h(a.head)} · ${h(a.body)}</title>
  <rect x="1" y="4" width="${cardW}" height="${cardH}" rx="9" fill="#6b6141" opacity=".09"/>
  <rect class="dc-face" width="${cardW}" height="${cardH}" rx="9" fill="${washes[a.t]||washes[0]}" stroke="${color}" stroke-width="${a.id===active?2.3:.85}"/>
  <circle cx="17" cy="21" r="4" fill="${color}"/>
  <g font-family="Arial,sans-serif"><g font-weight="700">${words(wrap(a.head,10.3),30,27,16,19,color,1)}</g>
  ${words(wrap(a.body,12.1),15,52,15,18,'#343228',3)}
  <g class="dc-card-link">${cardFooter(a,b)}</g>
  </g></g>`
 }).join('')
}
function edges(obj){
 return obj.edges.map(([a,b])=>{
  const A=obj.cards.find(c=>c.id===a),B=obj.cards.find(c=>c.id===b);if(!A||!B)return '';
  const x1=num(A.x)+cardW/2,y1=num(A.y)+cardH/2,x2=num(B.x)+cardW/2,y2=num(B.y)+cardH/2;
  const path=Math.abs(x1-x2)>Math.abs(y1-y2)?`M${x1} ${y1} C${(x1+x2)/2} ${y1} ${(x1+x2)/2} ${y2} ${x2} ${y2}`:`M${x1} ${y1} C${x1} ${(y1+y2)/2} ${x2} ${(y1+y2)/2} ${x2} ${y2}`;
  return `<path d="${path}" fill="none" stroke="#847760" stroke-width="2.6" stroke-dasharray="6 5" stroke-linecap="round"/>`
 }).join('')
}
function activeCard(c){
 const board=db(c).board;
 if(prefs(c).newCard)return;
 return board.cards.find(x=>x.id===prefs(c).card)||board.cards[0]
}
function cardLink(b){
 return b?`<p class="d-quote">${h(cut(one(b.text),138))}</p>${button('jump','Otvori u radu','ArrowUpRight','quiet',`data-id="${h(b.id)}"`)}`:''
}
function cardForm(c){
 const a=activeCard(c),b=find(c,a?.pid),list=db(c).board.cards;
 return `<div class="d-card d-stack dc-inspector">
 <div class="d-between"><h3>${a?'Uredi karticu':'Nova kartica'}</h3>${a?button('newCard','Nova','Plus','soft'):''}</div>
 ${list.length?select('dcCardPicker','Kartica',Object.fromEntries([['','Nova kartica'],...list.map(v=>[v.id,v.head])]),a?.id||''):''}
 ${field('dcTitle','Naslov',a?.head||'','Tema razgovora','text','maxlength="70"')}
 ${field('dcBody','Sadržaj',a?.body||'','Dogovor ili otvoreno pitanje…','area','maxlength="420"')}
 ${select('dcTone','Boja',Object.fromEntries(swatches.map((v,i)=>[i,v])),a?.t??list.length%4)}
 ${select('dcTarget','Povezani odlomak',options(c,true),b?.id||'')}
 <div id="dcLink" ${b?'':'hidden'}>${cardLink(b)}</div>
 <div class="d-between">${button('storeCard',a?'Spremi':'Dodaj karticu','Check','primary')+(a?button('deleteCard','Ukloni','Trash2','quiet'):'')}</div>
 ${a?`<div class="d-note">Zadnja izmjena · ${h(a.by)}</div>`:''}</div>`
}
function renderBoard(c){
 const obj=db(c).board,a=activeCard(c);
 return `<div class="d-split dc-wrap dc-draw"><div class="d-stack">
 <div class="d-card d-stack dc-desk">${tools(c,true)}
 <div class="dc-sheetbox dc-whiteboard">
 <svg class="dc-sheet" viewBox="0 0 ${boardW} ${boardH}" role="group" aria-label="Ploča s karticama">
 <defs><pattern id="dcDots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="1.15" fill="#d2cabe"/></pattern></defs>
 <rect width="100%" height="100%" fill="#fbf8ef"/><rect width="100%" height="100%" fill="url(#dcDots)"/>
 <g class="dc-lines">${edges(obj)}</g><g class="dc-cards">${cards(c,obj,a?.id)}</g>
 <g class="dc-marks" pointer-events="none">${marks(obj.paths)}</g><g class="dc-temp" pointer-events="none"></g></svg></div>
 ${lower(obj.paths)}</div>
 <p class="d-note">${c.privateReview&&!c.imported?'Ploča je privatna. Položaji, veze i potezi spremaju se u tvoje bilješke.':'Obje uloge rade na istoj ploči u ovom pregledniku. Položaji, veze i potezi spremaju se odmah.'} Za uređivanje odaberi Pomakni i dodirni karticu.</p></div>
 <aside class="dc-rail">${cardForm(c)}</aside></div>`
}
function pickCard(c,id){
 prefs(c).newCard=!id;prefs(c).card=id;
 c.privateReview?c.redraw():c.refresh()
}
function place(obj){
 const plan=[];for(let i=0;i<9;i++){
  const x=27+(i%3)*289,y=27+Math.floor(i/3)*163;
  const area=obj.cards.reduce((s,a)=>s+Math.max(0,cardW-Math.abs(x-a.x))*Math.max(0,cardH-Math.abs(y-a.y)),0);
  plan.push({x,y,area})
 }
 return plan.sort((a,b)=>a.area-b.area)[0]
}
function syncCardLink(c,model){
 const target=q(c,'#dcTarget'),link=q(c,'#dcLink'),card=activeCard(c);
 const id=prefs(c).cardDrafts?.get(card?.id||'')?.dcTarget??card?.pid;
 const block=find(model,id);
 target.value=block?.id||'';
 link.hidden=!block;
 link.innerHTML=cardLink(block)
}
register('board',{render:renderBoard,firstText(c,next){
 const target=q(c,'#dcTarget');
 if(target)for(const [id,label] of Object.entries(options(next)))target.add(new Option(label,id));
 syncCardLink(c,next);
 // Preserve drag targets and keyboard focus while restoring saved card labels.
 const board=db(c).board;
 for(const node of c.root.querySelectorAll('[data-card]')){
  const card=board.cards.find(item=>item.id===node.dataset.card);
  if(card?.pid)node.querySelector('.dc-card-link').innerHTML=cardFooter(card,find(next,card.pid));
 }
 return false;
},mount(c){
 const obj=db(c).board;
 if(c.privateReview&&!c.imported){
  const drafts=prefs(c).cardDrafts??=new Map(),id=activeCard(c)?.id||'';
  for(const name of ['dcTitle','dcBody','dcTone','dcTarget']){
   const field=q(c,'#'+name),value=drafts.get(id)?.[name];
   if(value!==undefined)field.value=value;
   const remember=()=>{
    drafts.set(id,{...drafts.get(id),[name]:field.value});
    if(name==='dcTarget')syncCardLink(c,c)
   };
   field.addEventListener('input',remember);
   field.addEventListener('change',remember)
  }
  syncCardLink(c,c);
 }
 q(c,'#dcCardPicker')?.addEventListener('change',e=>pickCard(c,e.target.value));
 return mountSheet(c,true,obj,()=>c.save(),a=>{
  c.save();
  if(activeCard(c)?.id!==a.id)pickCard(c,a.id)
 })
},action(c,cmd,el){
 const a=activeCard(c),obj=db(c).board;
 if(cmd==='jump')return hop(c,el);
 if(cmd==='newCard'){
  if(obj.cards.length>=12)return c.toast('Na ploči je već 12 kartica. Uredi ili ukloni postojeću.');
  pickCard(c,'');q(c,'#dcTitle')?.focus();return
 }
 if(cmd==='storeCard'){
  const head=val(c,'#dcTitle'),body=val(c,'#dcBody'),pid=val(c,'#dcTarget'),t=+val(c,'#dcTone'),by=user(c);
  if(!head){q(c,'#dcTitle').focus();return c.toast('Dodaj naslov kartice.')}
  if(!a&&obj.cards.length>=12)return c.toast('Na ploči je već 12 kartica. Uredi ili ukloni postojeću.');
  const {x,y}=place(obj),card=a||{id:c.uid(),x,y};
  Object.assign(card,{head,body,pid,t,by});if(!a)obj.cards.push(card);
  prefs(c).cardDrafts?.delete(a?.id||'');
  prefs(c).newCard=false;prefs(c).card=card.id;mode(c,true).tool='move';return c.refresh('Kartica je spremljena.')
 }
 if(cmd==='deleteCard'&&a){
  if(!el.dataset.ask){el.dataset.ask='1';el.textContent='Potvrdi uklanjanje';return}
  prefs(c).cardDrafts?.delete(a.id);
  obj.cards=obj.cards.filter(b=>b!==a);obj.edges=obj.edges.filter(pair=>!pair.includes(a.id));
  prefs(c).card='';return c.refresh('Kartica je uklonjena.')
 }
 drawState.get(c.root)?.[cmd]?.(el)
}});
})();
