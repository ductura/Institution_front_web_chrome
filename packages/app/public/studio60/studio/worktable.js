/* Ductura Studio · rad sa stranicama, materijalima i zapisima rada. */
(()=>{
'use strict';
const D=window.D30,{register,button,field,select,icon,h}=D;
const q=(c,s)=>c.root.querySelector(s), get=(c,s)=>q(c,'#wt-'+s)?.value?.trim()||'';
const attrs=(id,key='id')=>` data-${key}="${h(String(id))}"`;
const nice=s=>String(s??'').trim().replace(/\s+/g,' ');
const cut=(s,n=70)=>nice(s).length<=n?nice(s):nice(s).slice(0,n-1).trimEnd()+'…';
const bound=(n,min,max)=>Math.max(min,Math.min(max,Number(n)||0));
const role=c=>c.teacher?'mentor':'student', who=c=>c.teacher?'Nastavnik':'Student';
const local=c=>(c.data.worktable??={})[role(c)]??={};
const state=c=>(c.ui.worktable??={})[role(c)]??={};
const find=(c,id)=>c.blocks.find(b=>b.id===id);
const blockText=b=>b?.rows?.length?b.rows.map(r=>r.join('   |   ')).join('\n'):b?.text||b?.caption||'';
const blockLabel=b=>cut(blockText(b)||b?.heading||'Bez teksta',56);
const paras=c=>c.blocks.filter(b=>b.kind==='p'&&nice(b.text));
const paragraphOptions=c=>Object.fromEntries([['','Bez poveznice'],...paras(c).map((b,i)=>[b.id,`${i+1}. ${blockLabel(b)}`])]);
const note=text=>`<p class="d-note">${h(text)}</p>`;
const empty=text=>`<div class="d-empty">${h(text)}</div>`;
const reference=r=>[r.who,r.year?'('+r.year+')':'',r.name].filter(Boolean).join(' ');
const small=(cmd,label,glyph,extra='')=>button(cmd,'',glyph,'quiet',`aria-label="${h(label)}" title="${h(label)}" ${extra}`);
const jump=(id,label='U radu')=>button('wt-jump',label,'ArrowUpRight','quiet',attrs(id));
const openTool=(key,label,glyph,extra='')=>button('wt-go',label,glyph,'soft',attrs(key,'screen')+extra);
function common(c,cmd,el){
 if(cmd==='wt-jump')return find(c,el.dataset.id)?c.jump(el.dataset.id):c.toast('Odlomak više nije u radu.');
 if(cmd==='wt-go')return c.go(el.dataset.screen,{block:el.dataset.id||''})
}
function download(name,data,type='text/plain'){
 D.download(new Blob([data],{type:type+';charset=utf-8'}),name)
}
const widths=ch=>/[.·'’!;,:\-ilI1| ]/.test(ch)? .268 : /[MWm@—w]/.test(ch)? .82 : /\p{Lu}/u.test(ch)? .67 : .48;
function lines(text,width){
 const rows=[];
 for(const raw of String(text||'').split(/\r?\n/)){
  let row='',size=0;
  for(const word of nice(raw).split(' ')){
   const sizeOf=Array.from(word).reduce((a,ch)=>a+widths(ch),0);
   if(row&&size+sizeOf+.268>width){rows.push([row,size]);row='';size=0}
   for(const ch of (row?' ':'')+word){
    const w=widths(ch);if(size+w>width&&row){rows.push([row,size]);row='';size=0}
    row+=ch;size+=w
   }
  }
  rows.push([row,size])
 }
 return rows
}
const isBib=ch=>/^(?:\d+[.)]?\s*)?(?:popis\s+)?(?:literatur|izvor|bibliografij|reference)/i.test(nice(ch.title));
const pageDefaults={size:12,gap:1.55,separate:true};
function pages(chapters,ops=pageDefaults){
 const out=[],toc=[],size=Number(ops.size),step=size*Number(ops.gap);
 let p,y;
 function next(ch){
  p={heading:ch.title,rows:[],blocks:[],heads:[]};
  out.push(p);y=86
 }
 function add(row){
  p.rows.push({...row,y});
  if(row.id&&!p.blocks.includes(row.id))p.blocks.push(row.id)
 }
 for(const ch of chapters){
  const n=ch.depth?15:19,head=lines(ch.title,440/n);
  if(!p||(!ch.depth&&ops.separate)||y+head.length*23+step*3>771)next(ch);
  else y+=15;
  toc.push({id:ch.id,title:ch.title,depth:ch.depth||0,page:out.length});
  p.heads.push(ch.id);
  for(const [text,w] of head){if(y>765)next(ch);add({text,w,n,bold:true});y+=24}
  y+=8;
  for(const b of ch.blocks){
   const content=blockText(b);
   if(!content.trim())continue;
   const rows=lines(content,451/size);
   if(y>765||y+step>765&&rows.length>1)next(ch);
   for(const [text,w] of rows){
    if(y>765)next(ch);
    add({text,w,n:size,id:b.id});y+=step
   }
   y+=step*.53
  }
 }
 return {out,toc}
}
function svgLine(row){
 const {text,w,n,y,bold,x=72}=row;
 return text?`<text x="${x}" y="${y.toFixed(2)}" font-size="${n}" ${bold?'font-weight="700"':''} textLength="${Math.max(.5,Math.min(453,w*n)).toFixed(2)}" lengthAdjust="spacingAndGlyphs" fill="${bold?'#2d302f':'#35342e'}">${h(text)}</text>`:''
}
function paper(p,idx,total){
 const label=p.cover?'Naslovnica':p.toc?'Sadržaj':p.heading;
 return `<svg class="wt-paper" viewBox="0 0 595 842" role="img" aria-label="${h(label)} · ${idx} / ${total}" xmlns="http://www.w3.org/2000/svg">
 <rect width="595" height="842" fill="#fffdf8"/>
 ${p.cover?'<path d="M72 172h64" stroke="#ad8050" stroke-width="4"/>':`<text x="72" y="46" font-family="Arial,sans-serif" fill="#7d776d" font-size="9" letter-spacing="1">${h(cut(label,51).toLocaleUpperCase('hr'))}</text>
 <path d="M72 55H523" stroke="#ddd7cd"/>`}
 <g font-family="Georgia,serif">${p.rows.map(svgLine).join('')}</g>
 ${p.toc?p.entries.map((entry,i)=>`<text x="521" y="${146+23*i}" text-anchor="end" fill="#896745" font-size="12">${entry.page}</text>`).join(''):''}
 <path d="M72 780H523" stroke="#ded9d1"/><text x="523" y="801" text-anchor="end" font-family="Arial,sans-serif" font-size="10" fill="#6f685c">${idx} / ${total}</text></svg>`
}
function groups(c){
 const items=[];for(const ch of c.chapters){
  if(ch.fixed)continue;
  if(!ch.depth||!items.length)items.push({id:ch.id,title:ch.title,parts:[]});
  items.at(-1).parts.push(ch)
 }
 return items
}
const valid=(ids,draft)=>Array.isArray(draft)&&draft.length===ids.length&&new Set(draft).size===ids.length&&ids.every(id=>draft.includes(id));
const same=(a,b)=>a.length===b?.length&&a.every((id,i)=>b[i]===id);
const canChange=c=>c.host==='student'&&!c.teacher&&!c.frozen&&c.canEdit;
function orderOf(c){
 const items=groups(c),ids=items.map(g=>g.id);
 const pending=c.ui.structure,saved=c.data.arrange?.order;
 const order=valid(ids,pending)?pending:valid(ids,saved)?saved:ids;
 const map=new Map(items.map(g=>[g.id,g]));
 return {items:order.map(id=>map.get(id)),original:ids,order,changed:!same(ids,order)}
}
function moved(ids,a,b){const list=ids.slice();list.splice(b,0,...list.splice(a,1));return list}
function drag(c,drop){
 const handles=c.root.querySelectorAll('.wt-grip');
 for(const handle of handles){
  let to=null,drag=null;
  handle.addEventListener('pointerdown',e=>{
   if(e.button!==0||!e.isPrimary||handle.disabled)return;
   const row=handle.closest('[data-wt-item]');
   drag={x:e.clientX,y:e.clientY,id:e.pointerId,row,start:+row.dataset.wtItem};
   handle.setPointerCapture(e.pointerId);e.preventDefault()
  });
  handle.addEventListener('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const {row,x,y}=drag;
   row.classList.add('wt-dragging');
   row.style.transform=`translate(${e.clientX-x}px,${e.clientY-y}px) rotate(-1.3deg)`;
   to?.classList.remove('wt-drop');to=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-wt-item]');
   if(to&&to!==row)to.classList.add('wt-drop');
   const scroller=c.root.closest('.d-scroll');
   if(scroller){
    const r=scroller.getBoundingClientRect();
    if(e.clientY<r.top+45)scroller.scrollTop-=17;
    if(e.clientY>r.bottom-45)scroller.scrollTop+=17
   }
  });
  const finish=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const {row,start}=drag;drag=null;row.classList.remove('wt-dragging');row.style.transform='';
   const end=to?+to.dataset.wtItem:-1;to?.classList.remove('wt-drop');to=null;
   if(e.type==='pointerup'&&end!==-1&&end!==start)drop(start,end)
  };
  for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,finish)
 }
}
function controls(i,n){
 return `<div class="wt-controls"><button type="button" class="wt-grip" title="Povuci ili koristi strelice" aria-label="Premjesti strelicama" ${n<2?'disabled':''}>${icon('GripVertical')}</button>
 ${small('wt-prev','Pomakni ranije','ChevronLeft',i?'':'disabled')+small('wt-next','Pomakni kasnije','ChevronRight',i<n-1?'':'disabled')}</div>`
}
function mountMove(c,fn){
 drag(c,fn);
 for(const grip of c.root.querySelectorAll('.wt-grip')){
  grip.addEventListener('click',()=>c.toast('Povuci hvatište ili odaberi strelice za premještanje.'));
  grip.addEventListener('keydown',e=>{
   if(!['ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].includes(e.key))return;
   const i=+grip.closest('[data-wt-item]').dataset.wtItem;e.preventDefault();fn(i,i+(/Up|Left/.test(e.key)?-1:1))
  })
 }
}
function moveChapter(c,from,to){
 const {order}=orderOf(c);if(to<0||to>=order.length||from===to)return;
 c.ui.structure=moved(order,from,to);state(c).confirm=null;c.refresh();
 q(c,`[data-wt-item="${to}"] .wt-grip`)?.focus({preventScroll:true})
}
const zoomLevels=[148,195,255,360,540];
function overview(c){
 const {items,order,original,changed}=orderOf(c),u=state(c),op=c.data.arrange;
 const zoom=u.zoom??1,apply=canChange(c),saved=valid(original,op?.order);
 const fixed=c.chapters.filter(ch=>ch.fixed);
 if(!items.length&&!fixed.length)return empty(privateDesk(c)?'Pregled stranica bit će dostupan kad student započne rad.':'Dodaj naslov i tekst za pregled stranica.');
 let n=0;
 const set=[...(fixed.length?[{id:'fixed',title:fixed[0].title,parts:fixed,fixed:true}]:[]),...items].map(g=>{
  const pg=pages(g.parts).out;
  const start=n;n+=pg.length;return {...g,pg,start}
 });
 const active=set.find(s=>s.id===u.view?.id),sheet=active?.pg[u.view?.idx];
 const ok=u.confirm&&same(order,u.confirm.order)&&same(original,u.confirm.original)&&apply;
 return `<div class="d-stack wt-wrap">
 <div class="d-between"><div class="d-row"><span class="d-tag">${changed?'Probni raspored':'Trenutačni raspored'}</span><span class="d-note">${n} str. · procjena</span></div>
 <div class="wt-controls">${small('out','Udalji','Minus',zoom===0?'disabled':'')}<b>${Math.round(zoomLevels[zoom]/195*100)} %</b>${small('in','Približi','Plus',zoom===4?'disabled':'')+small('fit','Vrati na 100 %','Scan')}</div></div>
 ${ok?`<section class="d-card d-stack"><h3>Primijeniti ovaj redoslijed na rad?</h3><div>${items.map(x=>h(x.title)).join(' → ')}</div>
 <div class="d-row">${button('confirm','Potvrdi premještanje','Check','primary')+button('cancel','Odustani','','quiet')}</div></section>`:''}
 ${active&&sheet?`<div class="d-split wt-zoom"><div class="wt-large">${paper(sheet,active.start+u.view.idx+1,n)}</div>
 <aside class="d-card d-stack"><h2>${h(active.title)}</h2>${button('closeSheet','Zatvori stranicu','X','quiet')}
 ${sheet.blocks.map(id=>button('wt-jump',blockLabel(find(c,id)),'ArrowUpRight','quiet',attrs(id))).join('')}</aside></div>`:''}
 <div class="wt-pages" style="--wt-width:${zoomLevels[zoom]}px">
 ${set.map(s=>{
  const i=order.indexOf(s.id);
  return `<article class="wt-part" ${s.fixed?'':attrs(i,'wt-item')}>
  <div class="wt-parthead"><strong>${s.fixed?'':(i+1)+'. '}${h(s.title)}</strong>${s.fixed?icon('LockKeyhole',16):controls(i,order.length)}</div>
  <div class="wt-sheetpile">${s.pg.map((p,j)=>`<button type="button" data-do="sheet" data-idx="${j}" ${attrs(s.id)} title="Prikaži stranicu">${paper(p,s.start+j+1,n)}</button>`).join('')}</div>
  <span class="d-note">str. ${s.start+1}${s.pg.length>1?' – '+(s.start+s.pg.length):''}</span></article>`
 }).join('')}</div>
 <div class="d-between"><div class="d-row">${apply?button('review','Primijeni na rad','Check','primary',changed?'':'disabled'):''}
 ${button('suggest','Spremi prijedlog','Bookmark',apply?'soft':'primary',changed?'':'disabled')+button('original','Izvorni raspored','RotateCcw','quiet',changed?'':'disabled')}
 ${saved&&!same(order,op.order)?button('saved','Vrati prijedlog','History','quiet'):''}
 ${apply&&valid(original,c.ui.undoOrder)&&!same(original,c.ui.undoOrder)?button('undo','Vrati prethodni','Undo2','soft'):''}</div>
 ${openTool('preflight','Pregled predaje','BookOpen')}</div>
 ${saved?note('Spremljeni prijedlog · '+op.by+' · '+op.when):''}
 ${note('Povuci hvatište ili odaberi strelice. Otvori stranicu za čitanje. Svako poglavlje ovdje počinje na novoj stranici. '+(apply?'Redoslijed rada mijenja se tek nakon potvrde.':'Možeš predložiti raspored za obje uloge bez promjene teksta.'))}</div>`
}
register('overview',{render:overview,mount(c){mountMove(c,(i,j)=>moveChapter(c,i,j))},action(c,cmd,el){
 const u=state(c),{order,original,changed}=orderOf(c);
 if(cmd==='wt-prev'||cmd==='wt-next'){
  const i=+el.closest('[data-wt-item]').dataset.wtItem;return moveChapter(c,i,i+(cmd==='wt-prev'?-1:1))
 }
 if(['in','out','fit'].includes(cmd)){u.zoom=cmd==='fit'?1:bound((u.zoom??1)+(cmd==='in'?1:-1),0,4);return c.refresh()}
 if(cmd==='sheet'){u.view={id:el.dataset.id,idx:+el.dataset.idx};c.refresh();return q(c,'.wt-zoom')?.scrollIntoView({block:'start'})}
 if(cmd==='closeSheet'){u.view=null;return c.refresh()}
 if(cmd==='original'||cmd==='saved'){u.confirm=null;c.ui.structure=cmd==='saved'?c.data.arrange?.order:original;return c.refresh()}
 if(cmd==='suggest'&&changed){
  if(same(order,c.data.arrange?.order))return c.toast('Ovaj prijedlog već je spremljen.');
  c.data.arrange={order:[...order],when:c.now(),by:who(c)};
  c.record('Predložen raspored poglavlja','Prijedlog je spremljen u pregledu rada.','');
  return c.refresh('Prijedlog vide obje uloge u ovom pregledniku.')
 }
 if(cmd==='cancel'){u.confirm=null;return c.refresh()}
 if(cmd==='undo'&&canChange(c)&&valid(original,c.ui.undoOrder))c.ui.structure=c.ui.undoOrder;
 if((cmd==='review'||cmd==='undo')&&canChange(c)){
  u.confirm={original,order:[...orderOf(c).order]};c.refresh();return q(c,'.wt-wrap')?.scrollIntoView({block:'start'})
 }
 if(cmd==='confirm'&&canChange(c)&&changed&&u.confirm&&same(order,u.confirm.order)&&same(original,u.confirm.original)){
  if(!D.host.reorder(order))return c.toast('Raspored se promijenio. Ponovno otvori pregled.');
  c.ui.undoOrder=original;c.ui.structure=order;u.confirm=null;u.view=null;delete c.data.arrange;
  c.record('Promijenjen redoslijed poglavlja','Student je potvrdio novi raspored u editoru.','');
  return c.refresh('Poglavlja su premještena s pripadajućim tekstom.')
 }
 common(c,cmd,el)
}});


// Role-specific workspace. Cards resolve current text, metadata and table cells by ID.
const samplePDF='src-sample-anketa';
const pdfAsset=typeof document==='object'?new URL('source-assets/',document.currentScript?.src||document.baseURI).href:'source-assets/';
const icons={p:'Pilcrow',pdf:'FileText',note:'StickyNote',ref:'BookOpen',table:'Table2'};
const types={p:'Odlomak',pdf:'PDF',note:'Bilješka',ref:'Izvor',table:'Tablica'};
function materials(c){
 const files=[...(c.demo?[D.sampleResearch.attachment(samplePDF)]:[]),...(c.data.srcPdf?.files||[])];
 const tables=(D.research?.(c)?.sets||c.data.research?.sets||[]).map(t=>({...t,key:'s:'+t.id}));
 for(const b of c.blocks.filter(x=>x.kind==='table')){
  const row=b.rows||[[blockText(b)]];tables.push({key:'b:'+b.id,name:b.caption||b.heading||'Tablica u radu',pid:b.id,headers:row[0]||[],rows:row.slice(1)})
 }
 return {
  p:paras(c).map((b,i)=>({key:b.id,title:(i+1)+'. '+blockLabel(b),b})),
  pdf:files.map(f=>({key:f.id,title:f.name,file:f})),note:[],
  ref:c.sources.map(s=>({key:String(s.id),title:cut(reference(s)),source:s})),
  table:tables.map(t=>({key:t.key,title:t.name,table:t}))
 }
}
const makeCard=(c,type,key='')=>({id:c.uid(),type,key,page:1});
const privateDesk=c=>c.privateReview&&c.teacher&&!c.imported;
function deskData(c,src){
 const d=local(c);
 // Only a new, untouched desk may receive the same starter cards as a
 // first visit with text. A stored layout never gets this transient flag.
 if(d.desk&&!(privateDesk(c)&&src.p.length&&state(c).starter===d.desk))return d.desk;
 const cards=[],add=(kind,v)=>{if(v)cards.push(makeCard(c,kind,v.key))};
 add('p',src.p.find(x=>x.key===(c.args?.block||c.selected))||src.p[0]);
 // Prefer the manuscript. Only a table explicitly attached to a current
 // paragraph may otherwise appear on the teacher's first desk.
 let table=src.table[0];
 if(privateDesk(c)){
  table=src.table.find(t=>t.key.startsWith('b:'));
  if(!table){
   const paragraphs=new Set(src.p.map(p=>p.key));
   table=src.table.find(t=>Array.isArray(t.table.blocks)&&t.table.blocks.some(id=>paragraphs.has(id)));
  }
 }
 add('pdf',src.pdf[0]);cards.push(makeCard(c,'note'));add('table',table);add('ref',src.ref[0]);
 d.desk={cols:2,cards,notes:{},layouts:[]};
 if(privateDesk(c))state(c).starter=src.p.length?null:d.desk;
 return d.desk
}
function deskTable(t){
 return `<div class="wt-table" tabindex="0"><table><thead><tr>${t.headers.map(x=>`<th>${h(x)}</th>`).join('')}</tr></thead>
 <tbody>${t.rows.slice(0,40).map(row=>`<tr>${row.map(v=>`<td>${h(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
 ${t.rows.length>40?note('Na kartici je prvih 40 redaka.'):''}
 ${t.pid?jump(t.pid):openTool('evidence','Podaci i dokazi','ArrowUpRight',attrs(t.blocks?.[0]||''))}`
}
function deskBody(c,s,d,item){
 const obj=s[item.type]?.find(a=>a.key===item.key);
 if(item.type==='note')return `<label class="wt-note"><span class="d-note">Moja bilješka</span><textarea rows="6" maxlength="4000" data-note="${h(item.id)}" placeholder="Ostavi si pitanje ili podsjetnik…">${h(d.notes[item.id]||'')}</textarea></label>`;
 if(!obj)return empty('Ovaj materijal više nije dostupan. Ukloni karticu ili dodaj drugi.');
 if(item.type==='p')return `<div class="d-stack"><h3>${h(obj.b.heading)}</h3><div class="wt-ptext">${h(obj.b.text)}</div><div class="d-row">${jump(item.key)+openTool('split','Usporedi','Columns2',attrs(item.key))}</div></div>`;
 if(item.type==='table')return `<h3>${h(obj.title)}</h3>${deskTable(obj.table)}`;
 if(item.type==='ref')return `<div class="wt-source"><div class="d-kicker">${h(obj.source.year||'Izvor iz rada')}</div><h2>${h(obj.source.name)}</h2><p>${h(obj.source.who)}</p></div>${openTool('citation','Provjeri navod','Quote')}`;
 if(item.type==='pdf'){
  const f=obj.file,pg=bound(item.page,1,f.pages),sample=f.id===samplePDF;
  const marks=(c.data.srcPdf?.marks||[]).filter(m=>m.file===f.id&&m.page===pg);
  return `<h3>${h(obj.title)}</h3>
  ${sample?`<div class="wt-pdf"><img loading="lazy" src="${h(pdfAsset)}ogledni-${pg}.webp" alt="Ogledni prilog ankete · stranica ${pg}"></div>`:`<div class="wt-pdf wt-file">${icon('FileText',42)}<strong>PDF · ${f.pages} str.</strong>${note('Stranica se otvara u čitaču s oznakama.')}</div>`}
  <div class="d-between"><div class="wt-controls">${small('pdfPrev','Prethodna stranica','ChevronLeft',pg<=1?'disabled':'')}<span>${pg} / ${f.pages}</span>${small('pdfNext','Sljedeća stranica','ChevronRight',pg>=f.pages?'disabled':'')}</div>${button('pdfOpen','Otvori PDF','ArrowUpRight','quiet')}</div>
  ${marks.map(m=>find(c,m.block)?jump(m.block,cut(m.quote||'Povezani odlomak',48)):'').join('')}`
 }
 return ''
}
function desk(c){
 const s=materials(c),d=deskData(c,s),u=state(c),type=u.type||'p',list=s[type],add=type==='note'||list.length>0;
 const options=Object.fromEntries(list.map(x=>[x.key,x.title]));
 const target={pdf:['pdf','Dodaj PDF','FileUp'],table:['evidence','Dodaj tablicu','Table2']};
 return `<div class="d-stack wt-wrap">
 <div class="d-between"><div class="d-row"><span class="d-tag">${who(c)} · moj stol</span><span class="d-note">Raspored i bilješke spremaju se ovdje.</span></div>
 <div class="wt-controls">${[1,2,3].map(n=>small('cols',n===1?'Jedan stupac':n===2?'Dva stupca':'Tri stupca',['','Square','Columns2','Columns3'][n],attrs(n,'cols')+` aria-pressed="${d.cols===n}"`)).join('')}</div></div>
 <section class="d-card wt-picker">${select('wt-kind','Vrsta kartice',types,type)}
 ${list.length?select('wt-item','Materijal',options,list.find(x=>x.key===u.material?.[type])?.key??list[0].key):type==='note'?note('Prazna bilješka za ovu ulogu.'):note('U radu još nema materijala te vrste.')}
 ${add?button('add','Dodaj karticu','Plus','primary'):target[type]?openTool(...target[type]):button('backText','Natrag na rad','ArrowUpRight','soft')}</section>
 <div class="wt-desk" style="--wt-cols:${d.cols}">
 ${d.cards.map((item,i)=>`<article class="wt-card wt-${item.type}card d-card d-stack ${item.wide&&d.cols>1?'wt-wide':''}" data-wt-item="${i}">
 <header class="d-between"><span class="d-kicker">${icon(icons[item.type],15)} ${types[item.type]}</span>
 <div class="wt-controls">${controls(i,d.cards.length)}
 ${d.cols>1?small('wide',item.wide?'Suzi karticu':'Proširi karticu',item.wide?'Minimize':'Maximize'):''}${small('remove','Ukloni karticu','X')}</div></header>
 ${deskBody(c,s,d,item)}</article>`).join('')||empty('Dodaj prvu karticu iznad.')}</div>
 <details class="d-card wt-presets"><summary>Spremljeni rasporedi · ${d.layouts.length}</summary><div class="d-stack">
 ${note('Spremi raspored za određeni zadatak. Kartice će i dalje prikazivati najnoviji sadržaj.')}
 <div class="d-row">${field('wt-preset','Naziv rasporeda','','Primjerice, Priprema obrane','text','maxlength="64"')+button('save','Spremi raspored','BookmarkPlus','primary')}</div>
 ${d.layouts.map((snap,i)=>`<div class="d-between"><div><strong>${h(snap.title)}</strong>${note(snap.when)}</div><div class="d-row">${button('restore','Otvori','LayoutGrid','soft',attrs(i))+small('forget','Ukloni raspored','Trash2',attrs(i))}</div></div>`).join('')}</div></details></div>`
}
function moveCard(c,d,i,j){
 if(j<0||j>=d.cards.length)return;
 d.cards=moved(d.cards,i,j);c.refresh();q(c,`[data-wt-item="${j}"] .wt-grip`)?.focus({preventScroll:true})
}
function watchMaterial(c){
 q(c,'#wt-item')?.addEventListener('change',e=>{(state(c).material??={})[get(c,'kind')]=e.target.value});
}
register('desk',{render:desk,firstText(c,next){
 if(privateDesk(c)&&state(c).starter===local(c).desk&&!c.root.contains(document.activeElement))return true;
 // Only replace the missing material picker. Notes, layout drafts and the
 // teacher's arrangement of cards stay exactly where they are.
 if(!privateDesk(c)||c.blocks.length||next.key!==c.key||get(c,'kind')!=='p')return false;
 const back=q(c,'.wt-picker [data-do="backText"]'),message=q(c,'.wt-picker .d-note');
 if(!back||!message||back===back.ownerDocument.activeElement)return false;
 const items=paras(next);
 if(!items.length)return false;
 c.blocks=next.blocks;
 const options=Object.fromEntries(items.map((b,i)=>[b.id,(i+1)+'. '+blockLabel(b)]));
 message.outerHTML=select('wt-item','Materijal',options,items[0].id);
 back.outerHTML=button('add','Dodaj karticu','Plus','primary');
 watchMaterial(c);
 return false
},mount(c){
 const d=local(c).desk;
 q(c,'#wt-kind')?.addEventListener('change',e=>{state(c).type=e.target.value;c.refresh()});
 if(privateDesk(c)){
  const u=state(c),preset=q(c,'#wt-preset');
  const desk=q(c,'.wt-wrap');
  const keep=()=>{u.starter=null};
  for(const event of ['focusin','input','change','pointerdown'])desk.addEventListener(event,keep,{once:true});
  watchMaterial(c);
  preset.value=u.layoutName||'';
  preset.oninput=()=>{u.layoutName=preset.value};
  if(preset.value)q(c,'.wt-presets').open=true;
 }
 for(const area of c.root.querySelectorAll('[data-note]')){
  area.addEventListener('input',()=>{d.notes[area.dataset.note]=area.value;c.save()})
 }
 mountMove(c,(i,j)=>moveCard(c,d,i,j))
},action(c,cmd,el){
 if(privateDesk(c))state(c).starter=null;
 const d=local(c).desk,u=state(c),i=+el.closest('[data-wt-item]')?.dataset.wtItem,item=d.cards[i],s=materials(c);
 if(cmd==='backText')return c.close();
 if(cmd==='cols'){d.cols=+el.dataset.cols;return c.refresh()}
 if(cmd==='add'){
  if(d.cards.length>=24)return c.toast('Ukloni jednu od 24 kartice za novi materijal.');
  const type=get(c,'kind'),key=get(c,'item');if(type!=='note'&&!s[type]?.some(x=>x.key===key))return;
  d.cards.unshift(makeCard(c,type,key));return c.refresh('Kartica je na vrhu stola.')
 }
 if(cmd==='wt-prev'||cmd==='wt-next')return moveCard(c,d,i,i+(cmd==='wt-prev'?-1:1));
 if(cmd==='wide'){item.wide=!item.wide;return c.refresh()}
 if(cmd==='remove'){
  if(item.type==='note'&&d.notes[item.id]&&!el.dataset.ask){el.textContent='Potvrdi';el.dataset.ask='1';return}
  d.cards.splice(i,1);if(!d.layouts.some(l=>l.cards.some(x=>x.id===item.id)))delete d.notes[item.id];return c.refresh()
 }
 if(cmd==='save'){
  const title=get(c,'preset');if(!title)return c.toast('Upiši naziv rasporeda.');
  if(d.layouts.length>=12)return c.toast('Ukloni jedan od 12 spremljenih rasporeda.');
  delete u.layoutName;
  d.layouts.unshift({title,when:c.now(),cols:d.cols,cards:d.cards.map(k=>({...k}))});c.refresh('Raspored je spremljen.');q(c,'.wt-presets').open=true;return
 }
 const snap=d.layouts[+el.dataset.id];
 if(cmd==='restore'&&snap){
  const keep=d.cards.filter(v=>v.type==='note'&&d.notes[v.id]&&!snap.cards.some(x=>x.id===v.id));
  d.cards=[...snap.cards.map(x=>({...x})),...keep];d.cols=snap.cols;c.refresh(keep.length?'Zadržane su i bilješke s prethodnog stola.':'Raspored je otvoren.');return q(c,'.wt-desk')?.scrollIntoView({block:'start'})
 }
 if(cmd==='forget'&&snap){
  if(!el.dataset.ask){el.textContent='Potvrdi';el.dataset.ask='1';return}
  d.layouts.splice(+el.dataset.id,1);
  for(const k of Object.keys(d.notes))if(!d.layouts.some(l=>l.cards.some(x=>x.id===k))&&!d.cards.some(v=>v.id===k))delete d.notes[k];
  c.refresh();q(c,'.wt-presets').open=true;return
 }
 if(cmd==='wt-go'&&el.dataset.screen==='evidence'&&item?.type==='table'&&privateDesk(c)){
  const table=s.table.find(t=>t.key===item.key)?.table;
  if(!table?.id)return c.toast('Ova tablica više nije dostupna.');
  // A paragraph may be linked to several tables or none at all.
  c.ui.ev={...c.ui.ev,role:'teacher',sid:table.id,r:undefined,c:undefined,importing:false,remove:false};
  if(el.dataset.id)c.pick(el.dataset.id);
  return c.go('evidence');
 }
 if(['pdfNext','pdfPrev','pdfOpen'].includes(cmd)&&item){
  const doc=s.pdf.find(f=>f.key===item.key)?.file;if(!doc)return;
  if(cmd==='pdfOpen'){
   const data=c.data.srcPdf,mark=data?.marks?.find(m=>m.file===item.key&&m.page===item.page);
   c.ui.srcPdf={document:data,initialized:true,anchor:c.anchor,file:item.key,page:item.page,mark:mark?.id||'',rect:mark?.rect||null,block:mark?.block||c.selected,quote:mark?.quote||'',source:mark?.source||''};
   return c.go('pdf')
  }
  item.page=bound(item.page+(cmd==='pdfNext'?1:-1),1,doc.pages);return c.refresh()
 }
 common(c,cmd,el)
}});


// Estimated print pagination. It is intentionally separate from the editor's formatting checks.
function previewBook(c,op){
 const {out,toc}=pages(c.chapters,op),intro=[],byline=c.author||'';
 const cover={cover:true,heading:'Naslovnica',blocks:[],rows:[]};
 const title=lines(cut(c.title||'Bez naslova',285),448/25);
 title.forEach(([text,w],i)=>cover.rows.push({text,w,n:25,bold:true,y:227+i*34}));
 if(byline)cover.rows.push({text:cut(byline,53),w:lines(cut(byline,53),100)[0][1],n:15,y:638});
 cover.rows.push({text:'PROBA PREDAJE',w:8.7,n:12,y:140,bold:true});
 if(op.cover)intro.push(cover);
 const count=op.toc?Math.ceil(toc.length/27):0;
 for(const entry of toc)entry.page+=count+intro.length;
 for(let i=0;i<count;i++){
  const entries=toc.slice(i*27,(i+1)*27);
  intro.push({heading:'Sadržaj',toc:true,entries,blocks:[],rows:[
   {text:'Sadržaj',w:3.1,n:22,bold:true,y:100},...entries.map((e,j)=>{
    const text=cut(e.title,53-e.depth*3);
    return {text,w:Math.min(31,lines(text,100)[0][1]),n:12,x:72+e.depth*15,y:146+j*23,bold:!e.depth}
   })]})
 }
 return {intro:intro.length,sheets:[...intro,...out],toc}
}
function previewPrefs(c){
 return local(c).proof??={...pageDefaults,cover:true,toc:true}
}
function signature(c,ops){
 let hash=2166136261;
 const feed=v=>{v=String(v??'');for(let i=0;i<v.length;i++)hash=Math.imul(hash^v.charCodeAt(i),16777619)};
 feed(c.title);feed(c.author);feed(JSON.stringify(ops));feed(JSON.stringify(c.rules||[]));
 for(const ch of c.chapters){feed(ch.id);feed(ch.title);for(const b of ch.blocks)feed(blockText(b))}
 return String(hash>>>0)
}
function proof(c){
 const op=previewPrefs(c),book=previewBook(c,op),u=state(c),pages=book.sheets;
 const hit=pages.findIndex(p=>p.blocks.includes(c.selected));
 const i=bound(u.page??(hit>=0?hit:0),0,pages.length-1);
 return {op,book,i,page:pages[i],count:pages.length}
}
function publishPrint(c,book){
 const html=`<!doctype html><html lang="hr"><meta charset="utf-8"><title>${h(c.title)} · Proba predaje</title><style>
 @page {size:A4;margin:0}body{margin:0;background:#efede7;color:#332f29;font:16px/1.5 system-ui,sans-serif}
 header{max-width:680px;margin:20px auto;padding:10px 24px}main{margin:auto;max-width:794px}svg{display:block;width:100%;margin-bottom:20px;page-break-after:always}svg:last-child{page-break-after:auto}
 @media print{body{background:white}header{display:none}svg{margin:0;width:210mm;height:296.8mm}main{max-width:none}}</style>
 <header><strong>Proba predaje · procijenjeni prijelom</strong><br>Ovo je pregled teksta za čitanje i ispis. Izvorno oblikovanje i slike provjeri u dokumentu za predaju.</header>
 <main>${book.sheets.map((p,i)=>paper(p,i+1,book.sheets.length)).join('')}</main></html>`;
 download('Ductura-proba-predaje.html',html,'text/html')
}
function template(c){
 const rules=c.rules||[];
 return `<details class="d-card wt-presets" open><summary>Zahtjevi predloška</summary><div class="d-stack">
 ${rules.length?note('Provjere iz editora odnose se na rad. Promjene ovog prikaza ih ne mijenjaju.'):note('U ovom prikazu nema povezanog predloška. Provjeri upute fakulteta u izvornom dokumentu.')}
 ${rules.map(r=>`<div class="wt-rule"><span class="${r.ok===true?'d-good':r.ok===false?'wt-check':''}">${icon(r.ok===true?'CircleCheck':r.ok===false?'CircleAlert':'CircleHelp',17)}</span><div><strong>${h(r.label)}</strong>
 ${note((r.ok===true?'Usklađeno':r.ok===false?'Provjeri':'Bez provjere')+(r.value?' · '+r.value:''))}</div></div>`).join('')}</div></details>`
}
const reviewSteps=['Naslov i autor','Redoslijed i sadržaj','Prijelomi i prilozi','Navodi i literatura'];
function preflight(c){
 if(!c.chapters.length||!c.blocks.some(b=>nice(blockText(b))))return empty(privateDesk(c)?'Za probu predaje potreban je barem jedan odlomak u radu.':'Napiši prvi odlomak za probu predaje.');
 const {op,book,page,i,count}=proof(c);
 const bib=book.toc.filter(e=>isBib(e)),sig=signature(c,op),seen=local(c).checks,checks=seen?.sig===sig?seen.done:[];
 const cutoff=Math.max(0,Math.min(i-3,count-7)),thumbs=book.sheets.slice(cutoff,cutoff+7);
 const showOrphan=c.blocks.some(b=>!['p','blockquote'].includes(b.kind));
 return `<div class="d-stack wt-wrap">
 <div class="d-between"><span class="d-tag">${icon('FileText',15)} A4 · procijenjeni prijelom</span><div class="d-row">${openTool('overview','Raspored','LayoutGrid')+button('html','Preuzmi probu','Download','primary')}</div></div>
 <div class="d-split wt-preflight">
 <div class="d-stack">
 <section class="wt-reader"><div class="d-between"><span>${h(cut(page.heading,43))}</span><div class="wt-controls">
 ${small('prev','Prethodna stranica','ChevronLeft',i?'':'disabled')}<strong>${i+1} / ${count}</strong>${small('next','Sljedeća stranica','ChevronRight',i+1<count?'':'disabled')}</div></div>
 <div class="wt-large wt-pageview">${paper(page,i+1,count)}</div>
 <div class="d-between wt-pagebar">${button('magnify','Povećaj za čitanje','Maximize','quiet','aria-pressed="false"')}<small>${i+1} / ${count}</small></div>
 <div class="wt-film">${thumbs.map((p,j)=>`<button type="button" data-do="page" data-index="${cutoff+j}" aria-pressed="${i===cutoff+j}" aria-label="Stranica ${cutoff+j+1}">${paper(p,cutoff+j+1,count)}<small>${cutoff+j+1}</small></button>`).join('')}</div></section>
 ${page.blocks.length?`<div class="d-row">${jump(page.blocks[0],'Otvori početak u radu')+openTool('split','Usporedi s drugim dijelom','Columns2',attrs(page.blocks[0]))}</div>
 `:''}
 ${note('Ovo je proba s tekstom rada. Stvarne prijelome, fontove i oblikovanje provjeri u završnom PDF-u ili DOCX-u.'+(showOrphan?' Slike, formule i tablice ovdje su zastupljene dostupnim tekstom.':''))}
 <div class="d-card d-stack"><div class="d-between"><h3>Ručni pregled</h3><span class="d-tag">${checks.length} / ${reviewSteps.length}</span></div>
 ${reviewSteps.map((label,j)=>`<label class="wt-checkline"><input type="checkbox" data-reviewed="${j}" ${checks.includes(j)?'checked':''}>${label}</label>`).join('')}
 ${note('Oznake vrijede za ovaj tekst i postavke probe. Proba ne šalje rad.')}
 ${openTool('passport','Putovnica rada','BookCheck')}</div></div>
 <aside class="d-stack">
 <div class="d-card d-stack"><h3>Sadržaj</h3>
 <div class="wt-toc">${op.cover?button('page','Naslovnica','','quiet','data-index="0"'):''}
 ${op.toc?button('page','Sadržaj','','quiet',attrs(op.cover?1:0,'index')):''}
 ${book.toc.map(e=>`<button type="button" class="wt-tocline" style="padding-left:${8+e.depth*14}px" data-do="page" data-index="${e.page-1}" aria-current="${e.page===i+1?'page':'false'}"><span>${h(e.title)}</span><i></i><b>${e.page}</b></button>`).join('')}</div></div>
 <details class="d-card wt-presets" open><summary>Postavke probe</summary><div class="d-stack">
 <div class="d-grid">${select('wt-size','Tekst u pt',{'11':'11','12':'12','13':'13','14':'14'},op.size)+select('wt-gap','Prored',{'1.2':'1,2','1.55':'1,55','1.8':'1,8','2':'2'},op.gap)}</div>
 ${[['cover','Probna naslovnica'],['toc','Uključi sadržaj'],['separate','Svako poglavlje na novu stranicu']].map(([key,title])=>`<label class="wt-checkline"><input type="checkbox" data-opts="${key}" ${op[key]?'checked':''}>${title}</label>`).join('')}
 ${note('Postavke vrijede samo za prikaz. Nisu fakultetska pravila.')}</div></details>
 ${template(c)}
 <details class="d-card wt-presets"><summary>Literatura i izvori</summary><div class="d-stack">
 ${bib.length?bib.map(e=>button('page',e.title+' · str. '+e.page,'BookOpen','soft',attrs(e.page-1,'index'))).join(''):note('U naslovima nije prepoznat poseban popis literature. Provjeri gdje je naveden.')}
 ${note('Izvori u kartoteci prikazani su odvojeno od teksta rada.')}
 ${c.sources.map(s=>`<p class="d-quote">${h(reference(s))}</p>`).join('')||note('Nema izvora u kartoteci.')}
 ${openTool('citation','Provjeri navode','Quote')}</div></details>
 </aside></div></div>`
}
register('preflight',{render:preflight,mount(c){
 if(!q(c,'.wt-reader'))return;
 const op=previewPrefs(c);
 const refresh=()=>{state(c).page=0;c.refresh()};
 for(const key of ['size','gap'])q(c,'#wt-'+key).addEventListener('change',e=>{op[key]=Number(e.target.value);refresh()});
 for(const input of c.root.querySelectorAll('[data-opts]'))input.addEventListener('change',()=>{op[input.dataset.opts]=input.checked;refresh()});
 for(const input of c.root.querySelectorAll('[data-reviewed]'))input.addEventListener('change',()=>{
  const done=Array.from(c.root.querySelectorAll('[data-reviewed]:checked'),x=>+x.dataset.reviewed);
  local(c).checks={sig:signature(c,op),done};c.refresh()
 })
},action(c,cmd,el){
 if(cmd==='magnify'){
  const on=q(c,'.wt-pageview').classList.toggle('wt-enlarged');
  el.setAttribute('aria-pressed',String(on));el.innerHTML=icon(on?'Minimize':'Maximize',16)+(on?'Prikaži cijelu stranicu':'Povećaj za čitanje');return
 }
 if(cmd==='html')return publishPrint(c,proof(c).book);
 if(['prev','next','page'].includes(cmd)){
  const {i,count}=proof(c);
  state(c).page=bound(cmd==='page'?+el.dataset.index:i+(cmd==='prev'?-1:1),0,count-1);
  c.refresh();return q(c,'.wt-reader')?.scrollIntoView({block:'start'})
 }
 common(c,cmd,el)
}});


// In a signed-in review, the passport and its export contain the teacher’s private entries.
const phaseLabels={idea:'Početna ideja',review:'Dogovor o radu',defense:'Priprema obrane'};
function milestones(c){
 const versions=(c.history||[]).map(v=>({phase:'version',title:v.version,detail:v.title,when:v.when}));
 const decisions=(c.events||[]).map((e,index)=>{
  const phase=e.title===phaseLabels.idea?'idea':e.title===phaseLabels.defense||/obran/i.test(e.title)?'defense':'review';
  return {...e,phase,index}
 });
 return [
  {id:'idea',label:'Ideja',icon:'Lightbulb',rows:decisions.filter(r=>r.phase==='idea')},
  {id:'version',label:'Inačice',icon:'Layers',rows:versions},
  {id:'review',label:'Dogovori i odluke',icon:'MessagesSquare',rows:decisions.filter(r=>r.phase==='review')},
  {id:'defense',label:'Obrana',icon:'GraduationCap',rows:decisions.filter(r=>r.phase==='defense')}
 ]
}
const gapTitles={idea:'Početna ideja još nije zapisana.',version:'Nema spremljenih inačica.',review:'Nema zajedničkih odluka za ovaj rad.',defense:'Nema javnih zapisa o pripremi obrane.'};
const privateGaps={...gapTitles,review:'Nema zapisa o dogovorima i odlukama.',defense:'Nema zapisa o pripremi obrane.'};
const passportGaps=c=>c.privateReview?privateGaps:gapTitles;
const canPrepare=c=>c.privateReview&&c.teacher&&!!c.comment;
function passportText(c){
 const section=milestones(c);
 return ['DUCTURA  /  PUTOVNICA RADA',c.title,'Otvorena inačica · '+c.version,'Izvoz · '+c.now(),
 c.privateReview?'Privatni pregled nastavnika. Sadrži zapise iz Studija. Ovaj dokument nije potvrda predaje ni obrane.':'Radni pregled u lokalnom prototipu. Ovaj dokument nije potvrda predaje ni obrane.',
 ...section.flatMap((s,i)=>['','0'+(i+1)+'   '+s.label.toLocaleUpperCase('hr'),
 ...(s.rows.length?s.rows.flatMap(r=>['',[r.when,r.role,r.title].filter(Boolean).join(' · '),r.detail||'',
 r.block&&find(c,r.block)?'Poglavlje · '+find(c,r.block).heading:''].filter(Boolean)):[passportGaps(c)[s.id]])])].join('\n')
}
function passportComment(record){
 const label=record?'Radnje zapisa · '+record.title+' · '+(record.index+1):'Radnje nacrta';
 const action=record?button('prepare-record','Pripremi komentar','MessageSquareText','soft',attrs(record.index,'index')):
  button('prepare-entry','Pripremi komentar','MessageSquareText','soft');
 return `<details class="wt-actions" name="passport-actions"><summary class="d-btn" title="${h(label)}" aria-label="${h(label)}">${icon('Ellipsis')}</summary>
  <div class="d-card d-stack">${action}${note('Prije slanja pregledaj komentar za studenta.')}</div></details>`;
}
function mountPassportActions(c){
 const panel=q(c,'.wt-passport');
 if(!panel?.querySelector('.wt-actions'))return;
 const doc=panel.ownerDocument;
 const dismiss=e=>{
  const menu=panel.querySelector('.wt-actions[open]');
  if(menu&&!menu.contains(e.target))menu.open=false;
 };
 const escape=e=>{
  if(e.key!=='Escape')return;
  const menu=panel.querySelector('.wt-actions[open]');
  if(!menu)return;
  e.preventDefault();menu.open=false;menu.querySelector('summary').focus();
 };
 panel.addEventListener('keydown',escape);
 panel.addEventListener('toggle',e=>{
  if(e.target.matches('.wt-actions[open]'))e.target.querySelector('button').scrollIntoView({block:'nearest'});
 },true);
 doc.addEventListener('pointerdown',dismiss,true);
 doc.addEventListener('focusin',dismiss,true);
 return ()=>{
  doc.removeEventListener('pointerdown',dismiss,true);
  doc.removeEventListener('focusin',dismiss,true);
 };
}
function passport(c){
 const sections=milestones(c),u=state(c),events=c.events||[];
 const active=u.phase||'all';
 const selector=Object.fromEntries([['all','Sve etape'],...sections.map(s=>[s.id,s.label])]);
 return `<div class="wt-passport wt-wrap d-stack">
 <header class="wt-band"><div class="d-stack">
 <span class="wt-gold">${icon('BookOpen',17)} DUCTURA · ${h(c.version)}</span>
 <h2>${h(c.title||'Bez naslova')}</h2>
 <div class="d-row"><span>Inačice · ${sections[1].rows.length}</span><span>${c.privateReview?'Privatni zapisi':'Javni zapisi'} · ${events.length}</span></div>
 <div class="d-row">${button('export','Preuzmi putovnicu','Download','primary')+button('add','Zabilježi etapu','Plus','soft')}</div>
 </div>
 <svg class="wt-seal" viewBox="0 0 170 170" aria-hidden="true"><g fill="none" stroke="currentColor"><circle cx="85" cy="85" r="79" stroke-width="1.5"/><circle cx="85" cy="85" r="72" stroke-dasharray="1 4"/>
 ${Array.from({length:12},(_,i)=>`<ellipse cx="85" cy="85" rx="38" ry="64" transform="rotate(${15*i} 85 85)" opacity=".32"/>`).join('')}
 <circle cx="85" cy="85" r="32" fill="#252922"/><path d="M66 74q8 -5 19 1 11 -6 19 -1v25q-8 -5 -19 0 -11 -5 -19 0zM85 75v24" stroke-width="2.1" stroke-linejoin="round"/></g></svg></header>
 ${u.stage?`<section class="d-card d-stack wt-stage"><div class="d-grid">${select('wt-stage','Etapa',phaseLabels,u.stage)+select('wt-linked','Povezani odlomak',paragraphOptions(c),u.entryBlock??find(c,c.selected)?.id??'')}</div>
 ${field('wt-entry',c.privateReview?'Privatni zapis':'Javni zapis',u.entryText,'Upiši vlastitu ideju ili kratko opiši postignuti dogovor…','area','maxlength="700"')}
 ${note(c.privateReview?'Zapis ostaje privatan u Studiju i ulazi u izvoz putovnice. Student ga vidi samo ako mu pošalješ komentar.':'Zapis će biti vidljiv objema ulogama i u izvozu. Izostavi osobne podatke, privatne bilješke i povjerljive sadržaje.')}
 <div class="d-row">${button('publish','Dodaj u putovnicu','Check','primary')+button('cancel','Odustani','','quiet')+(canPrepare(c)?passportComment():'')}</div></section>`:''}
 <div class="d-split wt-timeline"><div class="d-stack">
 ${sections.filter(s=>active==='all'||s.id===active).map(s=>`<section class="wt-track"><div class="wt-node">${icon(s.icon,20)}</div><div class="d-stack">
 <div class="d-between"><h2>${h(s.label)}</h2><span class="d-tag">${s.rows.length}</span></div>
 ${s.rows.map(r=>`<article class="d-card d-stack wt-entry">
 <div class="d-between"><strong>${h(r.title)}</strong><small class="d-note">${h([r.when,r.role].filter(Boolean).join(' · '))}</small></div>
 ${r.detail?`<p>${h(r.detail)}</p>`:''}
 ${r.block&&find(c,r.block)?`<div>${jump(r.block,cut(find(c,r.block).heading,40))}${canPrepare(c)&&r.detail&&phaseLabels[r.phase]===r.title?passportComment(r):''}</div>`:''}</article>`).join('')||note(passportGaps(c)[s.id])}
 ${s.id!=='version'?`<div>${button('add','Dodaj zapis','Plus','quiet',attrs(s.id))}</div>`:''}</div></section>`).join('')}</div>
 <aside class="d-stack"><section class="d-card d-stack">${select('wt-phase','Prikaži etape',selector,active)}${note(c.privateReview?'Inačice odgovaraju predajama rada. U izvoz ulaze sve etape i privatni zapisi iz putovnice. Provjeri sadržaj prije dijeljenja datoteke.':'Inačice dolaze iz editora. Zajedničke odluke prikazane su po etapama. U izvoz ulaze sve etape bez teksta rada, privatnih bilješki i snimki.')}</section>
 <div class="d-card d-stack"><h3>Dalje u radu</h3>${openTool('preflight','Proba predaje','FileCheck2')+openTool('live','Vježba obrane','GraduationCap')+openTool('agreements','Praćenje dogovora','CheckCheck')}</div>
 ${note('Putovnica je radni pregled. Ne potvrđuje predaju ili uspjeh na obrani.')}</aside></div></div>`
}
// Keep each unfinished milestone in this review's UI, never in the export.
function switchEntry(u,stage){
 if(u.stage===stage)return;
 const drafts=u.entryDrafts??={};
 if(u.stage)drafts[u.stage]={text:u.entryText,block:u.entryBlock};
 u.stage=stage;
 u.entryText=drafts[stage]?.text;
 u.entryBlock=drafts[stage]?.block;
 delete drafts[stage];
}
function clearEntry(u){
 u.stage='';
 delete u.entryText;
 delete u.entryBlock;
}
register('passport',{render:passport,firstText(c,next){
 // Preserve a draft, caret and explicit "Bez poveznice" choice. A new passage
 // becomes available to link or comment on without publishing anything.
 if(!privateDesk(c)||c.blocks.length||next.key!==c.key||!paras(next).length)return false;
 const linked=q(c,'#wt-linked');
 if(!linked)return true;
 c.blocks=next.blocks;
 for(const [id,label] of Object.entries(paragraphOptions(c))){
  if(!id)continue;
  const option=linked.ownerDocument.createElement('option');
  option.value=id;
  option.textContent=label;
  linked.append(option);
 }
 return false
},mount(c){
 // Keep an unfinished entry in this review's UI only, outside records and downloads.
 const u=state(c);
 if(c.privateReview&&u.stage){
  const entry=q(c,'#wt-entry'),linked=q(c,'#wt-linked');
  u.entryBlock=linked.value;
  entry.addEventListener('input',()=>{u.entryText=entry.value});
  linked.addEventListener('change',()=>{u.entryBlock=linked.value});
  q(c,'#wt-stage').addEventListener('change',e=>{
   const next=e.target.value;
   // Reclassify the open draft unless another draft already exists there.
   if(!u.entryDrafts?.[next]){u.stage=next;return}
   switchEntry(u,next);c.redraw();q(c,'#wt-stage')?.focus({preventScroll:true})
  });
 }
 q(c,'#wt-phase')?.addEventListener('change',e=>{u.phase=e.target.value;c.redraw();if(c.privateReview)q(c,'#wt-phase')?.focus()});
 if(canPrepare(c))return mountPassportActions(c)
},action(c,cmd,el){
 const u=state(c);
 if(cmd==='add'){
  if(c.privateReview){
   u.entryOrigin=el.dataset.id||'';
   switchEntry(u,u.entryOrigin||u.stage||'idea')
  }else u.stage=el.dataset.id||'idea';
  c.redraw();q(c,'.wt-stage')?.scrollIntoView({block:'nearest'});
  return q(c,'#wt-entry')?.focus({preventScroll:true})
 }
 if(cmd==='cancel'){
  clearEntry(u);c.redraw();
  if(c.privateReview){
   const origin=u.entryOrigin&&q(c,`[data-do="add"][data-id="${u.entryOrigin}"]`);
   (origin||q(c,'.wt-band [data-do="add"]'))?.focus()
  }
  return
 }
 if((cmd==='prepare-entry'||cmd==='prepare-record')&&canPrepare(c)){
  const menu=el?.closest?.('.wt-actions');
  if(menu){menu.open=false;menu.querySelector('summary').focus({preventScroll:true})}
  const saved=cmd==='prepare-record';
  const record=saved?c.events[Number(el.dataset.index)]:null;
  if(saved&&(!record||!Object.values(phaseLabels).includes(record.title)))return;
  const detail=saved?record.detail:get(c,'entry'),block=saved?record.block:get(c,'linked');
  if(!detail){
   if(!saved)q(c,'#wt-entry')?.focus();
   return c.toast('Upiši tekst zapisa.')
  }
  if(!paras(c).some(b=>b.id===block)){
   if(!saved)q(c,'#wt-linked')?.focus();
   return c.toast('Za komentar odaberi povezani odlomak.')
  }
  return c.comment(block,detail)
 }
 if(cmd==='publish'){
  const detail=get(c,'entry'),phase=get(c,'stage'),block=get(c,'linked');
  if(!detail){
   if(c.privateReview)q(c,'#wt-entry')?.focus();
   return c.toast('Upiši tekst zapisa.')
  }
  const keyboard=c.privateReview&&el.matches?.(':focus-visible');
  c.record(phaseLabels[phase],detail,block);clearEntry(u);u.phase=phase;
  c.refresh(c.privateReview?'Zapis je dodan u privatnu putovnicu.':'Zapis je dodan u putovnicu obiju uloga.');
  // Publishing filters the timeline to this phase and appends the new record.
  if(keyboard){
   const entry=c.root.querySelectorAll('.wt-track .wt-entry');
   const latest=entry.item(entry.length-1);
   if(latest){latest.tabIndex=-1;latest.focus()}
  }
  return
 }
 if(cmd==='export')return download('Ductura-putovnica.txt',passportText(c));
 common(c,cmd,el)
}});
})();
