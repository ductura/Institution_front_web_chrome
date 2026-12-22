"use strict";
function done(msg='',full=true,refocus=false){
 closeModal(refocus);if(save()){if(msg)toast(msg)}else toast('Izmjena je u memoriji. Preuzmi kopiju rada.');if(full)refresh();else renderRight(true)
}
function run(a,id,more){
 $('#bubble').hidden=true;
 // Only false means unhandled. A validation warning can return undefined.
 if(reviewAction(a,id,more)!==false||editAction(a,id,more)!==false)return;
 switch(a){
 case 'close':closeModal();break;
 case 'hide':hide();break;
 case 'left':closeModal(false);if(focusMode){focusMode=false;looks()}toggleLeft();break;
 case 'right':closeModal(false);if(id||shortside())openRight(id);else{prefs.hideRight=!prefs.hideRight;looks();renderTop();save()}break;
 case 'go':jump(id);break;
 case 'resume':jump(work.lastPlace,true);break;
 case 'role':toggleRole();break;
 case 'keyboard':ed.blur();document.body.classList.remove('typing');dock();break;
 case 'startWriting':if(editable()){if(!selection&&work.lastPlace&&ed.contains(resolve(work.lastPlace)))return jump(work.lastPlace,true);if(!selection){let h=displayHeads[active];if(h)return jump(h.id,true)}restoreRange();keepCursor()}else if(work.frozen)receipt();break;
 case 'mode':{
  closeModal(false);if(id==='compare')return compare();if(id==='replay')return replay();
  if(id==='review'){mode='write';refresh();openRight('check');break}
  if((id==='write'||work.frozen&&id==='read')&&tab==='check'){const next=experience.writingPanel(panelLayout().right.map(panelId).filter(Boolean));if(next)tab=samplePanelId(next);else prefs.hideRight=true;}mode=work.frozen&&id==='write'?'read':id;ed.blur();refresh();break}
 case 'focus':closeModal(false);hide();focusMode=!focusMode;looks();renderTop();renderTools();schedulePins();if(editable()&&selection)restoreRange();break;
 case 'zoom':prefs.scale=+id?clamp(prefs.scale+(+id),85,170):100;looks();renderTools();bottom();save();schedulePins();break;
 case 'theme':prefs.theme=prefs.theme==='dark'?'light':'dark';looks();save();break;
 case 'commands':case 'addons':palette();break;
 case 'works':listWorks();break;
 case 'newWork':case 'editWork':newWorkDialog(a==='editWork');break;
 case 'startWork':startWork();break;
 case 'openWork':openWork(id);break;
 case 'newDemo':{const d=example();state.works.unshift(d);openWork(d.id);break}
 case 'duplicate':{
  const w={...blank(work.name+' · kopija',work.profile,work.kind),author:work.author,mentor:work.mentor,html:work.html,sources:structuredClone(work.sources),styles:{...work.styles},fields:{...work.fields},pattern:work.pattern,due:work.due};
  state.works.unshift(w);openWork(w.id);break}
 case 'structure':structureDialog();break;
 case 'addStructure':addStructure();break;
 case 'lekta':if(!mentor)lektaDialog();break;
 case 'cover':coverDialog();break;
 case 'rules':rulesDialog();break;
 case 'assignment':assignment();break;
 case 'chooseAssignment':chooseAssignment();break;
 case 'selectAssignment':assignment(byProfile(val('teachProfile')),val('teachKind'));break;
 case 'storeAssignment':storeAssignment();break;
 case 'facts':show('Podaci o radu',infoBox(work.name,work.author+'\n'+work.mentor+'\n'+types[work.kind]+(work.due?'\nRok · '+work.due:''))+infoBox(profile().label,school(profile()).n)+(editable()?commandRow('editWork'):'')+rows('rules history visibility'));break;
 case 'page':pageForm();break;
 case 'storePage':{
  const size=+val('sizePrint'),spacing=+val('spacePrint'),margins=[0,1,2,3].map(i=>+val('margin'+i)),font=val('fontPrint');
  if(!font||size<7||size>32||spacing<1||spacing>3||margins.some(m=>m<.4||m>6))return warn('Provjeri font, veličinu (7–32), prored (1–3) i margine (0,4–6 cm).');
  work.styles={size,spacing,margins,font,justify:val('alignPrint')==='both'};done('Postavke izvoza su spremljene.',true,true);break}
 case 'defaultPage':work.styles={};done('Vraćene su početne vrijednosti profila.',true,true);break;
 case 'saveState':show('Spremanje',infoBox(conflict?'Izmjene iz druge kartice':memoryOnly?'Spremanje nije dostupno':'Na ovom uređaju',memoryOnly?'Preuzmi dokument prije zatvaranja.':(work.saved?'Zadnja izmjena · '+work.saved+'. ':'')+'Ogledni rad ostaje u ovoj kartici do zatvaranja. Preuzmi kopiju ako želiš zadržati izmjene.')+rows('history export visibility'));break;
 case 'visibility':show('Što vidi mentor?',infoBox('Zajedničko','Tekst rada, naslov, autor, izvori, razgovori, poslane verzije, podijeljeni plan i zapisnici.')+infoBox('Osobno','Studentove bilješke, isječci, osobni plan, ciljevi i lokalne kopije ostaju izvan mentorskog prikaza. Mentor ima svoju bilješku.')+note('U ovom su primjeru obje uloge dostupne na istom uređaju. Razdvajanje je vizualno. Nema prijave, stvarnog slanja ni mrežne sinkronizacije. Koristi ogledne podatke.')+commandRow('role'));break;
 case 'about':show('Ductura · ogledni rad',infoBox('Vježba u ovoj kartici','Izmjene ostaju u ovoj kartici do zatvaranja. Predaja i komentari su simulirani. Preuzmi kopiju za trajno čuvanje.')+'<a href="./student/moji-radovi">Povratak na Moje radove</a>'+infoBox('Počni vlastiti rad','Odaberi fakultet, vrstu rada i temu. Potvrdi naslove i upiši svoj tekst. Tipka / otvara alate, a @ izvore na početku riječi.')+infoBox('Isprobaj mentorski pregled','U prikazu mentora označi rečenicu i dodaj komentar. Zatim se vrati studentu, odgovori i pošalji doradu.')+note('Privatni lokalni prototip sa sintetičkim radom. Podaci se čuvaju u pregledniku. Koristi samo ogledne podatke.')+(mentor?'':primary('newWork','Novi rad','Plus'))+rows('role visibility shortcuts settings rules'));break;
 case 'shortcuts':show('Prečaci',[['Ctrl / ⌘ K','Svi alati'],['Ctrl / ⌘ F','Pronađi u radu'],['Ctrl / ⌘ S','Spremi radnu kopiju'],['Ctrl / ⌘ B, I, U','Oblikovanje'],['Ctrl / ⌘ Z, ⇧ Z','Poništi i ponovi'],['Alt + M','Komentar'],['Alt + F','Fokus'],['/ ili @','Alati ili navod na početku riječi'],['Esc','Zatvori ploču ili fokus']].map(([x,y])=>infoBox(x,y)).join(''));break;
 case 'settings':settings();break;
 case 'panels':myPanels();break;
 case 'savePanels':storePanels();break;
 case 'resetPanels':showPanelConfig(true);break;
 case 'storeSettings':{
  Object.assign(prefs,{theme:val('themeUI'),paper:val('paperUI'),font:val('fontUI'),line:+val('lineUI'),scale:+val('scaleUI'),layout:val('layoutUI')});
  for(const x of $$('#modal input[id^="set"]'))prefs[x.id.slice(3)]=x.checked;done('Prikaz je prilagođen.');break}
 case 'custom':show('Prilagodi alate',note('Odaberi alate za traku iznad rada. Na mobitelu se pri pisanju pojavljuje zasebna traka.')+'<div class="grid2">'+Object.entries(toolsMap).filter(([k])=>!['undo','redo'].includes(k)).map(([k,v])=>checkbox('tool-'+k,v[1],prefs.toolbar.includes(k))).join('')+'</div>'+footer('storeCustom','Primijeni','Check','defaultCustom','Vrati početno'));break;
 case 'storeCustom':case 'defaultCustom':prefs.toolbar=a==='storeCustom'?$$('#modal input:checked').map(e=>e.id.slice(5)):initial().prefs.toolbar;done();break;
 case 'stats':stats();break;
 case 'outline':case 'seams':case 'terms':case 'holes':case 'defense':case 'helpWriting':explain(a);break;
 case 'scope':explain(id,more);break;
 case 'notes':notes();break;
 case 'storeNotes':work.notes=val('notepad');if(displayHeads[active])work.chapterNotes[displayHeads[active].id]=val('chapterNote');done('Bilješke su spremljene.',false);break;
 case 'private':if(mentor)show('Bilješke mentora',field('private','Vidljivo u mentorskom prikazu',work.privateNote,'','area')+footer('storePrivate','Spremi','Check'));break;
 case 'storePrivate':if(mentor){work.privateNote=val('private');done('Bilješka je spremljena.',false)}break;
 case 'planner':planner();break;
 case 'storePlanner':{
  if(+val('goal')<1||+val('goal')>100000||!Number.isInteger(+val('goal')))return warn('Unesi dnevni cilj od 1 do 100 000 riječi.');
  work.thesis=val('thesis');work.hypotheses=val('hypotheses');work.targets={};work.milestones={};
  for(let h of displayHeads){const goal=+val('goal-'+h.id);if(goal>0)work.targets[h.id]=Math.round(goal);if(val('date-'+h.id))work.milestones[h.id]=val('date-'+h.id)}
  work.goal=+val('goal');work.personalDue=val('due');work.todos.forEach((t,i)=>t.done=$('#todo'+i).checked);
  work.todos.push(...val('newTodo').split('\n').map(n=>n.trim()).filter(Boolean).map(name=>({name,done:false})));done('Plan je spremljen.');break}
 case 'library':library();break;
 case 'media':{
  const n=$$('figure,table,pre,[data-foot],.formula',ed)[+id];if(n.dataset.foot&&editable())return editAction('editFoot',String($$('[data-foot]',ed).indexOf(n)));
  closeModal(false);hide();scrollToNode(n);break}
 case 'stash':simpleDialog('Osobni isječak','Tekst isječka','storeStash',picked()||currentBlock()?.textContent||'','','area');break;
 case 'storeStash':if(!val('simple'))return warn('Dodaj tekst isječka.');work.stash.unshift({text:val('simple'),label:'Isječak',date:now()});done('Isječak je spremljen.',false);break;
 case 'useStash':show('Isječak',infoBox(work.stash[+id].label,work.stash[+id].text)+(editable()?footer('pasteStash:'+id,'Umetni','Plus'):'')+quiet('library','Svi isječci','ArrowLeft'));break;
 case 'pasteStash':insertText(work.stash[+id].text,'Umetnut isječak');break;
 case 'removeStash':case 'unbookmark':(a==='removeStash'?work.stash:work.bookmarks).splice(+id,1);save();library();break;
 case 'origin':show('Izmjene i podrijetlo',note('Kratak lokalni zapis radnji. Ne bilježi pritiske tipki i ne utvrđuje autorstvo.')+work.trace.map(t=>infoBox(t.at,t.action+' · '+fmt(t.length)+' znakova')).join('')+(work.diary.map(([d,t])=>infoBox(d,t)).join('')||empty('Nema drugih zabilježenih radnji.')));break;
 case 'timer':timerDialog();break;
 case 'startTimer':{
  let n=+val('minutes');if(n<1||n>180)return warn('Odaberi između 1 i 180 minuta.');
  deadline=Date.now()+n*60000;timerId=setInterval(tick,1000);tick();focusMode=$('#focusOn').checked;closeModal(false);refresh();if(editable())restoreRange();break}
 case 'endTimer':clearTimer();focusMode=false;closeModal(false);refresh();break;
 case 'templates':show('Predlošci komentara',state.phrases.map(([t,h])=>infoBox(t,h)).join('')+(mentor?field('label','Naziv')+field('text','Tekst predloška','','','area')+footer('addTemplate','Spremi','Check'):note('Primjeri pitanja koja mentor može postaviti uz odlomak.')));break;
 case 'addTemplate':if(!val('label')||!val('text'))return warn('Popuni oba polja.');state.phrases.push([val('label'),val('text')]);save();run('templates');break;
 case 'source':sourceDialog(id);break;
 case 'citationStyle':show('Stil citiranja',infoBox('Oznaka profila',profile().r.recommendedCitation||'Nije zadana')+(editable()?select('citeMode','Oblik novih navoda',styles,citeStyle())+checkbox('refreshCites','Uskladi i postojeće povezane navode')+note('Promjena povezanih navoda zamjenjuje i ručne prilagodbe tih navoda. Oblici su ogledni. Provjeri rad prema službenim uputama.')+footer('saveCites','Primijeni','Check'):infoBox('Rad',styles[citeStyle()])));break;
 case 'saveCites':work.citation=val('citeMode');if($('#refreshCites').checked){beforeAction();for(let x of $$('[data-cite]',ed)){let s=work.sources.find(s=>s.id===x.dataset.cite);if(s)x.textContent=citeText(s,x.dataset.pageNo)}changed('Usklađeni navodi',true)}done('Stil citiranja je postavljen.');break;
 case 'find':case 'search':searchTerm=id||picked();showBook();break;
 case 'findHit':case 'replace':{
  const r=findings[+id];if(!r)return;
  if(a==='replace'){const repl=val('replaceWith');selection=r;insertText(repl,'Zamjena teksta');findings=[];showBook();$('#replaceWith').value=repl}
  else{closeModal(false);hide();putRange(r);scrollToNode(r,120);findings=[];schedulePins()}break}
 case 'copy':{const s=picked()||printable().innerText||asText(printable().innerHTML);navigator.clipboard?.writeText(s).then(()=>{closeModal(false);toast('Tekst je kopiran.')}).catch(()=>copyFallback(s));if(!navigator.clipboard)copyFallback(s);break}
 case 'export':show('Izvoz rada',infoBox(work.name,form().font+' · '+form().size+' pt · prored '+num(form().spacing))+entry('docx','FileDown','Word dokument','DOCX · naslovi, slike, tablice i fusnote')+entry('print','Printer','Ispis i PDF','Spremi kao PDF u prozoru za ispis. Isključi zaglavlja i podnožja preglednika.')+entry('txt','FileText','Običan tekst','TXT')+rows('copy page')+note('Komentari, osobne bilješke, isječci i povijest ostaju izvan dokumenta. Neki preglednici ne prikazuju brojeve stranica. Provjeri prijelome i navode u završnoj datoteci. Za ispis iz Worda preuzmi DOCX.'));break;
 case 'docx':exportDoc();break;
 case 'txt':download(asText(printable().innerHTML)+'\n'+$$('[data-foot]',ed).map((n,i)=>(i+1)+'. '+n.dataset.foot).join('\n'),'.txt','text/plain;charset=utf-8');closeModal();break;
 case 'print':pagePrint();break;
 case 'readAloud':voicePanel();break;
 case 'speak':voiceStart(id);break;
 case 'speechPause':if(speechSynthesis.paused)speechSynthesis.resume();else speechSynthesis.pause();voicePanel();break;
 case 'speechEnd':speechSynthesis.cancel();closeModal(false);break;
 case 'askVariant':discussVariant();break;
 case 'changes':case 'prevChange':case 'nextChange':draftDiff(a==='changes'?0:a==='nextChange'?1:-1);break;
 case 'shape':shape();break;
 case 'rowParts':rowPartsDialog();break;
 case 'applyRows':prefs.subMode=val('subMode');prefs.scopeMode=val('scopeMode');prefs.chapterCount=$('#rowWords').checked;prefs.hideFlags=!$('#rowFlags').checked;prefs.hidePercent=!$('#rowPercent').checked;prefs.rowBar=$('#rowBar').checked;done();break;
 case 'dictate':show('Diktiranje',note('Za unos glasom na mobitelu dodirni mikrofon na tipkovnici. Ako pokreneš prepoznavanje u pregledniku, zvuk se može obraditi izvan uređaja. Koristi samo ogledni sadržaj.')+((window.SpeechRecognition||window.webkitSpeechRecognition)?primary('startVoice','Pokreni u pregledniku','Mic'):infoBox('Prepoznavanje nije dostupno','Upotrijebi diktiranje na svojoj tipkovnici.')));break;
 case 'startVoice':startVoice();break;
 case 'putVoice':insertText(val('transcript'),'Glasovni unos');break;
 default:toast('Za ovu je radnju potreban način pisanja.')
 }
}
function copyFallback(t){show('Kopiraj tekst',field('manualCopy','Označi i kopiraj',t,'','area'));$('#manualCopy').select()}
function startVoice(){
 const Rec=window.SpeechRecognition||window.webkitSpeechRecognition;speechRec=new Rec();speechRec.lang='hr-HR';
 show('Diktiranje',field('transcript','Prepoznati tekst','','Slušam…','area')+footer('putVoice','Umetni','Plus'));
 speechRec.onresult=e=>{if($('#transcript'))$('#transcript').value=e.results[0][0].transcript};
 speechRec.onerror=()=>{if($('#transcript'))warn('Diktiranje nije dostupno. Provjeri mikrofon ili koristi tipkovnicu.')};speechRec.start()
}

