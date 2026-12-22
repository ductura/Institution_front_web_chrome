/* Ductura Studio – usporedno pisanje, najave, sažeci i polica. */
(()=>{
'use strict';
const {h,button,field,select,icon,register}=window.D30;
const cuts=(s,n=70)=>s?.length>n?s.slice(0,n).trim()+'…':s||'';
const para=c=>c.blocks.filter(b=>b.kind==='p'&&b.text.trim());
const by=(c,id)=>c.blocks.find(b=>b.id===id&&b.kind==='p');
const first=(c,id)=>by(c,id)||by(c,c.selected)||para(c)[0];
const opts=(c,blank)=>Object.fromEntries([...(blank?[['',blank]]:[]),...para(c).map((b,i)=>[b.id,(i+1)+'. '+(b.heading||'Rad')+' · '+cuts(b.text)])]);
const attr=id=>`data-id="${h(id)}"`;
const btn=(a,t,i='',v='',id='',more='')=>button('df-'+a,t,i,v,(id?attr(id):'')+' '+more);
const jump=(id,t='U radu')=>btn('jump',t,'ArrowUpRight','quiet',id);
const get=(c,key)=>c.root.querySelector('#df-'+key)?.value?.trim()||'';
const row=(...a)=>`<div class="d-row">${a.filter(Boolean).join('')}</div>`;
const empty=t=>`<div class="d-empty">${h(t)}</div>`;
const word=s=>(s.match(/[\p{L}\d]+/gu)||[]).length;
const label=(s,i)=>`<span class="df-label">${icon(i,16)}${h(s)}</span>`;
const status=(s,good=false)=>`<span class="d-tag ${good?'d-good':''}">${h(s)}</span>`;
const permit=c=>!c.teacher&&c.canEdit&&!c.frozen&&!c.imported;
const student=c=>!c.teacher&&!c.imported;
const record=(c,title,id='')=>c.record?.(title,c.version,id);
function init(c){
  const d={pairs:[],pledges:[],shelf:[],language:{hr:'',en:'',terms:[]}};
  if(c.demo)D30.reviewExamples.drafting(c,d,by);
  return d;
}
function state(c){
  const d=c.data.drafting??=init(c);
  if(c.ui.draftScope!==d){
    c.ui.drafting={buffer:new Map(),review:new Map()};
    c.ui.draftScope=d;
  }
  return [d,c.ui.drafting];
}
function current(c,u){
  if(u.args!==c.args){
    u.args=c.args;u.active=c.args?.block||c.selected;u.item=c.args?.item;u.target=c.args?.block;
    u.past=false;delete u.confirm;delete u.edit;
  }
  if(u.teacher!==c.teacher){delete u.confirm;u.teacher=c.teacher}
  return first(c,u.active);
}
function getPair(c,d,b){
  return d.pairs.find(p=>p.id===b.id)||{id:b.id,base:b.text,A:b.text,B:c.demo?D30.reviewExamples.alternate(b):b.text,notes:[]};
}
function pair(c,d,u,b){
  const p=getPair(c,d,b),pending=student(c)&&u.buffer.get(b.id);
  return pending?{...pending,notes:p.notes}:p;
}
function writePair(c,d,u,b){
  const p={...pair(c,d,u,b),date:c.now()};
  const old=d.pairs.findIndex(a=>a.id===p.id);
  if(old<0)d.pairs.push(p);else d.pairs[old]=p;
  if(student(c))u.buffer.delete(b.id);
  return p;
}
// Word-level longest common subsequence. Limit quadratic work on long passages.
function compare(a,b){
  const split=s=>s.match(/[\p{L}\p{M}\d]+|[^\s]/gu)||[];
  const x=split(a),y=split(b),n=x.length,m=y.length;
  if((n+1)*(m+1)>260000||Math.max(n,m)>2000)return [h(a),h(b),true];
  const grid=Array.from({length:n+1},()=>new Uint16Array(m+1));
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)
    grid[i][j]=x[i]===y[j]?1+grid[i+1][j+1]:Math.max(grid[i+1][j],grid[i][j+1]);
  const keep=[new Set(),new Set()];
  let i=0,j=0;
  while(i<n&&j<m){
    if(x[i]===y[j]){keep[0].add(i++);keep[1].add(j++)}
    else if(grid[i+1][j]>=grid[i][j+1])i++;else j++;
  }
  return [a,b].map((s,k)=>{
    let z=0;
    return (s.match(/[\p{L}\p{M}\d]+|\s+|[^\s]/gu)||[]).map(t=>!t.trim()||keep[k].has(z++)?h(t):`<mark>${h(t)}</mark>`).join('');
  });
}
function pairRow(c,d,u,b){
  const p=pair(c,d,u,b),n=c.blocks.indexOf(b)+1,dirty=student(c)&&u.buffer.has(b.id);
  const review=u.review.get(b.id)||{},chosen=p.pick&&p[p.pick],can=student(c);
  const diff=u.diff?compare(p.A,p.B):null;
  const stale=p.base!==b.text;
  const columns=['A','B'].map((k,i)=>`<article class="df-sheet ${p.pick===k?'df-chosen':''}">
    <div class="d-between">${row(`<span class="df-letter">${k}</span>`,p.pick===k?status('Odabrano',true):'',p[k]===b.text?status('U radu'):'')}<small data-count="${k}">Riječi · ${word(p[k])}</small></div>
    ${diff||!can?`<p lang="hr">${diff?diff[i]:h(p[k])}</p>`:`<textarea lang="hr" rows="6" aria-label="Odlomak ${n}, inačica ${k}" data-side="${k}" maxlength="16000">${h(p[k])}</textarea>`}
    ${can?row(btn('choose',p.pick===k?'Odabrana '+k:'Odaberi '+k,p.pick===k?'Check':'Circle',p.pick===k?'soft':'quiet',b.id,`data-letter="${k}" aria-pressed="${p.pick===k}"`)):''}
  </article>`).join('');
  return `<section class="df-block d-stack" data-pair="${h(b.id)}">
    <div class="d-between"><span class="d-kicker">${h(b.heading)} · Odlomak ${n}</span>
    ${row(`<span class="df-unsaved d-note" ${dirty?'':'hidden'}>Nespremljene izmjene</span>`,jump(b.id))}</div>
    <div class="df-columns">${columns}</div>
    ${diff?.[2]?'<p class="d-note">Odlomak je predug za isticanje pojedinačnih riječi. Obje inačice možeš usporediti čitanjem.</p>':''}
    ${can?`<div class="d-between">
       ${row(btn('save-pair','Spremi obje inačice','Save','primary',b.id),permit(c)&&chosen&&chosen!==b.text&&!stale&&btn('apply','Primijeni '+p.pick,'CheckCheck','soft',b.id))}
       <span class="d-note">${p.date?'Spremljeno · '+h(p.date):c.demo&&p.B!==p.A?'B je ranija inačica iz primjera.':'Rad ostaje isti dok ne primijeniš odabir.'}</span>
    </div>`:''}
    ${stale?`<div class="d-card d-stack"><strong>Odlomak u radu se promijenio</strong><div class="d-quote">${h(b.text)}</div>${can?row(btn('rebase','Potvrdi novu polaznu verziju','Check','soft',b.id)):''}</div>`:''}
    ${permit(c)&&u.confirm?.kind==='apply'&&u.confirm.id===b.id?`<div class="df-confirm d-card d-stack"><strong>Zamijeniti odlomak inačicom ${h(p.pick)}?</strong><div class="d-quote">${h(chosen)}</div>
       ${row(btn('confirm-apply','Zamijeni odlomak','Check','primary',b.id),btn('cancel','Odustani','X','quiet'))}</div>`:''}
    ${p.notes.length?`<div class="df-notes">${[...p.notes].reverse().map(note=>`<div>${label(note.side?'Preporuka nastavnika · '+note.side:'Komentar nastavnika','GraduationCap')}
      <span class="d-note"> · ${h(note.date)}</span><p>${h(note.text)}</p>
      ${note.A!==p.A||note.B!==p.B?`<details><summary>Inačice u vrijeme komentara</summary>
       <div class="d-quote"><b>A</b> · ${h(note.A)}</div><div class="d-quote"><b>B</b> · ${h(note.B)}</div></details>`:''}</div>`).join('')}</div>`:''}
    ${c.teacher&&!c.imported?`<div class="df-feedback">
      ${select('df-side-'+n,'Preporuka',{'':'Bez odabira',A:'Inačica A',B:'Inačica B'},review.side||'')}
      ${field('df-note-'+n,'Komentar nastavnika',review.text||'','Što je jasnije u ovoj inačici?','area','maxlength="2000"')}
      ${btn('review','Spremi preporuku','MessageSquareText','primary',b.id)}</div>`:''}
    </section>`;
}
function alternatives(c){
  const [d,u]=state(c),b=current(c,u);
  if(!b)return empty('Za usporedbu treba barem jedan tekstualni odlomak.');
  const blocks=u.whole?para(c).filter(t=>t.chapter===b.chapter):[b];
  return `<div class="df-zone d-stack">
    <div class="df-tools">
      ${select('df-active','Odabrani odlomak',opts(c),b.id)}
      ${row(btn('whole',u.whole?'Samo odlomak':'Cijelo poglavlje',u.whole?'Pilcrow':'BookOpen','soft'),btn('diff',u.diff?student(c)?'Natrag na pisanje':'Sakrij razlike':'Istakni razlike',u.diff?'Columns2':'GitCompare','soft'))}
    </div>
    ${u.whole&&student(c)?row(btn('save-all','Spremi obje inačice poglavlja','Save','primary')):''}
    ${!permit(c)&&!c.teacher?'<p class="d-note">U ovoj verziji možeš uspoređivati zasebne nacrte. Primjena u radu dostupna je u studentskom editoru otvorenom za pisanje.</p>':''}
    ${blocks.map(b=>pairRow(c,d,u,b)).join('')}
  </div>`;
}
const privateGoals=c=>c.privateReview&&c.teacher&&!c.imported;
function pledges(c){
  const [d,u]=state(c),b=current(c,u),personal=privateGoals(c),can=student(c)||personal,selected=d.pledges.find(a=>a.id===u.edit?.id);
  if(!b)return empty(c.privateReview&&c.teacher&&!c.imported?'Za usporedbu najave i nalaza potreban je tekst rada.':'Dodaj odlomak u uvod pa poveži najavu s nalazom.');
  const complete=p=>p.closed&&[p.start,p.finding,p.end].every(id=>by(c,id));
  const open=d.pledges.filter(p=>!complete(p)),list=u.onlyOpen?open:d.pledges;
  const refs=[['start','Najava u uvodu','Flag'],['finding','Nalaz','ChartNoAxesColumn'],['end','Zaključak','CheckCheck']];
  const draft=u.edit?.draft||selected||{start:b.id};
  const choices=k=>{
    const options=opts(c,k!=='start'?'Još nije povezano':'');
    if(personal&&draft[k]&&!by(c,draft[k]))options[draft[k]]='Odlomak više nije dostupan';
    return options;
  };
  return `<div class="df-zone d-stack">
    ${personal?'<p class="d-note">Veze su privatne. Tekst rada ostaje neizmijenjen.</p>':''}
    <div class="d-between">${row(status('Otvoreno · '+open.length),status('Zatvoreno · '+(d.pledges.length-open.length),true),btn('only-open',u.onlyOpen?'Prikaži sve':'Samo otvoreno','Filter','quiet'))}
      ${can&&!u.edit?btn('new-goal','Poveži najavu','Plus','primary'):''}</div>
    ${can&&u.edit?`<div class="d-card d-stack df-edit">
      ${field('df-name','Najava ili istraživačko pitanje',draft.name||'','Što se u uvodu najavljuje?','text','maxlength="400"')}
      ${refs.map(([k,t])=>`<div>${select('df-'+k,t,choices(k),draft[k]||'')}
        <div class="df-preview d-quote" data-hint="${k}">${h(by(c,draft[k])?.text)}</div></div>`).join('')}
      ${row(btn('save-goal',personal?'Spremi privatno':'Spremi veze','Link2','primary'),btn('cancel','Odustani','X','quiet'))}
    </div>`:''}
    ${list.map(p=>`<section class="d-card d-stack">
      <div class="d-between"><h2>${h(p.name)}</h2>${status(complete(p)?'Zatvoreno':'Otvoreno',!!complete(p))}</div>
      <div class="df-chain">${refs.map(([k,t,i])=>{
        const link=by(c,p[k]);return `<article class="${link?'':'df-gap'}">${label(t,i)}
          ${link?`<p>${h(link.text)}</p>${jump(link.id,link.heading||'U radu')}`:`<p class="d-note">${p[k]?'Odlomak više nije dostupan.':'Nedostaje poveznica.'}</p>`}</article>`;
      }).join('')}</div>
      ${row(can&&btn('edit-goal','Uredi veze','PenLine','soft',p.id),!c.imported&&(complete(p)||refs.every(([k])=>by(c,p[k])))&&btn('resolve',complete(p)?'Ponovno otvori':'Označi zatvorenim',complete(p)?'RotateCcw':'CheckCheck','soft',p.id),by(c,p.start)&&btn('map','Na kartu','Waypoints','quiet',p.start),c.teacher&&by(c,p.start)&&btn('ask','Pitanje za obranu','Speech','quiet',p.start),can&&btn('remove-goal','Ukloni najavu','Trash2','quiet',p.id))}
      ${u.confirm?.kind==='remove-goal'&&u.confirm.id===p.id?row('Ukloniti samo poveznice ove najave?',btn('delete-goal','Ukloni','Trash2','danger',p.id),btn('cancel','Odustani','X','quiet')):''}
    </section>`).join('')||(!u.edit?empty(u.onlyOpen?'Nema otvorenih najava.':'Najave još nisu povezane.'): '')}
  </div>`;
}

const norm=s=>s.normalize('NFC').toLocaleLowerCase('hr').replace(/\s+/g,' ').trim();
const numeric=s=>(s.match(/(?:[+\-−]\s*)?\d+(?:[.,]\d+)*(?:\s*%)?/gu)||[]).map(t=>t.replace(/\s+/g,'').replace(/−/g,'-').replace(/,/g,'.'));
const termHits=(s,t)=>{
  if(!t)return 0;
  let count=0,pos=0;
  s=norm(s);t=norm(t);
  if(!t)return 0;
  while((pos=s.indexOf(t,pos))!==-1){
    const l=s[pos-1]||'',r=s[pos+t.length]||'';
    if(!/[\p{L}\d]/u.test(l)&&!/[\p{L}\d]/u.test(r))count++;
    pos+=t.length;
  }
  return count;
};
function names(s){
  const list=[];
  for(const m of s.matchAll(/\p{Lu}[\p{L}\p{M}’'-]+/gu)){
    if(/[\p{L}\d]/u.test(s[m.index-1]||''))continue;
    const prefix=s.slice(Math.max(0,m.index-8),m.index).trimEnd();
    if(/^\p{Lu}{2,}$/u.test(m[0])||prefix&&!/[.?!:]\s*$/.test(prefix))list.push(m[0]);
  }
  return list;
}
function audit(v){
  const rows=[];
  const hr=numeric(v.hr),en=numeric(v.en);
  for(const n of new Set([...hr,...en]))rows.push({kind:'Broj',hr:n,en:n,a:hr.filter(x=>x===n).length,b:en.filter(x=>x===n).length});
  const terms=v.terms||[];
  const known=new Set(terms.flatMap(t=>t.slice(0,2).flatMap(k=>norm(k).split(/\s+/))));
  const proper=new Map([...names(v.hr),...names(v.en)].map(name=>[norm(name),name]));
  for(const [k,name] of proper){
    if(known.has(k))continue;
    rows.push({kind:'Moguće ime',hr:name,en:name,a:termHits(v.hr,name),b:termHits(v.en,name)});
  }
  for(const [a,b,type] of terms)rows.push({kind:type==='name'?'Ime':'Pojam',hr:a,en:b,a:termHits(v.hr,a),b:termHits(v.en,b)});
  return rows.sort((a,b)=>Number(b.a!==b.b)-Number(a.a!==a.b));
}
function report(v){
  if(!v.hr.trim()||!v.en.trim())return empty('Upiši oba sažetka za usporedbu brojeva, mogućih imena i dogovorenih pojmova.');
  const rows=audit(v).filter(r=>r.a||r.b);
  const changes=rows.filter(r=>r.a!==r.b);
  return `<div class="d-stack">
    <div class="d-between"><h3>Usporedba pojavljivanja</h3>${status('Razlike · '+changes.length)}</div>
    ${rows.length?`<div class="df-audit">${rows.map(r=>`<div class="df-match ${r.a!==r.b?'df-flag':''}">
      <small>${icon(r.a!==r.b?'GitCompare':'Check',15)} ${r.kind}</small>
      <span lang="hr"><b>HR</b> ${h(r.hr)} <em>× ${r.a}</em></span>
      <span lang="en"><b>EN</b> ${h(r.en)} <em>× ${r.b}</em></span></div>`).join('')}</div>`:empty('Nema prepoznatih brojeva, imena ni unesenih pojmova u sažecima.')}
    <p class="d-note">Decimalna točka i decimalni zarez ovdje su jednaki. Velika slova mogu upućivati na ime. Pojmovi se traže u unesenom obliku, bez sklanjanja. Razlike provjeri u kontekstu.</p>
  </div>`;
}
function bilingual(c){
  const [d,u]=state(c),can=student(c),v=can&&u.language||d.language;
  const textareas=[['hr','Hrvatski sažetak'],['en','Engleski sažetak']].map(([key,title])=>`<article class="df-sheet">
   <div class="d-between">${row(`<span class="df-letter">${key.toUpperCase()}</span>`,`<h3>${title}</h3>`)}
   <small data-count="${key}">Riječi · ${word(v[key])}</small></div>
   ${can?`<textarea data-lang="${key}" lang="${key}" aria-label="${title}" maxlength="26000" rows="8" placeholder="Ovdje unesi tekst sažetka…">${h(v[key])}</textarea>`:`<p lang="${key}">${h(v[key]||'Sažetak još nije unesen.')}</p>`}
   </article>`).join('');
  return `<div class="df-zone d-stack">
    <div class="df-columns">${textareas}</div>
    <div class="d-between">${row(can&&btn('save-language','Spremi oba sažetka','Save','primary'),btn('glossary','Pojmovnik rada','BookOpen','quiet'))}
      <span class="d-note" id="df-lstatus">${can&&u.language?'Nespremljene izmjene':v.date?'Spremljeno · '+h(v.date):'Sažeci se vode uz rad.'}</span></div>
    <div id="df-report" class="d-card">${report(v)}</div>
    <div class="d-card d-stack">
      <div class="d-between"><h2>Parovi za usporedbu</h2>${status('Parovi · '+v.terms.length)}</div>
      ${v.terms.length?`<div class="df-pairs">${v.terms.map(([a,b,k],i)=>`<div class="df-term">
         ${label(k==='name'?'Ime':'Pojam',k==='name'?'UserRound':'BookText')}
         <span>${h(a)}</span>${icon('ArrowRight',15)}<span lang="en">${h(b)}</span>
         ${can?btn('drop-term','Ukloni','X','quiet',String(i)):''}</div>`).join('')}</div>`:''}
      ${can?`<div class="df-newterm">
       ${select('df-class','Vrsta',{term:'Pojam',name:'Ime'},u.term?.kind||'term')}
       ${field('df-hr','Hrvatski oblik',u.term?.hr||'','','text','maxlength="150"')}
       ${field('df-en','Engleski oblik',u.term?.en||'','','text','lang="en" maxlength="150"')}
       ${btn('add-term','Dodaj par','Plus','soft')}
      </div>`:''}
    </div>
  </div>`;
}
function shelf(c){
  const [d,u]=state(c),b=current(c,u),can=student(c),active=d.shelf.filter(x=>!x.restored);
  const list=u.past?d.shelf.filter(x=>x.restored):active;
  const item=list.find(x=>x.id===u.item)||list[0],target=first(c,u.target)||b;
  const cards=list.map(x=>`<button type="button" class="df-slip" aria-pressed="${x.id===item?.id}" data-do="df-item" ${attr(x.id)} ${can&&!u.past?'draggable="true" data-move="item"':''}>
       <span>${icon(x.parked?'Bookmark':'Copy',15)} ${h(x.heading||'Rad')}${x.parked?' · izdvojeno':' · kopija'}</span>
       <b>${h(cuts(x.text,120))}</b>
       <small>${h(x.date)}${can&&!u.past?icon('GripVertical',15):''}</small>
     </button>`).join('');
  const mode=u.confirm?.kind;
  const restore=!!parkTarget(c,item);
  return `<div class="df-zone d-stack">
    <div class="d-between">${row(status('Na polici · '+active.length),d.shelf.length>active.length&&btn('past',u.past?'Na policu':'Povijest police','History','quiet'))}
      ${can&&b&&!u.past?btn('copy','Spremi kopiju','Copy','primary',b.id):''}</div>
    <div class="df-desk"${!b&&!u.past&&c.privateReview?' data-await-first-text':''}>
      <aside class="df-rail d-stack" data-receive="source">
        <h2>${u.past?'Povijest':'Odloženo uz rad'}</h2>
        ${cards||empty(can&&!u.past?'Odaberi odlomak i spremi kopiju ili ga povuci ovamo.':'Ovdje još nema odlomaka.')}
      </aside>
      <div class="d-stack">
      ${!u.past&&b?`<section class="d-card d-stack">
         ${select('df-active','Odlomak u radu',opts(c),b.id)}
         <div class="df-source" ${can?'draggable="true" data-move="source" '+attr(b.id):''}>
           ${can?icon('GripVertical',18):''}<div class="d-quote">${h(b.text)}</div>
         </div>
         ${row(jump(b.id),permit(c)&&btn('park','Premjesti na policu','Bookmark','soft',b.id))}
         ${!permit(c)&&can?'<p class="d-note">U ovom prikazu možeš spremiti kopiju. Premještanje i umetanje dostupni su u radu otvorenom za pisanje.</p>':''}
         ${permit(c)&&mode==='park'&&u.confirm.id===b.id?`<div class="df-confirm d-stack"><strong>Premjestiti ovaj odlomak iz rada na policu?</strong>
            <p>Tekst će ostati na polici. Izvorni odlomak nestat će iz rada. Povezane oznake i komentari možda više neće upućivati na tekst.</p>
            ${row(btn('confirm-park','Premjesti iz rada','Bookmark','danger',b.id),btn('cancel','Odustani','X','quiet'))}</div>`:''}
      </section>`:''}
     ${item?`<section class="d-paper df-extract">
        <div class="d-between">${label(item.heading||'Rad','Bookmark')}<small>${h(item.version)} · ${h(item.date)}</small></div>
        <p>${h(item.text)}</p>
        ${item.restored?`<small>${item.restored==='archived'?'Spremljeno u povijest':'Umetnuto u rad'} · ${h(item.restoredAt)}</small>`:''}
      </section>
      ${!item.restored&&permit(c)&&target?`<section class="d-card d-stack df-target" data-receive="item">
        ${select('df-target','Umetni iza odlomka',opts(c),target.id)}
        <div class="d-quote">${h(cuts(target.text,180))}</div>
        <div class="df-drop">${icon('CornerDownLeft',18)} Ovdje će se pojaviti odlomak s police.</div>
        ${row(btn('insert','Umetni ovdje','Plus','primary',item.id),restore&&btn('restore','Vrati na prijašnje mjesto','Undo2','soft',item.id))}
        ${mode==='insert'&&u.confirm.id===item.id?`<div class="df-confirm d-stack"><strong>${u.confirm.original?'Vratiti odlomak na prijašnje mjesto?':'Dodati tekst kao novi odlomak?'}</strong>
          <p>${u.confirm.before?'Ispred odlomka':'Iza odlomka'} · ${h(cuts(by(c,u.confirm.target)?.text,125))}</p>
          ${row(btn('confirm-insert','Potvrdi umetanje','Check','primary',item.id),btn('cancel','Odustani','X','quiet'))}</div>`:''}
      </section>`:''}
      ${row(!item.parked&&by(c,item.block)&&jump(item.block,'Izvorni odlomak'),can&&btn(item.restored?'unarchive':'archive',item.restored?'Vrati na policu':'Premjesti u povijest',item.restored?'RotateCcw':'History','quiet',item.id))}
      `:!b?empty('U radu nema tekstualnog odlomka.'):''}
      </div>
    </div>
  </div>`;
}

function parkTarget(c,item){
  if(!item?.parked)return;
  const previous=by(c,item.previous),next=by(c,item.next);
  if(previous&&previous.chapter===item.chapter)return {target:previous.id,before:false};
  if(next&&next.chapter===item.chapter)return {target:next.id,before:true};
}
function action(c,command,el){
  if(!command.startsWith('df-'))return;
  const [d,u]=state(c),id=el.dataset.id,cmd=command.slice(3),b=by(c,id),goal=d.pledges.find(q=>q.id===id);
  const item=d.shelf.find(x=>x.id===id),personal=privateGoals(c),canLink=student(c)||personal;
  const confirm=(kind,key=id)=>u.confirm?.kind===kind&&u.confirm.id===key;
  const stop=msg=>c.toast(msg);
  const redraw=(msg,seek)=>{delete u.confirm;u.seek=seek;if(c.privateReview&&!msg)return c.redraw();c.refresh(msg)};
  const request=(kind,extra={})=>{u.confirm={kind,id,...extra};u.seek='confirm';c.refresh()};
  switch(cmd){
    case 'jump':return c.jump(id);
    case 'map':case 'ask':
      if(b){c.pick(b.id);return c.go(cmd==='map'?'map':'defense',{block:b.id})}
      return;
    case 'glossary':return c.go('glossary');
    case 'cancel':
      if(personal&&u.confirm?.kind==='remove-goal')return redraw();
      if(personal&&u.edit)u.goalDrafts?.delete(u.edit.id);
      delete u.edit;return redraw();
    case 'whole':u.whole=!u.whole;return redraw();
    case 'diff':u.diff=!u.diff;return redraw();
    case 'only-open':u.onlyOpen=!u.onlyOpen;return redraw();
    case 'item':if(item){u.item=item.id;return redraw(undefined,'extract')}return;
    case 'past':u.past=!u.past;delete u.item;return redraw();
    case 'new-goal':case 'edit-goal':
      if(!canLink||cmd==='edit-goal'&&!goal)return;
      u.edit={id:goal?.id,draft:personal?u.goalDrafts?.get(goal?.id):undefined};
      return redraw(undefined,'edit');
    case 'save-goal':{
      if(!u.edit||!canLink)return;
      const patch=Object.fromEntries(['name','start','finding','end'].map(k=>[k,get(c,k)]));
      if(!patch.name||!by(c,patch.start))return stop('Upiši najavu i odaberi odlomak iz uvoda.');
      const parts=[patch.start,patch.finding,patch.end].filter(Boolean);
      if(parts.some(id=>!by(c,id))||new Set(parts).size!==parts.length)return stop('Odaberi različite odlomke za uvod, nalaz i zaključak.');
      const old=d.pledges.find(p=>p.id===u.edit.id);
      if(old){
        if(['start','finding','end','name'].some(k=>old[k]!==patch[k]))old.closed=false;
        Object.assign(old,patch);
      }else d.pledges.unshift({id:c.uid(),...patch,closed:false});
      if(personal)u.goalDrafts?.delete(u.edit.id);
      delete u.edit;u.onlyOpen=false;return redraw(personal?'Veze su spremljene privatno.':'Najava je spremljena.');
    }
    case 'remove-goal':
      if(goal&&personal){u.confirm={kind:cmd,id};u.seek='confirm';return c.redraw()}
      if(goal&&student(c))return request('remove-goal');
      return;
    case 'delete-goal':
      if(!goal||!confirm('remove-goal')||!canLink)return;
      d.pledges=d.pledges.filter(p=>p.id!==goal.id);
      if(personal)u.goalDrafts?.delete(goal.id);
      if(!personal||u.edit?.id===goal.id)delete u.edit;
      return redraw('Najava je uklonjena. Odlomci ostaju u radu.');
    case 'resolve':{
      if(!goal||c.imported)return;
      if(![goal.start,goal.finding,goal.end].every(key=>by(c,key)))return stop('Poveži sva tri odlomka.');
      goal.closed=!goal.closed;
      record(c,goal.closed?'Najava iz uvoda označena je zatvorenom':'Najava iz uvoda ponovno je otvorena',goal.start);
      return redraw(goal.closed?'Najava je zatvorena.':'Najava je ponovno otvorena.');
    }
    case 'review':{
      if(!b||!c.teacher||c.imported)return;
      const n=c.blocks.indexOf(b)+1,side=get(c,'side-'+n),text=get(c,'note-'+n);
      if(!['','A','B'].includes(side)||!text&&!side)return stop('Odaberi inačicu ili napiši komentar.');
      const p=writePair(c,d,u,b);
      p.notes.push({text,side,date:c.now(),A:p.A,B:p.B});
      u.review.delete(id);
      if(side)record(c,'Nastavnik preporučuje inačicu '+side,id);
      return redraw('Preporuka je spremljena.');
    }
  }
  if(!student(c))return;
  switch(cmd){
    case 'save-pair':
      if(!b)return;
      writePair(c,d,u,b);return redraw('Obje su inačice spremljene uz rad.');
    case 'save-all':{
      const currentBlock=current(c,u);
      if(!currentBlock||!u.whole)return;
      for(const row of para(c).filter(t=>t.chapter===currentBlock.chapter))writePair(c,d,u,row);
      return redraw('Obje su inačice poglavlja spremljene.');
    }
    case 'choose':{
      const k=el.dataset.letter;
      if(!b||!['A','B'].includes(k))return;
      if(!pair(c,d,u,b)[k].trim())return stop('Upiši tekst odabrane inačice.');
      const p=writePair(c,d,u,b);p.pick=k;
      c.pick(b.id);return redraw('Odabrana je inačica '+k+'. Tekst u radu ostaje isti.');
    }
    case 'rebase':
      if(!b)return;
      writePair(c,d,u,b).base=b.text;return redraw('Nova polazna verzija je potvrđena.');
    case 'apply':case 'confirm-apply':{
      if(!b||!permit(c))return;
      const p=pair(c,d,u,b),value=p[p.pick]?.trim();
      if(!value)return stop('Odaberi inačicu s tekstom.');
      if(p.base!==b.text)return stop('Prvo provjeri izmjene izvornog odlomka.');
      if(value===b.text)return stop('Ova inačica je već u radu.');
      if(cmd==='apply'){writePair(c,d,u,b);return request('apply',{value,old:b.text,side:p.pick})}
      if(!confirm('apply')||u.confirm.value!==value||u.confirm.old!==b.text||u.confirm.side!==p.pick)return redraw('Odabir se promijenio. Ponovno provjeri tekst.');
      if(!c.applyDraft?.(id,b.text,value))return redraw('Primjena je dostupna za neizmijenjeni obični odlomak bez posebnog oblikovanja. Inačice ostaju sačuvane.');
      const saved=writePair(c,d,u,b);saved.base=value;saved.applied=p.pick;
      record(c,'Student je primijenio inačicu '+p.pick,id);c.pick(id);return redraw('Odlomak je ažuriran.');
    }
    case 'save-language':{
      const v=u.language||d.language;
      if(!v.hr.trim()&&!v.en.trim()&&!d.language.hr&&!d.language.en)return stop('Najprije upiši sažetak.');
      d.language={...v,date:c.now()};delete u.language;
      return redraw('Sažeci su spremljeni uz rad.');
    }
    case 'add-term':{
      const a=get(c,'hr'),b=get(c,'en'),type=get(c,'class')==='name'?'name':'term';
      if(!a||!b)return stop('Unesi oba oblika za usporedbu.');
      if(d.language.terms.some(([x,y])=>norm(x)===norm(a)&&norm(y)===norm(b)))return stop('Ovaj par već postoji.');
      d.language.terms.push([a,b,type]);delete u.term;
      return redraw('Par je dodan u provjeru.');
    }
    case 'drop-term':{
      const index=Number(id);if(!Number.isInteger(index)||!d.language.terms[index])return;
      d.language.terms.splice(index,1);return redraw('Par je uklonjen iz provjere.');
    }
    case 'copy':case 'park':case 'confirm-park':{
      if(!b||!b.text.trim())return;
      if(cmd==='park'&&permit(c))return request('park',{expected:b.text});
      const parked=cmd==='confirm-park';
      if(cmd!=='copy'&&(!parked||!permit(c)||!confirm('park')||b.text!==u.confirm.expected))return;
      if(!parked&&d.shelf.some(x=>x.block===id&&x.text===b.text&&!x.restored))return stop('Isti odlomak već je na polici.');
      const index=c.blocks.indexOf(b);
      const entry={id:c.uid(),block:id,chapter:b.chapter,heading:b.heading,text:b.text,parked,date:c.now(),version:c.version,
        previous:c.blocks[index-1]?.id||'',next:c.blocks[index+1]?.id||'',restored:false,restoredAt:''};
      d.shelf.unshift(entry);
      if(parked){
        // Save a recoverable copy before mutating the source.
        if(c.save()===false){d.shelf.shift();return redraw('Pohrana nije dostupna. Odlomak je ostao u radu.')}
        if(!c.park?.(id,b.text)){d.shelf.shift();return redraw('Odlomak ostaje u radu. Odaberi običan tekst bez komentara ili posebnog oblikovanja. U radu mora ostati barem jedan odlomak.')}
        const adjacent=parkTarget(c,entry)?.target||para(c).find(p=>p.id!==id)?.id;
        u.active=u.target=adjacent;if(adjacent)c.pick(adjacent);
        record(c,'Odlomak je premješten na policu');
      }
      u.item=entry.id;u.past=false;return redraw(parked?'Odlomak je premješten.':'Kopija je na polici.','extract');
    }
    case 'archive':case 'unarchive':
      if(!item)return;
      item.restored=cmd==='archive'?'archived':false;item.restoredAt=item.restored?c.now():'';
      u.past=false;u.item=item.restored?'':item.id;
      return redraw(item.restored?'Odlomak je u povijesti police.':'Odlomak je vraćen na policu.');
    case 'insert':case 'restore':{
      if(!item||item.restored||!permit(c))return;
      const original=cmd==='restore',point=original?parkTarget(c,item):{target:get(c,'target')};
      if(!point||!by(c,point.target))return stop('Odaberi postojeći odlomak u radu.');
      return request('insert',{...point,original,anchor:by(c,point.target).text});
    }
    case 'confirm-insert':{
      if(!item||item.restored||!permit(c)||!confirm('insert'))return;
      const {target,before,anchor}=u.confirm;
      if(by(c,target)?.text!==anchor||!c.insertAfter?.(target,item.text,{before:!!before}))return redraw('Umetanje nije uspjelo. Odaberi drugi obični odlomak.');
      item.restored='inserted';item.restoredAt=c.now();item.destination=target;
      record(c,'Odlomak s police umetnut je u rad',target);c.pick(target);
      return redraw('Odlomak je umetnut. Kopija je dostupna u povijesti police.');
    }
  }
}
function mount(c){
  const [d,u]=state(c),root=c.root;
  let timer=0,raf=0,drag=null;
  const change=e=>{
    const f=e.target;
    if(f.id==='df-active'||f.id==='df-target'){
      if(f.id==='df-active'){u.active=f.value;c.pick(f.value)}
      else u.target=f.value;
      delete u.confirm;c.privateReview?c.redraw():c.refresh();return;
    }
    if(['df-start','df-finding','df-end'].includes(f.id)){
      const key=f.id.slice(3),hint=root.querySelector('[data-hint="'+key+'"]');
      if(hint)hint.textContent=by(c,f.value)?.text||'';
    }
    if(f.tagName==='SELECT')input(e);
  };
  const input=e=>{
    const f=e.target,p=f.closest('[data-pair]');
    if(p){
      const id=p.dataset.pair,b=by(c,id);if(!b)return;
      const k=f.dataset.side;
      if(student(c)&&['A','B'].includes(k)){
        u.buffer.set(id,{...pair(c,d,u,b),[k]:f.value});
        p.querySelector('[data-count="'+k+'"]').textContent='Riječi · '+word(f.value);
        p.querySelector('.df-unsaved').hidden=false;
        if(u.confirm?.kind==='apply'){delete u.confirm;p.querySelector('.df-confirm')?.remove()}
      }
      if(c.teacher){
        const n=c.blocks.indexOf(b)+1;
        u.review.set(id,{side:get(c,'side-'+n),text:root.querySelector('#df-note-'+n).value});
      }
    }
    if(privateGoals(c)&&u.edit&&f.closest('.df-edit')){
      const draft=Object.fromEntries(['name','start','finding','end'].map(k=>[k,root.querySelector('#df-'+k).value]));
      u.edit.draft=draft;
      (u.goalDrafts??=new Map()).set(u.edit.id,draft);
    }
    if(!student(c))return;
    if(f.dataset.lang){
      const k=f.dataset.lang;if(!['hr','en'].includes(k))return;
      u.language={...(u.language||d.language),[k]:f.value};
      root.querySelector('[data-count="'+k+'"]').textContent='Riječi · '+word(f.value);
      root.querySelector('#df-lstatus').textContent='Nespremljene izmjene';
      clearTimeout(timer);
      timer=setTimeout(()=>{const reportBox=root.querySelector('#df-report');if(reportBox)reportBox.innerHTML=report(u.language||d.language)},180);
    }
    if(['df-hr','df-en','df-class'].includes(f.id))u.term={hr:get(c,'hr'),en:get(c,'en'),kind:get(c,'class')};
    if(u.edit&&f.closest('.df-edit'))u.edit.draft=Object.fromEntries(['name','start','finding','end'].map(k=>[k,get(c,k)]));
  };
  function clear(){
    drag=null;root.querySelectorAll('.df-over').forEach(x=>x.classList.remove('df-over'));
  }
  const start=e=>{
    const el=e.target.closest('[data-move]');if(!el||!student(c))return;
    const type=el.dataset.move;if(type==='item'&&!permit(c)){e.preventDefault();return}
    drag={id:el.dataset.id,type};e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('application/x-ductura-shelf',drag.id);
  };
  const over=e=>{
    const zone=e.target.closest('[data-receive]');
    if(!zone||zone.dataset.receive!==drag?.type)return;
    e.preventDefault();zone.classList.add('df-over');e.dataTransfer.dropEffect='copy';
  };
  const leave=e=>{const el=e.target.closest('[data-receive]');if(el&&!el.contains(e.relatedTarget))el.classList.remove('df-over')};
  const drop=e=>{
    const zone=e.target.closest('[data-receive]');if(!zone||zone.dataset.receive!==drag?.type)return;
    e.preventDefault();const {id,type}=drag;clear();
    if(type==='item')u.item=id;
    action(c,type==='item'?'df-insert':'df-copy',{dataset:{id}});
  };
  const handlers={input,change,dragstart:start,dragend:clear,dragover:over,dragleave:leave,drop};
  for(const [k,fn] of Object.entries(handlers))root.addEventListener(k,fn);
  const seek=u.seek;delete u.seek;
  if(seek)raf=requestAnimationFrame(()=>root.querySelector('.df-'+seek)?.scrollIntoView({block:'nearest'}));
  return ()=>{
    for(const [k,fn] of Object.entries(handlers))root.removeEventListener(k,fn);
    if(raf)cancelAnimationFrame(raf);clearTimeout(timer);
  };
}
for(const [key,render] of Object.entries({alternatives,promises:pledges,bilingual,shelf}))register(key,{render,action,mount});
})();
