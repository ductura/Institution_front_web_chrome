/* Studio · Obrana uživo i slajdovi. The paper is always read-only in this module.
   Only committee rounds are exchanged by the host. Drafts stay in this tab. */
(()=>{
'use strict';
const {register,h,icon,button,field,select}=window.D30;
const el=(c,k)=>c.root.querySelector('#cm-'+k);
const value=(c,k)=>el(c,k)?.value?.trim()||'';
const two=n=>String(n).padStart(2,'0');
const cut=(s,n=78)=>s.length<=n?s:s.slice(0,n).trimEnd()+'…';
const cls=v=>v?' cm-reverse':'';
const txt=s=>`<p class="cm-txt">${h(s)}</p>`;
const tag=s=>`<span class="d-tag">${h(s)}</span>`;
const small=s=>`<p class="d-note">${h(s)}</p>`;
const kicker=s=>`<div class="d-kicker">${h(s)}</div>`;
const title=s=>`<h2>${h(s)}</h2>`;
const heading=s=>`<h3>${h(s)}</h3>`;
const row=s=>`<div class="d-row">${s}</div>`;
const bar=(s,t)=>`<div class="d-between">${s}${t}</div>`;
const card=s=>`<section class="d-card d-stack">${s}</section>`;
const split=(left,right)=>`<div class="d-split cm-grid"><div class="d-stack">${left}</div><aside class="d-stack">${right}</aside></div>`;
const details=(label,s,open=false)=>`<details class="cm-fold" ${open?'open':''}><summary>${h(label)}</summary><div class="d-stack">${s}</div></details>`;
const act=(cmd,label,i='',id='',style='soft',disabled=false)=>button('cm-'+cmd,label,i,style,`data-cmid="${h(id)}" ${disabled?'disabled':''}`);
const go=(cmd,label,i='',id='')=>act(cmd,label,i,id,'quiet');
const primary=(cmd,label,i='',id='')=>act(cmd,label,i,id,'primary');
const fail=(c,msg,k)=>{c.toast(msg);if(k)el(c,k)?.focus()};
const paragraphs=c=>c.blocks.filter(b=>b.kind==='p'&&b.text.trim());
const get=(c,pid)=>c.blocks.find(b=>b.id===pid);
const selected=(a,id)=>a.find(t=>t.id===id)||a[0];
const number=(a,item)=>two(a.indexOf(item)+1)+' / '+two(a.length);
// The authenticated view projects only confirmed replies from the work's
// conversation. Never save a student's reply to private Studio notes.
const feed=c=>c.privateReview&&!c.imported&&window.D30.host?.defence?.();
function sharedSpan(c,quote,id,start){
  const blocks=id?c.blocks.filter(b=>b.id===id):c.blocks.filter(b=>b.text.includes(quote));
  const b=blocks.length===1&&blocks[0];
  if(b&&Number.isInteger(start)&&b.text.startsWith(quote,start))return copy(b,start,start+quote.length);
  const i=b?b.text.indexOf(quote):-1;
  if(b&&i>=0&&b.text.lastIndexOf(quote)===i)return copy(b,i,i+quote.length);
  return {pid:'',heading:'Navod iz razgovora',text:quote,from:0,to:quote.length}
}
function citedSpan(c,reply){
  if(!reply.quote)return null;
  if(!reply.position)return sharedSpan(c,reply.quote);
  const {paragraph,character}=reply.position;
  const b=paragraphs(c)[paragraph-1];
  if(b&&character<=b.text.length){
    const from=[...b.text].slice(0,character-1).join('').length;
    if(b.text.startsWith(reply.quote,from))return copy(b,from,from+reply.quote.length);
  }
  // An explicit but changed address must not jump to another occurrence.
  return {pid:'',heading:'Navod iz razgovora',text:reply.quote,from:0,to:reply.quote.length}
}
function verifiedReply(c,claim,reply){
  const evidence=citedSpan(c,reply);
  const same=evidence&&(excerpt(evidence).trim().normalize('NFC')===excerpt(claim).trim().normalize('NFC')||
    (evidence.pid&&evidence.pid===claim.pid&&evidence.from===claim.from));
  return {argument:reply.argument,evidence,same,
    verified:!!(claim.pid&&evidence?.pid&&excerpt(evidence).trim()&&!same&&reply.argument.trim())};
}
function club(c){
  if(!c.privateReview)return c.data.committee??={revision:0,rounds:[]};
  const source=feed(c),rounds=(source?.rounds||[]).map(r=>{
    const claim=sharedSpan(c,r.claim.quote,r.claim.id,r.claim.start);
    const turns=r.turns.map(t=>({...t,id:r.number+'-'+t.id,reply:t.reply&&verifiedReply(c,claim,t.reply)}));
    return {...r,pid:claim.pid,claim,turns};
  });
  // An unrelated discussion reply must not reopen the defence and move focus
  // out of the question or discard a text selection in progress.
  const revision=source&&JSON.stringify([source.rounds,source.available,source.submitted,source.firstQuestion]);
  return {revision,rounds};
}
function ui(c){
  if(c.ui.committee?.key!==c.key||!c.ui.committee)c.ui.committee={key:c.key,temporary:{}};
  return c.ui.committee
}
function edit(id,label,placeholder,initial='',line=false){
  return field('cm-'+id,label,initial,placeholder,line?'text':'area',`data-cmfield="${id}" maxlength="${line?180:3600}"`)
}
function remember(c,draft){
  for(const node of c.root.querySelectorAll('[data-cmfield]'))node.oninput=()=>{draft[node.dataset.cmfield]=node.value}
}
const copy=(b,from=0,to=b.text.length)=>({pid:b.id,heading:b.heading||'Rad',text:b.text,from,to});
const excerpt=p=>p.text.slice(p.from,p.to);
const matches=(p,b)=>!!p&&!!b&&p.pid===b.id&&p.text===b.text&&Number.isInteger(p.from)&&Number.isInteger(p.to)&&p.from>=0&&p.to<=p.text.length&&p.to>p.from;
const markup=p=>h(p.text.slice(0,p.from))+'<mark>'+h(excerpt(p))+'</mark>'+h(p.text.slice(p.to));
function proof(c,p,open=true){
  const b=get(c,p.pid),current=matches(p,b);
  return details(p.heading+' · Mjesto u radu',`<p class="cm-marked">${markup(p)}</p>`+
    (!current?small(b?'Odlomak se u međuvremenu promijenio. Prikazan je sačuvani tekst.':'Sačuvani odlomak više nije u radu.'):'')+
    (b?row(go('jump','Otvori u radu','ArrowUpRight',p.pid)):''),open)
}

// Exact character positions, even when the same phrase occurs twice.
function rangeFor(selection,node){
  if(!selection?.rangeCount||selection.isCollapsed)return;
  const r=selection.getRangeAt(0);
  if(!node.contains(r.startContainer)||!node.contains(r.endContainer))return;
  const before=r.cloneRange();before.selectNodeContents(node);before.setEnd(r.startContainer,r.startOffset);
  const raw=r.toString(),s=raw.trim();if(!s)return;
  const from=before.toString().length+raw.indexOf(s);
  return [from,from+s.length]
}
function selectText(c,block){
  const quote=block.id===c.selected?c.quote:'';
  const anchor=c.anchor;
  // Only the verified reader selection can disambiguate a repeated excerpt.
  if(c.privateReview&&!c.imported&&quote?.trim()&&anchor?.id===block.id&&anchor.quote===quote&&
      Number.isInteger(anchor.offset)&&anchor.offset>=0&&block.text.startsWith(quote,anchor.offset)){
    const start=anchor.offset+quote.length-quote.trimStart().length;
    return copy(block,start,start+quote.trim().length)
  }
  const s=quote?.trim(),i=s&&block.text.indexOf(s);
  return s&&i>=0&&block.text.lastIndexOf(s)===i?copy(block,i,i+s.length):copy(block)
}
function sentences(text){
  if(typeof Intl.Segmenter!=='function')return [];
  return [...new Intl.Segmenter('hr',{granularity:'sentence'}).segment(text)].map(t=>{
    const clean=t.segment.trim(),offset=t.index+t.segment.indexOf(clean);
    return [offset,offset+clean.length]
  }).filter(([a,b])=>b>a)
}
function setSource(c,draft,pid,mark){
  const block=get(c,pid);
  draft.pid=block?.id||'';
  draft.mark=block&&matches(mark,block)?mark:null
}
function ensureSource(c,draft,kind,desired,source){
  let b=get(c,draft.pid);
  if(b?.text?.trim()){
    if(draft.mark&&!matches(draft.mark,b))draft.mark=null;
    return
  }
  b=get(c,desired);
  if(!b?.text.trim())b=paragraphs(c)[0];
  // An empty live draft has never had a selection. Allow normal initial
  // selection once a real passage arrives, but never replace a stale mark.
  if(!b&&c.privateReview&&!('pid' in draft))return;
  const mark=b&&(matches(source,b)?source:source||kind==='evidence'||'pid' in draft?null:selectText(c,b));
  setSource(c,draft,b?.id,mark)
}
function choices(c,draft,query=''){
  const q=query.toLocaleLowerCase('hr');
  return c.blocks.filter(b=>b.text.trim()&&(b.kind==='p'||b.id===draft.pid)&&(!q||(b.heading+' '+b.text).toLocaleLowerCase('hr').includes(q)))
}
function sourceOptions(list,chosen){
  return list.map(b=>`<option value="${h(b.id)}" ${chosen===b.id?'selected':''}>${h(b.heading+' · '+cut(b.text))}</option>`).join('')
}
function paper(c,draft){
  const b=get(c,draft.pid);
  if(!b)return small('Nema odlomaka za taj pojam. Pokušaj s drugom riječi.');
  const mark=matches(draft.mark,b)&&draft.mark,parts=sentences(b.text);
  const quick=parts.length>1?parts.map(([a,z],i)=>`<button type="button" class="cm-fragment" title="${h(cut(b.text.slice(a,z),160))}" aria-label="Označi rečenicu ${i+1}" aria-pressed="${!!mark&&mark.from===a&&mark.to===z}" data-do="cm-frag" data-cmid="${i}">${two(i+1)}</button>`).join(''):'';
  return `<article class="cm-paper">
    <div>${h(b.heading||'Odlomak')}</div>
    <p id="cm-copy" tabindex="0" aria-label="Označi tekst u ovom odlomku">${mark?markup(mark):h(b.text)}</p>
  </article>
  ${quick?row(small('Označi rečenicu')+quick):''}
  ${row(act('portion','Označi odabir','Highlighter')+go('whole','Cijeli odlomak','Pilcrow'))}
  <div class="cm-feedback ${mark?'cm-marked-ok':''}" aria-live="polite">${icon(mark?'Check':'TextSelect',16)}${mark?'Označeno · '+h(cut(excerpt(mark),96)):'Povuci po tekstu pa potvrdi odabir ili označi cijeli odlomak.'}</div>`
}
function picker(c,draft,search=false){
  const query=search&&mentorDeck(c)?draft.search||'':'',list=choices(c,draft,query.trim());
  return `<div class="d-stack cm-picker">${search?field('cm-search','Pronađi dokaz u radu',query,'Pretraži tekst ili naziv poglavlja','search','autocomplete="off"'):''}
    <label class="d-field" for="cm-source"><span>Odlomak rada</span><select id="cm-source"${query&&!list.length?' disabled':''}>${sourceOptions(list,draft.pid)}</select></label>
    <div class="d-stack" id="cm-paper">${paper(c,draft)}</div></div>`
}
function mountPicker(c,draft){
  remember(c,draft);
  const sel=el(c,'source'),search=el(c,'search'),paperBox=el(c,'paper');
  if(!sel||!paperBox)return;
  const doc=paperBox.ownerDocument;
  let lastRange;
  const sample=()=>{
    const n=el(c,'copy'),r=n&&rangeFor(doc.getSelection(),n);
    if(r)lastRange=r
  };
  const paint=()=>{lastRange=null;paperBox.innerHTML=paper(c,draft)};
  sel.onchange=()=>{setSource(c,draft,sel.value);paint()};
  if(search)search.oninput=()=>{
    if(mentorDeck(c))draft.search=search.value;
    const list=choices(c,draft,search.value.trim());sel.disabled=!list.length;
    sel.innerHTML=sourceOptions(list,draft.pid);
    if(!list.some(b=>b.id===draft.pid))setSource(c,draft,sel.value);
    paint()
  };
  function chooseSpan(cmd,id){
    const b=get(c,draft.pid);if(!b)return;
    const r=cmd==='whole'?[0,b.text.length]:cmd==='frag'?sentences(b.text)[Number(id)]:lastRange;
    if(!r)return fail(c,'Označi dio teksta ili odaberi rečenicu.','copy');
    const focusIndex=[...paperBox.querySelectorAll('button')].findIndex(btn=>btn.matches(':focus-visible'));
    draft.mark=copy(b,...r);paint();
    if(focusIndex>=0)paperBox.querySelectorAll('button')[focusIndex]?.focus({preventScroll:true})
  }
  doc.addEventListener('selectionchange',sample);paperBox.onpointerup=sample;paperBox.onkeyup=sample;
  ui(c).pickSpan=chooseSpan;
  return ()=>{doc.removeEventListener('selectionchange',sample);if(ui(c).pickSpan===chooseSpan)delete ui(c).pickSpan}
}
const pickerCommands=['frag','portion','whole'];
const roleSwitch=c=>go('role',c.teacher?'Prikaži kao student':'Prikaži kao nastavnik','GitCompareArrows');
const previewSwitch=(c,from)=>go('preview-role',ui(c).preview?'Prikaži kao nastavnik':'Prikaži kao student','GitCompareArrows',from);
function common(c,cmd,id){
  if(pickerCommands.includes(cmd))ui(c).pickSpan?.(cmd,id);
  else if(cmd==='role')c.toggleRole();
  else if(cmd==='jump'){ui(c).present=false;c.jump(id)}
  else if(cmd==='open-live')c.go('live');
  else if(cmd==='open-slides')c.go('slides');
  else if(cmd==='passport')c.go('passport',{block:id});
  else return false;
  return true
}


function update(c,msg){
  club(c).revision++;
  c.refresh(msg)
}
const latest=c=>club(c).rounds.at(-1);
const running=c=>club(c).rounds.slice().reverse().find(r=>!r.closed)||null;
const proposed=c=>c.args?.block||((c.quote||!c.demo)&&c.selected)||get(c,'n')?.id||paragraphs(c)[0]?.id;
const turnLabel=t=>t.reverse?'Suprotni stav':'Obrana tvrdnje';
const finished=r=>r.closed==='ended'?'Zaključeno':'Prekinuto';
function pending(c){
  const u=ui(c),r=running(c),t=r?.turns.at(-1);
  if(!r){
    // Questions for individual slides must not replace the ordinary defence draft.
    if(c.privateReview&&c.args?.slide){
      const d=u.temporary['slide-'+c.args.slide]??={};
      ensureSource(c,d,'claim',proposed(c),c.args.span);
      return d
    }
    if(!u.creation||c.args?.block&&u.lastArgs!==c.args){
      u.lastArgs=c.args;u.creation={};
    }
    const d=u.creation;
    ensureSource(c,d,'claim',proposed(c),c.args?.span);
    return d
  }
  return u.temporary[(c.teacher?'committee-':'answer-')+t.id]??={}
}
const defaultPrompt='Koji dio rada najbolje podupire ovu tvrdnju i kako je s njom povezan?';
const counterPrompt='Zastupaj suprotno stajalište. Koji dio rada otvara prostor drukčijem tumačenju?';
const decision='Zaključena vježba obrane';
function emblem(){
  return `<svg class="cm-sign" aria-hidden="true" viewBox="0 0 280 240" fill="none" stroke="currentColor" stroke-width=".75">${Array.from({length:17},(_,i)=>`<ellipse cx="145" cy="113" rx="118" ry="${45+i*4}" transform="rotate(${6*i} 145 113)"/>`).join('')}</svg>`
}
function stage(label,body,sub,reverse=false){
  return `<section class="cm-stage${cls(reverse)}">${emblem()}<div class="cm-over">${icon(reverse?'GitCompareArrows':'GraduationCap',22)}${h(label)}</div>
   <h2>${h(body)}</h2><div class="cm-rim">${h(sub)}</div></section>`
}
function pair(c){
  // The current draft can be previewed inline. Only the sample opens in another role.
  if(c.privateReview)return `<div class="cm-toolbar">${row(`<span class="cm-local">${icon('Laptop',16)}Isti uređaj</span>`+
     previewSwitch(c,'toolbar'))}
     ${button('cm-example','Otvori karticu za studenta','ExternalLink','soft','data-sys="preview" title="Isprobaj obranu na oglednom radu" aria-description="U drugoj kartici isprobaj obranu na oglednom radu. Pitanje o predaji pošalji u komentaru." aria-haspopup="dialog"')}</div>`;
  const partner=c.teacher?'studenta':'nastavnika';
  return `<div class="cm-toolbar">${row(`<span class="cm-local">${icon('Laptop',16)}Isti uređaj</span>`+roleSwitch(c))}
   ${!c.imported&&typeof c.openPair==='function'?act('pair','Otvori karticu za '+partner,'ExternalLink'):''}</div>`
}
function report(c,t){
  if(!t.reply)return small('Bez odgovora.');
  return kicker(t.reverse?'Obrazloženje suprotnog stava':'Odgovor studenta')+
    txt(t.reply.argument)+(t.reply.same?small('Označena je sama tvrdnja. Za dokaz odaberi drugo mjesto u radu.'):
      t.reply.evidence&&!t.reply.evidence.pid?
      small('Navod se ne može pouzdano povezati s trenutačnim tekstom.')+`<div class="d-quote">${h(excerpt(t.reply.evidence))}</div>`:
      t.reply.evidence?bar(heading('Označeni dokaz'),tag(t.reply.evidence.heading))+
    `<div class="d-quote">${h(excerpt(t.reply.evidence))}</div>`+proof(c,t.reply.evidence,false):small('Odgovor nema označeni dokaz.'))+
    (t.review?`<div class="cm-review">${kicker('Povjerenstvo')+txt(t.review)}</div>`:'')
}
function previous(c,r,all=false){
  const a=all?r.turns:r.turns.slice(0,-1);
  return a.map((t,i)=>details(two(i+1)+' · '+turnLabel(t),heading(t.question)+report(c,t))).join('')
}
function rail(c,r){
  const history=club(c).rounds.filter(x=>x.closed).slice().reverse();
  return (r?card(bar(kicker('Odabrana tvrdnja'),tag(r.version))+
    `<div class="d-quote">${h(excerpt(r.claim))}</div>`+proof(c,r.claim,false)+
    (r.turns.length>1?heading('Prethodna pitanja')+previous(c,r):'')):'')+
    (history.length?card(bar(heading('Zapisnici'),tag(String(history.length)))+
      history.map((x,i)=>details(finished(x)+' · '+cut(excerpt(x.claim),52),
        proof(c,x.claim)+previous(c,x,true)+
        (x.closed==='ended'&&c.events?.some(e=>e.title===decision&&e.block===x.pid)?row(go('passport','Otvori putovnicu rada','BookMarked',x.pid)):''),!r&&i===0)).join('')):'')+
    card(heading('Dvije uloge na uređaju')+small(c.privateReview?
      'U istom pregledniku otvori još jednu karticu s oglednim radom.':
      c.imported?'Za vježbu promijeni ulogu u ovoj kartici.':'U istom pregledniku otvori još jednu karticu s ovim radom ili mijenjaj ulogu u ovoj kartici.')+
      row(go('open-slides','Slajdovi','LayoutTemplate')+go('rehearse','Samostalna proba','Speech')))
}
const returnHint='Za odgovor studenta vrati rad na doradu.';
const lockedNotice='Predani rad je zaključan. '+returnHint;
function questionMenu(c){
  if(!c.privateReview||c.imported||!c.teacher||!c.comment||running(c))return '';
  const u=ui(c);
  if((u.preview&&u.previewEntry===c.args)||(!paragraphs(c).length&&!pending(c).pid))return '';
  const description=feed(c)?.submitted?lockedNotice:'Slanje potvrđuješ zasebno.';
  return `<button type="button" data-do="cm-start" data-close-menu aria-description="${h(description)}">${icon('MessageSquareText',17)} Prenesi pitanje u komentar</button>`;
}
function questionActions(c){
  if(!c.privateReview)return row(primary('start','Postavi pitanje','Send'));
  const source=feed(c);
  if(source?.submitted)return `<p class="d-note cm-locked" title="Predani rad je zaključan.">${icon('LockKeyhole',16)}${returnHint}</p>`;
  if(!source?.available)return small('Razgovor nije dostupan. Komentar je u izborniku Nastavnik.');
  return small('Potvrdi slanje u komentarima. Zadrži naslov vježbe za prikaz odgovora s dokazom.')+
    row(primary('invite','Postavi pitanje','Send'))
}
function waitRoom(c){
  const d=pending(c),r=latest(c);
  const intro=r?stage(finished(r),'Zapisnik je sačuvan.',r.claim.heading+' · '+r.version):
    stage('Povjerenstvo','Od tvrdnje do dokaza','01   Tvrdnja     /     02   Dokaz     /     03   Suprotni stav');
  if(!paragraphs(c).length&&!d.pid)return split(intro+card(small(mentorDeck(c)?'Za pitanje na obrani potreban je odlomak s tvrdnjom studenta.':'Za obranu dodaj tekst u rad.')),rail(c));
  const setup=card(bar(kicker('Prvo pitanje'),tag(c.version))+
    title('Odaberi tvrdnju')+(c.args?.span&&!matches(c.args.span,get(c,c.args.span.pid))?small('Tekst iza slajda se promijenio. Odaberi novu tvrdnju iz rada.'):'')+picker(c,d)+
    edit('question','Pitanje povjerenstva','Što treba obrazložiti?',d.question??(c.demo?defaultPrompt:''))+
    questionActions(c));
  const waiting=card(heading('Povjerenstvo bira tvrdnju')+
    small('Pitanje će se pojaviti ovdje. U odgovoru označi dokaz u tekstu i objasni što pokazuje.')+
    row(primary('role','Postavi pitanje kao nastavnik','GraduationCap')));
  return c.teacher?split(setup,intro+rail(c)):split(intro+waiting,rail(c))
}
function newTurn(c,question,reverse=false){return {id:c.uid(),question,reverse}}
function responseArea(c,r,t,d){
  if(t.reply)return card(report(c,t)+small('Povjerenstvo pregledava odgovor.')+row(roleSwitch(c)));
  ensureSource(c,d,'evidence',paragraphs(c)[0]?.id);
  return card(kicker('Tvoj potez')+heading(t.reverse?'Nađi uporište za suprotni stav.':'Potkrijepi tvrdnju odlomkom iz rada.')+
    picker(c,d,true)+
    edit('argument',t.reverse?'Obrana suprotnog stava':'Tvoje obrazloženje','Objasni kako odabrani dio rada odgovara na pitanje.',d.argument||'')+
    row(primary('answer','Predaj s dokazom','Send',t.id)))
}
function teacherArea(c,r,t,d){
  const verified=!c.privateReview||t.reply?.verified;
  const canClose=r.turns.some(x=>x.reverse&&x.reply);
  if(c.privateReview&&(!feed(c)?.available||feed(c).submitted))return (t.reply?card(report(c,t)):'')+
    card(small(feed(c)?.submitted?'Predani rad je zaključan.':'Razgovor trenutačno nije dostupan.'));
  if(!t.reply)return card(heading('Čeka se odgovor')+
    small('Student u tekstu bira dokaz i uz njega prilaže obrazloženje.')+row(c.privateReview?previewSwitch(c,'waiting'):roleSwitch(c)));
  return card(report(c,t))+
    card(bar(heading('Sljedeći korak'),tag('Povjerenstvo'))+
      edit('review','Komentar na odgovor · po izboru','Što treba dodatno obrazložiti?',d.review||'')+
      (!verified?small('Za nastavak zatraži potpitanjem drugi navod iz rada i obrazloženje.'):'' )+
      (canClose?row(act('close','Zaključi obranu','Check',t.id,'primary',!verified)):verified?small('Prije zaključivanja zatraži i obranu suprotnog stava.'):'')+
      edit('follow',t.reverse?'Dodatno pitanje':'Sljedeće pitanje','Upiši pitanje za novi krug.',d.follow||'')+
      row((!t.reverse?act('against','Zatraži suprotni stav','GitCompareArrows',t.id,'primary',!verified):'')+act('more','Postavi potpitanje','MessagesSquare',t.id))+
      (!t.reverse&&verified?small('Ako polje ostane prazno, za suprotni stav postavit će se pitanje „'+counterPrompt+'”'):''))
}
function liveView(c){
  const r=running(c);
  if(c.privateReview&&!c.comment)return card(small('Za pitanje uz tvrdnju vrati se na izvorni rad.'));
  if(c.privateReview&&ui(c).previewEntry!==c.args)ui(c).preview=false;
  if(c.privateReview&&ui(c).preview){
    const d=pending(c),claim=r?.claim||d.mark;
    const question=r?.turns.at(-1)?.question||d.question?.trim();
    return pair(c)+card('<div class="d-kicker" id="cm-preview" tabindex="-1">Pregled za studenta</div>'+
      (claim?proof(c,claim):'')+(question?heading(question):small('Pitanje još nije upisano.'))+
      small(feed(c)?.submitted?(r?'':'Ovo je pregled nacrta. ')+lockedNotice:
        r?'Odgovor s dokazom student šalje u komentarima rada.':'Ovo je pregled nacrta. Student će pitanje primiti nakon slanja komentara.')+
      row(go('preview-role','Natrag na obranu','ArrowLeft')));
  }
  if(!r)return pair(c)+waitRoom(c);
  const t=r.turns.at(-1),d=pending(c);
  const cue=stage(two(r.turns.length)+' · '+turnLabel(t),t.question,t.reply?'Odgovor je predan':'Na redu je student',t.reverse);
  const close=c.teacher&&(!c.privateReview||feed(c)?.available&&!feed(c).submitted)?details('Prekini vježbu',small('Dosadašnji odgovori ostat će u zapisniku.')+row(act('end','Potvrdi prekid','X',t.id,'danger'))):'';
  return pair(c)+split(cue+
    `<details class="cm-pocket"><summary>Tvrdnja iz rada</summary><p>${h(excerpt(r.claim))}</p></details>`+
    (c.teacher?teacherArea(c,r,t,d):responseArea(c,r,t,d)),rail(c,r)+close)
}
function liveAction(c,cmd,elClicked){
  const id=elClicked.dataset.cmid,op=cmd.slice(3);
  if(common(c,op,id))return;
  if(c.privateReview&&op==='preview-role'){
    const u=ui(c);
    if(!u.preview){
      u.previewEntry=c.args;u.previewFrom=id;
      const field=el(c,'question');
      if(field){
        const draft=pending(c);
        draft.question=field.value;
        draft.questionSelection=[field.selectionStart,field.selectionEnd,field.selectionDirection];
      }
    }
    u.preview=!u.preview;
    c.refresh();
    if(!u.preview&&el(c,'question')){
      const draft=pending(c);
      if(draft.questionSelection)el(c,'question').setSelectionRange(...draft.questionSelection);
      delete draft.questionSelection;
    }
    const target=u.preview?el(c,'preview'):u.previewFrom==='waiting'&&c.root.querySelector('[data-do="cm-preview-role"][data-cmid="waiting"]');
    (target||c.root.querySelector('[data-do="cm-preview-role"]'))?.focus();
    return;
  }
  if(op==='pair'&&!c.imported)return c.openPair?.('live');
  if(op==='rehearse')return c.go('defense');
  const m=club(c),r=running(c),t=r?.turns.at(-1),d=pending(c);
  if(!r&&(op==='start'||op==='invite')&&c.teacher){
    const question=value(c,'question'),claim=d.mark;
    if(!matches(claim,get(c,d.pid)))return fail(c,'Označi tvrdnju u tekstu.','copy');
    if(!question)return fail(c,'Postavi pitanje studentu.','question');
    if(c.privateReview){
      if(op==='invite'&&(!feed(c)?.available||feed(c).submitted))return;
      return c.comment?.(claim.pid,(op==='invite'?feed(c).firstQuestion:'')+question,claim);
    }
    const round={id:c.uid(),pid:claim.pid,claim,version:c.version,turns:[newTurn(c,question)],closed:false};
    m.rounds.push(round);ui(c).creation=null;c.pick(claim.pid);
    return update(c,'Pitanje je u studentskom prikazu.')
  }
  if(!r||t?.id!==id)return fail(c,'Pitanje se promijenilo. Pogledaj trenutni krug.');
  if(!c.teacher){
    if(op!=='answer'||t.reply)return;
    const argument=value(c,'argument'),evidence=d.mark;
    if(!matches(evidence,get(c,d.pid)))return fail(c,'Najprije označi dokaz u tekstu rada.','copy');
    if(excerpt(evidence)===excerpt(r.claim))return fail(c,'Odaberi dokaz uz tvrdnju, primjerice nalaz iz drugog odlomka.','copy');
    if(!argument)return fail(c,'Objasni kako se dokaz odnosi na pitanje.','argument');
    t.reply={argument,evidence};delete ui(c).temporary['answer-'+t.id];
    return update(c,'Povjerenstvo sada vidi odgovor i označeni dokaz.')
  }
  if(c.privateReview){
    if(!feed(c)?.available||feed(c).submitted)return;
    if((op==='against'||op==='close')&&!t.reply?.verified)return fail(c,'Za nastavak je potreban provjeren navod i obrazloženje.','follow');
    const question=value(c,'follow')||(op==='against'?counterPrompt:'');
    if((op==='more'||op==='against')&&!question)return fail(c,'Upiši potpitanje.','follow');
    return window.D30.host.previewDefence(r.number,r.count,op,question,value(c,'review'));
  }
  if(op==='end'){r.closed='stopped';return update(c,'Vježba je prekinuta.')}
  if(!t.reply)return;
  const review=value(c,'review');
  if(op==='close'&&r.turns.some(x=>x.reverse&&x.reply)){
    t.review=review;r.closed='ended';
    c.record(decision,'Povjerenstvo je pregledalo obrazloženje i obranu suprotnog stava.',r.pid);
    return update(c,'Zapisnik je pohranjen uz rad.')
  }
  if(op==='more'||op==='against'&&!t.reverse){
    const question=value(c,'follow')||(op==='against'?counterPrompt:'');
    if(!question)return fail(c,'Upiši potpitanje.','follow');
    t.review=review;r.turns.push(newTurn(c,question,op==='against'||t.reverse));
    delete ui(c).temporary['committee-'+t.id];
    return update(c,'Novo pitanje je u studentskom prikazu.')
  }
}
register('live',{
  teacherTool:questionMenu,
  firstText:c=>mentorDeck(c)&&!ui(c).preview&&!running(c)&&!el(c,'question'),
  render:c=>`<div class="d-stack cm-root">${liveView(c)}</div>`,
  action:liveAction,
  mount(c){
    const u=ui(c),revision=club(c).revision;
    if(u.revision!=null&&u.revision!==revision){
      const target=c.root.querySelector('.cm-root');
      if(target?.isConnected)requestAnimationFrame(()=>{
        if(target.isConnected&&target.getBoundingClientRect().top<0)target.scrollIntoView({block:'start'})
      })
    }
    u.revision=revision;
    const release=mountPicker(c,pending(c));
    if(!c.privateReview||c.imported)return release;
    const refresh=()=>{
      if(revision===club(c).revision)return;
      if(running(c)){
        if(c.args?.slide)delete u.temporary['slide-'+c.args.slide];
        else u.creation=null;
      }
      c.go('live',c.args);
    };
    window.addEventListener('studio-defence',refresh);
    return ()=>{release?.();window.removeEventListener('studio-defence',refresh)}
  }
});


/* Slides quote only the chosen source. The dialog does not mount edit fields,
   notes, role controls, or document history. */
// An authenticated mentor works on a private deck, never the student's submission.
// The sample continues to have a separate student author and teacher reader.
const mentorDeck=c=>c.privateReview&&c.teacher&&!c.imported;
const canCompose=c=>!c.teacher||mentorDeck(c);
// Returning from a projected slide must not bring private notes back on screen.
const composerVisible=c=>canCompose(c)&&!(mentorDeck(c)&&ui(c).slideReview);
const themes={paper:'Papir',night:'Tinta',berry:'Bordo'};
function deck(c){
  if(!c.data.slides){
    const items=(c.demo?['b','j','n']:[]).map(id=>get(c,id)).filter(b=>b?.text.trim()).map((b,i)=>({
      id:'sample-'+b.id,span:copy(b),title:b.heading||'Rad',theme:['night','paper','berry'][i],version:c.version
    }));
    c.data.slides={items,notes:{},example:!!items.length}
  }
  return c.data.slides
}
function current(c){return selected(deck(c).items,ui(c).slide)}
// Browsing a saved slide need not discard another slide's unfinished edits.
// Only this work's in-memory UI holds drafts. Neither the deck nor its
// presentation sees new notes until the teacher explicitly saves them.
function parkSlide(c){
  const u=ui(c),draft=u.editSlide;
  if(mentorDeck(c)&&draft)(u.slideDrafts??=new Map()).set(draft.key,draft)
}
function beginSlide(c,entry){
  const u=ui(c),b=entry?get(c,entry.span.pid):get(c,c.args?.block||c.selected);
  parkSlide(c);
  const key=entry?'edit:'+entry.id:'new:'+(c.args?.block||'');
  const previous=mentorDeck(c)&&u.slideDrafts?.get(key);
  u.slideDrafts?.delete(key);
  u.present=false;u.slideReview=false;u.remove='';u.editSlide=previous||{
    key,
    id:entry?.id||'',caption:entry?.title??'',notes:deck(c).notes[entry?.id]||'',
    theme:entry?.theme||'paper',orig:entry?.span
  };
  if(!previous)ensureSource(c,u.editSlide,'slide',b?.id,entry?.span)
}
function jumpToSlide(c,item){
  if(!item)return;
  const u=ui(c);
  parkSlide(c);
  u.slide=item.id;u.remove='';u.editSlide=null;
  c.refresh()
}
function sheet(item,index,count){
  const s=excerpt(item.span),style=Object.hasOwn(themes,item.theme)?item.theme:'paper';
  const density=s.length>480?'cm-long':s.length>240?'cm-mid':'';
  return `<article class="cm-slide cm-theme-${style} ${density}" aria-label="Slajd ${index+1} od ${count}">
    <div class="cm-emblem" aria-hidden="true">${emblem()}</div>
    <div class="cm-pagehead"><span>${icon('BookOpen',18)}${h(item.span.heading)}</span><b>${two(index+1)}</b></div>
    <div class="cm-slidebody"><h2>${h(item.title)}</h2><p>${h(s)}</p></div>
    <div class="cm-pagefoot"><span>${h(item.version)}</span><i aria-hidden="true"></i><span>${two(index+1)} / ${two(count)}</span></div>
  </article>`
}
function stageControls(c,index,n){
  return row(act('prev','Prethodni','ChevronLeft','','soft',index===0)+act('next','Sljedeći','ChevronRight','','soft',index===n-1))
}
function presentation(c,item,index,n){
  return `<dialog class="cm-show" id="cm-stage" aria-label="Prezentacija"><div class="cm-showbox">
    <div class="cm-projection" id="cm-surface" aria-live="polite">${sheet(item,index,n)}</div>
    <div class="cm-controls">
      ${stageControls(c,index,n)}
      ${row(act('disclose','Uporište','BookOpenText')+go('leave','Završi','X'))}
    </div>
    <div class="cm-place d-stack" id="cm-place" hidden>${bar(heading('Izvorni odlomak'),go('disclose','Zatvori','X'))+proof(c,item.span)}</div>
  </div></dialog>`
}
function listing(c,list,item){
  return card(bar(heading('Redoslijed izlaganja'),tag('Slajdova · '+list.length))+
    (list.length?`<div class="cm-list">${list.map((x,i)=>`<button type="button" class="cm-entry" data-do="cm-slide" data-cmid="${h(x.id)}" aria-pressed="${item===x&&!ui(c).editSlide}">
      <span class="cm-mini cm-theme-${Object.hasOwn(themes,x.theme)?x.theme:'paper'}">${two(i+1)}<i></i></span>
      <span><b>${h(cut(x.title,70))}</b><small>${h(cut(excerpt(x.span),64))}</small></span>${icon('ChevronRight',15)}</button>`).join('')}</div>`:small('Slajdovi će se pojaviti kad odabereš prvi ulomak.'))+
    (composerVisible(c)&&(!mentorDeck(c)||list.length)?row(act('add','Dodaj slajd','Plus')):'')+
    (deck(c).example?small('Ogledni slajdovi koriste odlomke iz ovog rada.'):''))
}
function slideForm(c,d){
  if(!paragraphs(c).length&&!d.pid)return card(heading('Tekst za izlaganje')+small(mentorDeck(c)?'Za slajd je potreban barem jedan odlomak u radu.':'Najprije dodaj tekst u rad.')+row(go('cancel','Odustani')));
  return card(bar(title(d.id?'Uredi slajd':'Novi slajd'),go('cancel','Odustani','X'))+
    (d.orig&&!matches(d.orig,get(c,d.orig.pid))?small('Izvorni je tekst izmijenjen. Odaberi novi ulomak prije spremanja.'):'')+
    picker(c,d,true)+
    edit('caption','Naslov slajda','Ako ostaviš prazno, koristit će se naslov poglavlja.',d.caption,true)+
    select('cm-theme','Izgled',themes,d.theme)+
    edit('notes','Privatne bilješke za izlaganje','Što želiš dodatno objasniti usmeno?',d.notes)+
    small(mentorDeck(c)?'Slajdovi i bilješke ostaju privatni i ne mijenjaju studentski rad. Bilješke se ne prikazuju tijekom izlaganja.':'Bilješke su vidljive samo u studentskom prikazu na ovom uređaju. U prezentaciji ostaju skrivene.')+
    row(primary('save-slide',d.id?'Spremi izmjene':'Dodaj u izlaganje','Check')+go('cancel','Odustani')))
}
function slideView(c){
  const u=ui(c),s=deck(c),list=s.items,item=current(c),index=list.indexOf(item),n=list.length;
  if(u.slideArgs!==c.args){
    u.slideArgs=c.args;
    if(canCompose(c)&&c.args?.block)beginSlide(c)
  }
  if(u.present&&item)return presentation(c,item,index,n);
  const rail=listing(c,list,item)+card(
    small(c.teacher?'Iz odabranog slajda možeš otvoriti pitanje za obranu.':'Svaki slajd prikazuje izvorni tekst. Uredi naslov i odaberi odlomak ili jednu rečenicu.')+row(roleSwitch(c)));
  if(canCompose(c)&&u.editSlide){
    // A teacher can open the composer before the student writes anything.
    const d=u.editSlide;
    if(mentorDeck(c)){
      if(!d.orig&&!('pid' in d))ensureSource(c,d,'slide',c.selected);
      if(d.mark&&!matches(d.mark,get(c,d.pid)))d.mark=null;
      const list=choices(c,d,(d.search||'').trim());
      if((d.pid||list.length)&&!list.some(b=>b.id===d.pid))setSource(c,d,list[0]?.id)
    }
    return split(slideForm(c,d),rail)
  }
  if(!item)return split(stage('Izlaganje',mentorDeck(c)&&!paragraphs(c).length?'Rad još nema odlomaka':'Odaberi prvi ulomak','Izvorni tekst · vlastite bilješke')+card(
    c.teacher?row(primary('role','Uredi kao student','PenLine')):row(primary('add','Sastavi slajd','Plus'))),rail);
  const own=deck(c).notes[item.id];
  const questionBtns=c.teacher?(running(c)?row(act('open-live','Nastavi obranu','GraduationCap')):row(act('question','Pitanje o ovom slajdu','GraduationCap'))):'';
  const editBtns=composerVisible(c)?row(act('edit','Uredi','PenLine')+
    act('up','Pomakni ranije','ArrowUp','','quiet',index===0)+
    act('down','Pomakni kasnije','ArrowDown','','quiet',index===n-1)+go('remove','Ukloni','Trash2')):'';
  const actions=card(questionBtns+editBtns+
    (composerVisible(c)&&u.remove===item.id?bar(small('Ukloniti ovaj slajd i njegove bilješke?'),row(act('confirm','Ukloni slajd','Trash2',item.id,'danger')+go('keep','Zadrži'))):'')+
    proof(c,item.span,false)+
    (composerVisible(c)?details('Privatne bilješke',own?txt(own):small('Bilješke dodaj pri uređivanju slajda. U prezentaciji ih nema.')):''));
  return split(bar(kicker('Pregled · '+number(list,item)),primary('present','Pokreni izlaganje','Play'))+
    sheet(item,index,n)+bar(stageControls(c,index,n),tag(item.version))+actions,rail)
}
function slideAction(c,cmd,elClicked){
  const id=elClicked.dataset.cmid,op=cmd.slice(3),u=ui(c);
  if(common(c,op,id))return;
  const s=deck(c),list=s.items,item=current(c),index=list.indexOf(item);
  if(op==='slide')return jumpToSlide(c,selected(list,id));
  if(op==='present'&&item){u.present=true;u.remove='';return c.refresh()}
  if(op==='leave'){
    u.present=false;
    if(mentorDeck(c))u.slideReview=true;
    c.refresh();
    if(mentorDeck(c))c.root.querySelector('[data-do="cm-present"]')?.focus({preventScroll:true});
    return
  }
  if(op==='slide-mode'&&mentorDeck(c)&&item&&!u.present&&!u.editSlide){
    u.slideReview=!u.slideReview;u.remove='';
    c.refresh();
    c.root.querySelector(u.slideReview?'[data-do="cm-present"]':'[data-do="cm-edit"]')?.focus();
    return
  }
  if(op==='next'||op==='prev')return jumpToSlide(c,list[index+(op==='next'?1:-1)]);
  if(op==='disclose'){
    const p=el(c,'place');if(!p)return;
    p.hidden=!p.hidden;
    (p.hidden?c.root.querySelector('[data-do="cm-disclose"]'):p.querySelector('button'))?.focus();
    return
  }
  if(c.teacher&&op==='question'&&item){
    c.pick(item.span.pid);
    return c.go('live',{block:item.span.pid,span:item.span,slide:item.id})
  }
  if(!composerVisible(c)||u.present)return;
  const keyboard=elClicked.matches?.(':focus-visible');
  switch(op){
    case 'add':case 'edit':
      beginSlide(c,op==='edit'?item:null);
      c.refresh();
      if(keyboard||(mentorDeck(c)&&!list.length))el(c,'search')?.focus();
      return;
    case 'cancel':{
      const target=u.editSlide?.id?'cm-edit':'cm-add';
      u.editSlide=null;c.refresh();
      if(keyboard)c.root.querySelector('[data-do="'+target+'"]')?.focus();
      return
    }
    case 'save-slide':{
      const d=u.editSlide,source=d&&get(c,d.pid);
      if(!d||!matches(d.mark,source))return fail(c,'Označi tekst za prikaz.','copy');
      const theme=value(c,'theme'),notes=value(c,'notes');
      const slide={id:d.id||c.uid(),title:value(c,'caption')||source.heading||'Rad',span:d.mark,version:c.version,theme:Object.hasOwn(themes,theme)?theme:'paper'};
      const pos=list.findIndex(x=>x.id===d.id);
      if(pos>=0){
        const old=list[pos].span;
        if(!matches(old,source)||old.from!==d.mark.from||old.to!==d.mark.to)delete u.temporary['slide-'+slide.id];
      }
      if(pos>=0)list[pos]=slide;else list.push(slide);
      if(notes)s.notes[slide.id]=notes;else delete s.notes[slide.id];
      u.editSlide=null;u.slide=slide.id;s.example=false;
      c.refresh('Slajd je spremljen.');
      if(keyboard)c.root.querySelector('[data-do="cm-present"]')?.focus();
      return
    }
    case 'up':case 'down':{
      const to=index+(op==='up'?-1:1);
      if(!item||!list[to])return;
      [list[index],list[to]]=[list[to],list[index]];u.slide=item.id;u.remove='';
      return c.refresh('Redoslijed je promijenjen.')
    }
    case 'remove':case 'keep':u.remove=op==='remove'?item?.id:'';return c.refresh();
    case 'confirm':
      if(!item||u.remove!==item.id||id!==item.id)return;
      delete u.temporary['slide-'+item.id];
      u.slideDrafts?.delete('edit:'+item.id);
      list.splice(index,1);delete s.notes[item.id];u.remove='';u.slide=(list[index]||list.at(-1))?.id;s.example=false;
      return c.refresh('Slajd je uklonjen. Rad je nepromijenjen.')
  }
}
function slideMount(c){
  const u=ui(c),stage=el(c,'stage');
  if(!stage){
    const preview=c.root.querySelector('.primary[data-do="cm-role"]');
    if(mentorDeck(c)&&preview){
      preview.title='Otvori ogledni rad. Za vlastiti slajd u izborniku Nastavnik odaberi „Sastavi slajd”.';
    }
    if(!canCompose(c)||!u.editSlide)return;
    const theme=el(c,'theme');if(theme)theme.onchange=()=>{u.editSlide.theme=theme.value};
    return mountPicker(c,u.editSlide)
  }
  const action=op=>slideAction(c,'cm-'+op,{dataset:{}});
  if(stage.showModal)stage.showModal();else stage.open=true;
  const place=el(c,'place'),surface=el(c,'surface');
  stage.onkeydown=e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();return action(place.hidden?'leave':'disclose')}
    if(!place.hidden)return;
    if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){
      e.preventDefault();e.stopPropagation();
      if(e.key==='Home'||e.key==='End')return jumpToSlide(c,deck(c).items.at(e.key==='Home'?0:-1));
      action(e.key==='ArrowRight'?'next':'prev')
    }
  };
  stage.oncancel=e=>{e.preventDefault();action('leave')};
  let touch;
  surface.ontouchstart=e=>{touch=e.touches.length===1?e.touches[0]:null};
  surface.ontouchend=e=>{
    if(!touch||!e.changedTouches.length)return;
    const dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY;
    if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.5)action(dx<0?'next':'prev');
    touch=null
  };
  return ()=>{if(stage.open)stage.close?.()}
}
register('slides',{
  firstText:c=>mentorDeck(c)&&!current(c)&&!el(c,'caption'),
  render:c=>`<div class="d-stack cm-root">${slideView(c)}</div>`,action:slideAction,mount:slideMount});
})();
