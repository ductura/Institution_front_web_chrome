"use strict";
let back=[],ahead=[],forced=false,composing=false,manual=false,lastEdit=0,pinFrame,selectedRange,findings=[],hit=0,searchTerm='',lastBlock,saveDue=false;
function statusLabel(s,updateIcon=false){
 let e=$('#saveLabel');if(e)e.textContent=s||(conflict?'Druga kartica':memoryOnly?'U memoriji':'Spremljeno')
 if(updateIcon&&e){
  const icon=e.parentElement.querySelector('svg');
  if(icon)icon.outerHTML=svg(memoryOnly?'CircleAlert':'CloudCheck')
 }
}
function persist(){
 clearTimeout(saveTimer);saveDue=false;work.saved=now();save();statusLabel();
 if(memoryOnly)toast(conflict?'Druga kartica ima noviju verziju. Izvezi svoj tekst.':'Nema mjesta za spremanje. Preuzmi kopiju rada.')
}
function openWork(id){
 let w=state.works.find(x=>x.id===id);if(!w)return;
 if(saveDue)persist();closeModal(false);clearTimer();window.speechSynthesis?.cancel();
 state.id=id;work=w;selection=null;lastBlock=null;mentor=focusMode=false;mode='write';tab=panelLayout().right[0];filter='open';selected=work.threads.find(x=>x.state!=='done')?.id||0;active=0;changeIndex=-1;back=[];ahead=[];findings=[];searchTerm='';refresh(true);
 if(work.today!==iso()){work.startWords=totalWords();work.today=iso();progress()}
 work.html=ed.innerHTML;save();statusLabel()
}
function captureRange(){
 const s=getSelection();if(s?.rangeCount&&ed.contains(s.anchorNode)&&ed.contains(s.focusNode)){selection=s.getRangeAt(0).cloneRange();lastBlock=blockAt()||lastBlock;return true}return false
}
function currentBlock(){
 let n=selection?.startContainer;
 while(n&&n!==ed&&n.parentNode!==ed)n=n.parentNode;
 return n&&n!==ed&&ed.contains(n)?n:ed.contains(lastBlock)?lastBlock:displayHeads[active]?.n||ed.firstElementChild
}
function putRange(r,focus=true){
 if(!r||!ed.contains(r.startContainer))return;
 if(focus)ed.focus({preventScroll:true});const s=getSelection();s.removeAllRanges();s.addRange(r);captureRange()
}
function atNode(n,end=false){
 if(!n)return;let r=document.createRange();r.selectNodeContents(n);r.collapse(!end);return r
}
function restoreRange(){
 if(modal.open)closeModal(false);hide();
 const b=currentBlock(),dest=b?.matches?.('h2,h3,h4')&&b.nextElementSibling?.matches('p')?b.nextElementSibling:b;
 let r=selection&&ed.contains(selection.commonAncestorContainer)?selection:atNode(dest||ed,true);
 putRange(r)
}
function scrollToNode(n,offset=34){
 if(!n)return;
 let rect=n.getBoundingClientRect(),to=rect.top-scrollBox.getBoundingClientRect().top+scrollBox.scrollTop-offset;
 scrollBox.scrollTo({top:to,behavior:prefs.smooth&&!matchMedia('(prefers-reduced-motion:reduce)').matches?'smooth':'instant'})
}
function jump(id,write=false){
 const n=resolve(id);if(!n||!ed.contains(n))return toast('Mjesto više nije u radu.');
 closeModal(false);hide();let dest=n;
 if(write&&editable()){
  if(n.matches('h2,h3,h4')&&n.nextElementSibling&&!n.nextElementSibling.matches('h2,h3,h4'))dest=n.nextElementSibling;
  putRange(atNode(dest,true))
 }
 scrollToNode(n,write?Math.min(90,scrollBox.clientHeight*.16):28);
 let i=displayHeads.findIndex(h=>h.n===headingOf(n));if(i>=0)active=i;setSubVisibility();
 $$('.chapter').forEach((el,j)=>el.classList.toggle('current',j===i));if(tab==='assist')renderRight()
}
function beforeAction(){forced=true}
function changed(origin='',immediate=false,silent=false){
 if(!editable()||composing)return;
 if(!ed.childNodes.length)ed.innerHTML='<p><br></p>';
 ensureIds();
 if(immediate)indexDoc();
 const html=ed.innerHTML;
 if(html!==work.html){
  if(!silent){
   if(forced||!lastEdit||Date.now()-lastEdit>1050||immediate){
    back.push(work.html);while(back.length>(html.length>200000?12:65))back.shift()
   }
   ahead=[];lastEdit=immediate?0:Date.now()
  }
  work.html=html;work.rev++;if(origin)record(origin);
  saveDue=true;statusLabel('Spremanje…');clearTimeout(saveTimer);saveTimer=setTimeout(persist,320)
 }
 forced=false;
 clearTimeout(paintTimer);
 if(immediate)repaint();else paintTimer=setTimeout(()=>{repaint();keepCursor()},130)
}
function repaint(){
 indexDoc();work.html=ed.innerHTML;
 const scrollOffset=$('.leftScroll')?.scrollTop||0;renderLeft();if($('.leftScroll'))$('.leftScroll').scrollTop=scrollOffset;
 bottom();renderRight(true);layoutPages();schedulePins();updateTools()
}
function undo(redo=false){
 if(!editable())return;
 const src=redo?ahead:back;if(!src.length)return toast(redo?'Nema izmjena za ponavljanje.':'Nema ranijih izmjena u ovoj sesiji.');
 const id=currentBlock()?.id;const scrollOffset=scrollBox.scrollTop;
 (redo?back:ahead).push(work.html);ed.innerHTML=src.pop();drawExerciseImages(ed);lastEdit=0;selection=null;
 changed('',true,true);const n=resolve(id);if(ed.contains(n))putRange(atNode(n,true));scrollBox.scrollTop=scrollOffset
}
function execEdit(cmd,value=null,reason=''){
 if(!editable())return toast('Za izmjene otvori pisanje.');
 restoreRange();beforeAction();manual=true;
 try{document.execCommand('styleWithCSS',false,false);document.execCommand(cmd,false,value)}finally{manual=false}
 changed(reason,true);captureRange();keepCursor()
}
function insertHTML(html,reason=''){execEdit('insertHTML',html,reason)}
function insertText(s,reason=''){execEdit('insertText',s,reason)}
function insertBlock(html,reason=''){
 if(!editable())return;closeModal(false);hide();const n=currentBlock(),box=htmlNode(html);
 let last=box.lastElementChild;if(!last)return;
 if(!last.matches('p')){last=document.createElement('p');last.innerHTML='<br>';box.append(last)}
 beforeAction();if(n&&n!==ed)n.after(...box.childNodes);else ed.append(...box.childNodes);
 changed(reason,true);putRange(atNode(last,true));keepCursor()
}
function keepCursor(){
 if(!editable()||document.activeElement!==ed||!selection||!selection.collapsed)return;
 requestAnimationFrame(()=>{
  if(!selection||!ed.contains(selection.startContainer))return;
  let r=selection.getBoundingClientRect();if(!r.height)r=currentBlock()?.getBoundingClientRect();if(!r)return;
  const s=scrollBox.getBoundingClientRect(),pad=Math.min(56,s.height*.2);
  if(prefs.typewriter)scrollBox.scrollTop+=r.top-s.top-s.height*.42;
  else if(r.bottom>s.bottom-pad)scrollBox.scrollTop+=r.bottom-s.bottom+pad;
  else if(r.top<s.top+12)scrollBox.scrollTop+=r.top-s.top-pad
 })
}
function textRange(root,pos,length){
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let start=0,node,r=document.createRange(),found=false;
 while(node=walker.nextNode()){
  const end=start+node.length;
  if(!found&&pos>=start&&pos<end){r.setStart(node,pos-start);found=true}
  if(found&&pos+length<=end){r.setEnd(node,pos+length-start);return r}start=end
 }
 return null
}
function anchorRange(a){
 let n=resolve(a.pid);if(!n||(!ed.contains(n)&&n.id!=='paperTitle'))return null;
 const s=n.textContent,q=a.quote;if(!q)return n.matches('figure,table')?n:null;
 let i=s.indexOf(q);if(i<0||s.indexOf(q,i+1)>=0)return null;
 return textRange(n,i,q.length)
}
function getAnchors(){
 if(!selection||selection.collapsed||!ed.contains(selection.commonAncestorContainer))return [];
 const arr=[];
 for(const n of ed.children)if(selection.intersectsNode(n)){
  const r=document.createRange();r.selectNodeContents(n);
  if(n.contains(selection.startContainer))r.setStart(selection.startContainer,selection.startOffset);
  if(n.contains(selection.endContainer))r.setEnd(selection.endContainer,selection.endOffset);
  let q=r.toString().trim();if(q)arr.push({pid:n.id,quote:q})
 }
 return arr
}
// Page furniture lives outside contenteditable. CSSOM moves blocks without changing
// their attributes, so a resize cannot enter saved HTML, undo, or a revision.
const pageStyles=new CSSStyleSheet();
document.adoptedStyleSheets=[...document.adoptedStyleSheets,pageStyles];
let pageFrame;
function schedulePages(){
 cancelAnimationFrame(pageFrame);
 pageFrame=requestAnimationFrame(()=>{layoutPages();schedulePins()})
}
function layoutPages(){
 cancelAnimationFrame(pageFrame);
 if(composing)return;
 const paper=$('#paper'),scroll=scrollBox.scrollTop;
 pageStyles.replaceSync('');
 $$(':scope > [data-page-band]',paper).forEach(n=>n.remove());
 if(!prefs.pages||!paper.clientWidth)return;
 const width=paper.clientWidth,gap=width<600?16:26,margin=width<600?42:60;
 const height=Math.max(700,Math.round(width*29.7/21)),paperTop=paper.getBoundingClientRect().top;
 const {numberStart,romanFront,numberPosition}=experience.numberingFor(work.profile);
 const breaks=[],rules=[],blocks=[...ed.children];
 // Read the uninterrupted manuscript once. Keep headings with the following
 // block, and let an oversized table or paragraph extend its sheet intact.
 const rects=blocks.map(n=>n.getBoundingClientRect());
 let introPage=numberStart==='intro'?Infinity:1;
 let previous=ed.getBoundingClientRect().top-paperTop,shift=0,start=0,force=!!work.fields.cover;
 for(let i=0;i<blocks.length;i++){
  const n=blocks[i],rect=rects[i];
  if(n.hasAttribute('data-page')){
   force=true;
   if(rect.height)previous=rect.bottom-paperTop;
   continue
  }
  const intro=introPage===Infinity&&n.matches('h2')&&experience.isIntro(n.textContent);
  const heading=n.matches('h2,h3,h4'),next=blocks[i+1];
  const pair=heading&&next&&!next.matches('h2,h3,h4,[data-page]');
  const bottom=(pair?rects[i+1]:rect).bottom-paperTop;
  if(force||i>0&&(intro||bottom+shift>start+height-margin)){
   const end=Math.max(start+height,previous+shift+margin);
   breaks.push(end);start=end+gap;
   rules.push('#writing>:nth-child('+(i+1)+'){margin-top:'+(start+margin-previous-shift)+'px}');
   shift=start+margin-(rect.top-paperTop)
  }
  if(intro)introPage=breaks.length+1;
  force=false;previous=bottom;
  if(pair)i++
 }
 rules.push('#paper{min-height:max(100%,'+(start+height)+'px);--page-gap:'+gap+'px;--page-margin:'+margin+'px}');
 pageStyles.replaceSync(rules.join(''));
 const skip=work.fields.cover&&numberStart==='intro'?1:0;
 [...breaks,null].forEach((end,i)=>{
  const band=document.createElement('div'),number=document.createElement('span');
  band.dataset.pageBand=String(i+1);band.dataset.align=numberPosition;band.setAttribute('aria-hidden','true');
  number.dataset.pageNumber='';
  number.textContent=i<skip?'':experience.pageLabel(i+1-skip,introPage-skip,romanFront)??'';
  band.append(number);
  if(end===null)band.style.bottom='0';
  else{
   band.style.top=(end-margin)+'px';
   const stripe=document.createElement('span');stripe.dataset.pageGap='';band.append(stripe)
  }
  paper.append(band)
 });
 // Measuring without gaps can temporarily clamp a scroll near the end.
 scrollBox.scrollTop=scroll
}
function schedulePins(){
 cancelAnimationFrame(pinFrame);pinFrame=requestAnimationFrame(paintPins)
}
function paintPins(){
 let layers={question:[],edit:[],source:[],live:[],find:findings.filter(r=>ed.contains(r.startContainer))},pins=[];
 const scrollOffset=$('#paper').getBoundingClientRect().top;
 if(prefs.marks||mentor)for(const c of work.threads){
  if(c.state==='done'&&selected!==c.id)continue;
  for(let i=0;i<c.anchors.length;i++){
   const a=c.anchors[i],rang=anchorRange(a);if(!rang)continue;
   if(rang instanceof Range)layers[c.id===selected?'live':c.kind==='edit'?'edit':c.kind==='source'?'source':'question'].push(rang);
   if(prefs.gutter||mentor){
    const rect=rang.getClientRects()[0]||rang.getBoundingClientRect();
    pins.push({top:rect.top-scrollOffset-9,c})
   }
  }
 }
 if(window.CSS?.highlights&&window.Highlight)for(const [k,v] of Object.entries(layers)){
  CSS.highlights.delete(k);if(v.length)CSS.highlights.set(k,new Highlight(...v.slice(0,600)))
 }
 // Position the markers via CSSOM. Preserve keyboard focus while the paper reflows.
 const host=$('#pins'),focused=host.contains(document.activeElement)?[...host.children].indexOf(document.activeElement):-1;
 let prev=-80;
 const markers=pins.sort((a,b)=>a.top-b.top).map(({top:pinY,c})=>{
  prev=Math.max(pinY,prev+32);
  const marker=document.createElement('button');
  marker.type='button';
  marker.className='pin '+c.kind+(selected===c.id?' active':'');
  marker.dataset.act='marker:'+c.id;
  marker.title='Komentar '+c.id+' · '+short(c.body,50);
  marker.setAttribute('aria-label',marker.title);
  marker.style.top=Math.round(prev)+'px';
  const num=document.createElement('span');
  num.className='num';
  num.textContent=String(c.id);
  marker.append(num);
  return marker;
 });
 host.replaceChildren(...markers);
 if(focused>=0)markers[focused]?.focus({preventScroll:true});
}
function popSelection(){
 const b=$('#bubble');b.hidden=true;
 if(!captureRange()||!selection||selection.collapsed||!selection.toString().trim()||modal.open||overlay||composing)return;
 if(small()&&!mentor)return;
 const r=selection.getBoundingClientRect(),s=$('#stage').getBoundingClientRect();
 b.innerHTML=(editable()?tool('bold')+tool('italic')+tool('highlight')+tool('cite')+icon('stash','BookmarkPlus','Spremi isječak'):'')+icon('copy','Copy','Kopiraj')+soft('newComment',mentor?'Komentiraj':'Pitaj mentora','MessageSquareText');
 b.hidden=false;b.style.left=Math.max(5,Math.min(s.width-b.offsetWidth-5,r.left-s.left+r.width*.5-b.offsetWidth/2))+'px';b.style.top=Math.max(1,Math.min(s.height-b.offsetHeight-8,r.top-s.top>b.offsetHeight+6?r.top-s.top-b.offsetHeight-6:r.bottom-s.top+6))+'px'
}
function trace(action,length){
 work.trace.unshift({action,length,at:now()});work.trace.length=Math.min(70,work.trace.length);save()
}
function toggleRole(){
 if(saveDue)persist();closeModal(false);hide();clearTimer();window.speechSynthesis?.cancel();
 mentor=!mentor;mode='write';tab='mentor';filter='open';selection=null;focusMode=false;ed.blur();getSelection()?.removeAllRanges();$('#bubble').hidden=true;refresh();toast(mentor?'Prikaz mentora · označi tekst za komentar.':'Studentski prikaz · nastavi pisati.')
}
function saveSnapshot(label){
 work.snapshots.unshift({html:work.html,label:label||'Radna verzija',date:now()});work.snapshots.length=Math.min(work.snapshots.length,12);save()
}
function currentText(id){const n=resolve(id);return n&&(ed.contains(n)||id==='paperTitle')?n.textContent:''}
function compareWords(a,b){
 if(a===b)return esc(a);let x=a.split(/(\s+)/),y=b.split(/(\s+)/);let i=0;
 while(i<x.length&&i<y.length&&x[i]===y[i])i++;
 let k=0;while(k<x.length-i&&k<y.length-i&&x[x.length-1-k]===y[y.length-1-k])k++;
 return esc(x.slice(0,i).join(''))+'<del>'+esc(x.slice(i,x.length-k).join(''))+'</del> <ins>'+esc(y.slice(i,y.length-k).join(''))+'</ins>'+esc(x.slice(x.length-k).join(''))
}