document.addEventListener('pointerdown',e=>{
 const button=e.target.closest('button');
 if(!modal.open&&button)captureRange();
 if(button&&button.closest('#tools,#bubble,#dock,#bottom [data-act="lekta"]')&&document.activeElement===ed)e.preventDefault()
});
// Finish a deliberate tap before iOS synthesizes a click on the rebuilt dock.
$('#dock').addEventListener('touchend',e=>{
 const button=e.target.closest('#dock [data-act="keyboard"]');
 if(!button||!e.cancelable||e.touches.length||e.changedTouches.length!==1)return;
 const {clientX,clientY}=e.changedTouches[0];
 if(!button.contains(document.elementFromPoint(clientX,clientY)))return;
 e.preventDefault();
 run('keyboard')
},{passive:false});
document.addEventListener('click',e=>{
 if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)closeModal();return}
 const b=e.target.closest('[data-act]');if(!b||ed.contains(b))return;
 run(...b.dataset.act.split(':'))
});
modal.addEventListener('cancel',e=>{e.preventDefault();closeModal()});
modal.addEventListener('close',()=>{if(!modal.open){speechRec?.abort();speechRec=null;findings=[];schedulePins()}});
modal.addEventListener('input',e=>{
 switch(e.target.id){
 case 'toolQuery':filterPalette();break;
 case 'sourceSearch':for(const b of $$('#citeList button'))b.hidden=!plain(b.textContent).includes(plain(val('sourceSearch')));break;
 case 'scaleUI':$('#scaleValue').textContent=val('scaleUI')+' %';break;
 case 'school':matchProfiles();break;
 case 'teachSchool':facultyOptions();break;
 case 'topic':newPreview();break;
 case 'needle':doSearch();break;
 case 'pageNo':{const s=work.sources.find(x=>x.id===$('#modal .foot .primary').dataset.act.split(':')[1]);if(s)$('#citeValue').value=citeText(s,val('pageNo'));break}
 }
});
modal.addEventListener('change',e=>{
 switch(e.target.id){
 case 'kind':matchProfiles();break;
 case 'teachKind':facultyOptions();break;
 case 'slot':case 'device':showPanelConfig();break;
 case 'profile':case 'pattern':newPreview();break;
 case 'structureType':sectionChoices();break;
 case 'where':commentPreview();break;
 case 'from':case 'to':showDiff();break;
 case 'template':if(val('template'))$('#msg').value=state.phrases[+val('template')][1];break
 }
});
for(const f of ['importDoc','uploadImage','uploadBib'])$('#'+f).onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file||!editable())return;
 const prev=work;
 try{
  if(f==='uploadImage'){
   if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>12e6)throw Error('Odaberi PNG, JPEG ili WebP do 12 MB.');
   const img=await createImageBitmap(file),can=document.createElement('canvas'),s=Math.min(1,1280/Math.max(img.width,img.height));
   can.width=Math.round(img.width*s);can.height=Math.round(img.height*s);
   const ctx=can.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,can.width,can.height);ctx.drawImage(img,0,0,can.width,can.height);img.close();
   imageData={src:can.toDataURL('image/jpeg',.78),width:can.width,height:can.height};
   if(prev!==work||!editable())return;
   show('Umetni sliku',field('caption','Opis i izvor ispod slike')+field('alt','Alternativni tekst')+footer('putImage','Umetni','Image'));
   can.className='exercise-image';can.setAttribute('aria-hidden','true');
   modal.querySelector('.modalBody').prepend(can);return
  }
  let text=await fileText(file);if(prev!==work||!editable())return;
  if(!text.trim()||text.length>250000)throw Error('Odaberi dokument s tekstom do 250 000 znakova.');
  if(f==='uploadBib'){
   const known=new Set(work.sources.map(s=>plain(s.name+s.year)));
   imported=parseBib(text).filter(s=>{const key=plain(s.name+s.year);if(known.has(key))return false;known.add(key);return true});
   show('Uvoz izvora',note('Pojednostavnjeni uvoz. Pregledaj autora, godinu i naslov svakog zapisa.')+
   (imported.length?imported.map(s=>infoBox(s.name,s.who+' · '+s.year)).join('')+footer('bibOk','Uvezi · '+imported.length,'Plus'):empty('Nema novih prepoznatih zapisa. Učitaj jednostavni BibTeX, RIS ili retke oblika Autor, Godina, Naslov odvojene točkom sa zarezom.')))
  }else{
   importedText=text;show('Uvezi tekst',infoBox(file.name,fmt(words(text))+' riječi')+'<blockquote>'+esc(short(text,550))+'</blockquote>'+note('Umetnut će se običan tekst ispod odabranog odlomka. Oblikovanje, tablice i slike se ne prenose. Uvoz će ostati zabilježen.')+footer('confirmImport','Umetni tekst','FileUp'))
  }
 }catch(err){show('Uvoz nije uspio',note(esc(err.message||'Provjeri format i veličinu datoteke.')))}
};
document.addEventListener('keydown',e=>{
 if(e.isComposing||composing)return;
 const key=e.key.toLowerCase(),ctrl=e.metaKey||e.ctrlKey;
 if(modal.open){
  if(key==='enter'&&e.target.id==='toolQuery'){e.preventDefault();$('#allTools section:not([hidden]) button:not([hidden])')?.click()}
  else if(key==='enter'&&e.target.matches('input:not([type=checkbox])')&&!e.target.matches('#school,#needle,#sourceSearch')){e.preventDefault();$('#modal .foot .primary')?.click()}
  return
 }
 if(key==='escape'){
  if(overlay)hide();else if(!$('#bubble').hidden)$('#bubble').hidden=true;else if(focusMode)run('focus');else if(mode!=='write')run('mode','write');else ed.blur();return
 }
 let action=ctrl?({k:'commands',f:'find',s:'save'})[key]:e.altKey?({m:'newComment',f:'focus'})[key]:null;
 if(editable()&&document.activeElement===ed&&ctrl)action=action||({z:e.shiftKey?'redo':'undo',y:'redo',b:'bold',i:'italic',u:'underline'})[key];
 if(action){e.preventDefault();captureRange();if(action==='save'){if(!mentor){saveSnapshot('Ručna kopija');persist();if(!memoryOnly)toast('Kopija je spremljena.')}}else run(action);return}
 if(!editable()||document.activeElement!==ed||ctrl||e.altKey)return;
 captureRange();
 if(['@','/'].includes(key)&&selection?.collapsed){
  const n=selection.startContainer,prev=n.nodeType===3?n.textContent.slice(0,selection.startOffset).at(-1):'';
  if(!prev||/\s/.test(prev)){e.preventDefault();showQuickKey(key);return}
 }
 if(key==='tab'){
  const td=getSelection().anchorNode?.parentElement?.closest('td,th');
  if(td){const all=$$('td,th',td.closest('table')),next=all[all.indexOf(td)+(e.shiftKey?-1:1)];if(next){e.preventDefault();putRange(atNode(next))}}
 }
});
function showQuickKey(key){
 if(key==='@')citation();else palette();
 $('.modalBody').insertAdjacentHTML('beforeend',quiet('char:'+key,'Upiši znak '+key,'Type'))
}
ed.addEventListener('input',e=>{if(manual||composing)return;captureRange();changed();keepCursor()});
ed.addEventListener('beforeinput',e=>{
 if(manual||composing)return;
 if(e.inputType==='historyUndo'||e.inputType==='historyRedo'){e.preventDefault();undo(e.inputType==='historyRedo')}
 else if(['insertParagraph','insertLineBreak','deleteByCut'].includes(e.inputType))beforeAction()
});
ed.addEventListener('compositionstart',()=>{composing=true});
ed.addEventListener('compositionend',()=>{composing=false;captureRange();changed();keepCursor()});
ed.addEventListener('paste',e=>{
 e.preventDefault();if(!editable())return;
 captureRange();const text=e.clipboardData.getData('text/plain');if(!text)return toast('Za sliku odaberi Umetni → Slika.');
 if(text.length>250000)return toast('Za primjer odaberi tekst do 250 000 znakova.');
 insertText(text,'Zalijepljen tekst');trace('Lijepljenje',text.length)
});
ed.addEventListener('drop',e=>{e.preventDefault();toast('Upotrijebi Umetni za sliku ili tekst iz datoteke.')});
ed.addEventListener('click',e=>{
 const a=e.target.closest('a,sup[data-foot],[data-hole]');if(!a)return;
 e.preventDefault();captureRange();
 if(a.dataset.cite)sourceDialog(a.dataset.cite);
 else if(a.dataset.xref)jump(a.dataset.xref);
 else if(a.dataset.foot){if(editable())editAction('editFoot',String($$('[data-foot]',ed).indexOf(a)));else show('Fusnota',infoBox(a.textContent,a.dataset.foot))}
 else if(a.dataset.hole&&editable())editAction('fill',String($$('[data-hole]',ed).indexOf(a)));
 else if(safeURL(a.href))show('Poveznica','<a class="sourceLink" href="'+esc(a.href)+'" target="_blank" rel="noopener noreferrer">'+esc(a.href)+'</a>')
});
$('#mast').addEventListener('dblclick',e=>{if(e.target.id==='paperTitle'&&editable())newWorkDialog(true)});
ed.addEventListener('focus',()=>{if(editable()){document.body.classList.add('typing');dock()}});
ed.addEventListener('blur',()=>{document.body.classList.remove('typing');dock();if(saveDue)persist()});
let popTimer,resizeTimer;
document.addEventListener('selectionchange',()=>{
 if(modal.open||composing)return;
 clearTimeout(popTimer);
 if(captureRange()){
  if(!mentor&&document.activeElement===ed&&selection.collapsed){
   const b=currentBlock();setActive(displayHeads.findIndex(h=>h.n===headingOf(b)));
   if(b&&editable())work.lastPlace=b.id
  }
  updateTools();if(!selection.collapsed)popTimer=setTimeout(popSelection,260);else $('#bubble').hidden=true}
});
scrollBox.addEventListener('scroll',()=>{$('#bubble').hidden=true;track()},{passive:true});
function fitView(){
 const v=window.visualViewport,s=document.documentElement.style;if(v&&v.scale<1.1){s.setProperty('--vvh',v.height+'px');s.setProperty('--vvTop',v.offsetTop+'px');s.setProperty('--modalBottom',Math.max(0,innerHeight-v.height-v.offsetTop)+'px')}
 if(small()&&!modal.open&&document.activeElement===ed)keepCursor();schedulePins()
}
window.visualViewport?.addEventListener('resize',fitView);window.visualViewport?.addEventListener('scroll',fitView);
window.addEventListener('resize',()=>{if(overlay&&!narrow())hide();clearTimeout(resizeTimer);resizeTimer=setTimeout(fitView,60)});
window.addEventListener('pagehide',()=>{if(saveDue)persist()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&saveDue)persist()});
window.addEventListener('storage',e=>{
 if(e.key===KEY){conflict=memoryOnly=true;statusLabel();toast('Dokument se promijenio u drugoj kartici. Prije nastavka spremi kopiju i osvježi prikaz.')}
});
if(window.ResizeObserver){
 const resize=new ResizeObserver(schedulePages);
 resize.observe($('#paper'));resize.observe(ed)
}
try{document.execCommand('defaultParagraphSeparator',false,'p')}catch{}
matchMedia('(max-width:'+experience.breakpoints.grid+'px)').addEventListener('change',()=>{if(!mentor){tab=panelLayout().right[0];hide();renderLeft();renderRight()}});

tab=panelLayout().right[0];refresh(true);work.html=ed.innerHTML;
if(work.today!==iso()){work.startWords=totalWords();work.today=iso();progress()}
try{if(!sessionStorage.getItem(KEY))save()}catch{memoryOnly=true}
statusLabel(undefined,true)
fitView();document.fonts.ready.then(schedulePages);window.speechSynthesis?.getVoices();
