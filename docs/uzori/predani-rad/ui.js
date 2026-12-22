"use strict";
const paths={
 team:'M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M12.5 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 4a3.7 3.7 0 0 1 0 7.2M18 15a4 4 0 0 1 4 4v2',
 file:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h6',
 compare:'M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5z M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5z',
 play:'M9.5 7.7v8.6l7-4.3z M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 triangle:'M6 4.5a1 1 0 0 1 1.5-.8l13 7.5a1 1 0 0 1 0 1.6l-13 7.5a1 1 0 0 1-1.5-.8z',
 pause:'M7 5v14 M17 5v14',
 prior:'M6 5v14 M18 5 8 12l10 7z', next:'M18 5v14 M6 5l10 7-10 7z',
 eye:'M2 12S5.8 4.7 12 4.7 22 12 22 12s-3.8 7.3-10 7.3S2 12 2 12 M15.2 12a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0',
 plan:'M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3 M9 3h6v4H9z M8 14l2.5 2.5L16 11',
 menu:'M4 5h16M4 12h16M4 19h16',check:'m4 12 5 5L20 6',
 checkCircle:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M7.5 12l3 3 6-6',
 ring:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 close:'m6 6 12 12M6 18 18 6',down:'m6 9 6 6 6-6',up:'m6 15 6-6 6 6',
 left:'M15 6l-6 6 6 6',right:'M9 6l6 6-6 6',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',more:'M5 12h.2M12 12h.2M19 12h.2',
 find:'M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 0 1 15 0zM16 16l5 5',
 note:'M20 14l-6 6H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v9zM14 20v-6h6M7 8h9M7 12h3',
 bookmark:'M6 3.5h12v17L12 16l-6 4.5z',
 list:'M8 6h13M8 12h13M8 18h13 M3 6h.5M3 12h.5M3 18h.5',
 book:'M12 6C9 4 5 4 2 4.5v14c3-.5 7-.5 10 1.5 3-2 7-2 10-1.5v-14C19 4 15 4 12 6v14',
 book2:'M20 17H6a2 2 0 0 0 0 4h14M4 19V5a2 2 0 0 1 2-2h14v14M9 3v14',
 focus:'M4 9V5a1 1 0 0 1 1-1h4 M15 4h4a1 1 0 0 1 1 1v4 M20 15v4a1 1 0 0 1-1 1h-4 M9 20H5a1 1 0 0 1-1-1v-4',
 shrink:'M9 4v5H4 M20 9h-5V4 M15 20v-5h5 M4 15h5v5',
 panel:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M9 4v16',
 chat:'M20.5 12a8.5 8.5 0 0 1-8.5 8.5 11 11 0 0 1-4.3-.9L3 21l1.4-4.4a9 9 0 0 1-1.1-4.5A8.6 8.6 0 1 1 20.5 12z',
 chats:'M16 11a6.6 6.6 0 0 1-6.6 6.6 10 10 0 0 1-3.3-.7L2 18l1.2-3.9A7 7 0 1 1 16 11z M17.5 8a6.5 6.5 0 0 1 3.6 9l.9 4-4-1a7 7 0 0 1-6-.7',
 clock:'M12 7v5l3 2M4 6a9.5 9.5 0 1 1-1 10 M3 2v5h5',
 question:'M9 8.5a3 3 0 1 1 4.3 2.8c-1.1.5-1.3 1-1.3 2 M12 17h.1 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 pen:'m4 15 12-12a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1z M14 5l5 5M4 15l5 5',
 star:'m12 2 3.1 6.2L22 9.3l-5 4.8 1.2 6.9-6.2-3.3L5.8 21 7 14.1 2 9.3l6.9-1.1z',
 lock:'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2 M7.5 10V7a4.5 4.5 0 1 1 9 0v3M12 14v3',
 user:'M16.5 8A4.5 4.5 0 1 1 7.5 8a4.5 4.5 0 0 1 9 0 M4 21a8 6 0 0 1 16 0',
 theme:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 2v20 M15 3v18 M18 5v14M20 7v10',
 sliders:'M3 7h3m5 0h10M3 17h10m5 0h3 M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0 M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
 layers:'M12 2 2 7l10 5 10-5zM2 12l10 5 10-5 M2 17l10 5 10-5',
 flow:'M4 5h16M4 12h11M4 19h7 M17 19l2 2 4-5',
 reset:'M4 6a9.5 9.5 0 1 1-1 10 M3 2v5h5',
 info:'M12 11v6 M12 7v.1 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 send:'M2 11 22 2 15 22l-4-9Z M11 13 22 2',
};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function ic(key,size=18,fill=false){return '<svg class="icon i-'+key+'" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(fill?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(key==='more'?3.2:key==='pause'?4:1.75)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[key]+'"/></svg>'}
const btn=(a,html,cl='',label='',extra='')=>'<button type="button" class="'+cl+'" data-act="'+a+'" '+(label?'aria-label="'+esc(label)+'" title="'+esc(label)+'" ':'')+extra+'>'+html+'</button>';
const ib=(a,key,label,cl='',extra='',size=18,filled=false)=>btn(a,ic(key,size,filled),'icon-btn '+cl,label,extra);
const closeBtn=()=>ib('close','close','Zatvori');
function lineArt(){
 let waves='';
 for(let i=0;i<34;i++){
  const t=i/33;
  waves+='<path d="M-10 '+(142+t*10)+'C85 '+(112+t*77)+' 135 '+(25+t*99)+' 224 '+(61+t*39)+'S350 '+(14+t*144)+' 434 '+(-32+t*120)+'" />';
 }
 const bird=(x,y,k,r)=>'<g transform="translate('+x+' '+y+') rotate('+r+') scale('+k+')"><path d="M-25 -9 Q-9 -10 0 1 Q9 -10 25 -11 Q9 -6 0 6 Q-9 -5 -25 -9Z"/></g>';
 return '<svg class="engraving" aria-hidden="true" viewBox="0 0 405 165" preserveAspectRatio="xMaxYMin slice"><defs><linearGradient id="tint"><stop stop-color="currentColor" stop-opacity="0"/><stop offset=".47" stop-color="currentColor" stop-opacity=".48"/><stop offset="1" stop-color="currentColor" stop-opacity=".96"/></linearGradient></defs><g stroke="url(#tint)" stroke-width=".67" fill="none">'+waves+'</g><g fill="currentColor">'+bird(295,48,.65,-15)+bird(258,30,.43,4)+bird(316,19,.32,-4)+'</g></svg>';
}
function graph(){
 const offset=Math.max(0,Math.min(version-2,counts.length-3)),active=version-1-offset;
 const y=counts.slice(offset,offset+3).map(n=>Math.round(70-55*n/Math.max(...counts))),x=[13,102,191];
 const path='M13 '+y[0]+' C46 '+y[0]+' 65 '+(y[1]+6)+' 102 '+y[1]+' S155 '+y[2]+' 191 '+y[2];
 return '<div class="history"><div class="flex between"><span class="over">Razvoj rada</span>'+ib('versions','clock','Povijest verzija','small')+'</div><div class="graph"><svg viewBox="0 0 204 76" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="fade" x2="0" y2="100%"><stop stop-color="currentColor" stop-opacity=".26"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="'+path+' L191 76 L13 76Z" fill="url(#fade)"/><path stroke="currentColor" stroke-width="1.8" fill="none" d="'+path+'"/>'+x.map((a,i)=>'<path d="M'+a+' '+y[i]+' V75" stroke="currentColor" opacity=".42" stroke-dasharray="2 3"/><circle cx="'+a+'" cy="'+y[i]+'" r="4" stroke="currentColor" stroke-width="1.5" fill="'+(i===active?'currentColor':'var(--panel)')+'"/>').join('')+'<circle cx="'+x[active]+'" cy="'+y[active]+'" r="9" fill="currentColor" opacity=".17"/></svg>'+x.map((a,j)=>{const i=offset+j;return btn('version:'+ (i+1),'<b>V'+(i+1)+'</b><span>'+shortDates[i]+'</span>','dotbtn '+(version===i+1?'gold':''),'Otvori verziju '+(i+1)+', '+counts[i]+' riječi')}).join('')+'</div></div>'
}
function header(){
 const viewLabel=role==='student'?'Nastavnički prikaz':'Prikaz studenta';
 const planTitle=role==='student'?'Moj plan':'Plan dorade',planCount=planList().length;
 $('#head').innerHTML='<div class="brand-area">'+ib("menu","menu","Sadržaj i alati","mobile-menu")+btn('about','<svg aria-hidden="true" width="35" height="32" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 46"><path fill="#f3d9a1" d="M1 4C13 6 24 11 32 19L38 15Q42 11 46 14L52 15L46 17Q44 21 38 24L28 30L8 45L17 29L4 33L22 22Z"/><path fill="#cdab69" d="M1 4L32 19L22 22Z M22 22L39 19L17 29L4 33Z"/><path fill="#ac8647" d="M17 29L27 27L8 45Z"/><path fill="#e1be7a" d="M21 13L15 0Q31 10 34 17L32 18Z"/></svg><span>Ductura</span>','brand','O prototipu Ducture')+'</div>'+
 '<nav class="tabs" aria-label="Način pregleda">'+[['read','file','Pregled'],['compare','compare','Usporedba'],['replay','play','Reprodukcija']].map(([key,i,t])=>btn('mode:'+key,ic(i)+'<span>'+t+'</span>',mode===key?'on':'','',mode===key?'aria-current="page"':'')).join('')+'</nav>'+
 '<div class="head-actions">'+btn('role',ic(role==='teacher'?'eye':'user',18)+'<span>'+viewLabel+'</span><b class="mobile role-short">'+(role==='teacher'?'Student':'Mentor')+'</b>','role-btn '+(role==='student'?'student':'') ,viewLabel)+btn('plan',ic('plan')+'<span class="desktop">'+planTitle+'</span><span class="mobile">'+(role==='student'?'Moj plan':'Plan')+'</span>'+(planCount?'<b>'+planCount+'</b>':''),'primary planbtn',planTitle+(planCount?' '+planCount:''))+'</div>';
}
function left(){
 const studentMode=role==='student';
 $('#left').innerHTML='<div class="rail-top">'+btn('facts','<span class="avatar">LH</span><span class="who"><b>'+student+'</b><small>Diplomski rad</small></span>'+ic('down',15),'profile','Podaci o radu')+'<nav class="outline" aria-label="Sadržaj rada"><div class="over">Sadržaj rada</div>'+chapters.map((c,i)=>{
 let count=state.comments.filter(x=>x.version===version&&!x.resolved&&anchors(x).some(a=>block(a.block)?.section===i)).length;
 return btn('chapter:'+i,'<span class="idx">'+(i===6?ic('book2',15):i+1+'.')+'</span><span>'+c.title+'</span>'+(count&&mode==='read'?'<span class="ocount">'+count+'</span>':''),'row '+(chapter===i?'current':''),'',chapter===i?'aria-current="location"':'')
 }).join('')+'</nav><div class="tools">'+btn('search',ic('find')+'Pronađi u radu<kbd>'+(/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl K')+'</kbd>','row')+(!studentMode?btn('notes',ic('lock',17)+'Moje bilješke','row'):'')+btn('map',ic('map',17)+'Karta rada','row')+(studentMode?'':btn('bank',ic('feather',17)+'Moji komentari','row'))+(studentMode?'':btn('finalRead',ic('checkCircle',17)+'Predani rad','row'))+btn('records',ic('file',17)+'Zapisnici','row')+btn('appearance',ic('sliders',17)+'Prikaz','row')+'</div></div><div class="rail-bottom">'+graph()+'<div class="bottomline">'+btn('about',ic('info',15)+'Prototip','quiet')+btn('tour',ic('question',16)+'Vodič','quiet')+'</div></div>';
}
function toolbar(){
 let v=mode==='read'?btn('versions','<span class="dot-state"></span><span class="vlabel">Verzija '+version+'</span><span class="vdate">Predano '+shortDates[version-1]+' 2026.</span>'+ic('down',15),'version','Odaberi predanu verziju'):
 mode==='compare'?btn('versions',ic('compare',17)+'<b>V'+fromVersion+' i V'+version+'</b>'+ic('down',15),'version','Odaberi verzije za usporedbu'):
 btn('passages',ic('clock',17)+'<b>Odlomak '+(blocks.findIndex(b=>b.id===replayId)+1)+'</b>'+ic('down',15),'version','Odaberi odlomak za reprodukciju');
 $('#toolbar').innerHTML='<div class="flex">'+ib('collapse',collapsed?'panel':'panel',collapsed?'Pokaži sadržaj':'Sakrij sadržaj','desktop with-line')+ib('menu','list','Sadržaj rada','toc-mobile')+v+'</div>'+
 '<div class="flex toolbar-actions">'+(mode==='read'?holdButton():'')+ib('search','find','Pronađi u radu','mob-find')+'<div class="zoom">'+ib('zoom:-10','minus','Smanji tekst','small',state.scale<=80?'disabled':'',16)+btn('zoom:reset',state.scale+' %','sizebtn','Vrati na 100 %')+ib('zoom:10','plus','Povećaj tekst','small',state.scale>=160?'disabled':'',16)+'</div><span class="rule"></span>'+ib('appearance','theme','Izgled lista i sučelja','theme-btn')+ib('focus',focusMode?'shrink':'focus',focusMode?'Izađi iz čitanja':'Čitaj bez bočnih ploča','focus-btn')+'</div>';
}
function classNameFor(c){return c.resolved?'done':c.kind}
function num(c){return '<span class="number">'+(c.resolved?ic('check',13):c.id)+'</span>'}
function tag(c){return '<span class="ctag '+classNameFor(c)+'">'+num(c)+'<span>'+types[c.kind].label+'</span></span>'}
function short(s,n=70){return s.length>n?s.slice(0,n).trim()+'…':s}
function countWord(n,one,two,many){return n%10===1 && n%100!==11?one:n%10>=2 && n%10<=4 && !(n%100>=12 && n%100<=14)?two:many}
function paras(v){return blocks.filter(b=>content(b.id,v))}
function paperHeading(){
 return '<div class="sheet-head">'+lineArt()+'<div class="kicker"><i></i>Diplomski rad</div><h1>Politička participacija mladih<br class="title-break"> u digitalnom dobu</h1><div class="author"><span class="by-name">'+student+'</span><span class="by-dot" aria-hidden="true"></span><span class="by-school">Fakultet političkih znanosti</span></div></div>'
}
function linkMarks(id){
 const txt=content(id,version),rows=state.comments.filter(c=>c.version===version&&(!c.resolved||filter!=='open'||c.id===selected)).flatMap(c=>anchors(c).filter(a=>a.block===id&&validAnchor(a)).map(a=>({...c,start:a.start,end:a.end})));
 const bounds=[...new Set([0,txt.length,...rows.flatMap(c=>[c.start,c.end])])].sort((a,b)=>a-b);
 let marked='';
 bounds.slice(1).forEach((end,i)=>{
   const start=bounds[i], seg=esc(txt.slice(start,end));
   const hits=rows.filter(c=>start>=c.start&&end<=c.end);
   const item=hits.find(c=>c.id===selected)||hits[0];
   marked+=!item?seg:'<mark data-mark="'+item.id+'" data-act="select:'+item.id+'_'+id+'" class="'+classNameFor(item)+(item.id===selected?' active':'')+'" role="button" tabindex="0" aria-label="'+esc(txt.slice(start,end))+', komentar '+item.id+'">'+seg+'</mark>'
 });
 return '<p data-text="'+id+'">'+marked+'</p><div class="pmarkers">'+[...new Map(rows.map(c=>[c.id,c])).values()].map(c=>btn('select:'+c.id+'_'+id,num(c),'pin '+classNameFor(c)+(c.id===selected?' active':''),'Komentar '+c.id+' · '+types[c.kind].label,'data-pin="'+c.id+'"')).join('')+'</div>';
}
function wordDiff(a,b){
 const s=a.match(/\S+/g)||[],t=b.match(/\S+/g)||[],m=s.length,n=t.length;
 const l=Array.from({length:m+1},()=>Array(n+1).fill(0));
 for(let i=m-1;i>=0;i--)for(let j=n-1;j>=0;j--)l[i][j]=s[i]===t[j]?l[i+1][j+1]+1:Math.max(l[i][j+1],l[i+1][j]);
 let i=0,j=0,parts=[];function add(tag,word){let p=parts.at(-1);if(p&&p.tag===tag)p.words.push(word);else parts.push({tag,words:[word]})}
 while(i<m||j<n){
 if(i<m&&j<n&&s[i]===t[j]){add('',s[i++]);j++}
 else if(i<m&&(j===n||l[i+1][j]>=l[i][j+1]))add('del',s[i++]);
 else add('ins',t[j++])
 }
 return parts.map(({tag,words})=>tag?'<'+tag+'>'+esc(words.join(' '))+'</'+tag+'>':esc(words.join(' '))).join(' ');
}
function diffView(id){
 const a=content(id,fromVersion),b=content(id,version);
 if(a===b)return '<p>'+esc(b)+'</p>';
 const marked=wordDiff(a,b),same=marked.replace(/<(del|ins)>.*?<\/(del|ins)>/g,'').trim().length;
 if((!compareStack&&(!a||!b))||(!compareStack&&same>Math.min(a.length,b.length)*.37))return '<p>'+marked+'</p>';
 return '<div class="stacked"><p><b>V'+fromVersion+' · Prije</b>'+esc(a||'Još nije dodano.')+'</p><p><b>V'+version+' · Poslije</b>'+esc(b||'Odlomak je uklonjen.')+'</p></div>'
}
function documentView(){
 const compare=mode==='compare';
 $('#paper').className=mode;
 clearLine();ribbon();layoutMap();if(mode==='replay'){renderPlayback();return}
 $('#paper').innerHTML=paperHeading()+chapters.map((ch,i)=>'<section id="ch'+i+'" data-sec="'+i+'"><h2>'+(i<6?(i+1)+'. ':'')+ch.title+'</h2>'+ch.blocks.map(([id])=>{
  const txt=content(id,version);
  if(!txt&&(!compare||!content(id,fromVersion)))return '';
  const changed=compare&&txt!==content(id,fromVersion);
  return '<div data-block="'+id+'" class="paragraph '+(id===compId&&compare?'comp-here':'')+'">'+
  (compare?diffView(id):linkMarks(id))+
  '<div class="line-tools">'+ib('passage:'+id,'more','Radnje za odlomak '+(blocks.findIndex(b=>b.id===id)+1),'lineMore','',17)+'</div></div>'
 }).join('')+'</section>').join('')+'<footer class="sheet-foot">Kraj rada <span>'+counts[version-1]+' riječi u odlomcima</span></footer>';
 if(!compare)positionPins();
}
// Keep the full hit area of a pin clear of neighbouring pins and paragraph actions.
function pinGeometry(rows,textHeight){
 let edge=0;
 const placed=rows.slice().sort((a,b)=>a.center-b.center).map(row=>{
  const y=Math.max(edge,row.center-row.height/2);
  edge=y+row.height;
  return {...row,y}
 });
 return {placed,room:Math.max(0,Math.ceil(edge-textHeight))}
}
function positionPins(){
 const groups=$$('.paragraph:has([data-pin])').map(p=>{
  const text=p.querySelector('[data-text]').getBoundingClientRect();
  const pins=Array.from(p.querySelectorAll('[data-pin]'),pin=>{
   const r=p.querySelector('[data-mark="'+pin.dataset.pin+'"]')?.getClientRects()[0];
   return {pin,center:r?r.top-text.top+r.height/2:0,height:pin.offsetHeight}
  });
  return {p,...pinGeometry(pins,text.height)}
 });
 groups.forEach(({p,placed,room})=>{
  p.style.setProperty('--pin-room',room+'px');
  placed.forEach(({pin,y})=>{pin.style.top=y+'px'})
 });
 layoutMap()
}

function thread(c,active){
 const inPlan=state.plan.includes(c.id),isTeacher=role==='teacher';
 const where=c.block?chapters[block(c.block).section].title:'Cijeli rad';
 const meta='<div class="card-title">'+tag(c)+'<span class="location">'+esc(where)+'</span></div>';
 const bookmark=isTeacher&&!c.resolved?ib('pin:'+c.id,'bookmark',inPlan?'Ukloni iz plana dorade':'Uvrsti u plan dorade','saveit small '+(inPlan?'saved':''),'aria-pressed="'+inPlan+'"',17,inPlan):'';
 const quote=c.quote?'<div class="quote">'+esc(short(c.quote,active?160:65))+'</div>':'';
 let body='<p class="feedback">'+esc(c.body)+'</p>';
 if(c.author==='student')body='<span class="byline">Lana Horvat</span>'+body;
 const replies=c.replies.map(r=>'<div class="reply"><b>'+esc(r.role==='teacher'?teacher:student)+'</b><p>'+esc(r.text)+'</p></div>').join('');
 const changes=c.proposal?'<div class="proposed"><span>Predložena zamjena</span><ins>'+esc(c.proposal)+'</ins></div>':'';
 const more=(c.links?.length?btn('links:'+c.id,ic('link',15)+anchors(c).length+' povezana mjesta','x-link'):'')+
  (latestProof(c)?btn('proof:'+c.id,ic('plan',15)+(pending(c)&&isTeacher?'Provjeri doradu':proofLabels[latestProof(c).status]),'x-link proof-link'):'')+
  (newReplies(c).length&&isTeacher?btn('follow:'+c.id,ic('chat',15)+'Novi odgovor','x-link blue-link'):'');
 const actions='<div class="card-actions">'+btn('reply:'+c.id,ic('chat',16)+'Odgovori','quiet')+(isTeacher&&!pending(c)?btn('resolve:'+c.id,ic(c.resolved?'reset':'checkCircle',16)+(c.resolved?'Opet otvori':'Riješi'),'quiet'):'')+(c.block?ib('trail:'+c.block,'clock','Razvoj odlomka','small trail-btn'):'')+'</div>';
 const d=state.replies[role+c.id]||'';
 const reply=replyTo===c.id?'<form id="replyform" data-id="'+c.id+'"><label for="replyInput">Odgovor</label><textarea id="replyInput" maxlength="1600" placeholder="Napiši odgovor…" rows="3" required>'+esc(d)+'</textarea><div class="flex end">'+btn('replyCancel','Odustani','soft')+'<button class="primary" type="submit">Odgovori</button></div></form>':'';
 return '<article class="card '+classNameFor(c)+(active?' selected':'')+'" id="card'+c.id+'" data-card="'+c.id+'"><div class="card-click" tabindex="0" role="button" aria-expanded="'+active+'" data-act="select:'+c.id+'">'+meta+quote+body+'</div>'+bookmark+more+(active?changes+replies+reply+(!reply?actions:''):(c.replies.length?btn('select:'+c.id,ic('chat',14)+c.replies.length+' '+countWord(c.replies.length,'odgovor','odgovora','odgovora'),'replycount'):'') )+'</article>'
}
function panelView(){
 const panel=$('#panel');
 if(mode==='replay'){replayPanel();return}
 if(mode==='compare'){comparisonPanel();return}
 const otherVersion=Math.max(0,...state.comments.filter(c=>c.version!==version&&!c.resolved).map(c=>c.version));
 const all=visibleComments('all'),open=visibleComments('open'),done=visibleComments('done'), list=visibleComments();
 const pos=list.findIndex(c=>c.id===selected);
 const prev=panel.querySelector('.card-list')?.scrollTop||0;
 panel.innerHTML='<div class="panel-top"><div class="panel-title"><h2>Komentari</h2><div class="flex">'+(list.length?btn('together',ic('team',16)+'Konzultacije','meet-btn','Konzultacije uz komentare'):'')+ib('hidePanel','close','Zatvori komentare','hidepanel')+'</div></div>'+
 '<nav class="filters" aria-label="Filtriraj komentare">'+[['open','Otvoreni',open.length],['done','Riješeni',done.length],['all','Svi',all.length]].map(([f,t,n])=>btn('filter:'+f,t+' <span>'+n+'</span>',filter===f?'on':'','','aria-pressed="'+(filter===f)+'"')).join('')+'</nav></div>'+
 '<div class="card-list">'+list.map(c=>thread(c,c.id===selected)).join('')+(!list.length?'<div class="empty">'+ic('chats',28)+'<h3>'+(filter==='done'?'Nema riješenih komentara':filter==='open'?'Nema otvorenih komentara':'Još nema komentara')+'</h3><p>Označi tekst u radu ili dodaj komentar na cijelu verziju.</p>'+btn('new','Dodaj komentar','secondary')+(otherVersion&&filter!=='done'?btn('version:'+otherVersion,'Otvoreni komentari uz V'+otherVersion,'quiet gold previous-comments'):'')+'</div>':'')+'</div>'+
 '<div class="panel-foot">'+(list.length?'<div class="flex">'+ib('step:-1','up','Prethodni komentar','small','',16)+ib('step:1','down','Sljedeći komentar','small','',16)+' <span class="position">'+(pos<0?'–':pos+1)+' od '+list.length+'</span></div>':'<span></span>')+btn('new',ic('plus',16)+(role==='student'?'Pitanje':'Komentar'),'secondary')+'</div>';
 panel.querySelector('.card-list').scrollTop=prev;
}
function dock(){
 $('#dock').innerHTML=mode==='replay'?'':mode==='compare'?btn('showPanel',ic('compare')+' Izmjene po odlomcima','dock-btn')+btn('mode:read','Zatvori','secondary'):
 '<div class="flex">'+btn('showPanel',ic('chats',20)+'Komentari <b>'+visibleComments('open').length+'</b>','dock-btn')+'</div><div class="flex">'+ib('step:-1','up','Prethodni komentar')+ib('step:1','down','Sljedeći komentar')+ib('new','plus','Dodaj komentar','gold-plus')+'</div>';
}
function comparisonPanel(){
 const changed=blocks.filter(b=>content(b.id,fromVersion)!==content(b.id,version));
 const delta=counts[version-1]-counts[fromVersion-1];
 $('#panel').innerHTML='<div class="panel-top"><div class="panel-title"><h2>Izmjene u radu</h2>'+ib('hidePanel','close','Zatvori','hidepanel')+'</div><div class="version-choice">'+btn('versions','V'+fromVersion+' i V'+version+ic('down',15),'secondary')+'<span class="muted">'+(delta>0?'+':'')+delta+' riječi</span></div><div class="optionbar diff-options">'+btn('diffInline','U tekstu',compareStack?'':'chosen')+btn('diffStack','Prije i poslije',compareStack?'chosen':'')+'</div></div><div class="card-list changes"><p class="muted">'+(compareStack?'Svaka izmjena prikazuje se u dva odlomka.':'<del>Izbrisano</del> i <ins>dodano</ins> vidiš u tekstu. Veće su prerade prikazane odvojeno.')+'</p>'+
 changed.map(b=>btn('diffBlock:'+b.id,'<span class="label">'+chapters[b.section].title+' · odlomak '+(blocks.indexOf(b)+1)+'</span><span>'+esc(short(content(b.id,version),88))+'</span>','change-row '+(compId===b.id?'chosen':''))).join('')+'</div><div class="panel-foot">'+btn('mode:read',ic('file',16)+'Natrag na rad','secondary')+btn('diffStep','Sljedeća izmjena','quiet')+'</div>';
}
function replayFrames(id){
 const t=content(id,3), words=t.match(/\S+\s*/g)||[], steps=[{text:'',label:'Početak odlomka',event:'Početak'}];
 let txt='';
 const old=id==='a'?'Mladi se s politikom često susreću preko interneta.':content(id,2);
 if(old){
  const first=old.match(/\S+\s*/g)||[];
  for(let i=0;i<first.length;i++){txt+=first[i];steps.push({text:txt,label:'Prva formulacija',event:'Unos'})}
  steps.push({text:txt,label:'Odabir za doradu',event:'Odabir'});
  steps.push({text:'',removed:txt,label:'Uklonjena formulacija',event:'Brisanje'});txt='';
 }
 for(let i=0;i<words.length;i++){txt+=words[i];steps.push({text:txt,label:'Dorađeni tekst',event:'Unos'})}
 steps.push({text:t,label:'Predana verzija',event:'Kraj'});
 return steps;
}
function renderPlayback(){
 frames=replayFrames(replayId); frame=Math.max(0,Math.min(frame,frames.length-1));
 const item=block(replayId), ix=blocks.indexOf(item);
 $('#paper').innerHTML='<div class="replay-title"><div class="kicker"><i></i>Simulacija · V3</div>'+lineArt()+'<h1>'+chapters[item.section].title+'</h1></div><div class="replay-page">'+(ix>0&&blocks[ix-1].section===item.section?'<p class="surrounding">'+esc(content(blocks[ix-1].id))+'</p>':'')+'<div class="playing-para"><p id="live-text"></p></div>'+(blocks[ix+1]?.section===item.section?'<p class="surrounding">'+esc(content(blocks[ix+1].id))+'</p>':'')+'</div><div id="deletedText"></div>';
 $('#player').innerHTML='<div class="track-meta"><span id="eventName"></span><span id="frameCount"></span></div><div id="scrub" class="scrub"><div id="progress"></div><input id="seek" type="range" min="0" max="'+(frames.length-1)+'" step="1" value="'+frame+'" aria-label="Korak reprodukcije"></div><div class="play-ctrl">'+btn('passages',ic('list',16)+' Odlomci','quiet choose-blocks')+'<div class="transport">'+ib('back','prior','Korak unatrag')+ib('play','triangle','Pokreni','play-main','id="playBtn"',19,true)+ib('forward','next','Korak naprijed')+'</div>'+btn('speed',speed+'×','secondary speed','Brzina reprodukcije')+'</div>';
 updateFrame();
}
function updateFrame(){
 const row=frames[frame];if(!row||mode!=='replay')return;
 $('#live-text').innerHTML=esc(row.text)+'<i class="caret"></i>';
 $('#deletedText').innerHTML=row.removed?'<small>Uklonjeno u ovom koraku</small><p><del>'+esc(row.removed)+'</del></p>':'';
 $('#eventName').textContent=row.label;
 $('#frameCount').textContent='Korak '+frame+' / '+(frames.length-1);
 $('#seek').value=frame;$('#seek').setAttribute('aria-valuetext',frame+' od '+(frames.length-1)+' · '+row.label);
 $('#progress').style.setProperty('--pos',(frame/(frames.length-1)*100)+'%');
 $('#playBtn').innerHTML=ic(playing?'pause':frame===frames.length-1?'reset':'triangle',19,frame!==frames.length-1);
 $('#playBtn').setAttribute('aria-label',playing?'Pauziraj':frame===frames.length-1?'Ponovi':'Pokreni');
 $('#playBtn').title=$('#playBtn').getAttribute('aria-label');
 const cur=frames.findLastIndex((x,i)=>i<=frame&&(i===0||x.label!==frames[i-1].label));$$('[data-event]').forEach(x=>x.classList.toggle('chosen',+x.dataset.event===cur));
}
function replayPanel(){
 $('#panel').innerHTML='<div class="panel-top"><div class="panel-title"><h2>Tijek izmjena</h2>'+ib('hidePanel','close','Zatvori','hidepanel')+'</div><p class="muted">Simulacija jednog odlomka. Odaberi korak da ga prikažeš u tekstu.</p></div><div class="card-list events">'+frames.map((x,i)=>i>0&&x.label===frames[i-1].label?'':btn('seek:'+i,'<span class="event-node"></span><span><b>'+x.label+'</b><small>Korak '+i+'</small></span>','event','','data-event="'+i+'"')).join('')+'<p class="muted hint">Prikaz je složen iz oglednih izmjena. Brzina reprodukcije odabrana je za demonstraciju.</p></div><div class="panel-foot">'+btn('backToBlock',ic('file',16)+'Prikaži u radu','secondary')+btn('passages','Drugi odlomak','quiet')+'</div>';
 updateFrame();
}
