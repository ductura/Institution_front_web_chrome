"use strict";
const cmds={...toolsMap,shape:['ChartNoAxesColumn','Duljina rečenica'],changes:['GitCompare','Izmjene od zadnje predaje'],prevChange:['ArrowLeft','Prethodna izmjena'],nextChange:['ArrowRight','Sljedeća izmjena'],rowParts:['ListTree','Sadržaj i komentari'],unlink:['Unlink2','Ukloni poveznicu'],panels:['LayoutGrid','Prilagodi panele'],
 works:['Folders','Moji radovi'],newWork:['FilePlus2','Novi rad'],editWork:['PencilLine','Naslov i profil'],duplicate:['CopyPlus','Napravi radnu kopiju'],facts:['FileText','Podaci o radu'],rules:['GraduationCap','Zahtjevi fakulteta i nastavnika'],assignment:['ClipboardPenLine','Upute nastavnika'],page:['FileText','Oblik stranice'],chapter:['Plus','Novo poglavlje'],order:['ListOrdered','Redoslijed poglavlja'],planner:['Target','Cilj, rokovi i zadaci'],history:['History','Povijest rada'],compare:['Columns2','Usporedi predaje'],origin:['FileClock','Izmjene i podrijetlo'],minutes:['NotebookPen','Zapisnici konzultacija'],templates:['BookCopy','Predlošci komentara'],export:['FileDown','Izvoz rada'],submit:['Send','Predaja rada'],visibility:['Eye','Što vidi mentor?'],outline:['ScanText','Prve rečenice'],seams:['Waypoints','Prijelazi u tekstu'],terms:['WholeWord','Česti pojmovi'],helpWriting:['Lightbulb','Smjernice za pisanje'],holes:['SquarePen','Mjesta za dopunu'],notes:['NotebookPen','Moje bilješke'],defense:['Speech','Priprema za obranu'],timer:['Timer','Vrijeme za pisanje'],plan:['ClipboardCheck','Plan dorade'],style:['Type','Stil i poravnanje'],xref:['Hash','Unakrsna uputnica'],inline:['Sigma','Formula unutar retka'],chem:['FlaskConical','Kemijska formula'],pageBreak:['SeparatorHorizontal','Prijelom stranice'],toc:['ListTree','Sadržaj'],cover:['BookText','Naslovnica'],part:['Blocks','Dijelovi rada'],importDoc:['FileUp','Uvezi Word ili tekst'],bank:['BookMarked','Vlastite fraze'],variant:['CopyPlus','Varijante odlomka'],stash:['BookmarkPlus','Spremi isječak'],library:['FolderOpen','Prilozi i isječci'],moveUp:['MoveUp','Pomakni odlomak gore'],moveDown:['MoveDown','Pomakni odlomak dolje'],sentenceUp:['ArrowUp','Pomakni rečenicu gore'],sentenceDown:['ArrowDown','Pomakni rečenicu dolje'],toFoot:['Asterisk','Odabir u fusnotu'],transform:['CaseSensitive','Velika i mala slova'],source:['BookOpen','Novi izvor'],bibliography:['Library','Uskladi literaturu'],citationStyle:['Quote','Stil citiranja'],importBib:['FileUp','Uvoz izvora'],bookmark:['Bookmark','Označi mjesto'],settings:['SlidersHorizontal','Prikaz i čitanje'],custom:['LayoutGrid','Prilagodi alate'],about:['CircleHelp','Vodič kroz editor'],shortcuts:['Keyboard','Prečaci'],stats:['ChartNoAxesColumn','Statistika rada'],focus:['Maximize','Fokus'],role:['Eye','Promijeni ulogu'],copy:['Copy','Kopiraj tekst'],rehearsal:['ClipboardCheck','Proba predaje'],replay:['CirclePlay','Reprodukcija predaja'],private:['LockKeyhole','Bilješke mentora'],docx:['FileDown','Preuzmi DOCX'],print:['Printer','Ispis i PDF'],reformat:['Paintbrush','Primijeni oblikovanje'],tables:['Table2','Uredi tablicu'],addons:['Blocks','Dodatni alati'],voice:['AudioLines','Glasovni alati'],
 lekta:['GraduationCap','Lekta'],
 'right:sources':['BookOpen','Izvori'],'right:mentor':['MessagesSquare','Razgovori'],'right:check':['ListChecks','Provjera rada'],'right:assist':['Lightbulb','Pomoćnik'],'mode:read':['BookOpen','Čitanje'],'mode:write':['PenLine','Pisanje']
};
const commandRow=k=>entry(k,cmds[k]?.[0]||'Circle',cmds[k]?.[1]||k);
const rows=a=>a.split(' ').map(commandRow).join('');
const group=(t,keys)=>'<h3>'+t+'</h3><div class="commands">'+rows(keys)+'</div>';
const insertKeys='chapter cite source table image footnote xref link math inline chem code hole chars pageBreak part toc cover importDoc bank';
function palette(add=false){
 let groups=add?[['Dodaj u tekst',insertKeys]]:mentor?[['Pregled','newComment plan history compare replay private templates minutes assignment rules export'],['Čitanje','find copy readAloud settings stats about shortcuts role']]:
 [['Rad','newWork works lekta facts rules history compare export submit rehearsal visibility'],['Pogled','mode:write mode:read right:check focus settings panels custom stats shortcuts about role'],['Uz tekst','find right:mentor newComment plan minutes right:sources right:assist notes library planner timer readAloud'],['Pregled','changes prevChange nextChange outline seams terms holes defense helpWriting origin shape rowParts'],['Dokument','page citationStyle docx print copy duplicate']];
 if(editable()&&!add)groups.splice(1,0,['Pisanje','style structure chapter editWork order bookmark stash variant dictate'],['Umetanje',insertKeys],['Oblikovanje','undo redo bold italic underline strike sub sup list number quote highlight clean unlink tables moveUp moveDown sentenceUp sentenceDown transform toFoot'],['Literatura','importBib bibliography']);
 show(add?'Umetni':'Svi alati',field('toolQuery','Pretraži naredbe','','Upiši naziv alata…','search')+'<div id="allTools">'+groups.map(([t,keys])=>'<section>'+group(t,keys)+'</section>').join('')+'</div><p hidden id="noTools">Nema rezultata.</p>','wide',small()?'':'#toolQuery')
}
function filterPalette(){
 for(const n of $$('#allTools .entry'))n.hidden=!plain(n.textContent).includes(plain(val('toolQuery')));
 for(const n of $$('#allTools section'))n.hidden=!n.querySelector('.entry:not([hidden])');
 $('#noTools').hidden=!!$('#allTools section:not([hidden])')
}
function settings(){
 show('Prikaz i čitanje','<div class="grid2">'+select('themeUI','Sučelje',{dark:'Grafit',light:'Bjelokost'},prefs.theme)+select('paperUI','Papir',{light:'Svijetli',dark:'Tamni'},prefs.paper)+select('fontUI','Pismo za čitanje',['Newsreader','Georgia','Times New Roman','Instrument','Arial'].map(x=>opt(x,x,prefs.font)).join(''))+select('lineUI','Prored na zaslonu',[1.35,1.5,1.67,1.85,2].map(n=>opt(n,num(n),prefs.line)).join(''))+'</div>'+
 '<label class="field"><span>Veličina teksta · <b id="scaleValue">'+prefs.scale+' %</b></span><input id="scaleUI" type="range" min="85" max="170" step="5" value="'+prefs.scale+'"></label>'+
 select('layoutUI','Gustoća panela',{full:'Prostrano',compact:'Zbijeno'},prefs.layout)+
 Object.entries({spell:'Provjera pravopisa preglednika',gutter:'Brojevi komentara uz rub',marks:'Istakni komentirana mjesta',chapterCount:'Broj riječi po poglavlju',typewriter:'Zadrži redak pisanja u sredini',smooth:'Postupno pomicanje',pages:'Prikaži odvojene stranice',pilcrow:'Prikaži znakove odlomaka'}).map(([k,t])=>checkbox('set'+k,t,prefs[k])).join('')+
 note('Ove su postavke za čitanje na zaslonu. Za Word i PDF koristi oblik stranice.')+'<div class="flex wrap">'+soft('custom','Prilagodi alate','LayoutGrid')+(!mentor?soft('panels','Prilagodi panele','PanelRight')+soft('rowParts','Sadržaj i komentari','ListTree'):'')+'</div>'+footer('storeSettings','Primijeni','Check'),'wide')
}
function coverDialog(){
 const fields=editable()?field('placeYear','Mjesto i godina',work.fields.place)+checkbox('includeCover','Uključi naslovnicu pri izvozu',work.fields.cover)+footer('applyCover','Spremi','Check'):
  infoBox(work.fields.cover?'Uključena u izvoz':'Bez zasebne naslovnice',work.fields.place||'');
 show('Naslovnica',infoBox(school(profile()).n,work.author+'\n'+work.name+'\n'+work.mentor)+fields)
}
function pageForm(){
 const f=form(),p=profile();
 const diff=exportDifferences(p,f);
 const detail=diff.length?'Izvoz odstupa od profila · '+diff.map(k=>sfLabels[k]).join(', '):'Postavke za izvoz. Povećanje i pismo za čitanje vrijede samo za zaslon.';
 const rules=infoBox(p.label,detail)+'<details'+(diff.length?' open':'')+'><summary>Pravila profila i preporuke</summary>'+ruleRows(p)+'</details>';
 if(!editable())return show('Oblik stranice',rules+infoBox('Postavke izvoza',f.font+' · '+f.size+' pt · prored '+num(f.spacing)+'\nPoravnanje · '+(f.justify?'obostrano':'lijevo')+'\nMargine od gornje udesno · '+f.margins.map(num).join(' / ')+' cm\nPapir · '+f.paper.map(num).join(' × ')+' cm'));
 show('Oblik stranice',rules+
 '<div class="grid2">'+field('fontPrint','Pismo',f.font)+field('sizePrint','Veličina (pt)',f.size,'','number','step=".5"')+field('spacePrint','Prored',f.spacing,'','number','step=".05"')+select('alignPrint','Poravnanje',{left:'Lijevo',both:'Obostrano'},f.justify?'both':'left')+
 f.margins.map((n,i)=>field('margin'+i,['Gore','Desno','Dolje','Lijevo'][i]+' (cm)',n,'','number','step=".1"')).join('')+'</div>'+
 note('Papir · '+f.paper.map(num).join(' × ')+' cm. Ručne izmjene odnose se na izvoz ovog rada.')+
 footer('storePage','Spremi','Check','defaultPage','Vrati profil'),'wide')
}
function planner(){
 show('Moj plan',field('thesis','Istraživačko pitanje',work.thesis,'','area')+field('hypotheses','Hipoteze ili glavne tvrdnje',work.hypotheses||'','Jedna tvrdnja po retku','area')+'<div class="grid2">'+field('goal','Dnevni cilj u riječima',work.goal,'','number')+field('due','Osobni rok',work.personalDue||work.due,'','date')+'</div>'+
 (work.due?note('Rok nastavnika · '+work.due):'')+
 '<details><summary>Ciljevi i rokovi po poglavljima</summary>'+displayHeads.map(h=>titleRow(h.name)+'<div class="grid2">'+field('goal-'+h.id,'Cilj u riječima',work.targets?.[h.id]||'',h.words+' do sada','number')+field('date-'+h.id,'Rok',work.milestones?.[h.id]||'','','date')+'</div>').join('')+'</details>'+titleRow('Moji zadaci')+work.todos.map((x,i)=>checkbox('todo'+i,x.name,x.done)).join('')+field('newTodo','Novi zadaci, svaki u novom retku','','','area')+footer('storePlanner','Spremi plan','Check'))
}
function stats(){
 const n=totalWords(),raw=fullText();
 show('Statistika rada',infoBox(fmt(n)+' riječi',fmt(raw.length)+' znakova u glavnom tekstu · oko '+Math.ceil(n/210)+' min čitanja · oko '+Math.max(1,Math.ceil(n/300))+' str.')+note('Procjena opsega obuhvaća glavni tekst i bilješke. Naslovi i izdvojena literatura su izuzeti. Točan prijelom provjeri u Wordu.')+displayHeads.map(h=>entry('go:'+h.id,'FileText',h.name,fmt(h.words)+' riječi')).join('')+commandRow('rules'))
}
function explain(which,scope='all'){
 const ps=[...ed.children].filter(n=>n.matches('p,blockquote,div')&&n.textContent.trim()&&!n.dataset.ref&&(scope==='all'||headingOf(n)===displayHeads[active]?.n));
 const sentences=x=>x.match(/[^.!?]+(?:[.!?]+|$)/gu)||[x];
 let html='';
 if(which==='outline')html=ps.map((p,i)=>entry('go:'+p.id,'Pilcrow',sentences(p.textContent)[0],(headingOf(p)?.textContent||'Rad')+' · '+words(p.textContent)+' riječi · '+$$('[data-cite]',p).length+' navoda')).join('');
 if(which==='seams')html=ps.slice(1).map((p,i)=>(scope==='all'&&headingOf(ps[i])===headingOf(p)?'':entry('go:'+p.id,'Waypoints',sentences(ps[i].textContent).at(-1).trim(),sentences(p.textContent)[0].trim()))).join('');
 if(which==='terms'){
  const raw=ps.map(p=>p.textContent).join(' '),abbr=[...new Set(raw.match(/\b[A-ZČĆĐŠŽ]{2,12}\b/g)||[])];
  let counts=Object.create(null);for(const token of raw.toLocaleLowerCase('hr').match(/\p{L}{5,}/gu)||[]){counts[token]=(counts[token]||0)+1}
  html=(abbr.length?infoBox('Pronađene kratice',abbr.join(' · ')):'')+Object.entries(counts).filter(([k,v])=>v>1).sort((a,b)=>b[1]-a[1]).slice(0,35).map(([k,v])=>row('search:'+k,'Search',k,String(v))).join('')
 }
 if(which==='helpWriting'||which==='defense'){
  if(which==='defense')html=infoBox('Objasni vlastitim riječima','Koji je glavni doprinos rada? Što bi promijenio/la da ponavljaš istraživanje?');
  html+=displayHeads.map(h=>entry('go:'+h.id,'Lightbulb',h.name,promptFor(h.name))).join('')
 }
 if(which==='holes')html=$$('[data-hole]',ed).map((n,i)=>entry('fill:'+i,'PencilLine',n.textContent)).join('');
 const tools=['outline','seams','terms'].includes(which)?'<div class="flex wrap">'+(scope==='all'?primary:soft)('scope:'+which+':all',which==='seams'?'Između poglavlja':'Cijeli rad')+(scope==='chapter'?primary:soft)('scope:'+which+':chapter',which==='seams'?'Unutar poglavlja':'Ovo poglavlje')+'</div>':'';
 show(cmds[which][1],tools+(html||empty('Nema stavki za ovaj pregled.')),'wide')
}
function notes(){
 const h=displayHeads[active];show('Moje bilješke',note('Bilješke su privatne u studentskom prikazu. Ne ulaze u izvoz.')+field('notepad','Cijeli rad',work.notes,'','area')+(h?field('chapterNote','Uz poglavlje · '+h.name,work.chapterNotes[h.id]||'','','area'):'')+footer('storeNotes','Spremi','Check'))
}
function library(){
 const media=$$('figure,table,pre,[data-foot],.formula',ed);
 show('Prilozi i isječci',titleRow('U radu')+(media.map((n,i)=>entry('media:'+i,n.matches('table')?'Table2':'Paperclip',n.dataset.foot||short(n.textContent)||n.querySelector('canvas')?.getAttribute('aria-label')||'Slika')).join('')||empty('Još nema priloga.'))+titleRow('Označena mjesta')+
 work.bookmarks.map((x,i)=>'<div class="flex">'+entry('go:'+x.pid,'Bookmark',x.title)+icon('unbookmark:'+i,'X','Ukloni oznaku')+'</div>').join('')+titleRow('Osobni isječci')+work.stash.map((x,i)=>'<div class="flex">'+entry('useStash:'+i,'Copy',short(x.text),x.date+' · '+x.label)+icon('removeStash:'+i,'X','Ukloni isječak')+'</div>').join('')+soft('stash','Dodaj isječak','Plus'))
}
function sourceDialog(id){
 const s=work.sources.find(s=>s.id===id)||{};
 if(!editable())return show('Izvor',infoBox(s.type||'Izvor',refText(s))+(safeURL(s.url)?'<a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">Otvori izvor</a>':''));
 show(s.id?'Uredi izvor':'Novi izvor',select('srcType','Vrsta',Object.fromEntries(['Knjiga','Članak','Mrežna stranica','Poglavlje','Ostalo'].map(x=>[x,x])),s.type||'Knjiga')+field('who','Autor ili ustanova',s.who,'Prezime, Ime')+'<div class="grid2">'+field('shortWho','Kratko ime za navod',s.short,'Prezime')+field('year','Godina',s.year)+'</div>'+field('srcName','Naslov',s.name)+field('publisher','Podaci o izdanju, časopisu ili nakladniku',s.out)+field('url','Poveznica ili DOI kao URL',s.url,'https://')+field('manualCite','Ručni oblik navoda',s.custom)+
 note('Unosi provjereni izvor. Editor oblikuje radni navod, bibliografske podatke provjeri osobno.')+footer('saveSource:'+(id||''),'Spremi izvor','Check'),'wide')
}
function citation(id){
 const s=work.sources.find(z=>z.id===id);if(!s)return show('Umetni navod',field('sourceSearch','Traži među izvorima','','Ime, godina ili naslov…','search')+'<div id="citeList">'+work.sources.map(s=>entry('citation:'+s.id,'BookOpen',s.name,s.who+' · '+s.year)).join('')+'</div>'+soft('source','Dodaj izvor','Plus')+quiet('importBib','Uvoz','FileUp'),'','#sourceSearch');
 show('Umetni navod',infoBox(s.name,s.who+' · '+s.year)+field('pageNo','Stranica ili raspon (neobvezno)','','Navedi stvarnu stranicu')+field('citeValue','Prikaz u tekstu · '+citeStyle().toUpperCase(),citeText(s))+footer('insertCite:'+id,'Umetni','AtSign'),'','#pageNo')
}
const styles={fpzg:'FPZG',apa7:'APA 7',harvard:'Harvard',vancouver:'Vancouver',ieee:'IEEE','chicago-author':'Chicago · autor i godina',manual:'Ručno'};
function syncBibliography(){
 if(!work.sources.length)return sourceDialog();
 closeModal(false);hide();beforeAction();let h=displayHeads.find(x=>x.key==='refs')?.n;
 if(!h){h=document.createElement('h2');h.textContent='Literatura';ed.append(h)}
 let last=h;for(let n=h.nextElementSibling;n&&!n.matches('h2,h3,h4');n=n.nextElementSibling)last=n;
 for(const s of work.sources){
  let n=$$('[data-ref]',ed).find(n=>n.dataset.ref===s.id);
  if(!n){n=document.createElement('p');n.dataset.ref=s.id;last.after(n);last=n}n.textContent=refText(s)
 }
 changed('Usklađivanje literature',true);jump(h.id);toast('Popis je ažuriran. Provjeri zapis svakog izvora.')
}
function parseBib(raw){
 let out=[];const add=(who,year,name,pub,url)=>{if(who&&name&&year)out.push({id:uid(),who,year,name,out:pub||'',url:safeURL(url),type:'Uvezeno'})};
 for(const item of raw.split(/^@\w+\s*[{(]/m).slice(1)){
  const get=k=>item.match(new RegExp('\\b'+k+'\\s*=\\s*(?:\\{|")?([^\\n}\\"]+)','i'))?.[1].replace(/,\s*$/,'').trim();
  add(get('author'),get('year'),get('title'),get('journal')||get('publisher'),get('url'))
 }
 if(/^TY\s*-/m.test(raw))for(const item of raw.split(/^ER\s*-/m)){
  const get=k=>item.match(new RegExp('^'+k+'\\s*-\\s*(.+)','m'))?.[1].trim();
  add(get('AU')||get('A1'),get('PY')?.slice(0,4)||get('Y1')?.slice(0,4),get('TI')||get('T1'),get('JO')||get('PB'),get('UR'))
 }
 if(!out.length)for(const line of raw.split(/\r?\n/)){
  const p=line.split(';').map(x=>x.trim());if(p.length>=3&&!/godina|year/i.test(p[1]))add(...p)
 }
 return out
}
function showBook(){
 show('Traži i zamijeni',field('needle','Pronađi',searchTerm,'Riječ ili izraz')+(editable()?field('replaceWith','Zamijeni s'):'')+'<div id="matches"></div>','','#needle');doSearch()
}
function doSearch(){
 searchTerm=val('needle');hit=0;findings=[];
 const term=searchTerm.toLocaleLowerCase('hr');
 if(term)for(const n of ed.children){
  let s=n.textContent.toLocaleLowerCase('hr'),i=0;
  while((i=s.indexOf(term,i))>=0&&findings.length<500){let r=textRange(n,i,term.length);if(r)findings.push(r);i+=term.length}
 }
 $('#matches').innerHTML=term?(findings.length?titleRow('Pronađeno · '+findings.length)+findings.slice(0,50).map((r,i)=>'<div class="flex">'+entry('findHit:'+i,'Search',short(r.startContainer.textContent,75))+(editable()?quiet('replace:'+i,'Zamijeni','Replace'):'')+'</div>').join(''):empty('Nema podudaranja.')):'';
 schedulePins()
}
let timerId,remaining=0,deadline=0;
function clearTimer(){clearInterval(timerId);timerId=0;remaining=0;document.title='Ductura · Studentski editor'}
function tick(){
 remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));const t=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');document.title=t+' · Ductura';if($('#timeLeft'))$('#timeLeft').textContent=t;
 if(!remaining){clearTimer();toast('Vrijeme je za predah.')}
}
function timerDialog(){
 show('Vrijeme za pisanje',timerId?'<h2 id="timeLeft"></h2>'+soft('endTimer','Zaustavi','Square'):field('minutes','Trajanje u minutama',25,'','number')+checkbox('focusOn','Sakrij panele za pisanje',true)+footer('startTimer','Pokreni','Play'));if(timerId)tick()
}
function ordering(){
 show('Redoslijed poglavlja',displayHeads.map((h,i)=>'<div class="ruleRow"><span>'+esc(h.num+' '+h.name)+'</span><div class="flex">'+(i?icon('reorder:'+i+':-1','ArrowUp','Pomakni gore'):'')+(i<displayHeads.length-1?icon('reorder:'+i+':1','ArrowDown','Pomakni dolje'):'')+'</div></div>').join('')+note('Naslov se pomiče s tekstom do sljedećeg naslova. Podnaslovi se mogu pomicati zasebno.'))
}
function reorder(i,dir){
 const h=displayHeads[i].n,section=[];let n=h;
 while(n&&n!==displayHeads[i+1]?.n){section.push(n);n=n.nextElementSibling}
 const dest=displayHeads[i+(dir>0?2:-1)]?.n;beforeAction();for(let x of section)ed.insertBefore(x,dest||null);changed('Premještanje poglavlja',true);ordering()
}

