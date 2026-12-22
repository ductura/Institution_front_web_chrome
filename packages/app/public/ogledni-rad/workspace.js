"use strict";
const ed=$('#writing'),scrollBox=$('#scroller'),modal=$('#modal');
const svg=(k,size=18)=>`<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[k]||GLYPHS.Circle}</svg>`;
const btn=(a,t='',ic='',cl='',hint='',extra='')=>`<button type="button" class="${cl}" data-act="${esc(a)}" ${hint?'aria-label="'+esc(hint)+'" title="'+esc(hint)+'"':''} ${extra}>${ic?svg(ic):''}${t}</button>`;
const icon=(a,ic,t,cl='',add='')=>btn(a,'',ic,'ib '+cl,t,add);
const primary=(a,t,ic)=>btn(a,t,ic,'primary');
const soft=(a,t,ic)=>btn(a,t,ic,'soft');
const quiet=(a,t,ic)=>btn(a,t,ic,'quiet');
const row=(a,ic,t,small='',tip='')=>btn(a,'<span>'+esc(t)+'</span>'+(small?'<small>'+esc(small)+'</small>':''),ic,'row',tip);
const entry=(a,ic,t,small='',active=false)=>btn(a,'<span><b>'+esc(t)+'</b>'+(small?'<small>'+esc(small)+'</small>':'')+'</span>'+svg('ChevronRight',15),ic,'entry'+(active?' on':''));
const note=t=>'<p class="note">'+svg('Info',15)+t+'</p>';
const empty=(t)=>'<div class="empty">'+esc(t)+'</div>';
const opt=(k,v,x)=>`<option value="${esc(k)}" ${x===k?'selected':''}>${esc(v)}</option>`;
const options=(o,v)=>Object.entries(o).map(([k,t])=>opt(k,t,v)).join('');
const field=(id,name,text='',ph='',type='text',extra='')=>`<label class="field"><span>${esc(name)}</span>${type==='area'?`<textarea id="${id}" rows="4" placeholder="${esc(ph)}" ${extra}>${esc(text)}</textarea>`:`<input type="${type}" id="${id}" value="${esc(text)}" placeholder="${esc(ph)}" ${extra}>`}</label>`;
const select=(id,t,opts,v)=>`<label class="field"><span>${esc(t)}</span><select id="${id}">${typeof opts==='string'?opts:options(opts,v)}</select></label>`;
const checkbox=(id,t,on=false)=>`<label class="check"><input type="checkbox" id="${id}" ${on?'checked':''}>${esc(t)}</label>`;
const footer=(a,t,ic='',back='',label='Odustani')=>'<div class="foot">'+(back||label?quiet(back||'close',label):'')+primary(a,t,ic)+'</div>';
const titleRow=(t,more='')=>'<div class="flex between"><h3>'+esc(t)+'</h3>'+more+'</div>';
const infoBox=(t,b)=>'<div class="infoBox"><b>'+esc(t)+'</b><p>'+esc(b)+'</p></div>';
const val=id=>$('#'+id)?.value.trim()||'';
const small=()=>matchMedia('(max-width:'+window.ducturaWorkExperience.breakpoints.grid+'px)').matches;
const narrow=()=>matchMedia('(max-width:'+window.ducturaWorkExperience.breakpoints.rail+'px)').matches;
const shortside=()=>matchMedia('(max-width:'+window.ducturaWorkExperience.breakpoints.panel+'px)').matches;
const htmlNode=html=>{let node=document.createElement('div');node.innerHTML=html;return node};
const asText=html=>[...htmlNode(html).children].map(n=>n.textContent).join('\n');
const resolve=id=>id?document.getElementById(id):null;
const experience=window.ducturaWorkExperience;
const tabs=experience.panels.map(({sampleId,sampleIcon,label})=>[sampleId,sampleIcon,label]);
const panelId=id=>experience.panels.find(panel=>panel.sampleId===id)?.id;
const samplePanelId=id=>experience.panels.find(panel=>panel.id===id)?.sampleId;
let toastTimer,oldFocus,displayHeads=[],overlay='',pendingScroll=0,paintTimer=0,saveTimer=0,selection=null,playing=null;
function toast(t){
 $('#toast').innerHTML=svg('Info',16)+'<span>'+esc(t)+'</span>';clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>$('#toast').innerHTML='',3100)
}
function warn(t){const e=$('#error');if(e){e.textContent=t;e.scrollIntoView({block:'nearest'})}else toast(t)}
function show(title,html,width='',focus){
 if(!modal.open){oldFocus=document.activeElement;captureRange()}
 stopPlayback();
 modal.className=width;
 modal.innerHTML='<header><h2 id="modalHeading">'+esc(title)+'</h2>'+icon('close','X','Zatvori')+'</header><div class="modalBody">'+html+'<p id="error" role="alert"></p></div>';
 if(!modal.open)modal.showModal();
 $('#bubble').hidden=true;
 (focus&&$(focus)||$('#modal header button')).focus({preventScroll:true})
}
function closeModal(refocus=true){
 stopPlayback();if(!modal.open)return;
 modal.close();modal.innerHTML='';
 if(refocus&&oldFocus?.isConnected){
  if(oldFocus===ed&&selection&&ed.contains(selection.commonAncestorContainer))putRange(selection);
  else oldFocus.focus({preventScroll:true})
 }
 oldFocus=null
}
function hide(){
 overlay='';$('#desk').removeAttribute('data-open');$('#stage').inert=false;$('#veil').hidden=true;
 $('#right').inert=$('#left').inert=false;renderTop();
}
function drawer(side){
 hide();overlay=side;$('#desk').dataset.open=side;$('#stage').inert=true;$('#veil').hidden=false;
 $('#'+(side==='left'?'right':'left')).inert=true;$('#'+side+' .closePanel')?.focus({preventScroll:true});renderTop()
}
function openRight(t){
 if(t)tab=t;focusMode=false;prefs.hideRight=false;looks();renderRight();renderTop();if(shortside())drawer('right');else hide()
}
function toggleLeft(){
 if(narrow()){if(overlay==='left')hide();else drawer('left')}
 else {prefs.hideLeft=!prefs.hideLeft;looks();save()}
}
function looks(){
 const root=document.documentElement;root.dataset.theme=prefs.theme;root.dataset.paper=prefs.paper;
 $('#paper').dataset.sheetTheme=prefs.paper;
 root.style.setProperty('--scale',prefs.scale/100);root.style.setProperty('--writing',prefs.font+',Georgia,serif');
 root.style.setProperty('--leading',prefs.line);
 const app=$('#app');app.className=[prefs.pilcrow?'pilcrow':'',prefs.hideLeft?'noLeft':'',prefs.hideRight?'noRight':'',focusMode?'focus':'',mentor?'teacher':'',prefs.layout==='compact'?'compact':'',prefs.pages?'pages':'',prefs.typewriter&&editable()?'typewriter':''].join(' ');
 ed.contentEditable=String(editable());ed.spellcheck=!!prefs.spell;ed.lang=work.lang||'hr';
 app.dataset.display=mode;
 if(mentor||mode!=='write')ed.querySelectorAll('td,th').forEach(e=>e.removeAttribute('contenteditable'));
 const themeColor=$('meta[name=theme-color]');
 if(themeColor)themeColor.content=prefs.theme==='light'?'#faf9f6':'#222323'
}
function renderTop(){
 const reviewing=mode==='write'&&tab==='check'&&!focusMode&&(shortside()?overlay==='right':!prefs.hideRight);
 const activeMode=mentor?mode:experience.activeMode(mode==='read'||(work.frozen&&!reviewing),reviewing);
 const currentTab=activeMode==='check'?'review':activeMode;
 const mark='<img src="./favicon.svg" width="26" height="26" alt=""><span>Ductura</span>';
 let actions=mentor?[['write','FileText','Pregled'],['compare','Columns2','Usporedba'],['replay','CirclePlay','Reprodukcija']]:experience.modes.map(({id,sampleIcon,label})=>[id==='check'?'review':id,sampleIcon,label]);
 $('#head').innerHTML='<div class="logoArea">'+icon('left','Menu','Sadržaj i alati','headMenu')+btn('about',mark,'','brand','Ductura · o oglednom radu i povratak na Moje radove')+'</div><nav class="tabs" aria-label="Način rada">'+actions.map(([key,i,t])=>btn('mode:'+key,'<span>'+t+'</span>',i,currentTab===key?'current':'',t,currentTab===key?'aria-current="page"':'')).join('')+'</nav><div class="headActions">'+btn('saveState','<span id="saveLabel">'+(memoryOnly?'U memoriji':'Spremljeno')+'</span>',memoryOnly?'CircleAlert':'CloudCheck','saved','Stanje lokalne pohrane')+'<i class="rule"></i>'+btn('role','<span>'+(mentor?'Student':'Mentor')+'</span>','Eye','role',mentor?'Povratak studentu':'Prikaz mentora')+primary(mentor?'plan':work.frozen?'receipt':'submit',mentor?'Plan dorade':work.frozen?'Predano':'Predaj rad',mentor?'ClipboardCheck':work.frozen?'CircleCheck':'Send')+'</div>';
}
const toolsMap={undo:['Undo2','Poništi'],redo:['Redo2','Ponovi'],bold:['Bold','Podebljano'],italic:['Italic','Kurziv'],underline:['Underline','Podcrtano'],strike:['Strikethrough','Precrtano'],sub:['Subscript','Indeks'],sup:['Superscript','Eksponent'],list:['List','Popis'],number:['ListOrdered','Numerirani popis'],quote:['Quote','Blok-citat'],cite:['AtSign','Navod'],insert:['Plus','Umetni'],newComment:['MessageSquareText','Komentiraj'],highlight:['Highlighter','Marker'],clean:['RemoveFormatting','Ukloni oblikovanje'],link:['Link','Poveznica'],table:['Table2','Tablica'],footnote:['Asterisk','Fusnota'],image:['Image','Slika'],readAloud:['Volume2','Čitaj naglas'],dictate:['Mic','Diktiranje'],find:['Search','Pronađi'],structure:['ListTree','Struktura'],hole:['SquarePen','Mjesto za dopunu'],math:['Sigma','Formula'],code:['CodeXml','Kôd'],chars:['Omega','Znakovi']};
function tool(k){const [ic,t]=toolsMap[k];return btn(k,(k==='cite'||k==='insert'?'<span>'+t+'</span>':''),ic,'ib tool t-'+k,t)}
function renderTools(){
 const r='<i class="rule"></i>';
 const normal=editable();
 $('#tools').innerHTML='<div class="toolbelt">'+icon('left','PanelLeft','Prikaži ili sakrij sadržaj','sideL')+
 (normal?r+tool('undo')+tool('redo')+r+btn('style','<span id="blockLabel">Tekst</span>'+svg('ChevronDown',13),'','format','Stil odlomka')+r+prefs.toolbar.map(k=>toolsMap[k]?tool(k):'').join(''):
 btn('history','<span>'+(mentor?'Trenutačni rad':work.frozen?'Predani rad':'Pregled rada')+'</span>'+svg('ChevronDown',14),'FileClock','format','Verzije rada')+r+icon('zoom:-10','Minus','Smanji tekst')+btn('zoom:0',prefs.scale+' %','','textZoom')+icon('zoom:10','Plus','Povećaj tekst')+icon('readAloud','Volume2','Čitaj naglas')+(mentor?btn('newComment','<span>Komentar</span>','MessageSquareText','format','Dodaj komentar'):''))
 +'</div><div class="toolEnd">'+icon('commands','Ellipsis','Svi alati i naredbe')+icon('focus',focusMode?'Minimize':'Maximize',focusMode?'Izađi iz fokusa':'Pisanje bez ometanja')+icon('right','PanelRight','Prikaži ili sakrij alate','sideR')+'</div>';
 updateTools();dock()
}
function updateTools(){
 if(!editable())return;
 for(let [k,n] of Object.entries({bold:'bold',italic:'italic',underline:'underline',list:'insertUnorderedList',number:'insertOrderedList',sup:'superscript',sub:'subscript'})){
  const e=$('.t-'+k);if(e){const on=document.activeElement===ed&&document.queryCommandState(n);e.classList.toggle('on',on);e.setAttribute('aria-pressed',String(on))}
 }
 let l=$('#blockLabel');if(l)l.textContent=({H2:'Poglavlje',H3:'Podnaslov',H4:'Naslov 3',BLOCKQUOTE:'Citat',PRE:'Kôd'})[blockAt()?.tagName]||'Tekst'
}
function dock(){
 const quick=editable()&&document.body.classList.contains('typing');
 const m=(a,i,t)=>btn(a,'<span>'+t+'</span>',i,'mob',t);
 $('#dock').innerHTML=quick?icon('undo','Undo2','Poništi')+icon('bold','Bold','Podebljano')+icon('style','Type','Stil odlomka')+icon('cite','AtSign','Umetni navod')+icon('insert','Plus','Umetni')+icon('newComment','MessageSquareText','Pitanje mentoru')+icon('commands','Ellipsis','Svi alati')+icon('keyboard','KeyboardOff','Spusti tipkovnicu'):
 m('left','ListTree','Sadržaj')+m('right:sources','BookOpen','Izvori')+m(mentor?'newComment':work.frozen?'mode:read':editable()?'startWriting':'mode:write',mentor?'Plus':work.frozen?'BookOpen':'PenLine',mentor?'Komentar':work.frozen?'Čitaj':'Piši')+m('right:mentor','MessagesSquare',mentor?'Komentari':'Mentor')+m('right:check','ListChecks','Provjera')
}
function renderMast(){
 const p=profile(),s=school(p);
 const m=window.ducturaWorkExperience.manuscript;
 const place=work.fields.cover&&work.fields.place?'<span>'+esc(work.fields.place)+'</span>':'';
 $('#mast').innerHTML='<div class="'+m.mast+'"><span class="'+m.kind+'">'+esc(types[work.kind])+'</span></div><h1 id="paperTitle" data-work-title>'+esc(work.name)+'</h1><div class="'+m.byline+'"><span>'+esc(work.author)+'</span><span>'+esc(s.n)+'</span>'+place+'</div>';
 if(editable())$('#paperTitle').setAttribute('title','Dvoklik za uređivanje naslova');
 $('#tail').innerHTML=editable()?btn('chapter','Dodaj poglavlje','Plus','paperAction'):'<span>Kraj rada</span>'
}
function headingNodes(){return $$('h2,h3,h4',ed).filter(e=>!e.closest('figure'))}
function blockAt(){
 let n=getSelection()?.anchorNode;if(!n||!ed.contains(n)||n===ed)return null;
 while(n&&n.parentNode!==ed)n=n.parentNode;return n
}
function ensureIds(){
 const set=new Set();
 for(const x of [...ed.childNodes])if(x.nodeType===3&&x.textContent.trim()){let p=document.createElement('p');x.before(p);p.append(x)}
 for(const n of ed.children){if(!n.id||set.has(n.id))n.id='b'+uid();set.add(n.id)}
}
function headingOf(n){let a=n;while(a&&a.parentElement!==ed)a=a.parentElement;while(a&&!a.matches('h2,h3,h4'))a=a.previousElementSibling;return a}
function indexDoc(){
 ensureIds();let arr=[],j=0,k=0,subs=0,ref=false;
 for(const n of ed.children){
  if(n.matches('h2,h3,h4')){
   let title=n.textContent.trim()||'Bez naslova',key=sectionKey(title);
   ref=key==='refs';
   let num='';if(n.tagName==='H2'){k=0;subs=0;if(!['declaration','toc','cover','abstract','keywords','refs'].includes(key)&&!key.startsWith('extra-')){j++;num=j+'.'}}else if(n.tagName==='H3'){subs=0;num=j+'.'+(++k)+'.'}else num=j+'.'+k+'.'+(++subs)+'.';
   // Imported titles can already contain the generated prefix, e.g. “1. Uvod”.
   if(num&&title.startsWith(num+' '))num='';
   n.dataset.num=num;n.dataset.outline=key;
   arr.push({n,key,id:n.id,name:title,num,words:0,depth:+n.tagName[1]-2})
  }else if(arr.length&&n.dataset.generated!=='toc')arr.at(-1).words+=words(n.textContent)
 }
 $$('[data-foot]',ed).forEach((x,i)=>{if(x.textContent!==String(i+1))x.textContent=i+1;x.title=x.dataset.foot});
 displayHeads=arr;active=Math.max(0,Math.min(active,arr.length-1))
}
function fullText(){
 return [...ed.children].filter(x=>!x.matches('h2,h3,h4,[data-generated],[data-ref]')&&!['toc','declaration','refs','cover','abstract','keywords'].includes(headingOf(x)?.dataset.outline)).map(x=>x.textContent).join('\n')
}
function totalWords(){return words(fullText())+$$('[data-foot]',ed).reduce((a,n)=>a+words(n.dataset.foot),0)}
function renderLeft(){
 const p=profile(),s=school(p),u=work.profile==='generic'?'Opći profil':p.u.toUpperCase();
 const summary=work.kind==='graduate'?'Diplomski':types[work.kind];
 let list=displayHeads.map((h,i)=>{
  const linked=work.threads.filter(t=>t.state!=='done'&&t.anchors.some(a=>headingOf(resolve(a.pid))===h.n));
  return btn('go:'+h.id,'<span class="ord">'+(h.num||svg(h.key==='refs'?'BookOpen':'FileText',15))+'</span><span class="chapterName">'+esc(h.name)+'</span>'+(linked.length&&!prefs.hideFlags?'<b class="chip">'+linked.length+'</b>':!mentor&&!prefs.hidePercent&&work.targets?.[h.id]?'<small class="'+(h.words>=work.targets[h.id]?'mint':'')+'">'+Math.min(100,Math.floor(h.words*100/work.targets[h.id]))+' %</small>':prefs.chapterCount?'<small>'+h.words+'</small>':''),'','chapter depth'+h.depth+(active===i?' current':''),h.name,'data-jump="'+h.id+'"'+(!mentor&&prefs.rowBar&&work.targets?.[h.id]?' data-progress="true"':''))
 }).join('');
 const newButton=editable()?icon('chapter','Plus','Dodaj poglavlje'):'';
 const extra=mentor?row('private','LockKeyhole','Bilješke mentora')+row('history','History','Poslane verzije')+row('assignment','ClipboardPenLine','Upute nastavnika')+row('rules','GraduationCap','Pravila zadatka')+row('templates','BookCopy','Moji komentari')+row('minutes','NotebookPen','Zapisnici'):leftLinks();
 $('#left').innerHTML='<div class="asideTitle">'+btn(mentor?'facts':'works','<i class="crest">'+svg(mentor?'UserRound':'Landmark',22)+'</i><span><b>'+esc(mentor?work.author:u+' · '+summary)+'</b><small>'+esc(mentor?types[work.kind]:p.programs?.[0]?.replace(/^(Sveučilišni |Sveucilisni )?(prijediplomski |diplomski |integrirani )?(studij )?/i,'')||s.n)+'</small></span>'+svg('ChevronsUpDown',15),'','institution',mentor?'Podaci o radu':'Moji radovi i novi rad')+icon('hide','X','Zatvori sadržaj','closePanel')+'</div><div class="leftScroll">'+
 '<div class="flex between subhead"><span>Sadržaj rada</span>'+newButton+'</div><div class="chapters">'+(list||empty('Još nema naslova.'))+'</div>'+
 '<div class="leftRows">'+row('commands','Search','Pronađi alat','Ctrl K')+extra+'</div></div><div class="leftFoot">'+
 (mentor?row('compare','Columns2','Usporedi verzije'): '<div id="progress"></div>')+
 '<div class="flex between preferences">'+btn('settings','Prikaz','SlidersHorizontal','quiet')+icon('about','CircleHelp','Vodič kroz editor')+'</div></div>';
 for(const rowNode of $$('#left [data-progress]')){
  const heading=displayHeads.find(h=>h.id===rowNode.dataset.jump);
  if(heading)rowNode.style.setProperty('--rowDone',Math.min(100,heading.words*100/work.targets[heading.id])+'%');
 }
 progress();setSubVisibility()
}
function progress(){
 const p=$('#progress');if(!p)return;
 let count=totalWords(),diff=Math.max(0,count-work.startWords),frac=Math.min(100,diff*100/work.goal);
 p.innerHTML=btn('planner','<span class="flex between"><b>'+svg('Target',16)+' Današnji cilj</b><em>'+Math.floor(frac)+' %</em></span><i class="meter"><i></i></i><small>'+fmt(diff)+' od '+fmt(work.goal)+' riječi</small>','','goal')
 p.querySelector('.meter > i').style.width=frac+'%';
}
function bottom(){
 let n=totalWords(),p=profile();
 $('#bottom').innerHTML=btn('stats',fmt(n)+' '+countLabel(n,'riječ','riječi','riječi'),'ChartNoAxesColumn','micro')+
 '<i></i>'+btn(mentor?'rules':'lekta',esc((p.u||'Opći').toUpperCase())+' · Lekta','GraduationCap','micro ruleTag','Zahtjevi rada i Lekta')+
 '<span class="spacer"></span>'+icon('zoom:-10','Minus','Umanji','tiny')+btn('zoom:0',prefs.scale+' %','','zoom')+icon('zoom:10','Plus','Uvećaj','tiny')+'<i></i>'+icon('theme','SunMoon','Promijeni temu','tiny')+icon('export','FileDown','Izvoz rada','tiny')
}
function renderRight(keep=false){
 const r=$('#right'),savedScroll=$('.rightScroll')?.scrollTop||0;
 let view=mentor?'mentor':tab;
 const list=mentor?[['mentor','MessagesSquare','Komentari'],['sources','BookOpen','Izvori'],['work','FileText','Rad']]:experience.availablePanels(panelLayout().right.map(panelId).filter(Boolean),panelId(tab),true).map(id=>tabs.find(t=>t[0]===samplePanelId(id))).filter(Boolean);
 if(mentor&&list.some(x=>x[0]===tab))view=tab;
 let bar=list.map(([t,ic,title])=>btn('right:'+t,'<span>'+title+'</span>',ic,t===view?'current':'',title,'aria-pressed="'+(view===t)+'"')).join('');
 r.innerHTML='<nav class="rightTabs" aria-label="Uz tekst">'+bar+icon('hide','X','Zatvori ploču','closePanel')+'</nav><div class="rightScroll">'+({mentor:commentsPane,sources:sourcesPane,check:checkPane,work:workPane,assist:assistPane})[view]()+'</div>'+
 (view==='mentor'?'<div class="panelFoot">'+icon('step:-1','ChevronUp','Prethodni komentar')+icon('step:1','ChevronDown','Sljedeći komentar')+'<span>'+sortedThreads().length+' '+countLabel(sortedThreads().length,'tema','teme','tema')+'</span>'+soft('newComment',mentor?'Komentar':'Pitaj mentora','Plus')+'</div>':'');
 if(keep)$('.rightScroll').scrollTop=savedScroll
}
const taskLabel={open:'Za doradu',review:'Čeka pregled',done:'Riješeno'};
const sortedThreads=()=>scopeThreads().filter(c=>filter==='all'||(filter==='done'?c.state==='done':c.state!=='done'));
function commentsPane(){
 const items=scopeThreads(),open=items.filter(t=>t.state!=='done').length;
 const plan=mentor?work.plan:work.shared;
 return '<div class="panelIntro">'+titleRow(mentor?'Komentari':'Mentor',icon('consult','Users','Konzultacije'))+
 (!mentor?'<div class="person"><span class="avatar">'+esc(work.mentor.split(' ').map(x=>x[0]).slice(0,2).join(''))+'</span><span><b>'+esc(work.mentor)+'</b><small>Mentor rada</small></span>'+icon('minutes','NotebookPen','Zapisnici konzultacija')+'</div>':'')+
 btn('plan','<span>Plan dorade</span><b>'+plan.filter(id=>thread(id)?.state!=='done').length+'</b>'+svg('ChevronRight',16),'ClipboardList','planBox')+
 (!mentor&&prefs.scopeMode==='chapter'?quiet('rowParts','Ovo poglavlje · '+esc(short(displayHeads[active]?.name||'Rad',20)),'ListFilter'):'')+
 '<div class="filters">'+[['open','Otvoreno',open],['done','Riješeno',items.length-open],['all','Sve',items.length]].map(([k,t,n])=>btn('filter:'+k,t+' <small>'+n+'</small>','',filter===k?'on':'')).join('')+'</div></div>'+
 '<div class="threads">'+(sortedThreads().map(card).join('')||empty('Nema komentara u ovom prikazu.'))+'</div>'
}
function card(c){
 const a=c.anchors[0],h=a&&headingOf(resolve(a.pid)),linked=c.anchors.length>1;
 const ok=!a||!!anchorRange(a);let reply=c.replies.at(-1);
 return `<section class="thread ${c.kind} ${selected===c.id?'active':''}" data-thread="${c.id}">
 <div class="flex between"><button data-act="jump:${c.id}" class="cardLabel"><i class="num">${c.id}</i> ${labels[c.kind]} <small>· ${esc(h?.textContent||'Rad')}</small></button>
 ${mentor?icon('pin:'+c.id,'Bookmark',work.plan.includes(c.id)?'Ukloni iz plana':'Dodaj u plan','tiny '+(work.plan.includes(c.id)?'gold':'')):icon('talk:'+c.id,'Ellipsis','Otvori razgovor '+c.id,'tiny')}</div>
 ${a?btn('jump:'+c.id,esc(short(a.quote,75)),'','snippet'):''}
 ${ok?'':'<small class="amber">Tekst se promijenio · provjeri mjesto</small>'}
 <button data-act="talk:${c.id}" class="feedback">${esc(c.body)}</button>
 ${linked?quiet('links:'+c.id,c.anchors.length+' povezana mjesta','Link2'):''}
 ${reply?btn('talk:'+c.id,'<small>'+esc(reply.role==='student'?'Student':'Mentor')+' · '+esc(short(reply.text,65))+'</small>','','previewReply'):''}
 <div class="cardFoot">${quiet('talk:'+c.id,'Odgovori','MessageCircle')}
 ${c.state==='review'?quiet('proof:'+c.id,mentor?'Pregledaj':'Čeka pregled','Clock'):mentor?quiet('resolve:'+c.id,c.state==='done'?'Otvori':'Riješi','CircleCheck'):c.state==='done'?'<small>Riješeno</small>':work.revising===c.id?quiet('proof:'+c.id,'Pošalji doradu','Send'):quiet('revise:'+c.id,'Doradi','PenLine')}</div>
 </section>`
}
function sourcesPane(){
 const uses=s=>{const count=$$('[data-cite]',ed).filter(n=>n.dataset.cite===s.id).length;return count+' '+countLabel(count,'navod','navoda','navoda')};
 const list=work.sources.map(s=>`<section class="source"><small>${esc(s.type||'Izvor')} · ${uses(s)}</small><h4>${esc(s.name)}</h4><p>${esc(s.who)} · ${esc(s.year)}</p><div class="flex between">${editable()?quiet('citation:'+s.id,'Umetni navod','AtSign'):''}${quiet('source:'+s.id,'Detalji','ChevronRight')}</div></section>`).join('');
 return titleRow('Izvori',editable()?icon('source','Plus','Dodaj izvor'):'')+row('citationStyle','Quote','Stil citiranja',citeStyle().toUpperCase())+(editable()?'<div class="stack">'+primary('source','Novi izvor','Plus')+soft('bibliography','Uskladi literaturu','Library')+quiet('importBib','Uvezi BibTeX ili RIS','FileUp')+'</div>':'')+'<div class="sources">'+(list||empty('Još nema spremljenih izvora.'))+'</div>'
}
function workPane(){
 const a=mentor?['assignment','rules','plan','history','minutes','compare','export']:['works','lekta','facts','rules','structure','planner','history','changes','compare','origin','minutes','templates','export','submit','visibility'];
 return titleRow('Rad')+'<div class="innerTitle">'+esc(work.name)+'</div>'+(!mentor&&work.lastPlace&&ed.contains(resolve(work.lastPlace))?entry('resume','BookmarkCheck','Nastavi gdje si stao/la',short(currentText(work.lastPlace))):'')+a.map(commandRow).join('')
}
function assistPane(){
 return titleRow('Pomoćnik')+(setup().instructions?infoBox('Uputa nastavnika',setup().instructions):'')+note('Smjernice iz tvoje strukture i teksta. Pišeš vlastitim riječima.')+infoBox(displayHeads[active]?.name||'Rad',promptFor(displayHeads[active]?.name))+['outline','seams','terms','shape','readAloud','helpWriting','holes','notes','defense','timer'].map(commandRow).join('')
}
function refresh(reset=false){
 hide();looks();renderTop();renderTools();renderMast();
 if(reset){ed.innerHTML=work.html;drawExerciseImages(ed);selection=null}
 indexDoc();renderLeft();renderRight();bottom();layoutPages();schedulePins();if(reset)scrollBox.scrollTop=0
}
function setActive(i){
 if(i<0||i===active)return;active=i;
 $$('.chapter').forEach((n,j)=>n.classList.toggle('current',i===j));
 setSubVisibility();if(tab==='assist'||tab==='mentor'&&prefs.scopeMode==='chapter')renderRight()
}
function track(){
 const sr=scrollBox.getBoundingClientRect();let i=0;
 displayHeads.forEach((v,j)=>{if(v.n.getBoundingClientRect().top<=sr.top+100)i=j});
 if(scrollBox.scrollTop>0&&scrollBox.scrollTop+scrollBox.clientHeight>=scrollBox.scrollHeight-4)i=displayHeads.length-1;
 setActive(i)
}

