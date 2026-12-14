(()=>{
'use strict';
const {register,h,icon,button,field,select}=window.D30;
const el=id=>document.getElementById(id);
const roles=teacher=>teacher?'teacher':'student';
const host=()=>D30.host, db=()=>D30.memory(host().scope()), current=()=>host().contextBlock();
const recordFor=data=>data.continuity?.[roles(host().teacher())]||{};
const prefs=()=>recordFor(db());
const dblock=c=>c.blocks.find(b=>b.id===c.selected)||c.blocks[0];
const deck={
 text:['Tekst',['undo','bold','italic','cite','insert','wheel','commands','keyboard']],
 heading:['Naslov',['undo','h2','h3','h4','paragraph','wheel','commands','keyboard']],
 quote:['Navod',['undo','cite','quote','italic','foot','wheel','commands','keyboard']],
 math:['Formula',['undo','sup','sub','sigma','times','wheel','commands','keyboard']],
 table:['Tablica',['undo','bold','tables','align','insert','wheel','commands','keyboard']],
 selected:['Odabir',['bold','italic','highlight','cite','comment','wheel','commands','keyboard']]
};
const commands={
 undo:['undo','Undo2','Poništi'],bold:['bold','Bold','Podebljaj'],italic:['italic','Italic','Kurziv'],cite:['cite','AtSign','Umetni navod'],insert:['insert','Plus','Umetni'],
 wheel:['','Waypoints','Kružni alati'],commands:['commands','Ellipsis','Svi alati'],keyboard:['keyboard','KeyboardOff','Spusti tipkovnicu'],
 h2:['format:h2','Heading1','Poglavlje'],h3:['format:h3','Heading2','Podnaslov'],h4:['format:h4','Heading3','Naslov treće razine'],
 paragraph:['format:p','Pilcrow','Obični tekst'],quote:['quote','Quote','Izdvojeni citat'],foot:['footnote','Asterisk','Fusnota'],
 sup:['sup','Superscript','Eksponent'],sub:['sub','Subscript','Indeks'],sigma:['chars','Sigma','Simboli'],times:['char:×','x','Umetni znak množenja'],
 tables:['tables','Table2','Rad s tablicom'],align:['align:Center','AlignCenter','Centriraj'],highlight:['highlight','Highlighter','Istakni'],comment:['newComment','MessageSquareText','Pitaj mentora']
};
const renderIcon=k=>k==='times'?'<span style="font-size:22px">×</span>':icon(commands[k][1],19);
function lines(t){
 if(!t)return [''];
 try{if(Intl.Segmenter)return Array.from(new Intl.Segmenter('hr',{granularity:'sentence'}).segment(t),s=>s.segment)}catch{}
 return t.match(/[^.!?]+[.!?]*\s*|[.!?]+\s*/gu)||[t]
}
function focusIndex(rows,offset){let n=0;const i=rows.findIndex(s=>(n+=s.length)>offset);return i<0?rows.length-1:i}
function locate(n,at){
 const t=document.createTreeWalker(n,NodeFilter.SHOW_TEXT);let s;
 while(s=t.nextNode()){if(at<=s.length)return [s,Math.max(0,at)];at-=s.length}
 return [n,n.childNodes.length]
}
function position(n){
 const s=getSelection();if(!s?.rangeCount||!n.contains(s.focusNode))return 0;
 const r=document.createRange();r.selectNodeContents(n);r.setEnd(s.focusNode,s.focusOffset);return r.toString().length
}
function excerpt(s,n=135){return s&&s.length>n?s.slice(0,n).trim()+'…':s||''}
function writeState(c){
 const k=roles(c.teacher),b=dblock(c),p=c.data.continuity?.[k]||{};
 const saved=c.blocks.find(n=>n.id===p.id),anchor=c.blocks.find(n=>n.id===c.anchor?.id);
 const prev=saved||anchor||b;
 // A verified selection takes priority over a reminder, but an explicit
 // destination (e.g. returning from replay) still wins.
 const marked=c.privateReview&&!c.imported&&!c.args?.block&&c.quote.trim()&&anchor?.text.startsWith(c.quote,c.anchor.offset);
 if(c.ui.wr?.who!==k||c.ui.wr.entry!==c.args)c.ui.wr={who:k,entry:c.args,pid:c.args?.block||(marked?anchor.id:prev?.id),index:-1,bar:'text',note:p.note||'',next:p.next||''};
 const u=c.ui.wr,target=c.blocks.find(n=>n.id===u.pid)||b;
 if(!target)return {u,p};
 const rows=lines(target.text);
 if(u.index<0){
  const start=marked?c.anchor.offset+c.quote.length-c.quote.trimStart().length:saved?.id===target.id?(p.offset||0):0;
  u.index=focusIndex(rows,start);
 }
 // An automatic reminder belongs to this view. Only an explicit paragraph
 // change should move the selection that the next tool inherits.
 if(c.privateReview&&!c.imported)c.selected=target.id;
 u.index=Math.min(rows.length-1,u.index);
 return {u,p,prev,target,rows}
}
const status=(on)=>`<span class="wr-switch" aria-hidden="true">${on?icon('Check',14):''}</span>`;
const option=(cmd,label,text,yes,ic)=>`<button type="button" class="wr-option" data-do="${cmd}" role="switch" aria-checked="${yes}">${icon(ic,19)}<span><strong>${label}</strong><small>${text}</small></span>${status(yes)}</button>`;
register('writing',{
 render(c){
  const {u,p,prev,target,rows}=writeState(c);
  if(!target)return `<p class="d-empty">${c.privateReview&&c.teacher&&!c.imported?'Fokus na rečenicu bit će dostupan kad student napiše prvi odlomak.':'Dodaj odlomak za početak rada u fokusu.'}</p>`;
  const all=c.blocks.filter(b=>b.text),i=all.findIndex(b=>b.id===target.id);
  const title=c.teacher?'Nastavak pregleda':'Nastavak pisanja';
  return `<div class="d-split wr-grid"><div class="d-stack">
   <section class="d-card d-stack"><div class="d-between"><h2>Fokus na rečenicu</h2><span class="d-tag">${u.index+1} / ${rows.length}</span></div>
    ${select('wrParagraph','Odlomak',Object.fromEntries(c.blocks.map((b,j)=>[b.id,`${j+1}. ${b.heading} · ${excerpt(b.text||b.caption,67)}`])),target.id)}
    <div class="d-paper wr-demo"><div class="d-kicker">${h(target.heading)}</div>
     ${i>0?`<p>${h(excerpt(all[i-1].text,126))}</p>`:''}
     <p>${rows.map((r,j)=>`<button type="button" data-do="wr-sentence" data-i="${j}" aria-pressed="${u.index===j}">${h(r||'Prazan odlomak')}</button>`).join('')}</p>
     ${i>=0&&all[i+1]?`<p>${h(excerpt(all[i+1].text,120))}</p>`:''}</div>
    <div class="d-between"><div class="d-row">${button('wr-back','','ChevronLeft','soft','aria-label="Prethodna rečenica" '+(!u.index?'disabled':''))}${button('wr-forward','','ChevronRight','soft','aria-label="Sljedeća rečenica" '+(u.index===rows.length-1?'disabled':''))}</div>
    ${button('wr-focus',c.imported?'Otvori u kopiji':'Otvori u fokusu','Focus','primary')}</div>
    <div class="d-note">Odaberi rečenicu za nastavak. U radu fokus prati kursor ili dodir. Za izlaz pritisni Esc ili zatvori traku.</div>
   </section>
   <section class="d-card d-stack"><h2>Alati za mobitel</h2>
   ${option('wr-radial','Kružni izbornik','Zadrži prst na riječi za kontekstualne alate.',p.circle!==false,'Waypoints')}
   ${option('wr-dynamic','Prilagodljiva traka','Dok pišeš u studentskom editoru, naredbe se mijenjaju prema sadržaju.',p.smart!==false,'Smartphone')}
   <div class="d-kicker">Pregled iznad tipkovnice</div>
   <div class="wr-modes">${Object.entries(deck).map(([k,v])=>`<button data-do="wr-bar" data-k="${k}" aria-pressed="${k===u.bar}">${v[0]}</button>`).join('')}</div>
   <div class="wr-preview">${deck[u.bar][1].map(k=>`<span title="${h(commands[k][2])}">${renderIcon(k)}</span>`).join('')}</div>
   <p class="d-note">${deck[u.bar][1].map(k=>commands[k][2]).join(' · ')}</p>
   ${button('wr-wheel','Isprobaj kružni izbornik','Waypoints','soft')}</section></div>
   <aside class="d-card d-stack"><div class="d-kicker">Samo za ovu ulogu</div><h2>${title}</h2>
   ${prev?.text?`<div class="d-box d-stack"><strong>${h(prev.heading)}</strong><div class="d-quote">${h(excerpt(prev.text,217))}</div>${button('wr-continue','Nastavi u radu','ArrowUpRight','soft')}</div>`:''}
   ${field('wrNote','Moja bilješka',u.note,'Što želim zapamtiti?','area','maxlength="1500"')}
   ${field('wrNext','Sljedeći korak',u.next,'Čime ću započeti sljedeći put?','area','maxlength="750"')}
   <div class="d-row">${button('wr-save','Spremi za nastavak','BookmarkCheck','primary')}${p.id?button('wr-clear','Ukloni podsjetnik','Trash2','quiet'):''}</div>
   <p class="d-note">Spremit će se odabrano mjesto u radu. Osobni podsjetnik ostaje u ovoj ulozi i izostavlja se iz putovnice.</p>
   ${p.note||p.next?`<div class="d-rule"></div><div class="d-kicker">Spremljeno</div><p>${h(p.note)}</p><strong>${h(p.next)}</strong>`:''}
   </aside></div>`
 },
 mount(c){
  const {u}=writeState(c);
  el('wrParagraph')?.addEventListener('change',e=>{u.pid=e.target.value;u.index=0;c.pick(u.pid);c.refresh()});
  el('wrNote')?.addEventListener('input',e=>u.note=e.target.value);
  el('wrNext')?.addEventListener('input',e=>u.next=e.target.value)
 },
 action(c,cmd,b){
  const {u,p,prev,target,rows}=writeState(c);
  if(!target)return;
  const set=delta=>{c.data.continuity??={};c.data.continuity[roles(c.teacher)]={...p,...delta}};
  const offset=rows.slice(0,u.index).join('').length;
  switch(cmd){
   case 'wr-replay':if(c.privateReview&&!c.imported)host().replay(target.id);return;
   case 'wr-sentence':u.index=+b.dataset.i;break;
   case 'wr-back':u.index=Math.max(0,u.index-1);break;
   case 'wr-forward':u.index=Math.min(rows.length-1,u.index+1);break;
   case 'wr-bar':u.bar=b.dataset.k;break;
   case 'wr-radial':set({circle:p.circle===false});break;
   case 'wr-dynamic':set({smart:p.smart===false});break;
   case 'wr-save':set({id:target.id,offset,note:u.note.trim(),next:u.next.trim()});return c.refresh('Mjesto i podsjetnik su spremljeni.');
   case 'wr-clear':set({id:'',offset:0,note:'',next:''});u.note=u.next='';return c.refresh('Podsjetnik je uklonjen.');
   case 'wr-wheel':return showWheel({id:target.id,text:rows[u.index],fromTool:true},innerWidth/2,innerHeight/2);
   case 'wr-continue':case 'wr-focus':{
    const id=cmd==='wr-focus'?target.id:prev.id,at=cmd==='wr-focus'?offset:p.offset||0;
    if(c.imported)return c.jump(id);
    set({id,offset:at,note:u.note.trim(),next:u.next.trim()});c.save();c.close();
    // The signed-in reader owns the paper outside the Studio frame.
    if(cmd==='wr-focus'&&host().focusSentence)return host().focusSentence(id,at,at+rows[u.index].length);
    host().goToWord(id,at);
    if(cmd==='wr-focus')requestAnimationFrame(()=>activate(id,at));
    return
   }
  }
  c.refresh()
 }
});

let focusMode=false,focusID='',currentLine=0,snapshot='',raf=0,holdTimer,holdStart,wheelTarget,autoPlace=null;
const activeShell=()=>document.querySelector('.d30:not([hidden])');
function nodeFor(id){
 const ed=host().editor();
 if(ed.id==='writing')return Array.from(ed.children).find(n=>n.id===('b'+id)||n.id===id);
 return Array.from(ed.querySelectorAll('[data-text]')).find(n=>n.dataset.text===id)
}
function clearFocus(){
 focusMode=false;el('wr-focus-tools').hidden=true;
 CSS.highlights?.delete('wr-dim');CSS.highlights?.delete('wr-strong');
 document.body.classList.remove('wr-focused');el('wr-focus-fallback').textContent=''
}
function highlight(n,at,move=false){
 if(!n?.isConnected||!n.textContent)return;
 const rr=lines(n.textContent),i=focusIndex(rr,at);
 currentLine=i;snapshot=n.textContent;
 const start=rr.slice(0,i).join('').length,end=start+rr[i].length;
 const r=document.createRange();r.setStart(...locate(n,start));r.setEnd(...locate(n,end));
 if(CSS.highlights&&typeof Highlight!=='undefined'){
  const a=document.createRange(),b=document.createRange(),paper=host().editor();
  a.setStart(paper,0);a.setEnd(r.startContainer,r.startOffset);
  b.setStart(r.endContainer,r.endOffset);b.setEnd(paper,paper.childNodes.length);
  CSS.highlights.set('wr-dim',new Highlight(a,b));CSS.highlights.set('wr-strong',new Highlight(r))
 }else{
  const fallback=el('wr-focus-fallback');
  const index=[...n.parentElement.children].indexOf(n)+1;
  fallback.textContent=host().editor().id==='writing'?`#writing>:not(:nth-child(${index})){opacity:.45}`:'#paper [data-text]{opacity:.64}';
 }
 if(move&&host().canWrite()){
  const sel=getSelection(),caret=r.cloneRange();caret.collapse(true);
  host().editor().focus({preventScroll:true});sel.removeAllRanges();sel.addRange(caret)
 }
 if(move){
  const rect=r.getBoundingClientRect(),scroll=el('scroller')||el('scroll'),frame=scroll?.getBoundingClientRect();
  if(frame&&(rect.bottom>frame.bottom-80||rect.top<frame.top+20))scroll.scrollTop+=rect.top-frame.top-Math.max(58,frame.height*.32);
 }
 el('wr-focus-count').textContent=`${i+1} / ${rr.length}`;
 el('wr-before').disabled=i===0;el('wr-after').disabled=i===rr.length-1
}
function activate(id,at){
 const n=nodeFor(id);if(!n||!n.textContent.trim())return clearFocus();
 focusMode=true;focusID=id;document.body.classList.add('wr-focused');el('wr-focus-tools').hidden=false;
 highlight(n,at,true)
}
function updateFocus(){
 if(!focusMode)return;
 const b=current();if(!b?.node||!b.node.textContent)return;
 // On returning to the read-only paper there is no caret. The paragraph
 // fallback is not a request to reset the chosen sentence to offset zero.
 if(!host().canWrite()&&!b.node.contains(getSelection()?.focusNode))return;
 const i=position(b.node);
 if(focusID===b.id&&snapshot===b.node.textContent&&currentLine===focusIndex(lines(snapshot),i))return;
 focusID=b.id;highlight(b.node,i)
}
function step(dir){
 const n=nodeFor(focusID);if(!n)return clearFocus();
 const ss=lines(n.textContent);
 const i=Math.min(Math.max(0,currentLine+dir),ss.length-1);highlight(n,ss.slice(0,i).join('').length,true)
}
function typeOf(n){
 const s=getSelection(),t=s?.anchorNode,p=t?.nodeType===1?t:t?.parentElement;
 if(!s?.isCollapsed&&host().editor().contains(t))return 'selected';
 if(n?.matches('h2,h3,h4'))return 'heading';
 if(n?.matches('table')||p?.closest('td,th'))return 'table';
 if(n?.matches('.formula,pre'))return 'math';
 if(n?.matches('blockquote')||p?.closest('[data-cite]'))return 'quote';
 return 'text'
}
function adaptDock(){
 if(!host().typing()||!matchMedia('(max-width:760px)').matches)return;
 const at=current(),bar=el('dock');if(!bar||!at)return;
 const type=typeOf(at.active),smart=prefs().smart!==false;
 if(!smart){if(bar.querySelector('[data-wrcmd]'))host().resetDock?.();return}
 if(bar.querySelector('[data-wrcmd]')?.dataset.kind===type)return;
 const [label,keys]=deck[type];
 bar.setAttribute('aria-label','Brzi alati · '+label);
 bar.innerHTML=keys.map(k=>{
  const [action,,title]=commands[k];
  return `<button type="button" class="ib wr-key" data-wrcmd="${k}" data-kind="${type}" aria-label="${title}" title="${title}" ${action?'data-act="'+h(action)+'"':''}>${renderIcon(k)}</button>`
 }).join('')
}
function cancelHold(){clearTimeout(holdTimer);holdStart=null}
function chooseAt(x,y,el){
 const node=el.closest('#writing>*,#paper [data-text]');
 if(!node||!node.textContent.trim()||el.closest('input,button,[contenteditable="false"][data-foot]'))return;
 const s=getSelection();let selected=s&&!s.isCollapsed&&node.contains(s.focusNode)&&node.contains(s.anchorNode)?s.toString():'';
 let r,t,offset;
 try{
  if(document.caretPositionFromPoint){const caret=document.caretPositionFromPoint(x,y);t=caret?.offsetNode;offset=caret?.offset}
  else if(document.caretRangeFromPoint){const caret=document.caretRangeFromPoint(x,y);t=caret?.startContainer;offset=caret?.startOffset}
  if(!selected&&t?.nodeType===3&&node.contains(t)){
    const tokens=t.textContent.matchAll(/[\p{L}\d]+(?:[.,-][\p{L}\d]+)*/gu);
    for(const z of tokens){
      if(z.index>offset||z.index+z[0].length<offset)continue;
      r=document.createRange();r.setStart(t,z.index);r.setEnd(t,z.index+z[0].length);selected=r.toString();s.removeAllRanges();s.addRange(r);break
    }
  }
 }catch{}
 const ref=node.dataset.text||node.id.replace(/^b(?=[a-z0-9_-])/i,'');
 return {id:ref,text:selected||node.textContent,source:!!el.closest('a[data-cite]'),range:s?.rangeCount&&node.contains(s.anchorNode)?s.getRangeAt(0).cloneRange():null};
}
function hideWheel(restore=true){
 const t=wheelTarget,wheel=el('wr-wheel');
 wheelTarget=null;document.body.classList.remove('wr-orbit');wheel.hidden=true;
 if(t?.shell){
  t.shell.inert=false;
  wheel.removeAttribute('aria-modal');
  if(t.review){
    document.documentElement.classList.remove('wr-paper-wheel');
    t.review();
    if(restore)D30.close();
  }else if(restore)t.shell.querySelector('[data-do=wr-wheel]')?.focus({preventScroll:true})
 }
}
function showWheel(target,x,y){
 if(!target)return;
 cancelHold();wheelTarget=target;
 const who=host().teacher(),citation=target.source||/[„“”]|\([^)]*\b(?:19|20)\d{2}[a-z]?\b/.test(target.text),numeric=!citation&&/\d/.test(target.text);
 const ids=numeric?['calculations','charts','values','impact','live','home']:citation?['citation','impact','pdf','matrix','live','home']:who?['understanding','advice','ink','rubric','live','home']:['alternatives','shelf','understanding','map','live','home'];
 const short={home:'Svi alati',calculations:'Izračun',charts:'Grafikon',values:'Podaci',impact:'Izvor',live:'Obrana',citation:'Citat',pdf:'PDF',matrix:'Literatura',understanding:'Poruka',advice:'Smjer',ink:'Označi',rubric:'Procjena',alternatives:'A ili B',shelf:'Polica',map:'Karta'};
 const wheel=el('wr-wheel'),menu=el('wr-buttons');
 menu.innerHTML=ids.map((k,i)=>`<button type="button" data-wrtool="${k}" style="--dx:${Math.cos((i*60-90)*Math.PI/180)};--dy:${Math.sin((i*60-90)*Math.PI/180)}" aria-label="${h(D30.entries.find(t=>t.id===k)?.title||short[k])}">${icon(D30.entries.find(t=>t.id===k)?.icon||'LayoutGrid',19)}<span>${short[k]}</span></button>`).join('')+`<button type="button" aria-label="Zatvori kružni izbornik" data-wrclose>${icon('X',19)}<span>${h(excerpt(target.text,12))}</span></button>`;
 const v=window.visualViewport,w=v?.width||innerWidth,b=v?.height||innerHeight,r=Math.min(155,w*.481,b*.48);
 Object.assign(menu.style,{left:Math.max(r,Math.min(x,w-r))+(v?.offsetLeft||0)+'px',insetBlockStart:Math.max(r,Math.min(y,b-r))+(v?.offsetTop||0)+'px',width:2*r+'px',height:2*r+'px'});
 document.body.classList.add('wr-orbit');wheel.hidden=false;
 if(target.fromTool){
  target.shell=activeShell();
  if(target.shell){target.shell.inert=true;wheel.setAttribute('aria-modal','true')}
  menu.querySelector('button').focus({preventScroll:true})
 }
}
function remember(){
 const q=autoPlace;autoPlace=null;
 if(!q||q.scope!==host().scope()||host().teacher())return;
 const s=db();s.continuity??={};const role=roles(false);const current=s.continuity[role]||{};
 if(current.note||current.next||current.pinned)return;
 s.continuity[role]={...current,id:q.id,offset:q.offset};D30.saveScope(q.scope)
}
function watch(){
 if(raf)return;
 raf=requestAnimationFrame(()=>{
  raf=0;if(activeShell()||wheelTarget)return;
  adaptDock();updateFocus();
  if(!host().typing())return;
  const b=current();
  if(b?.node&&b.node===b.active&&getSelection()?.isCollapsed)autoPlace={scope:host().scope(),id:b.id,offset:position(b.node)}
 })
}
function showShelf(){
 const tab=el('wr-side');if(!tab)return;
 const active=!host().teacher()&&host().canWrite()?db().drafting?.shelf?.filter(x=>!x.restored)||[]:[];
 tab.hidden=!active.length;
 if(!tab.hidden)tab.innerHTML=`${icon('BookmarkCheck',16)} Polica · ${active.length}`
}
function bootWriting(){
 document.body.insertAdjacentHTML('beforeend',`<style id="wr-focus-fallback"></style><div id="wr-focus-tools" hidden><span>${icon('Focus',16)} Rečenica</span><button type="button" id="wr-before" aria-label="Prethodna rečenica">${icon('ChevronLeft')}</button><span id="wr-focus-count"></span><button type="button" id="wr-after" aria-label="Sljedeća rečenica">${icon('ChevronRight')}</button><button type="button" id="wr-stop" aria-label="Isključi fokus na rečenicu">${icon('X')}</button></div><div id="wr-wheel" hidden role="dialog" aria-label="Kružni alati"><div id="wr-buttons"></div></div><button id="wr-side" hidden data-studio="shelf" type="button"></button>`);
 const wheel=el('wr-wheel'),editor=host().editor();
 const noBlur=e=>{if(e.pointerType!=='touch'||e.target.closest('button'))e.preventDefault()};
 wheel.addEventListener('pointerdown',noBlur);
 wheel.addEventListener('click',e=>{
  const k=e.target.closest('button')?.dataset.wrtool,t=wheelTarget;hideWheel(!k);
  if(!k||!t)return;
  if(!t.fromTool&&t.range?.startContainer.isConnected){const s=getSelection();s.removeAllRanges();s.addRange(t.range)}
  D30.open(k,{block:t.id})
 });
 el('wr-focus-tools').addEventListener('pointerdown',noBlur);
 el('wr-before').onclick=()=>step(-1);el('wr-after').onclick=()=>step(1);el('wr-stop').onclick=clearFocus;
 editor.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.isPrimary===false||activeShell()||prefs().circle===false)return;
  cancelHold();holdStart=[e.clientX,e.clientY];
  holdTimer=setTimeout(()=>{if(!holdStart)return;const [x,y]=holdStart;showWheel(chooseAt(x,y,e.target),x,y)},540)
 });
 editor.addEventListener('contextmenu',e=>{
  if(prefs().circle===false)return;
  if(wheelTarget){e.preventDefault();return}
  if(holdStart&&e.pointerType!=='mouse'){const [x,y]=holdStart;const t=chooseAt(x,y,e.target);if(t){e.preventDefault();showWheel(t,x,y)}}
 });
 window.addEventListener('pointermove',e=>{if(holdStart&&Math.hypot(e.clientX-holdStart[0],e.clientY-holdStart[1])>9)cancelHold()},{passive:true});
 for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,cancelHold,{passive:true});
 document.addEventListener('keydown',e=>{
  if(e.key==='Tab'&&wheelTarget?.fromTool){
   const first=wheel.querySelector('button'),last=wheel.querySelector('[data-wrclose]');
   if(document.activeElement===(e.shiftKey?first:last)){
    e.preventDefault();(e.shiftKey?last:first).focus({preventScroll:true})
   }
  }
  if(e.key==='Escape'&&(wheelTarget||focusMode)){e.stopImmediatePropagation();e.preventDefault();if(wheelTarget)hideWheel();else clearFocus()}
 },true);
 editor.addEventListener('focus',watch);editor.addEventListener('input',watch);editor.addEventListener('blur',remember);
 document.addEventListener('selectionchange',watch);
 document.addEventListener('click',e=>{
  if(e.target.closest('[data-wrcmd="wheel"]')){
   const b=current();if(!b)return;
   const s=getSelection(),r=s?.rangeCount?s.getRangeAt(0):null;
   const parts=lines(b.node.textContent),active=parts[focusIndex(parts,position(b.node))];
   const anchor=s?.anchorNode,elem=anchor?.nodeType===1?anchor:anchor?.parentElement;
   showWheel({id:b.id,text:s?.toString()||active||b.node.textContent,source:!!elem?.closest('[data-cite]'),range:r?.cloneRange()},innerWidth/2,(window.visualViewport?.height||innerHeight)/2)
  }
 });
 window.addEventListener('pagehide',remember);
 window.addEventListener('resize',()=>{cancelHold();if(wheelTarget)hideWheel();watch()});
 D30.onExit=()=>{hideWheel(false);requestAnimationFrame(()=>{showShelf();watch()})};
 D30.onEnter=()=>{cancelHold();remember();clearFocus();hideWheel();el('wr-side').hidden=true};
 new MutationObserver(()=>{if(!activeShell())showShelf()}).observe(el('head'),{childList:true});
 showShelf()
}
D30.reviewWheel=(id,word,x,y,done)=>{
 if(prefs().circle===false)return false;
 document.documentElement.classList.add('wr-paper-wheel');
 showWheel({id,text:word,fromTool:true,review:done},x,y);
 return true
};
D30.installWriting=bootWriting;
})();