let imported=[],imageData='',importedText='',speechRec;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const toolFmt={bold:'bold',italic:'italic',underline:'underline',strike:'strikeThrough',list:'insertUnorderedList',number:'insertOrderedList',sup:'superscript',sub:'subscript',clean:'removeFormat',highlight:'hiliteColor'};
const picked=()=>selection?.toString().trim()||'';
function simpleDialog(title,label,act,defaultText='',ph='',type='text'){
 show(title,field('simple',label,defaultText,ph,type)+footer(act,'Potvrdi','Check'),'','#simple')
}
function styleMenu(){
 show('Stil odlomka','<div class="palette">'+['Left','Center','Right','Justify'].map((k,i)=>icon('align:'+k,'Align'+k,['Lijevo','Sredina','Desno','Obostrano'][i])).join('')+icon('indent','IndentIncrease','Uvuci')+icon('outdent','IndentDecrease','Smanji uvlaku')+'</div>'+
 '<div class="commands">'+[['p','Tekst','Pilcrow'],['h2','Poglavlje','Heading1'],['h3','Podnaslov','Heading2'],['h4','Naslov 3','Heading3'],['blockquote','Blok-citat','Quote'],['pre','Kôd','CodeXml']].map(([k,t,i])=>entry('format:'+k,i,t)).join('')+'</div>'+group('Tekst','bold italic underline strike highlight clean list number sub sup link transform'),'wide')
}
function tableOps(){
 let cell=selection?.startContainer;if(cell?.nodeType===3)cell=cell.parentElement;cell=cell?.closest('td,th');
 if(!cell)return toast('Postavi kursor u ćeliju tablice pa otvori alat.');
 show('Uredi tablicu',entry('addRow','Plus','Dodaj redak ispod')+entry('addCol','Plus','Dodaj stupac desno')+entry('delRow','Minus','Ukloni redak')+entry('delCol','Minus','Ukloni stupac'));
 for(const b of $$('#modal .entry'))b.onclick=e=>{
  e.stopPropagation();let row=cell.parentNode,t=cell.closest('table'),a=b.dataset.act;
  if((a==='delRow'&&t.rows.length===1)||(a==='delCol'&&row.cells.length===1))return warn('Zadrži najmanje jednu ćeliju.');
  beforeAction();const i=cell.cellIndex;
  if(a==='addRow'){const n=t.insertRow(row.rowIndex+1);for(const td of row.cells)n.insertCell().innerHTML='<br>'}
  if(a==='delRow')row.remove();if(a==='addCol')for(const r of t.rows)r.insertCell(i+1).innerHTML='<br>';
  if(a==='delCol')for(const r of t.rows)r.deleteCell(i);
  closeModal(false);changed('Uređena tablica',true)
 }
}
function editAction(a,id,offset){
 if(!editable())return false;
 if(toolFmt[a]){execEdit(toolFmt[a],a==='highlight'?'#f0d48a':null);return true}
 const b=currentBlock(),value=val('simple');
 switch(a){
 case 'undo':case 'redo':undo(a==='redo');break;
 case 'style':styleMenu();break;
 case 'format':execEdit('formatBlock',id);break;
 case 'quote':execEdit('formatBlock',b?.tagName==='BLOCKQUOTE'?'p':'blockquote');break;
 case 'indent':case 'outdent':execEdit(a);break;
 case 'align':execEdit('justify'+(id==='Justify'?'Full':id));break;
 case 'insert':palette(true);break;
 case 'part':structureDialog();break;
 case 'chapter':show('Dodaj poglavlje',field('newChapter','Naslov')+select('depth','Razina',{h2:'Poglavlje',h3:'Podnaslov',h4:'Naslov 3'},'h2')+select('place','Položaj',opt('end','Na kraju rada','')+displayHeads.map(h=>opt(h.id,'Prije · '+h.name,'')).join(''))+footer('addChapter','Dodaj','Plus'),'','#newChapter');break;
 case 'addChapter':{
  if(!val('newChapter'))return warn('Upiši naslov.');
  let h=document.createElement(val('depth')),p=document.createElement('p');h.textContent=val('newChapter');p.innerHTML='<br>';beforeAction();
  const dest=resolve(val('place'));ed.insertBefore(h,dest);ed.insertBefore(p,dest);changed('Novo poglavlje',true);jump(h.id,true);break}
 case 'order':ordering();break;
 case 'reorder':reorder(+id,+offset);break;
 case 'applyCover':work.fields.cover=$('#includeCover').checked;work.fields.place=val('placeYear');save();closeModal();renderMast();renderRight(true);layoutPages();schedulePins();break;
 case 'toc':{
  let h=displayHeads.find(x=>x.key==='toc');
  if(!h){beforeAction();ed.insertAdjacentHTML('afterbegin','<h2>Sadržaj</h2>');changed('Dodan sadržaj',true)}
  work.fields.toc=true;save();show('Sadržaj pri izvozu',note('Statični popis naslova ažurira se pri svakom izvozu.')+displayHeads.filter(h=>h.key!=='toc').map(h=>row('go:'+h.id,'ArrowRight',h.num+' '+h.name)).join(''));break}
 case 'unlink':removeLink();break;
 case 'unlinkAt':{const a=$$('a:not([data-cite])',ed)[+id];if(a){beforeAction();a.replaceWith(...a.childNodes);changed('Uklonjena poveznica',true);closeModal(false)}break}
 case 'link':show('Poveznica',field('url','Poveznica','','https://')+field('linkText','Tekst',picked())+footer('addLink','Umetni','Link'),'','#url');break;
 case 'addLink':if(!safeURL(val('url')))return warn('Upiši cijelu poveznicu s https:// ili http://.');insertHTML('<a target="_blank" rel="noopener noreferrer" href="'+esc(val('url'))+'">'+esc(val('linkText')||val('url'))+'</a> ');break;
 case 'table':show('Tablica',field('caption','Naslov tablice')+'<div class="grid2">'+field('rows','Broj redaka',3,'','number')+field('cols','Broj stupaca',3,'','number')+'</div>'+checkbox('tableHeader','Istakni prvi redak',true)+footer('putTable','Dodaj tablicu','Table2'));break;
 case 'putTable':{
  let r=+val('rows'),c=+val('cols');if(!(Number.isInteger(r)&&r>=1&&r<=50&&Number.isInteger(c)&&c>=1&&c<=10))return warn('Odaberi 1–50 redaka i 1–10 stupaca.');
  let html='<table><caption>'+esc(val('caption'))+'</caption><tbody>';
  for(let i=0;i<r;i++){let tag=i===0&&$('#tableHeader').checked?'th':'td';html+='<tr>'+('<'+tag+'><br></'+tag+'>').repeat(c)+'</tr>'}
  insertBlock(html+'</tbody></table>','Umetnuta tablica');break}
 case 'tables':tableOps();break;
 case 'image':$('#uploadImage').click();break;
 case 'putImage':if(imageData){insertBlock('<figure><canvas class="exercise-image" role="img" contenteditable="false" data-jpeg="'+imageData.src.split(',')[1]+'" width="'+imageData.width+'" height="'+imageData.height+'" aria-label="'+esc(val('alt')||val('caption')||'Slika')+'"></canvas><figcaption>'+esc(val('caption'))+'</figcaption></figure>','Dodana slika');drawExerciseImages(ed);imageData=null}break;
 case 'xref':show('Unakrsna uputnica',[...ed.children].filter(n=>n.matches('h2,h3,h4,table,figure')).map(n=>entry('insertXref:'+n.id,'Hash',short(n.textContent)||'Prilog')).join('')||empty('Nema naslova ili priloga.'));break;
 case 'insertXref':{let n=resolve(id);insertHTML('<a href="#'+id+'" data-xref="'+id+'">'+esc((n.dataset.num||'')+' '+(n.querySelector('caption,figcaption')?.textContent||n.textContent||'Prilog'))+'</a> ');break}
 case 'chars':show('Posebni znakovi','<div class="palette">'+[...'„“”‘’«»–—…·¶©®°±×÷≈≠≤≥∞∑∫√∂∆→←↔↑↓αβγδεθλμπρστφχΩ½⅓¼¾¹²³₀₁₂₃₄₅₆₇₈₉'].map(x=>soft('char:'+x,x)).join('')+'</div>');break;
 case 'char':insertText(id);break;
 case 'footnote':case 'toFoot':case 'editFoot':simpleDialog('Fusnota','Tekst fusnote','putFoot:'+(id??''),a==='editFoot'?$$('[data-foot]',ed)[+id].dataset.foot:a==='toFoot'?picked():'','','area');break;
 case 'putFoot':if(!value)return warn('Upiši bilješku.');if(id){beforeAction();$$('[data-foot]',ed)[+id].dataset.foot=value;changed('Uređena fusnota',true);closeModal()}else insertHTML('<sup data-foot="'+esc(value)+'" title="'+esc(value)+'">'+($$('[data-foot]',ed).length+1)+'</sup> ');break;
 case 'math':case 'chem':case 'inline':case 'code':case 'hole':simpleDialog(cmds[a][1],a==='hole'?'Što nedostaje?':a==='code'?'Tekst kôda':'Zapis u tekstualnom obliku','put:'+a,picked(),({chem:'H2O',inline:'x² + y²',math:'E = mc²',hole:'Dodaj izvor'})[a]||'',a==='code'?'area':'text');break;
 case 'put':{
  if(!value)return warn('Upiši sadržaj.');const text=esc(value);
  if(id==='code')insertBlock('<pre>'+text+'</pre>');
  if(id==='math')insertBlock('<p class="formula">'+text+'</p>');
  if(id==='inline')insertHTML('<i>'+text+'</i> ');
  if(id==='chem')insertHTML(text.replace(/([A-Za-z)])(\d+)/g,'$1<sub>$2</sub>')+' ');
  if(id==='hole')insertHTML('<span data-hole="1">⟦'+text+'⟧</span> ');break}
 case 'fill':simpleDialog('Dopuni mjesto',$$('[data-hole]',ed)[+id].textContent,'putFill:'+id);break;
 case 'putFill':if(!value)return warn('Upiši sadržaj.');beforeAction();$$('[data-hole]',ed)[+id].replaceWith(document.createTextNode(value));closeModal();changed('Dopunjeno mjesto',true);break;
 case 'pageBreak':insertBlock('<p data-page="1" contenteditable="false"></p><p><br></p>');break;
 case 'importDoc':$('#importDoc').click();break;
 case 'confirmImport':insertBlock(importedText.split(/\r?\n/).map(x=>'<p>'+(esc(x)||'<br>')+'</p>').join(''),'Uvezen vanjski tekst');trace('Uvoz dokumenta',importedText.length);importedText='';break;
 case 'transform':if(!picked())return toast('Prvo odaberi tekst.');show('Promijeni odabir',entry('case:up','Type','VELIKA SLOVA')+entry('case:low','Type','mala slova')+entry('case:first','Type','Početno veliko slovo'));break;
 case 'case':insertText(id==='up'?picked().toLocaleUpperCase('hr'):id==='low'?picked().toLocaleLowerCase('hr'):upperFirst(picked()));break;
 case 'moveUp':case 'moveDown':{
  const other=a==='moveUp'?b.previousElementSibling:b.nextElementSibling;if(!other)return toast('Odlomak je na rubu dokumenta.');
  beforeAction();if(a==='moveUp')other.before(b);else other.after(b);changed('Pomaknut odlomak',true);jump(b.id,true);break}
 case 'sentenceUp':case 'sentenceDown':{
  if(!selection||!b.contains(selection.startContainer)||b.childElementCount)return show('Pomicanje rečenice',note('Postavi kursor u običan odlomak bez posebnog oblikovanja. Za oblikovani tekst pomakni cijeli odlomak.'));
  let tmp=document.createRange();tmp.selectNodeContents(b);tmp.setEnd(selection.startContainer,selection.startOffset);
  let parts=[...b.textContent.matchAll(/[^.!?]+[.!?]*\s*/gu)],i=parts.findIndex(m=>m.index+m[0].length>=tmp.toString().length),j=i+(a==='sentenceUp'?-1:1);
  if(!parts[j]||!parts[i])return warn('Nema susjedne rečenice u ovom odlomku.');
  [parts[i],parts[j]]=[parts[j],parts[i]];beforeAction();b.textContent=parts.map(m=>m[0].trim()).join(' ');changed('Pomaknuta rečenica',true);jump(b.id,true);break}
 case 'bank':show('Vlastite fraze',state.bank.map((x,i)=>entry('usePhrase:'+i,'Pencil',x)).join('')+field('phrase','Spremi svoju frazu',picked())+footer('storePhrase','Spremi','Plus'));break;
 case 'storePhrase':if(val('phrase')){state.bank.push(val('phrase'));save();editAction('bank')}break;
 case 'usePhrase':insertText(state.bank[+id],'Vlastita fraza');break;
 case 'variant':if(!b?.matches('p,blockquote,div'))return show('Varijanta odlomka',note('Postavi kursor u odlomak čiju varijantu želiš sačuvati.'));show('Druga varijanta odlomka','<input type="hidden" id="variantPid" value="'+esc(b.id)+'">'+infoBox('Izvorni odlomak',b.textContent)+field('alt','Tvoja druga verzija',b.textContent,'','area')+note('Izvorna verzija ostaje u isječcima. Zamjenom se uklanja oblikovanje tog odlomka.')+soft('askVariant','Pitaj mentora o varijanti','MessageSquareText')+footer('saveVariant:'+b.id,'Zamijeni odlomak','Replace'));break;
 case 'saveVariant':{let n=resolve(id);if(!val('alt')||!n||!n.matches('p,blockquote,div'))return warn('Upiši varijantu običnog odlomka.');work.stash.unshift({text:n.textContent,date:now(),label:'Ranija varijanta'});beforeAction();n.textContent=val('alt');changed('Nova varijanta odlomka',true);jump(n.id,true);break}
 case 'bookmark':work.bookmarks.unshift({pid:b.id,title:short(picked()||b.textContent||'Označeno mjesto')});save();closeModal();toast('Mjesto je spremljeno u isječke.');break;
 case 'cite':case 'citation':citation(id);break;
 case 'insertCite':{
  const s=work.sources.find(x=>x.id===id);if(!val('citeValue'))return warn('Dodaj oblik navoda.');
  // Cite the selected passage without replacing it.
  let prefix='',suffix=' ';
  if(selection&&!selection.collapsed){
   if(!/\s$/.test(selection.toString()))prefix=' ';
   const next=selection.endContainer.nodeValue?.[selection.endOffset];
   if(next&&/[\s.,;:!?)]/.test(next))suffix='';
   selection.collapse(false)
  }
  insertHTML(prefix+'<a data-cite="'+s.id+'" data-page-no="'+esc(val('pageNo'))+'" href="#'+s.id+'">'+esc(val('citeValue'))+'</a>'+suffix,'Umetnut navod');break}
 case 'saveSource':{
  const item={id:id||uid(),who:val('who'),short:val('shortWho'),year:val('year'),type:val('srcType'),name:val('srcName'),out:val('publisher'),url:val('url'),custom:val('manualCite')};
  if(!item.who||!item.year||!item.name||item.url&&!safeURL(item.url))return warn('Provjeri autora, godinu, naslov i poveznicu.');
  if(id)Object.assign(work.sources.find(s=>s.id===id),item);else work.sources.push(item);save();renderRight(true);citation(item.id);break}
 case 'importBib':$('#uploadBib').click();break;
 case 'bibOk':work.sources.push(...imported);imported=[];save();closeModal(false);openRight('sources');break;
 case 'bibliography':show('Uskladi literaturu',note('Ažuriraju se povezani zapisi i dodaju izvori iz zbirke. Ručno napisani odlomci ostaju u radu. Provjeri udvostručene zapise.')+work.sources.map(s=>infoBox(s.type,refText(s))).join('')+footer('bibSync','Uskladi','Check'));break;
 case 'bibSync':syncBibliography();break;
 default:return false
 }
 return true
}


