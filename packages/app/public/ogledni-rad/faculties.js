"use strict";
let newDraft,proposed=[];
const sfLabels={font:'Font','font-size':'Veličina slova','line-spacing':'Prored',margins:'Margine',justify:'Poravnanje','paper-size':'Papir'};
const pickProfile=(q,type)=>{
 const term=plain(q),list=LEKTA.profiles.filter(p=>p.kind.includes(type)&&plain([p.label,p.id,p.programs.join(' '),school(p).n,school(p).u].join(' ')).includes(term));
 const exact=list.filter(p=>plain(p.u)===term);
 return exact.length?exact:list
};
const statuses=p=>'<span class="status '+(p.status==='verified'?'good':'')+'">'+svg(p.status==='verified'?'BadgeCheck':'Info',15)+statusNames[p.status]+'</span>';
function listWorks(){
 show('Moji radovi','<div class="stack">'+primary('newWork','Novi rad','Plus')+'</div>'+state.works.map(w=>entry('openWork:'+w.id,w.frozen?'LockKeyhole':'FileText',w.name,types[w.kind]+' · '+(byProfile(w.profile).u.toUpperCase()||'Opći')+(w.id===work.id?' · Otvoren':''),work.id===w.id)).join('')+note('Primjeri i izmjene čuvaju se lokalno u ovom pregledniku. Koristi izmišljene podatke.')+row('newDemo','RotateCcw','Otvori svježu kopiju primjera'))
}
function newWorkDialog(edit=false){
 newDraft={editing:edit,title:edit?work.name:'',author:work.author,profile:work.profile,kind:work.kind,pattern:'auto'};
 show(edit?'Podaci i profil rada':'Novi rad',field('topic','Naslov ili tema',newDraft.title,'Primjerice, usporedba izbornih sustava')+
 '<div class="grid2">'+field('author','Autor rada',work.author)+select('kind','Vrsta rada',types,work.kind)+'</div>'+
 field('school','Fakultet ili studij','','Upiši kraticu, fakultet ili program','search')+
 '<div id="matching"></div>'+select('pattern','Pristup radu',{auto:'Predloži prema temi',...blueNames},'auto')+'<div id="structurePreview"></div>'+
 (edit?note('Postojeći tekst ostaje sačuvan. Promjena profila zamjenjuje postavke izvoza. Poglavlja se dodaju tek kad ih potvrdiš.'):note('U ovom lokalnom primjeru mentor vidi sadržaj rada i komentare nakon promjene uloge. Osobne bilješke i isječci ostaju u studentskom prikazu.'))+
 footer('startWork',edit?'Spremi podatke':'Započni pisanje','ArrowRight'),'wide');
 matchProfiles();if(!edit)$('#topic').focus()
}
function matchProfiles(){
 let type=val('kind'),list=pickProfile(val('school'),type);
 let prev=val('profile')||newDraft.profile;
 if(!list.some(p=>p.id===prev)&&!(prev==='generic'&&!val('school')))prev=list[0]?.id||'generic';
 const opts=list.map(p=>opt(p.id,p.label,prev)).join('')+opt('generic','Opći predložak bez ustanove',prev);
 $('#matching').innerHTML=select('profile','Profil studija · '+list.length,opts)+(!list.length?note('Za ovaj upit nema odgovarajućeg profila. Opći predložak ne propisuje pravila fakulteta.'):'');newPreview()
}
function newPreview(){
 const p=byProfile(val('profile')),type=val('kind'),a=setupFor(p,type);
 const pattern=val('pattern')==='auto'?suggest(val('topic'),school(p).f,type):val('pattern');
 const arr=outlineFor(p,pattern,a.sections||[]);newDraft.profile=p.id;
 const selected=newDraft.selected||{};
 $('#structurePreview').innerHTML='<div class="blueprint">'+titleRow(blueNames[pattern],statuses(p))+'<p class="muted">'+esc(school(p).n)+' · '+Object.keys(p.v).length+' '+countLabel(Object.keys(p.v).length,'automatska postavka','automatske postavke','automatskih postavki')+' oblikovanja</p>'+
 (a.instructions?infoBox('Uputa nastavnika',a.instructions):'')+
 '<details><summary>Predložena poglavlja ('+arr.length+')</summary>'+arr.map((x,i)=>checkbox('choose'+i,(x.depth?'↳ ':'')+x.name+' · '+x.source,selected[x.key]??true)).join('')+'</details></div>';
 arr.forEach((x,i)=>$('#choose'+i).onchange=e=>(newDraft.selected??={})[x.key]=e.target.checked);
 newDraft.arr=arr;newDraft.used=pattern
}
const setupFor=(p,kind)=>state.templates[p.id+'|'+kind]||{};
function chapterHTML(name,depth=0){
 const id='b'+uid(),tag=depth?'h3':'h2';return '<'+tag+' id="'+id+'">'+esc(name)+'</'+tag+'><p id="b'+uid()+'"><br></p>'
}
function startWork(){
 if(!val('topic')||!val('author'))return warn('Upiši naslov rada i ime autora.');
 let p=byProfile(val('profile')),type=val('kind'),a=setupFor(p,type);
 let arr=newDraft.arr.filter((x,i)=>$('#choose'+i).checked);
 let parent=false;arr=arr.map(x=>{if(!x.depth)parent=/^(izlaganj|sredisnj|glavni dio|razrada$)/.test(plain(x.name));return x.depth&&!parent?{...x,depth:0}:x});
 let w=newDraft.editing?work:blank(val('topic'),p.id,type);
 if(w.profile!==p.id||w.kind!==type){w.styles={};w.citation='';w.due=a.due||'';w.mentor=a.mentor||SAMPLE.teacher}
 Object.assign(w,{name:val('topic'),author:val('author'),profile:p.id,kind:type,pattern:newDraft.used,outline:arr});
 if(!newDraft.editing){
  w.html=arr.filter(x=>x.key!=='cover').map(x=>chapterHTML(x.name,x.depth)).join('')||'<p><br></p>';
  w.due=a.due||'';w.mentor=a.mentor||SAMPLE.teacher;w.fields.cover=arr.some(x=>x.key==='cover');
  w.fields.toc=arr.some(x=>x.key==='toc');state.works.unshift(w)
 }
 openWork(w.id);if(newDraft.editing){structureDialog();return}
 tab='assist';renderRight();let intro=displayHeads.find(x=>x.key==='uvod')||displayHeads[0];
 if(intro)jump(intro.id,true);toast('Struktura je spremna. Unosiš svoj tekst.')
}
function structureDialog(){
 const p=profile(),pattern=work.pattern||suggest(work.name,school(p).f,work.kind);
 show('Struktura rada',statuses(p)+select('structureType','Pristup radu',blueNames,pattern)+'<div id="suggestions"></div>'+
 (editable()?footer('addStructure','Dodaj odabrano','Plus'):'')+note('Dodaju se naslovi i prazna mjesta za pisanje. Odlomci i postojeći redoslijed ostaju sačuvani. Izjavu o autorstvu ispunjava student.'),'wide');sectionChoices()
}
function sectionChoices(){
 const have=new Set(displayHeads.map(h=>h.key));
 proposed=outlineFor(profile(),val('structureType'),setup().sections||[]);
 $('#suggestions').innerHTML=proposed.map((x,i)=>{
  let seen=have.has(x.key)||x.key==='cover'&&work.fields.cover;
  return '<label class="structRow"><input type="checkbox" id="sug'+i+'" '+(seen||!editable()?'disabled':'checked')+'><span>'+esc(x.name)+'<small>'+(seen?'Već postoji':esc(x.source))+'</small></span>'+(seen?svg('Check',16):'')+'</label>'
 }).join('')+(editable()?'<div class="flex between">'+quiet('chapter','Vlastito poglavlje','Plus')+quiet('order','Redoslijed','ListOrdered')+'</div>':'')
}
function addStructure(){
 const picked=proposed.filter((x,i)=>$('#sug'+i).checked);
 if(!picked.length)return warn('Odaberi barem jedno novo poglavlje.');
 work.pattern=val('structureType');beforeAction();let first='';
 for(const x of picked){
  if(x.key==='cover'){work.fields.cover=true;continue}
  if(x.key==='toc')work.fields.toc=true;
  const existing=headingNodes(),dupe=existing.find(h=>sectionKey(h.textContent)===x.key);if(dupe)continue;
  const next=proposed.slice(proposed.indexOf(x)+1).map(z=>existing.find(h=>sectionKey(h.textContent)===z.key)).find(Boolean);
  const el=htmlNode(chapterHTML(x.name,x.depth));first||=el.firstChild.id;
  while(el.firstChild)ed.insertBefore(el.firstChild,next||null)
 }
 closeModal(false);changed('Struktura rada',true);if(first)jump(first,true)
}
// Compare saved export settings, never the reader's font or zoom. An absent
// verified rule stays unknown even if the default happens to match a suggestion.
function exportDifferences(p,f){
 const expected=formatFor(p),v=p.v;
 const fonts=v.font?.[0].fontNameAllowed||[expected.font];
 const sizes=v['font-size']?.[0].fontSizeAllowedPt||[expected.size];
 const minimum=v.margins?.[0].minimum;
 const matches={
  font:fonts.some(name=>name.toLowerCase()===f.font.toLowerCase()),
  'font-size':sizes.includes(f.size),'line-spacing':f.spacing===expected.spacing,
  margins:f.margins.every((n,i)=>minimum?n>=expected.margins[i]:n===expected.margins[i]),
  justify:f.justify===expected.justify,
 };
 return Object.keys(matches).filter(k=>v[k]&&!matches[k])
}
function ruleRows(p){
 const a=p.r,f=formatFor(p),list={font:a.font?.join(' / '),'font-size':a.size?.length?a.size.join(' / ')+' pt':'','line-spacing':a.spacing?num(a.spacing):'',margins:a.margins&&['top','right','bottom','left'].map(k=>num(a.margins[k]??'–')).join(' / ')+' cm',justify:a.justify?'Obostrano':'','paper-size':a.requireA4?'A4':''};
 const actual={font:f.font,'font-size':f.size+' pt','line-spacing':num(f.spacing),margins:f.margins.map(num).join(' / ')+' cm',justify:f.justify?'Obostrano':'Lijevo','paper-size':f.paper.map(num).join(' × ')+' cm'};
 if(p.v.font?.[0].fontNameAllowed)actual.font=p.v.font[0].fontNameAllowed.join(' / ');
 if(p.v['font-size']?.[0].fontSizeAllowedPt)actual['font-size']=p.v['font-size'][0].fontSizeAllowedPt.join(' / ')+' pt';
 if(p.v.margins?.[0].minimum)actual.margins='Najmanje '+actual.margins;
 const differences=exportDifferences(p,form());
 return Object.entries(sfLabels).map(([k,t])=>{
 const v=p.v[k],diff=differences.includes(k);
 const des=diff?'Izvoz odstupa':v?'Potvrđeno u profilu':p.ad.includes(k)||list[k]?'Preporuka · provjeri':'Nije zadano';
 return `<div class="ruleRow"><span>${t}<small class="${diff?'amber':v?'mint':''}">${des}</small></span><b>${esc(v?actual[k]:list[k]||'—')}</b></div>`
 }).join('')
}
function lektaDialog(){
 const f=form(),cited=new Set($$('[data-cite]',ed).map(x=>x.dataset.cite));
 const used=work.sources.filter(s=>cited.has(s.id)).length;
 const {numberStart,romanFront,numberPosition}=experience.numberingFor(work.profile);
 const position=numberPosition==='right'?'dolje desno':'dolje u sredini';
 const start=numberStart==='intro'?(romanFront?'rimski brojevi nakon naslovnice, a Uvod počinje brojem 1':'od Uvoda, počevši od 1'):'od prve stranice (početna postavka)';
 const cover=work.fields.cover?work.fields.place||'Uključena u izvoz':editable()?'Uredi mjesto i godinu':'Bez zasebne naslovnice';
 show('Lekta',entry('cover','','Naslovnica',cover)+
  entry('page','','Oblik rada',f.font+', '+num(f.size)+' pt · Prored '+num(f.spacing)+' · '+position+', '+start)+
  entry('right:sources','','Izvori','U radu '+work.sources.length+' · Citirano '+used)+
  entry('right:check','','Usklađenost','Provjera trenutačnog teksta prema profilu i uputama zadatka')+
  '<div class="foot">'+quiet('rules','Zahtjevi rada')+(editable()?soft('startWriting','Nastavi pisati'):soft('close','Zatvori'))+'</div>')
}
function limits(){
 const t=setup(),r=profile().r;return {min:t.min||r.wordMin||0,max:t.max||r.wordMax||0,refs:t.refs||r.minReferences||0}
}
function rulesDialog(){
 const p=profile(),s=school(p),r=p.r,t=setup(),l=limits();
 show('Zahtjevi rada',`<div class="profileIntro">${svg('Landmark',25)}<div><b>${esc(s.n)}</b><small>${esc(s.u)}</small></div></div><p>${esc(p.label)}</p>${statuses(p)}
 <div class="flex wrap">${!mentor&&editable()?soft('editWork','Promijeni profil','Settings2'):''}${mentor?primary('assignment','Uredi upute','PenLine'):''}</div>
 ${t.instructions?infoBox('Uputa nastavnika',t.instructions):''}
 ${t.sections?.length?infoBox('Nastavnik traži',t.sections.join(' · ')):''}
 <h3>Oblikovanje prema Lekti</h3>${ruleRows(p)}
 ${Object.keys(work.styles).length?note('Za izvoz si prilagodio postavke. U izborniku „Oblik stranice” možeš vratiti postavke profila.'):''}
 <h3>Opseg i izvori</h3>
 ${infoBox('Broj riječi',l.min||l.max?((l.min?fmt(l.min):'Bez donje granice')+' – '+(l.max?fmt(l.max):'bez gornje granice')):'Nije zadan')}
 ${infoBox('Literatura',(l.refs?'Najmanje '+l.refs+' izvora. ':'')+(r.recommendedCitation?'Oznaka stila u profilu · '+r.recommendedCitation:'Provjeri stil s nastavnikom.'))}
 ${p.sec.length?infoBox('Dijelovi koje navodi profil',p.sec.map(([k,n])=>fixLabel(n)).join(' · ')):note('Profil ne navodi strukturu. Ponuđeni naslovi su prijedlog.')}
 <details><summary>Izvori i opseg provjere</summary>${note('Lokalni izvadak profila Lekte iz Ducture. Automatski se primjenjuju samo podržane postavke profila koje imaju potvrđene parametre. Cjelovita provjera dokumenta i ručni pregled ostaju zasebni.')}
 ${Object.entries(p.v).map(([k,a])=>'<p class="muted">'+sfLabels[k]+' · '+esc(a[1]||a[2]||'Profil Lekte')+'</p>').join('')}
 ${p.src.map(([title,url])=>'<a class="sourceLink" href="'+esc(safeURL(url))+'" target="_blank" rel="noopener noreferrer">'+esc(title)+' '+svg('ExternalLink',14)+'</a>').join('')}</details>
 <div class="foot">${soft('structure','Struktura rada','ListTree')}${primary('page','Oblik stranice','FileText')}</div>`,'wide')
}
let teacherProfile,teacherKind;
function facultyOptions(){
 const list=pickProfile(val('teachSchool'),val('teachKind')),cur=val('teachProfile')||teacherProfile.id;
 $('#teacherOptions').innerHTML=select('teachProfile','Profil · '+list.length,list.map(p=>opt(p.id,p.label,cur)).join('')+opt('generic','Opći predložak',cur));
}
function chooseAssignment(){
 show('Postavi zadatak za studij',select('teachKind','Vrsta rada',types,teacherKind)+field('teachSchool','Fakultet ili studij','','Pretraži po nazivu ili kratici','search')+'<div id="teacherOptions"></div>'+note('Odabir otvara postavke tog profila. Nacrt uputa spremi prije prelaska na sljedeći profil.')+footer('selectAssignment','Otvori postavke','ArrowRight','assignment','Natrag'));
 facultyOptions()
}
function assignment(p=profile(),type=work.kind){
 if(!mentor)return;
 teacherProfile=p;teacherKind=type;
 const t=setupFor(p,type);
 show('Upute nastavnika',infoBox('Vrijede za ovaj profil i vrstu rada',p.label.toLowerCase().includes(types[type].toLowerCase())?p.label:p.label+' · '+types[type])+soft('chooseAssignment','Drugi fakultet ili studij','Landmark')+field('teach','Nastavnik',t.mentor||work.mentor)+field('teachNote','Uputa studentima',t.instructions,'Kako odabrati istraživačko pitanje?','area')+field('teachSections','Dodatna poglavlja, svako u novom retku',(t.sections||[]).join('\n'),'Metodologija\nOgraničenja istraživanja','area')+'<div class="grid2">'+field('teachMin','Najmanje riječi',t.min||'','','number')+field('teachMax','Najviše riječi',t.max||'','','number')+field('teachRefs','Najmanje izvora',t.refs||'','','number')+field('teachDue','Rok',t.due||'','','date')+'</div>'+note('Ogledna postavka zadatka u ovom pregledniku. Popunjene vrijednosti prikazuju se posebno uz profil. Prazna polja preuzimaju vrijednosti iz profila.')+footer('storeAssignment','Spremi upute','Check'),'wide')
}
function storeAssignment(){
 if(!mentor)return;
 const min=+val('teachMin'),max=+val('teachMax'),refs=+val('teachRefs');
 const low=min||teacherProfile.r.wordMin,high=max||teacherProfile.r.wordMax;
 if([min,max,refs].some(n=>n<0||!Number.isInteger(n))||low&&high&&high<low)return warn('Provjeri raspon i cijele brojeve.');
 const t={min,max,refs,mentor:val('teach')||work.mentor,due:val('teachDue'),sections:val('teachSections').split('\n').map(s=>s.trim()).filter(Boolean),instructions:val('teachNote')};
 state.templates[teacherProfile.id+'|'+teacherKind]=t;
 for(const w of state.works)if(!w.frozen&&w.profile===teacherProfile.id&&w.kind===teacherKind){w.mentor=t.mentor;w.due=t.due}
 done('Upute su spremljene za odabrani profil.')
}
function checks(){
 const p=profile(),l=limits(),n=totalWords(),a=[],s=work.sources.length,hs=displayHeads.map(h=>h.key);
 const missing=[...new Set([...p.sec.map(x=>fixLabel(x[1])),...(setup().sections||[])])].filter(t=>sectionKey(t)==='cover'?!work.fields.cover:!hs.includes(sectionKey(t)));
 const unfilled=displayHeads.filter((h,i)=>h.words===0&&!['toc','refs'].includes(h.key)&&!(displayHeads[i+1]?.depth>h.depth));
 const holes=$$('[data-hole]',ed),refs=$$('[data-cite]',ed),unused=work.sources.filter(s=>!refs.some(r=>r.dataset.cite===s.id));
 const unresolved=work.threads.filter(c=>c.state!=='done');
 function add(act,title,desc,ok){a.push({act,title,desc,ok})}
 add('structure','Poglavlja',missing.length?'Nedostaje u odnosu na profil ili uputu · '+missing.join(', '):unfilled.length?'Bez teksta · '+unfilled.map(h=>h.name).join(', '):p.sec.length?'Svi navedeni naslovi su prisutni.':'Profil nema propisan popis naslova.',missing.length||unfilled.length?false:p.sec.length?true:null);
 add('stats','Opseg',fmt(n)+' riječi'+(l.min?' · najmanje '+fmt(l.min):'')+(l.max?' · do '+fmt(l.max):''),!l.min&&!l.max?null:n>=l.min&&(!l.max||n<=l.max));
 add('right:sources','Izvori',s+' u zbirci'+(l.refs?' · cilj '+l.refs:'')+' · '+unused.length+' bez povezanog navoda',s>=l.refs&&!unused.length&&s>0?true:s||l.refs?false:null);
 add('holes','Mjesta za dopunu',holes.length?holes.length+' u radu':'Nema oznaka za dopunu.',!holes.length);
 add('right:mentor','Mentor',unresolved.length?unresolved.length+' otvorenih tema':'Nema otvorenih tema.',!unresolved.length);
 const diff=exportDifferences(p,form());
 add('page','Oblik stranice',diff.length?'Izvoz odstupa · '+diff.map(k=>sfLabels[k]).join(', '):'Provjeri završnu datoteku prema uputama.',diff.length?false:null);
 return a
}
function checkPane(){
 let a=checks(),n=a.filter(x=>x.ok===false).length;
 return titleRow('Provjera',(mentor?'':quiet('lekta','Lekta'))+icon('rules','GraduationCap','Pravila profila'))+infoBox(n?'Za pregled · '+n:'Nema otvorenih upozorenja','Usporedba s odabranim profilom i uputama zadatka.')+
 a.map(x=>entry(x.act,x.ok?'CircleCheck':x.ok===null?'Info':'CircleDashed',x.title,x.desc)).join('')+note('Orijentacijska provjera. Bez ocjene sadržaja ili autorstva.')+row('rehearsal','ClipboardCheck','Proba predaje')
}
function promptFor(name){
 const s=plain(name);
 if(s.includes('sadrzaj'))return 'Popis naslova automatski se sastavlja pri izvozu. Redoslijed prilagodi u strukturi rada.';
 if(s.includes('ogranicenja'))return 'Što se na temelju tvojeg uzorka i metode može zaključiti, a što ostaje nepoznato?';
 if(s.includes('odabir slucajeva')||s.includes('uspored'))return 'Zašto su slučajevi usporedivi? Po kojim ćeš ih obilježjima usporediti?';
 if(s.includes('rjesenja'))return 'Koji zahtjev rješava ovaj dio projekta? Kako pokazuješ da ga zadovoljava?';
 if(s.includes('sazetak'))return 'Sažmi istraživačko pitanje, postupak i glavni rezultat. Provjeri traži li se i prijevod.';if(s.includes('uvod'))return 'Koji problem istražuješ, zašto je važan i na koje pitanje želiš odgovoriti?';
 if(/metod|uzorak|slucaj/.test(s))return 'Kako su odabrani slučajevi, podaci ili ispitanici? Koje su granice odabrane metode?';
 if(/rezultat|nalaz/.test(s))return 'Prikaži nalaz uz mjeru, jedinicu i izvor. Može li ga čitatelj provjeriti?';
 if(/teorij|pojm/.test(s))return 'Kako definiraš središnji pojam? Gdje se autori slažu, a gdje razilaze?';
 if(/zakljuc/.test(s))return 'Vrati se na početno pitanje. Koji nalaz podupire odgovor, a što ostaje otvoreno?';
 if(/rasprav/.test(s))return 'Kako se tvoj nalaz uklapa u ranija istraživanja? Postoji li drugo objašnjenje?';
 if(/literatur/.test(s))return 'Usporedi navode s popisom izvora i provjeri nedostaju li stranice.';
 if(/izjav/.test(s))return 'Provjeri važeći obrazac svoje ustanove. Izjavu o autorstvu ispunjavaš osobno.';
 return 'Što želiš dokazati u ovom dijelu? Poveži svaku važnu tvrdnju s odgovarajućim izvorom.'
}

