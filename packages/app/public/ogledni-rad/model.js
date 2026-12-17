"use strict";
const $=q=>document.querySelector(q),$$=(q,ctx=document)=>[...ctx.querySelectorAll(q)];
const esc=v=>String(v??'').replace(/[<>"'&]/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const plain=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/gi,'d').toLowerCase().trim();
const upperFirst=s=>s?s[0].toLocaleUpperCase('hr')+s.slice(1):'';
const short=(s,n=78)=>s.length>n?s.slice(0,n).trimEnd()+'…':s;
const words=s=>String(s||'').match(/[\p{L}\d]+(?:[-’'][\p{L}\d]+)*/gu)?.length||0;
const fmt=v=>Number(v).toLocaleString('hr-HR'),num=v=>String(v).replace('.',',');
const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36);
const day=()=>new Date().toLocaleDateString('hr-HR');
const now=()=>new Date().toLocaleString('hr-HR',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'});
const iso=()=>{let t=new Date();return new Date(t-t.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const types={graduate:'Diplomski rad',final:'Završni rad',seminar:'Seminarski rad',doctoral:'Doktorski rad',specialist:'Specijalistički rad',article:'Članak',project:'Projekt'};
const statusNames={verified:'Provjeren profil',partial:'Djelomičan profil',research:'U istraživanju',generic:'Opći predložak'};
const labels={ask:'Pitanje',edit:'Prijedlog',source:'Izvor',good:'Pohvala',note:'Komentar'};
const familyNames={stem:'Tehničko područje',social:'Društvene znanosti',arts:'Umjetničko područje',humanities:'Humanistika'};
const standard=['Uvod','Teorijski okvir','Metodologija','Rezultati','Rasprava','Zaključak','Literatura'];
const blueprints={
 empirical:['Uvod','Teorijski okvir','Istraživačka pitanja i hipoteze','Metodologija','Rezultati','Rasprava','Zaključak','Literatura'],
 comparison:['Uvod','Teorijski okvir','Odabir slučajeva i metoda','Analiza slučajeva','Usporedba nalaza','Zaključak','Literatura'],
 review:['Uvod','Pojmovi i teorijska polazišta','Metoda odabira literature','Pregled dosadašnjih istraživanja','Rasprava','Zaključak','Literatura'],
 project:['Uvod','Opis problema','Zahtjevi i metode','Razvoj rješenja','Ispitivanje i rezultati','Zaključak','Literatura'],
 theory:['Uvod','Temeljni pojmovi','Teorijski okvir','Analiza argumenata','Rasprava','Zaključak','Literatura'],
 creative:['Uvod','Kontekst i polazišta','Koncept rada','Proces izvedbe','Analiza rada','Zaključak','Literatura'],general:standard};
const blueNames={empirical:'Empirijsko istraživanje',comparison:'Usporedna analiza',review:'Pregled literature',project:'Projekt i razvoj',theory:'Teorijski rad',creative:'Umjetnički rad',general:'Opća struktura'};
function suggest(topic,family,kind){
 const s=plain(topic);
 if(/uspore|kompar|razlike izmed|versus/.test(s))return 'comparison';
 if(/pregled liter|sustavni pregled|meta.analiz|pregled istraz/.test(s))return 'review';
 if(/anket|empir|utjecaj|povezanost|ispitan|participacij|intervju|determinant/.test(s))return 'empirical';
 if(/teorij|filozof|pojam |kritika/.test(s))return 'theory';
 if(/projekt|projektir|prototip|implementac|optimiz|simulacij|aplikacij|algorit/.test(s)||kind==='project'||family==='stem')return 'project';
 if(family==='arts')return 'creative';
 return 'general'
}
const sectionKey=s=>{
 const x=plain(s).replace(/^\s*\d+(\.\d+)*\.?\s*/,'').replaceAll('-',' ');
 if(/^(popis )?(literatur|izvori i lit|bibliograf|references)/.test(x))return 'refs';
 if(/izjav|originality/.test(x))return 'declaration';
 if(/^(sadrzaj|table of contents)/.test(x))return 'toc';
 if(/naslovn/.test(x))return 'cover';
 if(/^(sazetak|sazetci)/.test(x))return 'abstract';
 if(/^(kljucne rijeci)/.test(x))return 'keywords';
 if(/^(zakljuc|conclusion)/.test(x))return 'end';
 if(/^(metod|materijal|ispitanici i metod|izvori podataka i met)/.test(x))return 'methods';
 if(/^(rezultati|nalazi)/.test(x))return 'results';
 if(/^teorijski/.test(x))return 'theory';
 if(/^(summary|keywords|popis ilustracija|popis tablica|popis slika|zadatak |zahval|zivotopis|prilozi|dodaci)/.test(x))return 'extra-'+x;
 return x
};
const fixLabel=s=>upperFirst((s||'').replace(/istrazivack/ig,'istraživačk').replace(/sveucilis/ig,'sveučiliš').replace(/zakljuc/ig,'zaključ').replace(/cestitosti/ig,'čestitosti').replace(/sazeta/ig,'sažeta').replace(/strucn/ig,'stručn').replace(/rjesenj/gi,'rješenj').replace(/\bsazetak\b/ig,'sažetak').replace(/\bkljucne\b/ig,'ključne').replace(/\brijeci\b/ig,'riječi').replace(/\bsadrzaj\b/ig,'sadržaj').replace(/\bzakljuc/ig,'zaključ').replace(/istraz/ig,'istraž').replace(/\bposten/ig,'pošten').replace(/cestitosti/ig,'čestitosti').replace(/zivotopis/ig,'životopis').replace(/\btehnick/ig,'tehničk').replace(/grafick/ig,'grafičk'));
const generic={id:'generic',label:'Opći akademski rad',u:'',kind:Object.keys(types),status:'generic',r:{},sec:[],src:[],v:{},ad:[],programs:[]};
const byProfile=id=>LEKTA.profiles.find(p=>p.id===id)||generic;
const school=p=>LEKTA.units[p.u]||{n:'Opći akademski rad',u:'Nije odabrano učilište',f:''};
const safeURL=x=>/^https?:\/\/[^\s<>]+$/i.test(x||'')?x:'';
function outlineFor(p,pattern,teacher=[]){
 const bag=[],used=new Set();
 const rules=p.sec.filter(x=>x[1]).map(([k,l])=>fixLabel(l)),byRule=new Set(rules.map(sectionKey));
 const demand=new Set(teacher.map(sectionKey)),rule=p.status==='verified'?'Profil Lekte':'Provjeri upute';
 const ideas=blueprints[pattern]||standard;
 const main=rules.find(n=>/^(izlaganj|sredisnj|glavni dio|razrada$)/.test(plain(n)));
 const specific=rules.some(n=>/^(metod|rezult|rasprav|teorij|rjesenj|razrada |istraz|cilj|projekt|pokus|postupak|materijal)/.test(plain(n)));
 function add(name,source,depth=0){
  const key=sectionKey(name);if(!key||used.has(key))return;
  used.add(key);bag.push({name,source,key,depth})
 }
 function insertBody(depth=0){
  if(!specific)for(const n of ideas.slice(1,-2))if(!byRule.has(sectionKey(n)))add(n,demand.has(sectionKey(n))?'Nastavnik':'Prijedlog',depth)
 }
 function addTeacher(){teacher.forEach(n=>{if(!byRule.has(sectionKey(n)))add(n,'Nastavnik')})}
 const intro=()=>{if(!byRule.has('uvod'))add('Uvod','Prijedlog')};
 function finish(){
  intro();insertBody();addTeacher();if(!byRule.has('end'))add('Zaključak','Prijedlog')
 }
 if(p.r.requireToc&&!byRule.has('toc'))add('Sadržaj',rule);
 if(!byRule.has('uvod')&&specific)intro();
 for(const n of rules){
  const k=sectionKey(n);
  if(['refs','end'].includes(k))finish();
  add(n,rule);
  if(n===main)insertBody(1);
  if(k==='uvod'&&!main)insertBody()
 }
 finish();if(!byRule.has('refs'))add('Literatura','Prijedlog');
 return bag
}
function formatFor(p,custom={}){
 const x=p.v,par=k=>x[k]?.[0]||{};
 const line=Number(par('line-spacing').multiplier),size=Number(par('font-size').fontSizePt);
 const m=par('margins'),paper=par('paper-size');
 return {font:par('font').fontName||'Times New Roman',size:size||12,spacing:line||1.5,justify:par('justify').val==='both',
 margins:['top','right','bottom','left'].map(k=>Number(m[k])||2.5),paper:[Number(paper.w)||21,Number(paper.h)||29.7],...custom}
}
const presetTemplates=[['Pojasni pojam','Kako definiraš ovaj pojam i kako ga mjeriš u istraživanju?'],['Navedi izvor','Navedi izvor za ovu tvrdnju i označi stranicu.'],['Metoda','Objasni zašto si odabrala ovu metodu.'],['Usporedba','Navedi na koju se skupinu odnosi ovaj podatak.'],['Pohvala','Primjer dobro povezuje teoriju s nalazom.']];
function blank(name,profile,kind){
 return {id:uid(),name,profile,kind,author:SAMPLE.student,mentor:SAMPLE.teacher,html:'<h2>Uvod</h2><p><br></p>',sources:[],threads:[],versions:[],snapshots:[],bookmarks:[],notes:'',chapterNotes:{},stash:[],todos:[],goal:300,today:iso(),startWords:0,due:'',thesis:'',diary:[],outline:[],plan:[],shared:[],privateNote:'',minutes:[],rev:0,teacherMsg:'',reviewed:0,fields:{},styles:{},session:'',foot:[],trace:[],frozen:false}
}
function example(){
 const d=blank(SAMPLE.title,'fpzg-politologija-diplomski','graduate');
 d.sources=[{id:'ref1',who:'Verba, Sidney i Nie, Norman H.',short:'Verba i Nie',year:'1972',name:'Participation in America: Political Democracy and Social Equality',out:'New York: Harper & Row',type:'Knjiga'},
 {id:'ref2',who:'van Deth, Jan W.',short:'van Deth',year:'2014',name:'A conceptual map of political participation',out:'Acta Politica 49(3), 349–367',type:'Članak'}];
 function paper(i){
  return SAMPLE.chapters.map((c,j)=>'<h2 id="s'+j+'">'+esc(c.title)+'</h2>'+c.blocks.filter(a=>a[i]).map(([id,...v])=>'<p id="b'+id+'"'+(['p','q'].includes(id)?' data-ref="'+(id==='q'?'ref2':'ref1')+'"':'')+'>'+esc(v[i-1]).replace('(van Deth, 2014)','<a data-cite="ref2" href="#ref2">(van Deth, 2014)</a>')+'</p>').join('')).join('')
 }
 d.html=paper(3);d.versions=[1,2,3].map((n,i)=>({n,html:paper(n),date:['17. 11.','28. 11.','11. 12.'][i],title:d.name,label:'V'+n,kind:'Pregled'}));d.reviewed=2;
 d.threads=SAMPLE.comments.map(c=>({...c,version:3,by:'mentor',anchors:[{pid:'b'+c.block,quote:c.quote},...(c.linked||[]).map((q,i)=>({pid:i?'bn':'bh',quote:q}))],replies:c.replies||[],state:c.resolved?'done':c.id===6?'review':'open'}));
 d.plan=[1,2,6];d.shared=d.plan.slice();d.thesis='Kako je praćenje političkih sadržaja na internetu povezano sa sudjelovanjem mladih izvan mreže?';d.goal=700;d.startWords=0;d.saved=now();
 return d
}
function initial(){
 const demo=example();return {id:demo.id,works:[demo],prefs:{theme:'dark',paper:'light',scale:100,font:'Newsreader',line:1.67,toolbar:['bold','italic','underline','list','quote','cite','insert'],spell:true,hideLeft:false,hideRight:false,gutter:true,marks:true,layout:'full',smooth:true},templates:{},phrases:presetTemplates,bank:[],revision:0}
}
const KEY='ductura.ogledni-rad.v1';
let memoryOnly=false;
function readState(){
 try{const x=JSON.parse(sessionStorage.getItem(KEY));if(x?.works?.some(w=>w.id===x.id))return x}catch{}
 return initial()
}
const state=readState(),prefs=state.prefs;
// Keep an explicit continuous-view choice, including in an existing tab.
prefs.pages??=true;
let work=state.works.find(w=>w.id===state.id),mentor=false,focusMode=false,tab='mentor',leftTab='contents',filter='open',selected=1,active=0,mode='write';
const profile=()=>byProfile(work.profile),setup=()=>state.templates[work.profile+'|'+work.kind]||{};
const form=()=>formatFor(profile(),work.styles);
const thread=id=>work.threads.find(c=>c.id===Number(id));
const editable=()=>!mentor&&!work.frozen&&mode==='write';
const clipboardHTML=html=>html.replace(/<mark[^>]*data-private[^>]*>([\s\S]*?)<\/mark>/gi,'$1');
function record(action){work.diary.unshift([now(),action]);work.diary.length=Math.min(100,work.diary.length)}
function save(){
 const wasMemoryOnly=memoryOnly;
 try{const old=JSON.parse(sessionStorage.getItem(KEY));if(old&&old.revision!==state.revision){memoryOnly=true;conflict=true;return false}
 state.revision++;try{sessionStorage.setItem(KEY,JSON.stringify(state))}catch(e){state.revision--;throw e}memoryOnly=false;return true}catch{memoryOnly=true;return false}
 finally{if(memoryOnly!==wasMemoryOnly&&typeof statusLabel==='function')statusLabel(undefined,true)}
}
let conflict=false;
function citeStyle(w=work){
 const x=w.citation||byProfile(w.profile).r.recommendedCitation;
 return ['fpzg','apa7','harvard','vancouver','ieee','chicago-author'].includes(x)?x:'manual'
}
function citeText(s,page='',list=work.sources){
 const v=citeStyle(),n=list.findIndex(t=>t.id===s.id)+1;
 const a=s.short||s.who.split(',')[0];
 if(v==='ieee'||v==='vancouver')return (v==='ieee'?'[':'(')+n+(v==='ieee'?']':')')+(page?', str. '+page:'');
 const tail=page?(v==='fpzg'?': ':', str. ')+page:'';
 return v==='manual'?(s.custom||'('+a+', '+s.year+tail+')'):'('+a+(v==='chicago-author'?' ':', ')+s.year+tail+')'
}
function refText(s){return [s.who+' ('+s.year+')',s.name.replace(/[.]$/,'')+'.',s.out,s.url].filter(Boolean).join(' ').replace(/[.]?$/,'.')}
function countLabel(n,one,two,many){return n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?two:many}

