/* Studio · Analiza istraživanja. Saved results keep source addresses and original inputs.
   A change in the source is visible without rewriting a previous observation. */
(()=>{
'use strict';
const D=window.D30,{h,register,button,field,select,icon}=D;
const B=(k,t,i='',v='soft',data={})=>button('sc-'+k,t,i,v,Object.entries(data).map(([k,v])=>`data-${k}="${h(v)}"`).join(' '));
const K=s=>`<span class="d-kicker">${h(s)}</span>`;
const tag=s=>`<span class="d-tag">${h(s)}</span>`;
const note=s=>`<p class="d-note">${h(s)}</p>`;
const Q=(c,k)=>c.root.querySelector('#sc-'+k);
const val=(c,k)=>Q(c,k)?.value.trim()||'';
const review=c=>c.privateReview&&c.teacher&&!c.imported;
const privateOrigin='Privatna analitička kopija';
// Previously saved analytical copies only carried their source description.
const analytical=d=>d?.imported&&(d.analytical||d.origin===privateOrigin);
const role=c=>c.teacher?'Nastavnik':'Student';
const paras=c=>c.blocks.filter(b=>b.kind==='p'&&b.text.trim());
const para=(c,id)=>paras(c).find(b=>b.id===id);
const jump=(c,id)=>para(c,id)?B('jump',para(c,id).heading,'ArrowUpRight','quiet',{id}):id?note('Odlomak nije dostupan u ovoj inačici.'):'';
const options=arr=>Object.fromEntries(arr.map(o=>[o.id,o.name]));
const blockOpt=c=>({'':'Bez veze s tekstom',...Object.fromEntries(paras(c).map(b=>[b.id,b.heading+' · '+b.text.slice(0,51)+(b.text.length>51?'…':'')]))});
const ops={
  pp:['Razlika udjela u postotnim bodovima','(A ÷ B − C ÷ D) × 100',' p. b.',['Prvi broj','Prva osnovica','Drugi broj','Druga osnovica']],
  share:['Udio u postocima','A ÷ B × 100',' %',['Dio','Cjelina']],
  relative:['Relativna promjena','(A − B) ÷ B × 100',' %',['Nova vrijednost','Polazna vrijednost']],
  div:['Omjer','A ÷ B',''],minus:['Razlika','A − B',''],plus:['Zbroj','A + B',''],times:['Umnožak','A × B',''],avg:['Prosjek dviju vrijednosti','(A + B) ÷ 2','']
};
const A='ABCD',nIn=op=>op==='pp'?4:2;
const address=(r,c)=>String.fromCharCode(65+c)+(r+2);
const valid=x=>/^[+-]?\d+([.,]\d+)?$/.test(String(x))&&String(x).length<=18;
const number=x=>valid(x)?Number(String(x).replace(',','.')):NaN;
const hr=x=>String(x).replace('.',',');
const rowName=(d,r)=>!valid(d.rows[r][0])&&d.rows[r][0]?d.rows[r][0]:'Redak '+(r+2);
const formula=(op,inputs)=>ops[op][1].replace(/[A-D]/g,x=>{const s=hr(inputs[A.indexOf(x)]);return /^-/.test(s)?'('+s+')':s;});
/* Decimal inputs become integer fractions so repeated ratios and ties are exact. */
function fraction(s){
  const [whole,tail='']=String(s).split(/[.,]/);
  return [BigInt(whole+tail),10n**BigInt(tail.length)];
}
function equalDecimal(x,y){
  const [a,b]=fraction(x),[j,l]=fraction(y);
  return a*l===b*j;
}
function round([n,d],places){
  if(d===0n)throw Error('Dijeljenje nulom nije moguće. Odaberi drugu osnovicu.');
  if(d<0n){n=-n;d=-d;}
  const scaled=(n<0n?-n:n)*10n**BigInt(places);
  const x=scaled/d+(2n*(scaled%d)>=d?1n:0n);
  const text=String(x).padStart(places+1,'0');
  return (n<0n&&x!==0n?'-':'')+(places?text.slice(0,-places)+','+text.slice(-places):text);
}
function compute(op,values,places){
  if(values.length!==nIn(op)||!values.every(valid))throw Error('Odabrane ćelije moraju sadržavati brojeve.');
  const add=([a,b],[x,y])=>[a*y+x*b,b*y],sub=([a,b],[x,y])=>[a*y-x*b,b*y];
  const mul=([a,b],[x,y])=>[a*x,b*y],div=([a,b],[x,y])=>[a*y,b*x];
  const [a,b,c,d]=values.map(fraction),pct=[100n,1n];
  const f={
    pp:()=>mul(sub(div(a,b),div(c,d)),pct),share:()=>mul(div(a,b),pct),
    relative:()=>mul(div(sub(a,b),b),pct),div:()=>div(a,b),minus:()=>sub(a,b),
    plus:()=>add(a,b),times:()=>mul(a,b),avg:()=>div(add(a,b),[2n,1n])
  }[op]();
  return round(f,places);
}
function setup(d){
  const rows=d.rows.map((row,r)=>row.map((raw,c)=>valid(raw)?{r,c}:null).filter(Boolean)).filter(row=>row.length);
  const x=rows[0]||[],y=rows[1]||x;
  const cells=[x.at(-1),x.at(-2)||y.at(-1),y.at(-1),y.at(-2)||x.at(-1)].map(p=>p?{...p}:{r:0,c:0});
  const op=x.length>1&&rows.length>1?'pp':x.length>1?'share':'minus';
  return {sid:d.id,op,cells,places:1,label:'',pid:d.blocks?.[0]||''};
}
function observe(d,f){
  const inputs=f.cells.slice(0,nIn(f.op)).map(({r,c})=>d.rows[r]?.[c]);
  try{return {inputs,value:compute(f.op,inputs,f.places)};}
  catch(e){return {inputs,error:e.message};}
}
function snapshot(d,f,when,actor,id){
  const obs=observe(d,f);
  const cells=f.cells.slice(0,4).map(({r,c})=>({r,c,col:d.headers[c],row:rowName(d,r)}));
  return {...f,...obs,id,cells,when,actor,source:d.name,origin:d.origin,label:f.label||ops[f.op][0]};
}
function status(s,d){
  if(!d)return 'Izvor nedostaje';
  const live=observe(d,s);
  return live.inputs.every((v,i)=>v===s.inputs[i])?'Isti ulazi':'Ulazi su promijenjeni';
}
// A render gets a new context. Keep the table and verification inputs in
// memory for this view so Save uses precisely the values that produced the
// visible result. Reopening or refreshing reads any later source edits.
function workingCopy(c,kind,source){
  const copies=c.analysisCopies??={};
  if(!copies[kind]||copies[kind].id!==source.id)copies[kind]=structuredClone(source);
  return copies[kind];
}
function sourceNote(c,source,prefix='',table=source){
  // Evidence imports, legacy tables and detached calculations keep their
  // original provenance, even when the displayed values are snapshotted.
  if(!table?.analytical||source.origin!==privateOrigin||
    (c.analysisCopies?.table!==source&&c.analysisCopies?.trial!==source))return note(prefix+source.origin);
  const scope='Računaš na kopiji u pregledniku. Tablica i spremljeni izračuni čuvaju se u privatnim bilješkama na poslužitelju.';
  return `<details class="sc-storage"><summary class="d-note" title="${h(scope)}" aria-description="${h(scope)}">${h(prefix)}Lokalna analitička kopija</summary>${note(scope)}</details>`;
}
function state(c){
  const res=c.data.research||D.research(c);
  const st=c.data.science??={saved:[],notes:[],checks:[],local:[]};
  const u=c.ui.science??={};
  if(!st.ready){
    st.ready=true;
    const d=res.sets.find(d=>d.id==='groups');
    if(c.demo&&d){
      const f=setup(d);
      if(!observe(d,f).error)st.saved.push(snapshot(d,{...f,label:'Razlika između dviju skupina'},'Ogledni izračun','Student','sample'));
      st.notes.push({id:'demo',label:'Prikazati udjele po skupinama',why:'Skupine imaju zasebne osnovice. Broj aktivnih promatramo u odnosu na broj sudionika u svakoj skupini.',alt:'Usporedba samo apsolutnih brojeva.',kind:'Analiza',pid:'j',sid:d.id,when:'Ogledni primjer',actor:'Student'});
    }
  }
  if(u.role!==role(c))Object.assign(u,{role:role(c),trial:null,entry:null,importing:false});
  const sets=[...res.sets,...st.local],set=id=>sets.find(t=>t.id===id);
  const newArg=u.arg!==c.args;
  if(newArg){
    u.arg=c.args;
    if(c.args?.sid&&set(c.args.sid))u.sid=c.args.sid;
    if(c.args?.calc)u.chosen=c.args.calc;
    if(c.args?.block){
      u.block=c.args.block;
      const source=res.links.find(l=>l.pid===u.block)?.sid||sets.find(t=>t.blocks?.includes(u.block))?.id;
      if(source&&!c.args.sid)u.sid=source;
    }
  }
  const d=set(u.sid)||set(c.ui.ev?.sid)||sets[0];
  if(u.table&&u.sid!==d?.id)Object.assign(u,{table:false,remove:false,cell:''});
  // Unconfirmed settings belong to a source, never to the saved notes.
  if(review(c)&&u.byTable){
    for(const sid of u.byTable.keys())if(!set(sid))u.byTable.delete(sid);
  }
  if(d&&u.form?.sid!==d.id){
    if(review(c)&&u.form&&set(u.form.sid)){
      (u.byTable??=new Map()).set(u.form.sid,{form:u.form,chart:u.chart});
    }
    const previous=review(c)&&u.byTable?.get(d.id);
    u.sid=d.id;u.form=previous?.form??setup(d);u.chart=previous?.chart??null;
    // A new analytical copy is unrelated to the last selection in another table.
    const selected=c.args?.block===c.selected||c.quote||c.selected!==c.blocks[0]?.id;
    if(!previous&&review(c)&&!analytical(d)&&selected&&para(c,c.selected))u.form.pid=c.selected;
  }
  if(d&&newArg&&c.args?.block&&para(c,c.args.block)){
    // The values tool may pass the current paragraph even for an unlinked cell.
    const pid=c.args.block;
    if(!review(c)||!analytical(d)||!c.args.sid||d.blocks?.includes(pid)||res.links.some(l=>l.sid===d.id&&l.pid===pid))u.form.pid=pid;
  }
  if(review(c)&&newArg&&c.args?.sid){u.importing=false;u.table=false;}
  const saved=st.saved.find(x=>x.id===u.chosen)||st.saved[0];
  // Inspect the saved calculation's source without replacing another working table.
  const preview=review(c)&&c.args?.trialSource&&set(c.args.trialSource);
  const table=review(c)&&d&&!preview&&!u.table&&!u.importing?workingCopy(c,'table',d):d;
  const trial=review(c)&&saved?workingCopy(c,'trial',saved):saved;
  return {c,res,st,u,sets,d:preview||table,set,saved:trial,f:u.form,preview};
}
function nav(x){
  const {c,sets,d}=x;
  return `<div class="sc-top">${d?select('sc-set','Izvorna tablica',options(sets),d.id):''}<div class="d-row">${d?B('table','Pregled tablice','Table2','soft',{id:d.id}):''}${B('import',c.teacher||c.frozen?'Analiziraj CSV':'Uvezi tablicu','FileUp')}</div></div>`;
}
function storageInfo(label,description){
  return `<details class="sc-storage"><summary class="d-note"><span>${h(label)}</span> <u>Više</u></summary>${note(description)}</details>`;
}
function tablePreview({c,u,d}){
  const origin=review(c)&&analytical(d)&&d.origin===privateOrigin
    ?storageInfo(d.origin,'Tablica je privatna i čuva se na poslužitelju. Nakon potvrde uklanjaju se tablica i sve njezine veze. Tekst rada ostaje isti.')
    :note(d.origin);
  const cell=(v,r,col)=>{
    const active=u.cell===address(r,col);
    const value=active&&!d.local
      ?`<button type="button" class="sc-edit-cell" data-do="sc-edit-cell" data-id="${h(d.id)}" data-r="${r}" data-c="${col}" aria-label="Uredi ćeliju ${address(r,col)} · ${h(v)}" title="Uredi ćeliju">${h(v)}</button>`
      :h(v);
    return `<td class="${active?'sc-hi':''}">${value}</td>`;
  };
  const rows=d.rows.map((row,r)=>`<tr><th>${r+2}</th>${row.map((v,col)=>cell(v,r,col)).join('')}</tr>`).join('');
  const remove=u.remove?`<div class="d-row">${note('Spremljeni izračuni zadržat će izvorne vrijednosti.') }${B('remove-local','Potvrdi uklanjanje','','danger')}${B('cancel','Odustani')}</div>`:
    B('remove',d.local?'Ukloni lokalnu tablicu':'Ukloni privatnu tablicu','Trash2','quiet');
  return `<div class="d-card d-stack"><div class="d-between"><h2>${h(d.name)}</h2>${B('cancel','Natrag','ArrowLeft')}</div>${origin}<div class="sc-table"><table><thead><tr><th></th>${d.headers.map(s=>`<th>${h(s)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>${remove}</div>`;
}
function landing(x){
  const {u,d}=x;
  if(x.preview)return tablePreview({c:x.c,u:{},d});
  if(u.importing)return `<div class="d-card d-stack"><h2>Analitička kopija tablice</h2>${review(x.c)
    ?storageInfo('Uvezi tablicu bez osobnih podataka. Privatno na poslužitelju.','Računaš na lokalnoj kopiji. Tablica se sprema u privatne bilješke uz ovaj rad na poslužitelju (Podaci i dokazi).')
    :note('Koristi samo ogledne podatke bez osobnih podataka. Kopija ostaje u ovoj lokalnoj analizi i vidljiva je objema ulogama. Izvorni rad ostaje neizmijenjen.')}${field('sc-name','Naziv tablice')}<input type="file" id="sc-file" aria-label="CSV ili TSV" accept=".csv,.tsv,.txt">${field('sc-raw','Ili zalijepi tablicu','','Skupina;Ukupno;Odaziv\nA;40;22\nB;32;12','area')}${note('Prvi red sadrži zaglavlja. Najviše 200 redaka i 12 stupaca. Razdvoji stupce zarezom, točkom sa zarezom ili tabulatorom.')}<div class="d-row">${B('save-local','Otvori kopiju','Check','primary') }${B('cancel','Odustani')}</div></div>`;
  if(!d)return `<div class="d-card d-stack"><h2>Odaberi podatke za analizu</h2>${note('Uvezi tablicu s barem jednim stupcem brojčanih vrijednosti.') }${nav(x)}</div>`;
  if(u.table&&(d.local||(review(x.c)&&analytical(d))))return tablePreview(x);
  if(!d.rows.some(row=>row.some(valid)))return `<div class="d-stack">${nav(x)}${note('Nema odgovarajućih brojeva. Odaberi drugu tablicu.')}</div>`;
  return '';
}
const origin=(d,p)=>B('cell',address(p.r,p.c)+' · '+d.headers[p.c],'ArrowUpRight','quiet',{id:d.id,r:p.r,c:p.c});
const placesText=p=>'Decimalna mjesta · '+p+'. Zaokružuje se samo konačni rezultat. Na točnoj polovici zaokružuje se od nule.';
function inputs(x){
  const {f,d}=x,cols=d.headers.map((v,i)=>[i,v]).filter(([i])=>d.rows.some(row=>valid(row[i])));
  return f.cells.slice(0,nIn(f.op)).map((p,i)=>{
    const rows=d.rows.map((row,r)=>[r,(r+2)+' · '+rowName(d,r)+' · '+hr(row[p.c])]).filter(([r])=>valid(d.rows[r][p.c]));
    return `<div class="sc-var"><div class="d-between"><strong>${A[i]} · ${h(ops[f.op][3]?.[i]||'Vrijednost')}</strong>${origin(d,p)}</div><div class="sc-pair">${select('sc-col'+i,'Stupac',Object.fromEntries(cols),p.c)}${select('sc-row'+i,'Redak i broj',Object.fromEntries(rows),p.r)}</div></div>`;
  }).join('');
}
function result(d,f){
  const {inputs,value,error}=observe(d,f),[name,eq,unit]=ops[f.op];
  const extra=f.op==='pp'&&!error?`<div class="sc-mini">${[0,2].map(i=>`<div><span>${h(rowName(d,f.cells[i].r))}</span><b>${compute('share',inputs.slice(i,i+2),Math.min(6,f.places+2))} %</b></div>`).join('')}</div>${note('Razlika udjela izražava se u postotnim bodovima. Međurezultati su prikazani skraćeno.') }`:'';
  return `<div class="d-paper sc-result d-stack" aria-live="polite">${K(name)}<div class="sc-eq">${h(eq)}</div>${error?`<p>${h(error)}</p>`:`<div class="sc-eq">${h(formula(f.op,inputs))}</div><div class="sc-answer">${h(value)}<small>${h(unit)}</small></div>${extra}${note(placesText(f.places))}`}</div>`;
}
function traceText(c,d,f){
  const block=para(c,f.pid);
  if(!block)return '';
  const {inputs,value,error}=observe(d,f);
  if(error)return '';
  const matches=[...block.text.matchAll(/(?<![\p{L}\d])[+-]?\d+(?:[.,]\d+)?(?![\p{L}\d])/gu)].filter(m=>m[0].length<=80);
  const number=matches.find(m=>equalDecimal(m[0],value));
  const present=inputs.flatMap((v,i)=>matches.some(m=>equalDecimal(v,m[0]))?[A[i]]:[]);
  const at=number?.index??(matches.length?matches[0].index:0);
  const left=Math.max(0,at-96),end=at+(number?.[0].length||0),right=end+144;
  const quote=(left?'…':'')+h(block.text.slice(left,at))+(number?'<mark class="sc-mark">'+h(number[0])+'</mark>':'')+h(block.text.slice(end,right))+(block.text.length>right?'…':'');
  return '<div class="sc-item"><div class="d-between">'+K('U odlomku')+jump(c,block.id)+'</div><div class="d-quote">'+quote+'</div><div class="d-row">'+
    tag(number?'Rezultat se pojavljuje u tekstu':'Rezultat nije zapisan brojkom')+(present.length?tag('Pronađeni ulazi · '+present.join(', ')):'')+'</div>'+
    note('Uspoređuju se brojčani zapisi. Provjeri odnose li se na isti podatak i jedinicu.')+'</div>';
}
function savedList(x){
  const {st,set,c}=x;
  return st.saved.length?`<div class="d-card d-stack"><h2>Spremljeni izračuni</h2>${st.saved.map(s=>{
    const d=set(s.sid),live=d&&observe(d,s);
    return `<div class="sc-item"><div class="d-between"><strong>${h(s.label)}</strong>${tag(status(s,d))}</div>${note(s.source+' · '+s.actor+' · '+s.when)}<div class="sc-eq">${h(s.value+ops[s.op][2])}${d&&status(s,d)!=='Isti ulazi'?' → '+h(live.error||live.value+ops[s.op][2]):''}</div><div class="d-row">${B('trial','Ponovi izračun','RefreshCcw','soft',{id:s.id})}${d?B('restore','Otvori s trenutačnim podacima','','quiet',{id:s.id}):''}${jump(c,s.pid)}</div></div>`;
  }).join('')}</div>`:'';
}
function calculations(c){
  const x=state(c),{d,f}=x,empty=landing(x);
  if(empty)return `<div class="d-stack">${empty}${savedList(x)}</div>`;
  const opsOptions=Object.fromEntries(Object.entries(ops).map(([k,a])=>[k,a[0]]));
  return `<div class="d-stack sc-body">${nav(x)}<div class="d-grid"><div class="d-card d-stack"><div class="sc-pair">${select('sc-op','Postupak',opsOptions,f.op)}${select('sc-places','Decimalna mjesta',{0:0,1:1,2:2,3:3,4:4,5:5,6:6},f.places)}</div>${inputs(x)}${note('Brojevi redaka uključuju zaglavlje. Promjena ćelije u izvornoj tablici mijenja račun.')}</div>
    <div class="d-stack">${result(d,f)}<div class="d-card d-stack">${K('Trag izračuna')}<strong>${h(d.name)}</strong>${sourceNote(c,d)}${field('sc-label','Naziv izračuna',f.label,ops[f.op][0])}${select('sc-pid','Odlomak',blockOpt(c),f.pid)}${traceText(c,d,f)}<div class="d-row">${!observe(d,f).error?B('save','Spremi za provjeru','BookmarkPlus','primary'):''}${B('chart','Grafikon','ChartNoAxesColumn')}</div>${note('Spremanjem bilježiš ulazne vrijednosti, postupak i rezultat. U tekst se ništa ne upisuje.')}</div></div></div>${savedList(x)}</div>`;
}


const kinds={Plan:'Plan',Uzorak:'Uzorak',Metoda:'Metoda',Analiza:'Analiza',Prikaz:'Prikaz',Ostalo:'Ostalo'};
function journal(c){
  const x=state(c),{st,u,sets,set}=x;
  const prev=st.notes.find(n=>n.id===u.entry);
  const items=st.notes.filter(n=>(!u.kind||u.kind===n.kind)&&(!u.actor||n.actor===u.actor));
  const form=u.entry?`<div class="d-card d-stack"><div class="d-between"><h2>${prev?'Dopuna odluke':'Nova odluka'}</h2>${tag(role(c))}</div>${prev?note('Prethodna odluka ostaje u dnevniku · '+prev.label):''}
    ${select('sc-kind','Područje',kinds,prev?.kind||u.kind)}${field('sc-decision','Što je odlučeno?', '', '', 'text','maxlength="180"') }${field('sc-why','Zašto?', '', 'Obrazloži odabir i njegova ograničenja.', 'area','maxlength="4000"') }${field('sc-alternative','Koja je druga mogućnost razmotrena?', '', 'Neobvezno','area','maxlength="2000"')}
    ${select('sc-block','Povezani odlomak',blockOpt(c),prev?.pid||u.block||c.selected)}${sets.length?select('sc-dataset','Skup podataka',{'':'Bez skupa',...options(sets)},prev?.sid||''):''}
    <div class="d-row">${B('commit','Zabilježi odluku','Check','primary') }${B('cancel','Odustani')}</div>${note(review(c)?'Zapis ostaje privatan. Naknadne promjene bilježe se kao dopune.':'Zapis je vidljiv objema ulogama. Naknadne promjene bilježe se kao dopune.')}</div>`:'';
  const timeline=items.map(n=>{
    const d=set(n.sid),b=para(c,n.pid),before=st.notes.find(v=>v.id===n.prev);
    return `<article class="d-card d-stack sc-entry"><div class="d-between">${tag(n.kind)}${note(n.actor+' · '+n.when)}</div>${before?note('Dopuna · '+before.label):''}<h2>${h(n.label)}</h2><p class="sc-note">${h(n.why)}</p>
      ${n.alt?`<div class="sc-item">${K('Razmotrena mogućnost')}<p class="sc-note">${h(n.alt)}</p></div>`:''}
      ${b?`<div class="d-quote">${h(b.text.slice(0,200)+(b.text.length>200?'…':''))}</div>`:''}<div class="d-row">${jump(c,n.pid)}${d?B('table',d.name,'Table2','quiet',{id:d.id}):n.sid?note('Povezana tablica više nije dostupna.'):''}${!u.entry?B('amend','Dopuni','Plus','soft',{id:n.id}):''}</div></article>`;
  }).join('');
  return `<div class="sc-body d-stack"><div class="sc-top"><div class="sc-pair">${select('sc-filterkind','Područje',{'':'Sva područja',...kinds},u.kind)}${select('sc-actor','Autor',{'':'Obje uloge',Student:'Student',Nastavnik:'Nastavnik'},u.actor)}</div>${!form?B('add','Nova odluka','Plus','primary'):''}</div>
    <div class="${form?'d-grid':'sc-journal'}">${form}<div class="d-stack">${timeline||`<div class="d-empty">Nema zapisa za ovaj odabir.</div>`}</div>
    ${form?'':`<div class="d-card d-stack">${K('Veze s odlukama')}<strong>Od podatka do obrazloženja</strong>${note('Bilježi odluke o uzorku, metodi i prikazu rezultata. Dopunom možeš objasniti što se promijenilo od prethodne inačice.') }<div class="d-row">${B('calculate','Izračuni','Sigma') }${B('protocol','Ponovljivost','RefreshCcw')}</div></div>`}</div></div>`;
}
function reproduce(c){
  const x=state(c),{saved:s,st,u,set}=x;
  if(!s)return `<div class="d-card d-stack"><h2>Za početak spremi izračun</h2>${note('Sačuvaj ćelije, postupak i decimalna mjesta za neovisnu provjeru.')}<div>${B('calculate','Otvori izračune','Sigma','primary')}</div></div>`;
  const d=set(s.sid),live=d&&observe(d,s),diff=status(s,d)!=='Isti ulazi';
  if(u.trial?.id!==s.id){
    if(review(c)){
      const pending=u.pendingTrials??=new Map();
      if(u.trial?.step===1||u.trial?.step===2)pending.set(u.trial.id,u.trial);
      u.trial=pending.get(s.id)??{id:s.id,step:0};
      pending.delete(s.id);
    }else u.trial={id:s.id,step:0};
  }
  const t=u.trial,stage=['Izvor','Ulazi','Račun','Usporedba'],saved=st.checks.filter(r=>r.id===s.id);
  const legs=s.cells.slice(0,s.inputs.length);
  const stepper=`<div class="sc-steps">${stage.map((name,i)=>`<div class="${i<=t.step?'sc-active':''}" ${i===t.step?'aria-current="step"':''}><span>${i<t.step?'✓':i+1}</span> ${name}</div>`).join('')}</div>`;
  const sourceCard=`<div class="d-card d-stack">${K('Ulazi u trenutku spremanja')}<h2>${h(s.source)}</h2>${sourceNote(c,s,'',d)}${legs.map((p,i)=>`<div class="sc-item"><div class="d-between"><strong>${A[i]} · ${address(p.r,p.c)}</strong><strong>${h(hr(s.inputs[i]))}</strong></div>${note(p.row+' · '+p.col)}${d&&s.inputs[i]!==live.inputs[i]?tag('Sada · '+hr(live.inputs[i])):''}</div>`).join('')}${d?`<div>${B('table','Pregledaj izvor','Table2','soft',{id:d.id})}</div>`:''}${jump(c,s.pid)}</div>`;
  let content='';
  if(t.step===0)content=`<h2>Pregledaj podrijetlo podataka</h2>${note(s.actor+' · '+s.when)}<div class="d-row">${tag(status(s,d))}</div><p>${diff?'Provjera koristi spremljene vrijednosti. Promjene u izvoru prikazat će se zasebno.':'Usporedi stupce i retke sa spremljenim ulazima. Izračun ćeš ponoviti prije nego što vidiš spremljeni rezultat.'}</p><div>${B('begin','Provjeri ulaze','ArrowRight','primary')}</div>`;
  if(t.step===1)content=`<h2>Ponovno unesi vrijednosti</h2>${note('Prepiši iznose iz spremljenih ćelija. Prihvaćaju se decimalni zarez i točka.') }<div class="sc-pair">${legs.map((p,i)=>field('sc-in'+i,A[i]+' · '+address(p.r,p.c),'','','text','inputmode="decimal"')).join('')}</div><div class="d-row">${B('verify-input','Usporedi ulaze','Check','primary') }${B('back','Natrag')}</div>`;
  if(t.step===2)content=`<h2>Izračunaj samostalno</h2>${note(ops[s.op][0])}<div class="d-paper sc-eq">${h(ops[s.op][1])}</div>${note(placesText(s.places))}${field('sc-answer','Tvoj rezultat'+(ops[s.op][2]?' ('+ops[s.op][2].trim()+')':''),'','Samo broj','text','inputmode="decimal"')}<div class="d-row">${B('verify','Usporedi rezultate','GitCompare','primary') }${B('back','Natrag')}</div>`;
  if(t.step===3){
    const suffix=ops[s.op][2];
    const part=(title,v)=>`<div class="d-between"><span>${h(title)}</span><strong>${h(v)}</strong></div>`;
    content=`<h2>${t.match?'Rezultati se podudaraju':'Rezultati se razlikuju'}</h2>${part('Tvoj račun',hr(t.answer)+suffix)}${part('Ponovljeni račun',t.result+suffix)}${part('Spremljeni rezultat',s.value+suffix)}
      ${diff?part('Sadašnji izvor',!d?'Nedostaje':live.error||live.value+suffix):''}
      <div class="d-paper sc-eq">${h(formula(s.op,t.inputs))} = ${h(t.result+suffix)}</div>
      ${note(diff?'Zaključak provjere vrijedi samo za spremljene ulaze.':'Usporedba vrijedi za ovaj račun i zadana decimalna mjesta.')}
      <div class="d-row">${!t.logged?B('log','Zabilježi provjeru','Check','primary'):tag('Provjera zabilježena') }${B('reset','Pokušaj ponovno','RefreshCcw')}</div>`;
  }
  return `<div class="sc-body d-stack"><div class="sc-top">${select('sc-saved','Izračun za provjeru',Object.fromEntries(st.saved.map(v=>[v.id,v.label+' · '+v.when])),s.id)}${B('calculate','Svi izračuni','Sigma')}</div>${stepper}
    <div class="d-grid"><div class="d-card d-stack">${K('Korak '+(t.step+1)+' od 4 · '+role(c))}${content}</div>${sourceCard}</div>
    ${saved.length?`<div class="d-card d-stack"><h2>Zabilježene provjere</h2>${saved.map(r=>`<div class="d-between sc-item"><strong>${h(r.actor+' · '+r.when)}</strong>${tag(r.match?'Podudaranje':'Razlika') }${note(r.sourceStatus)}</div>`).join('')}</div>`:''}</div>`;
}
function prepChart(d){
  const f=setup(d);
  return {col:f.cells[0].c,den:f.op==='pp'||f.op==='share'?String(f.cells[1].c):'',by:'0',sort:'start',style:'bar',q:'',min:'',selected:f.cells[0].r};
}
// Screen coordinates may use floats. Sorting and thresholds must distinguish
// adjacent large integers and compare exact percentages before rounding.
function chartFraction(row,p){
  const [a,b]=fraction(row[p.col]);
  if(p.den==='')return [a,b];
  const [c,d]=fraction(row[p.den]);
  return c<0n?[-100n*a*d,-b*c]:[100n*a*d,b*c];
}
function compareFractions([a,b],[c,d]){
  const diff=a*d-c*b;
  return diff<0n?-1:diff>0n?1:0;
}
function chartData(d,p){
  const rows=[];let absent=0;
  const minimum=p.min===''?null:fraction(p.min);
  d.rows.forEach((row,r)=>{
    const a=number(row[p.col]),den=p.den===''?1:number(row[p.den]);
    if(!Number.isFinite(a)||!Number.isFinite(den)||den===0){absent++;return;}
    const v=p.den===''?a:a/den*100,label=row[p.by]||'Redak '+(r+2);
    if(!label.toLocaleLowerCase('hr').includes(p.q.toLocaleLowerCase('hr')))return;
    const exact=chartFraction(row,p);
    if(minimum&&compareFractions(exact,minimum)<0)return;
    rows.push({r,label,v,exact,pretty:p.den===''?hr(row[p.col]):compute('share',[row[p.col],row[p.den]],2)+' %'});
  });
  if(p.sort!=='start')rows.sort((a,b)=>compareFractions(a.exact,b.exact)*(p.sort==='up'?1:-1));
  return {rows,absent};
}
function charts(c){
  const x=state(c),{d,u,res}=x,empty=landing(x);if(empty)return empty;
  const p=u.chart??=prepChart(d);
  const cols=Object.fromEntries(d.headers.map((v,i)=>[i,v]).filter(([i])=>d.rows.some(row=>valid(row[i]))));
  const {rows,absent}=chartData(d,p),pt=rows.find(a=>a.r===p.selected)||rows[0];
  const min=Math.min(0,...rows.map(v=>v.v)),max=Math.max(p.den===''?0:100,...rows.map(v=>v.v));
  const pos=v=>100*(v-min)/(max-min||1),baseline=pos(0);
  const bars=rows.map(({v,r,label,pretty})=>{
    const width=Math.abs(pos(v)-baseline),left=Math.min(pos(v),baseline);
    return `<button type="button" class="sc-bar" data-do="sc-select-row" data-r="${r}" aria-pressed="${pt.r===r}"><span>${h(label)}</span><span class="sc-track"><i class="sc-axis" style="left:${baseline}%"></i><i class="sc-series ${v<0?'sc-negative':''} ${p.style==='dot'?'sc-dot':''}" style="left:${p.style==='dot'?pos(v):left}%;width:${p.style==='dot'?'11px':width+'%'}"></i></span><b>${h(pretty)}</b></button>`;
  }).join('');
  const chosen=pt?[p.col,...(p.den===''?[]:[Number(p.den)])].map(col=>({r:pt.r,c:col})):[];
  const links=[...new Set(res.links.filter(l=>l.sid===d.id&&chosen.some(v=>l.c===v.c&&l.r===v.r)).map(l=>l.pid))];
  const config=`<div class="d-card d-stack"><div class="d-between"><h2>Prikaz podataka</h2>${B('reset-chart','Vrati početni prikaz','RotateCcw','quiet')}</div>
    <div class="sc-pair">${select('sc-metric','Vrijednost',cols,p.col)}${select('sc-den','Osnovica za udio',{'':'Bez dijeljenja',...cols},p.den)}</div>
    <div class="sc-pair">${select('sc-by','Nazivi redaka',Object.fromEntries(d.headers.map((s,i)=>[i,s])),p.by)}${select('sc-sort','Redoslijed',{start:'Iz tablice',up:'Od manjeg',down:'Od većeg'},p.sort)}</div>
    <div class="sc-pair">${field('sc-filter','Naziv sadrži',p.q)}${field('sc-min','Najmanja vrijednost',p.min,'Bez granice')}</div><div class="d-row">${B('filter','Primijeni filtre','Filter','primary')}</div></div>`;
  const trace=pt?`<div class="d-card d-stack">${K('Odabrani redak · '+(pt.r+2))}<h2>${h(pt.label)}</h2><div class="sc-eq">${h(chosen.map(t=>hr(d.rows[t.r][t.c])).join(' ÷ ')+(p.den!==''?' × 100 = '+pt.pretty:''))}</div>${chosen.map(t=>`<div class="sc-item">${origin(d,t)}${note('Redak '+(t.r+2)+' · stupac '+(t.c+1)+' · '+hr(d.rows[t.r][t.c]))}</div>`).join('')}${p.den!==''?note('Prikaz je zaokružen na dva decimalna mjesta. Filtriraju se nezaokruženi udjeli.'):''}<div class="d-row">${B('use-row','Otvori u izračunima','Sigma','soft',{r:pt.r})}${links.map(id=>jump(c,id)).join('')}</div></div>`:'';
  return `<div class="d-stack sc-body">${nav(x)}<div class="d-split"><div class="d-card d-stack"><div class="d-between">${K('Prikazano '+rows.length+' od '+d.rows.length)}${B('style',p.style==='bar'?'Točke':'Stupci',p.style==='bar'?'Dot':'ChartNoAxesColumn','quiet')}</div>
    <h2>${h(d.headers[p.col]+(p.den===''?'':' / '+d.headers[p.den]+' (%)'))}</h2>${sourceNote(c,d,d.name+' · ')}
    <div class="sc-plot">${bars||note('Nema redaka za odabrane uvjete.')}</div>
    ${note('Odaberi redak za trag do izvornih ćelija. Ljestvica uključuje nulu.'+(absent?' Izostavljeno zbog praznog ili nebrojčanog podatka ili dijeljenja nulom · '+absent+'.':'')) }
    ${p.q||p.min!==''?tag([p.q?'Naziv sadrži „'+p.q+'”':'',p.min!==''?'Najmanje '+p.min:''].filter(Boolean).join(' · ')):''}
    </div><div class="d-stack">${trace}${config}</div></div></div>`;
}


function mount(c){
  const x=state(c),{u,f,d}=x;
  const change=(id,fn)=>{const e=Q(c,id);if(e)e.onchange=()=>{
    const focused=e.matches(':focus-visible')&&review(c);
    fn(e.value);c.refresh();
    if(focused)Q(c,id)?.focus();
  };};
  const bind=(id,fn)=>{const e=Q(c,id);if(e)e.oninput=()=>fn(e.value);};
  bind('label',v=>f.label=v);
  change('set',v=>{u.sid=v;u.table=false;u.importing=false;});
  change('op',v=>f.op=v);
  change('places',v=>f.places=+v);
  change('pid',v=>f.pid=v);
  for(let i=0;i<4;i++){
    change('col'+i,v=>{
      const p=f.cells[i];p.c=+v;
      if(!valid(d.rows[p.r][p.c]))p.r=d.rows.findIndex(row=>valid(row[p.c]));
    });
    change('row'+i,v=>f.cells[i].r=+v);
  }
  change('saved',v=>{u.chosen=v;if(!review(c))u.trial=null;});
  for(const [id,k] of [['metric','col'],['den','den'],['sort','sort'],['by','by']])change(id,v=>u.chart[k]=k==='col'?+v:v);
  if(!u.entry){
    change('filterkind',v=>u.kind=v);
    change('actor',v=>u.actor=v);
  }else{
    for(const id of ['filterkind','actor'])if(Q(c,id))Q(c,id).disabled=true;
  }
  const file=Q(c,'file');
  // Trial entries and unapplied filters belong to this review, never the saved source.
  if(review(c)){
    if(u.entry&&Q(c,'decision')){
      D.tableDraft(u.entryDraft??={},['kind','decision','why','alternative','block','dataset'].map(id=>Q(c,id)));
    }
    if(u.trial&&Q(c,'in0'))D.tableDraft(u.trial.inputDraft??={},[0,1,2,3].map(i=>Q(c,'in'+i)));
    if(u.trial&&Q(c,'answer'))D.tableDraft(u.trial.answerDraft??={},[Q(c,'answer')]);
    if(u.chart&&Q(c,'filter'))D.tableDraft(u.chart,[Q(c,'filter'),Q(c,'min')]);
  }
  const remember=file&&review(c)?D.tableDraft(u,[Q(c,'name'),Q(c,'raw')]):null;
  if(file)file.onchange=async()=>{
    const chosen=file.files[0];if(!chosen)return;
    if(chosen.size>100000)return c.toast('Datoteka smije imati do 100 kB.');
    try{
      const data=await chosen.text();if(!file.isConnected||file.files[0]!==chosen)return;
      Q(c,'raw').value=data;if(!val(c,'name'))Q(c,'name').value=chosen.name.replace(/\.[^.]+$/,'');
      remember?.();
    }catch{c.toast('Nije moguće pročitati datoteku. Zalijepi tablicu u polje.');}
  };
  if(u.table) c.root.querySelector('.sc-hi')?.scrollIntoView?.({block:'nearest',inline:'nearest'});
}
function action(c,cmd,el,event){
  if(!cmd.startsWith('sc-'))return;
  const x=state(c),{u,d,st,sets,set,saved:s,f}=x,{id,r,c:col}=el.dataset,k=cmd.slice(3);
  const t=u.trial,p=u.chart,refresh=msg=>c.refresh(msg),warn=msg=>c.toast(msg);
  // Refresh replaces the panel. Keep the keyboard in the current workflow.
  const keyboard=review(c)&&event?.detail===0;
  const refreshAt=(selector,message)=>{
    refresh(message);
    if(keyboard)c.root.querySelector(selector)?.focus();
  };
  const importError=(field,message)=>{
    if(review(c))Q(c,field)?.focus();
    return warn(message);
  };
  const record=(title,desc,pid='')=>c.record?.(title,desc,pid);
  if(k==='jump')return c.jump(id);
  if(k==='evidence'&&review(c)){
    u.table=false;
    if(d&&!d.local)c.ui.ev={...c.ui.ev,role:'teacher',sid:d.id,r:undefined,c:undefined,importing:false,remove:false};
    return c.go('evidence');
  }
  if(k==='import'){
    if(!c.frozen&&!c.teacher){
      u.sid=null;c.ui.ev={...c.ui.ev,role:'student',importing:true,remove:false};return c.go('evidence');
    }
    u.importing=true;return refreshAt('#sc-name');
  }
  if(k==='save-local'){
    const name=val(c,'name');if(!name||sets.some(d=>d.name.toLocaleLowerCase('hr')===name.toLocaleLowerCase('hr')))return importError('name','Odaberi jedinstven naziv tablice.');
    let parsed;
    try{parsed=D.parseTable(Q(c,'raw').value);}catch(e){return importError('raw',e.message);}
    if(!parsed.rows.some(row=>row.some(valid)))return importError('raw','Za analizu uključi barem jedan broj.');
    const sid=c.uid();
    if(review(c)){
      x.res.sets.push({...parsed,id:sid,name,origin:privateOrigin,blocks:[],imported:true,analytical:true});
      c.ui.ev={...c.ui.ev,role:'teacher',sid,r:undefined,c:undefined,importing:false,remove:false};
    }else st.local.push({...parsed,id:sid,name,origin:'Lokalna analitička kopija',blocks:[],local:true});
    delete u.tableDraft;
    Object.assign(u,{importing:false,sid,table:false});return refreshAt('#sc-set','Tablica je dodana analizi.');
  }
  if(k==='remove'&&review(c)&&analytical(d)){
    // The evidence tool owns the confirmation and removal of private tables and their links.
    u.table=false;
    c.ui.ev={...c.ui.ev,role:'teacher',sid:d.id,r:undefined,c:undefined,importing:false,remove:true};
    return c.go('evidence');
  }
  if(k==='remove'&&d?.local){u.remove=true;return refresh();}
  if(k==='remove-local'&&d?.local&&u.remove){
    st.local=st.local.filter(a=>a.id!==d.id);Object.assign(u,{table:false,remove:false,sid:null});return refresh('Tablica je uklonjena.');
  }
  if(k==='cancel'){
    if(x.preview)return c.go('reproduce');
    const importing=u.importing,cell=u.table&&u.cell;
    if(Q(c,'raw'))delete u.tableDraft;
    if(review(c)&&!Q(c,'decision')){
      Object.assign(u,{importing:false,remove:false,table:false});
    }else{
      delete u.entryDraft;
      Object.assign(u,{entry:null,importing:false,remove:false,table:false});
    }
    if(importing)return refreshAt('[data-do=sc-import]');
    refresh();
    if(keyboard&&cell){
      const links=[...c.root.querySelectorAll('[data-do=sc-cell]')];
      links.find(link=>address(+link.dataset.r,+link.dataset.c)===cell)?.focus();
    }
    return;
  }
  if(k==='cell'||k==='table'||k==='edit-cell'){
    const target=set(id);if(!target)return warn('Tablica više nije dostupna.');
    if(k==='table'&&review(c)&&analytical(target)&&Q(c,'saved')){
      return c.go('calculations',{trialSource:id});
    }
    if(target.local||(k==='cell'&&review(c)&&analytical(target))){
      Object.assign(u,{sid:id,table:true,cell:k==='cell'?address(+r,+col):'',remove:false});
      if(!Q(c,'set'))return c.go('calculations');
      return refreshAt('.sc-edit-cell');
    }
    u.table=false;
    c.ui.ev={...c.ui.ev,role:c.teacher?'teacher':'student',sid:id,r:k==='table'?undefined:+r,c:k==='table'?undefined:+col,importing:false,remove:false};
    return c.go(k==='table'?'evidence':'values');
  }
  if(k==='calculate'||k==='chart'||k==='protocol'){
    Object.assign(u,{table:false,importing:false,entry:review(c)?u.entry:null});
    return c.go(k==='chart'?'charts':k==='protocol'?'reproduce':'calculations');
  }
  if(k==='save'){
    f.label=val(c,'label');f.pid=val(c,'pid');
    const fresh=snapshot(d,f,c.now(),role(c),c.uid());if(fresh.error)return warn(fresh.error);
    st.saved.unshift(fresh);u.chosen=fresh.id;
    record('Spremljen izračun',ops[f.op][0]+' · '+nIn(f.op)+' ulazne vrijednosti',f.pid);
    return refresh('Spremljene su vrijednosti i postupak za provjeru.');
  }
  if(k==='restore'){
    const prev=st.saved.find(v=>v.id===id);
    if(!prev||!set(prev.sid))return warn('Tablica više nije dostupna.');
    const {sid,op,cells,places,label,pid}=prev;
    Object.assign(u,{sid,form:{sid,op,cells:cells.map(({r,c})=>({r,c})),places,label,pid},chart:null,table:false,importing:false});
    return c.go('calculations');
  }
  if(k==='trial'){u.chosen=id;if(!review(c)||u.trial?.step===3)u.trial=null;return c.go('reproduce');}
  if(k==='begin'&&t?.step===0){t.step=1;return refresh();}
  if(k==='back'&&t?.step>0){t.step--;return refresh();}
  if(k==='reset'){u.trial=null;return refresh();}
  if(k==='verify-input'&&t?.step===1){
    const inputs=s.inputs.map((v,i)=>val(c,'in'+i));
    const mismatch=inputs.findIndex((v,i)=>!valid(v)||!equalDecimal(v,s.inputs[i]));
    if(mismatch>=0)return warn('Provjeri vrijednost '+A[mismatch]+' prema spremljenoj ćeliji.');
    Object.assign(t,{step:2,inputs});return refresh();
  }
  if(k==='verify'&&t?.step===2){
    const answer=val(c,'answer');
    if(!/^[+-]?\d+([.,]\d+)?$/.test(answer)||answer.length>80)return warn('Unesi broj bez oznake jedinice.');
    const result=compute(s.op,t.inputs,s.places);
    Object.assign(t,{answer,result,match:equalDecimal(answer,result)&&result===s.value,step:3});
    return refresh();
  }
  if(k==='log'&&t?.step===3&&!t.logged){
    st.checks.unshift({id:s.id,actor:role(c),when:c.now(),match:t.match,sourceStatus:status(s,set(s.sid))});
    t.logged=true;record('Ponovljen izračun',t.match?'Podudaranje sa spremljenim računom':'Razlika prema spremljenom računu',s.pid);
    return refresh('Provjera je zabilježena.');
  }
  if(k==='add'||k==='amend'){u.entry=id||'new';return refresh();}
  if(k==='commit'&&u.entry){
    const label=val(c,'decision'),why=val(c,'why'),pid=val(c,'block'),kind=val(c,'kind'),sid=val(c,'dataset');
    if(!label||!why)return warn('Dodaj odluku i obrazloženje.');
    const prev=u.entry==='new'?'':u.entry;
    st.notes.unshift({id:c.uid(),actor:role(c),when:c.now(),label,why,alt:val(c,'alternative'),pid,sid,kind,prev});
    delete u.entryDraft;
    Object.assign(u,{entry:null,actor:'',kind:''});
    record(prev?'Dopunjena istraživačka odluka':'Zabilježena istraživačka odluka',kind,pid);
    return refresh('Zapis je dodan u dnevnik.');
  }
  if(k==='filter'){
    const min=val(c,'min');if(min&&!valid(min))return warn('Upiši broj ili ostavi granicu praznu.');
    delete p.tableDraft;
    Object.assign(p,{q:val(c,'filter'),min});return refresh();
  }
  if(k==='style'){p.style=p.style==='bar'?'dot':'bar';return refreshAt('[data-do=sc-style]');}
  if(k==='select-row'){p.selected=+r;return refreshAt('.sc-bar[aria-pressed=true]');}
  if(k==='reset-chart'){u.chart=prepChart(d);return refresh();}
  if(k==='use-row'){
    const next=setup(d);
    next.cells[0]={r:+r,c:p.col};
    if(p.den!==''){
      next.op='share';next.places=2;next.cells[1]={r:+r,c:+p.den};
    }else{
      const other=d.rows.findIndex((row,i)=>i!==+r&&valid(row[p.col]));
      next.op='minus';next.cells[1]={r:other<0?+r:other,c:p.col};
    }
    u.form=next;return c.go('calculations');
  }
}
// Populate the first real paragraph without replacing a focused input or
// silently assigning the calculation or decision to that paragraph.
function firstText(c,next){
  const picker=Q(c,'pid')||Q(c,'block');
  if(!review(c)||!picker)return false;
  c.blocks=next.blocks;
  for(const [id,title] of Object.entries(blockOpt(c))){
    if(id)picker.add(new Option(title,id));
  }
  return false;
}
for(const [key,render] of Object.entries({calculations,journal,reproduce,charts}))register(key,{render,mount,action,firstText});
})();