// Per-device copies of the student's panel configurations.
const layoutSlots=['Pisanje','Istraživanje','Završni pregled'];
const leftTools={structure:'Struktura rada',notes:'Moje bilješke',history:'Povijest rada',library:'Prilozi i isječci',planner:'Moj plan',timer:'Vrijeme za pisanje',export:'Izvoz rada',rules:'Zahtjevi fakulteta',outline:'Prve rečenice',seams:'Prijelazi odlomaka',find:'Pronađi u radu',holes:'Mjesta za dopunu',stats:'Statistika',newWork:'Novi rad'};
const presets=[
 {left:['structure','notes','history','library'],right:['mentor','sources','check','work','assist']},
 {left:['notes','library','find','rules','planner'],right:['sources','assist','work','mentor','check']},
 {left:['history','rules','holes','stats','export'],right:['check','mentor','work','sources','assist']}
];
const screenGroup=()=>small()?'mobile':'desktop';
function panelLayout(){
 const v=prefs[screenGroup()]||{},i=v.active||0;
 return v[i]||presets[i]
}
function leftLinks(){
 return panelLayout().left.map(k=>row(k,cmds[k][0],leftTools[k])).join('')
}
function myPanels(){
 const current=screenGroup();
 show('Prilagodi panele',select('device','Uređaj',{desktop:'Računalo i tablet',mobile:'Mobitel'},current)+
 select('slot','Raspored',Object.fromEntries(layoutSlots.map((t,i)=>[i,t])),String(prefs[current]?.active||0))+
 '<div id="panelConfig"></div>'+note('Odabrani raspored postaje aktivan za taj uređaj. Kartica Rad uvijek ostaje dostupna. Sve naredbe ostaju dostupne kroz pretraživanje alata.')+
 footer('savePanels','Spremi raspored','Check','resetPanels','Vrati početno'),'wide');showPanelConfig()
}
function showPanelConfig(reset=false){
 const index=Number(val('slot')),layout=(!reset&&prefs[val('device')]?.[index])||presets[index];
 function list(o,side){
  let keys=[...layout[side],...Object.keys(o).filter(k=>!layout[side].includes(k))];
  return keys.map(k=>'<div class="settingLine" data-key="'+k+'">'+checkbox(side+'-'+k,o[k],layout[side].includes(k))+icon('rowUp','ArrowUp','Pomakni gore','tiny')+icon('rowDown','ArrowDown','Pomakni dolje','tiny')+'</div>').join('')
 }
 $('#panelConfig').innerHTML='<div class="grid2"><div id="configLeft"><h3>Lijevi panel</h3>'+list(leftTools,'left')+'</div><div id="configRight"><h3>Desni panel</h3>'+list(Object.fromEntries(tabs.map(([key,i,t])=>[key,t])),'right')+'</div></div>';
 if($('#right-work')){$('#right-work').checked=true;$('#right-work').disabled=true}
 for(const b of $$('#panelConfig button'))b.onclick=e=>{
  e.stopPropagation();const n=b.closest('.settingLine');
  if(b.dataset.act==='rowUp'){if(n.previousElementSibling?.matches('.settingLine'))n.previousElementSibling.before(n)}
  else n.nextElementSibling?.after(n)
 }
}
function storePanels(){
 const dev=val('device'),active=Number(val('slot')),get=k=>$$('#config'+k+' .settingLine').filter(n=>n.querySelector('input').checked).map(n=>n.dataset.key);
 const left=get('Left'),right=get('Right');
 if(!right.includes('work'))right.push('work');
 const obj=prefs[dev]??={};obj.active=active;obj[active]={left,right};
 if(screenGroup()===dev)tab=right[0];done('Raspored je spremljen.')
}


// Private tools compare the current draft with the last copy sent for review.
let changeIndex=-1;
function draftDiff(step=0){
 if(mentor)return;
 const sent=work.versions.at(-1);
 if(!sent)return show('Izmjene od zadnje predaje',empty('Prvo spremi verziju za mentorski pregled.')+commandRow('submit'));
 const before=[...htmlNode(sent.html).children],after=[...ed.children],old=new Map(before.map(x=>[x.id,x.textContent])),live=new Map(after.map(x=>[x.id,x.textContent]));
 const changes=[...new Set([...live.keys(),...old.keys()])].filter(id=>old.get(id)!==live.get(id));
 if(!changes.length)return show('Izmjene od zadnje predaje',infoBox(sent.label,'Tekst odlomaka jednak je predanoj kopiji.')+commandRow('history'));
 if(step)changeIndex=(Math.max(-1,changeIndex)+(changeIndex===-1&&step<0?0:step)+changes.length)%changes.length;else changeIndex=0;
 const id=changes[changeIndex],n=resolve(id),h=headingOf(n)?.textContent;
 show('Izmjene od zadnje predaje','<div class="flex between">'+icon('prevChange','ArrowLeft','Prethodna izmjena')+'<b>'+sent.label+' · '+(changeIndex+1)+' / '+changes.length+'</b>'+icon('nextChange','ArrowRight','Sljedeća izmjena')+'</div>'+
 titleRow(h||'Tekst rada')+'<div class="preview">'+compareWords(old.get(id)||'',live.get(id)||'')+'</div>'+
 (n?primary('go:'+id,'Pokaži u radu','ArrowUpRight'):note('Odlomak je uklonjen.'))+
 note('Uspoređuje se tekst odlomaka prema njihovim oznakama. Oblikovanje i sam redoslijed odlomaka nisu uključeni.'),'wide')
}
function shape(){
 const n=currentBlock(),text=picked()||n?.textContent||'',parts=text.match(/[^.!?]+[.!?]*/gu)?.map(x=>x.trim()).filter(Boolean)||[];
 const counts=parts.map(words),max=Math.max(1,...counts);
 show('Duljina rečenica',infoBox('Odabrani tekst ili odlomak',counts.length+' '+countLabel(counts.length,'rečenica','rečenice','rečenica')+' · '+words(text)+' '+countLabel(words(text),'riječ','riječi','riječi'))+parts.map((p,i)=>'<div class="sentence"><div class="flex"><i class="meter"><i></i></i><b>'+counts[i]+'</b></div><p>'+esc(p)+'</p></div>').join('')+note('Duljine služe za usporedbu. Kratice i decimalne točke mogu utjecati na podjelu rečenica.'))
 $$('.sentence .meter > i',modal).forEach((el,i)=>{el.style.width=100*counts[i]/max+'%'});
}
function rowPartsDialog(){
 show('Sadržaj i komentari',select('subMode','Potpoglavlja',{open:'Prikaži sva',active:'Samo uz aktivno poglavlje',closed:'Sakrij potpoglavlja'},prefs.subMode||'open')+
 select('scopeMode','Prikaz komentara',{all:'Cijeli rad',chapter:'Trenutačno poglavlje'},prefs.scopeMode||'all')+
 checkbox('rowWords','Broj riječi u retku',prefs.chapterCount)+checkbox('rowFlags','Broj komentara u retku',!prefs.hideFlags)+checkbox('rowPercent','Postotak cilja za poglavlje',!prefs.hidePercent)+checkbox('rowBar','Traka napretka zadanih ciljeva',!!prefs.rowBar)+footer('applyRows','Primijeni','Check'))
}
function setSubVisibility(){
 const subs=mentor?'open':prefs.subMode||'open';
 let index=active;while(index>0&&displayHeads[index]?.depth)index--;
 let head=-1;
 $$('.chapter').forEach((el,i)=>{
  if(!displayHeads[i]?.depth)head=i;
  el.hidden=i!==active&&displayHeads[i]?.depth>0&&(subs==='closed'||subs==='active'&&head!==index)
 })
}
function scopeThreads(){
 const h=displayHeads[active]?.n;
 return mentor||prefs.scopeMode!=='chapter'||!h?work.threads:work.threads.filter(t=>!t.anchors.length||t.anchors.some(a=>headingOf(resolve(a.pid))===h))
}
function removeLink(){
 let n=selection?.startContainer;if(n?.nodeType===3)n=n.parentElement;
 const a=n?.closest?.('a');
 if(a&&ed.contains(a)){
  if(a.dataset.cite)return show('Povezani navod',note('Ovo je navod iz zbirke. Za promjenu odaberi njegov izvor.')+commandRow('right:sources'));
  beforeAction();a.replaceWith(...a.childNodes);changed('Uklonjena poveznica',true);closeModal(false);return
 }
 const list=$$('a:not([data-cite])',ed);
 show('Ukloni poveznicu',list.map((x,i)=>entry('unlinkAt:'+i,'Unlink2',x.textContent,'Zadrži tekst')).join('')||empty('Nema običnih poveznica u radu.'))
}
function discussVariant(){
 if(!editable())return;
 const n=resolve(val('variantPid')),text=val('alt');if(!n||!text)return warn('Upiši drugu varijantu.');
 const r=document.createRange();r.selectNodeContents(n);selection=r;
 composeComment();$('#msg').value='Što mislite o ovoj varijanti odlomka?\n\n'+text
}
function voicePanel(){
 const synth=window.speechSynthesis;
 const list=synth?.getVoices().filter(v=>v.localService&&v.lang.toLowerCase().startsWith('hr'))||[];
 if(!list.length)return show('Čitanje naglas',note('Za čitanje na ovom uređaju potreban je instaliran lokalni hrvatski glas. Možeš koristiti i čitač zaslona svojeg uređaja.')+infoBox('Odabrani tekst',picked()||currentBlock()?.textContent||''));
 const audio=synth.speaking?'<div class="flex">'+soft('speechPause',synth.paused?'Nastavi':'Pauza',synth.paused?'Play':'Pause')+soft('speechEnd','Zaustavi','Square')+'</div>':'';
 show('Čitanje naglas',audio+select('readVoice','Glas',list.map((v,i)=>opt(String(i),v.name,String(prefs.voiceIndex||0))).join(''))+select('readRate','Brzina',[.8,1,1.15,1.3].map(x=>opt(x,num(x)+' ×',prefs.readRate||1)).join(''))+(picked()?entry('speak:selection','TextSelect','Čitaj odabir'):'')+entry('speak:paragraph','Pilcrow','Čitaj odlomak')+entry('speak:work','FileText','Čitaj cijeli rad'))
}
function voiceStart(scope){
 const synth=window.speechSynthesis,voiceIndex=+val('readVoice'),rate=+val('readRate');
 const voice=synth.getVoices().filter(v=>v.localService&&v.lang.toLowerCase().startsWith('hr'))[voiceIndex];if(!voice)return warn('Odaberi hrvatski glas.');
 prefs.voiceIndex=voiceIndex;prefs.readRate=rate;save();synth.cancel();
 const parts=scope==='work'?Array.from(ed.children,n=>n.textContent):[scope==='selection'?picked():currentBlock()?.textContent];
 for(let text of parts.filter(Boolean)){
  const s=new SpeechSynthesisUtterance(text);s.voice=voice;s.lang='hr-HR';s.rate=rate;synth.speak(s)
 }
 closeModal(false);toast('Za pauzu ili prekid ponovno otvori Čitaj naglas.')
}
