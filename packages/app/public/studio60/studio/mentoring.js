/* Studio · podrška čitanju i dogovorima. Lokalna demonstracija dviju uloga.
   Sadržaj odgovora nije sastavni dio dnevnika odluka. Bez automatskog vrednovanja. */
(()=>{
'use strict';
const {h,icon,button,field,select,register}=window.D30;
const role=c=>c.teacher?'mentor':'student';
const labelRole=t=>t==='mentor'?'Mentor':'Student';
const rows=c=>c.blocks.filter(b=>b.text?.trim()&&!/^h\d$/.test(b.kind));
const get=(c,key)=>rows(c).find(b=>b.id===key);
const read=(c,k)=>(c.root.querySelector('#mn-'+k)?.value||'').trim();
function promptField(c,key,message){
  if(c.privateReview&&!c.imported)c.root.querySelector('#mn-'+key)?.focus();
  return c.toast(message);
}
const byId=id=>'data-id="'+h(id)+'"';
const short=(s,n=72)=>String(s).length<=n?s:String(s).slice(0,n-1).trimEnd()+'…';
const num=i=>String(i+1).padStart(2,'0');
const opt=(id,l,options,chosen)=>select('mn-'+id,l,options,chosen);
const area=(id,l,v='',ph='',max=2000)=>field('mn-'+id,l,v,ph,'area','maxlength="'+max+'"');
const line=(id,l,v='',ph='')=>field('mn-'+id,l,v,ph,'text','maxlength="140"');
const action=(cmd,l,i='',cls='soft',id='')=>button('mn-'+cmd,l,i,cls,byId(id));
const tag=(s,i='')=>`<span class="d-tag">${i?icon(i,14):''}${h(s)}</span>`;
const mini=s=>`<div class="d-kicker">${h(s)}</div>`;
const note=s=>`<div class="d-note">${h(s)}</div>`;
const txt=s=>`<div class="mn-text">${h(s)}</div>`;
const empty=(s,waiting=false)=>`<div class="d-empty"${waiting?' data-await-first-text':''}>${h(s)}</div>`;
function noText(c){
  const waiting=c.privateReview&&c.teacher&&!c.imported;
  return empty(waiting?'Kad student započne rad, ovdje možeš odabrati odlomak za pregled.':'U radu još nema odlomaka. Nakon što upišeš tekst, ovdje možeš odabrati mjesto za čitanje.',waiting);
}
const switchRole=c=>action('role',c.teacher?'Isprobaj kao student':'Isprobaj kao mentor','UserRound');
const jump=(id,l='Mjesto u radu')=>action('jump',l,'ArrowUpRight','quiet',id);
const paper=(s,title,caption='')=>`<article class="d-paper mn-paper">${mini(title)}${txt(s)}${caption?note(caption):''}</article>`;
const position=(c,b)=>num(rows(c).indexOf(b))+' · '+(b.heading||'Rad');
const stamp=(c,b)=>({block:b.id,heading:b.heading||'Rad',text:b.text,version:c.version});
const visibility={private:'Samo za mene',shared:'Za studenta i mentora'};
const norm=s=>String(s??'').trim().replace(/\s+/g,' ');
const changed=(a,b)=>norm(a)!==norm(b);
const record=(c,t,desc,id='')=>c.record?.(t,desc,id);
function state(c){
  return c.data.mentoring??={id:c.uid(),method:{past:[]},clarity:[],guides:[],notes:[],advice:[],agreements:[]};
}
function ui(c){
  if(c.ui.mentoring?.id!==state(c).id)c.ui.mentoring={id:state(c).id,focus:{},last:{},draft:{},lens:0};
  return c.ui.mentoring;
}
function focus(c,key,fallback){
  const u=ui(c);
  if(c.args?.block&&u.last[key]!==c.args){u.focus[key]=c.args.block;u.last[key]=c.args}
  return get(c,u.focus[key])||get(c,fallback)||get(c,c.selected)||rows(c)[0];
}
function picker(c,key,b,title='Odlomak',label){
  return opt(key,title,Object.fromEntries(rows(c).map((obj,i)=>[obj.id,num(i)+' · '+short(obj.heading||'Rad',21)+' — '+short(obj.text,52)+(label?.(obj)||'')])),b.id);
}
function bind(c,key,fn){
  c.root.querySelector('#mn-'+key)?.addEventListener('change',e=>fn(e.target.value));
}
// Keep unconfirmed fields in the current review UI only. Never include these
// drafts in the saved notebook, a comment or the separate student example.
function keepDraft(c,key,names){
  if(!c.privateReview||c.imported||!c.teacher)return;
  const drafts=ui(c).draft;
  for(const name of names){
    const el=c.root.querySelector('#mn-'+name);
    if(!el)continue;
    if(drafts[key]?.[name]!==undefined)el.value=drafts[key][name];
    el.addEventListener(el.tagName==='SELECT'?'change':'input',()=>{
      (drafts[key]??={})[name]=el.value;
    });
  }
}
function pick(c,key,id){ui(c).focus[key]=id;c.pick(id);c.refresh()}
// Move only actions offered by the current review. The form and any unsent
// text stay mounted while the teacher opens and closes the menu.
function placeReviewActions(c,commands){
  if(!c.privateReview||!c.teacher||c.imported)return;
  const anchor=c.root.closest('.d30')?.querySelector('#d-teacher [data-sys=replay]');
  if(!anchor)return;
  for(const key of commands){
    const control=c.root.querySelector('[data-do="mn-'+key+'"]');
    if(!control)continue;
    const row=control.parentElement;
    control.className='';
    control.dataset.closeMenu='';
    anchor.before(control);
    if(row.classList.contains('d-row')&&!row.childElementCount)row.remove();
  }
}
function screen(name,render,onAction,mount){
  register(name,{render,action(c,cmd,el){
    const id=el.dataset.id;
    if(cmd==='mn-role')return c.toggleRole();
    if(cmd==='mn-jump')return c.jump(id);
    return onAction(c,cmd.slice(3),id);
  },mount});
}

// Published comments remain in the work conversation. Never copy a reply
// into the teacher's private notebook (including a subsequently deleted one).
const conversation=c=>c.privateReview&&c.teacher&&!c.imported&&c.comment?window.D30.host?.discussion?.():null;
// Clarify the extra publication step as soon as the teacher starts a draft.
// The notice stays with the form through review, including keyboard navigation.
function publicationHint(c,cmd,fields,message,existing){
  if(!c.privateReview||c.imported||!c.teacher)return;
  const control=c.root.querySelector('[data-do="mn-'+cmd+'"]');
  if(!control)return;
  const hint=existing||document.createElement('div');
  hint.id='mn-publication-'+cmd;hint.className='d-note';
  hint.setAttribute('role','status');
  const elements=fields.map(key=>c.root.querySelector('#mn-'+key)).filter(Boolean);
  // Keep the confirmation button still when the two notices wrap differently.
  let line;
  if(existing){
    line=document.createElement('span');
    line.textContent=hint.textContent;
    hint.replaceChildren(line);
    hint.dataset.reserve=message;
  }
  const reveal=()=>{
    if(!hint.isConnected)(control.closest('.mn-advice-draft')||control.parentElement).append(hint);
    if(hint.textContent===message)return;
    if(line){
      hint.dataset.reserve=line.textContent;
      line.textContent=message;
    }else hint.textContent=message;
  };
  for(const el of [...elements,control]){
    el.setAttribute('aria-description',message);
    el.addEventListener('focus',reveal,{once:true});
    el.addEventListener('input',reveal,{once:true});
  }
  // Tabbing to an already visible button can leave its notice below the fold.
  // Never scroll the focused control away on short screens or during a tap.
  control.addEventListener('focus',()=>{
    if(!control.matches(':focus-visible'))return;
    const scroller=control.closest('.d-scroll');
    if(!scroller)return;
    const box=control.getBoundingClientRect(),info=hint.getBoundingClientRect();
    const height=Math.max(box.bottom,info.bottom)-Math.min(box.top,info.top);
    if(height<=scroller.clientHeight)hint.scrollIntoView({block:'nearest'});
  });
  // An existing explanation must describe the actual submission before the first keystroke.
  if(existing||elements.some(el=>el.value))reveal();
  if(!line)return;
  return next=>{
    if(next===message)return;
    message=next;
    for(const el of [...elements,control])el.setAttribute('aria-description',message);
    line.textContent=message;
  };
}
const canSend=(feed,topic)=>feed?.available&&!feed.submitted&&!topic?.closed;
const unavailable=(feed,topic)=>!feed.available?'Provjeri vezu s komentarima.':feed.submitted?'Rad je predan.':topic?.closed?'Razgovor je riješen.':'';
const roundTitle=(title,r,n)=>title+'\nKrug '+n+', '+(r.version||'nacrt')+'\n';
function matchRound(feed,kind,block,text,prefix){
  return feed?.topics.findLast(t=>t.kind===kind&&t.block===block&&t.body.startsWith(prefix)
    &&t.quote&&text.normalize('NFC').startsWith(t.quote.normalize('NFC'),t.start));
}
function observeDiscussion(c,kind,block,replyKey){
  if(!conversation(c)||!block)return;
  const snapshot=()=>{
    const feed=conversation(c);
    return JSON.stringify([feed.available,feed.submitted,feed.topics.filter(t=>t.kind===kind&&t.block===block)]);
  };
  const last=snapshot();
  const update=()=>{
    if(snapshot()===last)return;
    const drafts=['after','method-reply','next'].flatMap(key=>{
      const el=c.root.querySelector('#mn-'+key);
      if(!el)return [];
      // Capture the field before refresh, even if its value changed without an input
      // event. The feed may already point at another topic than the mounted form.
      if(key==='method-reply'&&replyKey)(ui(c).draft[replyKey]??={})[key]=el.value;
      return [{key,value:el.value,start:el.selectionStart,end:el.selectionEnd,focused:document.activeElement===el}];
    });
    c.refresh();
    for(const draft of drafts){
      const el=c.root.querySelector('#mn-'+draft.key);
      if(!el)continue;
      // The new topic may have its own draft or a confirmed reply.
      if(draft.key==='method-reply'&&(replyKey!=='reply:'+methodDiscussion(c).topic?.number||el.value!==draft.value))continue;
      el.value=draft.value;
      if(draft.focused){el.focus({preventScroll:true});el.setSelectionRange(draft.start,draft.end)}
    }
  };
  window.addEventListener('studio-discussion',update);
  return ()=>window.removeEventListener('studio-discussion',update);
}

// 37. The selection contains only identifiers. Reveal a fixed copy after manual assessment.
const methodOptions={ready:'Pristup je prikladan',clarify:'Treba pojasniti postupak',revise:'Treba promijeniti pristup'};
function defaultParts(c){
  const list=rows(c);
  if(c.demo&&['b','g','j'].every(id=>get(c,id)))return {question:'b',method:['g','h','i'].filter(id=>get(c,id)),results:['j','k'].filter(id=>get(c,id))};
  const find=re=>list.filter(b=>re.test(b.heading||''));
  const q=find(/pitanj|cilj|uvod/i)[0],m=find(/metod|postupak|istraživački nacrt/i),r=find(/rezultat|nalaz/i);
  return {question:q?.id||list[0]?.id,method:m.map(b=>b.id),results:r.map(b=>b.id)};
}
function methodPicker(c,p){
  const list=rows(c),refs=Object.fromEntries(list.map(b=>[b.id,position(c,b)]));
  const options=Object.fromEntries([['','Odaberi dio rada'],...Object.entries(refs)]);
  const range=(key,title,ids)=>`<div class="d-stack"><h3>${h(title)}</h3><div class="d-grid">
    ${opt(key+'-first','Prvi odlomak',options,ids[0]||'')}${opt(key+'-to','Zadnji odlomak',options,ids.at(-1)||'')}</div></div>`;
  return `<section class="d-card d-stack"><h2>Odaberi dijelove rada</h2>${note('Brojevi označavaju redoslijed odlomaka u radu. Za jedan odlomak odaberi isti početak i kraj.')}
    ${opt('mq','Pitanje ili cilj istraživanja',options,p.question||'')}
    ${range('mm','Metodologija',p.method)}${range('mr','Rezultati',p.results)}
    <div class="d-row">${action('parts-save','Prikaži pitanje i metodologiju','Check','primary')}${ui(c).parts? action('parts-cancel','Odustani','','quiet'):''}</div></section>`;
}
const partText=(c,ids)=>ids.map(id=>get(c,id)?.text).filter(Boolean).join('\n\n');
const methodDone=r=>`<section class="d-card d-stack">${mini('Procjena prije uvida u rezultate')}<h2>${h(methodOptions[r.level])}</h2>${txt(r.note)}${note(r.at+' · '+r.version)}</section>`;
function methodDiscussion(c){
  const m=state(c).method,r=m.round,feed=conversation(c);
  if(!r||!feed||!m.parts)return {};
  const block=m.parts.method[0],prefix=roundTitle('Prvo metodologija',r,m.past.length+1);
  const topic=matchRound(feed,'method',block,r.method,prefix);
  const same=r.method===partText(c,m.parts.method)&&r.question===get(c,m.parts.question)?.text;
  return {feed,topic,block,prefix,same};
}
function methodExchange(c){
  const {feed,topic,same}=methodDiscussion(c);
  // A submitted paper with no discussion offers no student exchange.
  if(!feed||(!topic&&feed.available&&feed.submitted))return '';
  const status=unavailable(feed,topic);
  const controls=topic?area('method-reply','Odgovor studentu')+note('Za pregled odgovora otvori izbornik Nastavnik.')+action('method-reply','Pregledaj odgovor','MessageSquareText'):
    !same?note('Tekst se promijenio. Za novu procjenu otvori novi krug.'):
    note('U izborniku Nastavnik možeš prenijeti procjenu i obrazloženje u komentar. Osvrt ostaje privatan.')+action('method-share','Pregledaj procjenu za studenta','MessageSquareText');
  return `<section class="d-card d-stack">${mini(topic?'Razgovor '+topic.number:'Procjena za studenta')}
    ${topic?`<details><summary>Poslani komentar</summary>${txt(topic.body)}</details>${topic.replies.map(r=>mini(r.role==='student'?'Student':'Mentor')+txt(r.body)).join('')}`:''}
    ${status?note(status):controls}</section>`;
}
function method(c){
  const list=rows(c),m=state(c).method,p=m.parts||defaultParts(c),u=ui(c);
  if(list.length<3&&!m.round)return empty(!list.length&&c.privateReview&&c.teacher&&!c.imported?'Za ovaj pregled potrebna su tri odvojena odlomka s pitanjem, postupkom i rezultatima.':'Za ovaj pregled trebaju tri odvojena odlomka. Odvoji pitanje, postupak i rezultate u radu.');
  const valid=p.question&&p.method.length&&p.results.length&&[p.question,...p.method,...p.results].every(id=>get(c,id))&&new Set([p.question,...p.method,...p.results]).size===1+p.method.length+p.results.length;
  const r=m.round;
  if(!r&&(u.parts||!valid||(!c.demo&&!m.parts)))return methodPicker(c,p);
  const title=`<div class="d-between">${tag('Krug '+(m.past.length+1),'History')}${r?tag('Rezultati su vidljivi','Eye'):action('parts','Odaberi odlomke','SlidersHorizontal','quiet')}</div>`;
  const left=`<div class="d-stack">${paper(r?.question??get(c,p.question)?.text,'01 · Istraživačko pitanje')}${paper(r?.method??partText(c,p.method),'02 · Metodologija')}
    ${r?paper(r.results,'03 · Rezultati'):`<div class="mn-seal">${icon('LockKeyhole',20)}<div><strong>Rezultati su skriveni</strong>${note('U ovom se prikazu otvaraju nakon mentorove procjene.')}</div></div>`}</div>`;
  const right=r?`<div class="d-stack">${methodDone(r)}
    ${r.after?`<aside class="d-card d-stack">${mini('Nakon čitanja rezultata')}${txt(r.after)}</aside>`:c.teacher?`<aside class="d-card d-stack">
    ${area('after','Što nalazi mijenjaju u tvojoj procjeni?','','Zabilježi ostaje li procjena ista i zašto.')}
    ${action('after','Spremi osvrt','Check','primary')}</aside>`:''}
    ${note('Ovdje je prikazana snimka rada u trenutku procjene.')}
    ${c.teacher?action('method-next','Novi krug na aktualnom tekstu','RefreshCcw'):switchRole(c)}
    ${methodExchange(c)}</div>`:
    `<aside class="d-card d-stack">${mini('Prije rezultata')}<h2>Što metoda može pokazati?</h2>
      ${c.teacher?`${opt('level','Tvoja procjena',{'':'Odaberi procjenu',...methodOptions},'')}
      ${area('review','Obrazloženje','','Odgovara li postupak na pitanje? Što ostaje izvan njegova dosega?')}
      ${note(c.privateReview?'Nakon potvrde procjena ostaje privatna i sprema se uz ovu snimku.':'Nakon potvrde procjena je vidljiva studentu i ostaje uz ovu snimku.')}
      ${action('method-save','Potvrdi i otkrij rezultate','Eye','primary')}`:`${note('Provjeri jesu li odlomci ispravno odabrani. Mentor prvo procjenjuje pristup, a zatim čita rezultate.') }${switchRole(c)}`}</aside>`;
  return `<div class="d-stack">${title}<div class="d-split">${left}${right}</div>
    ${m.past.length?`<details class="d-card"><summary>Prethodne procjene · ${m.past.length}</summary>${m.past.map((x,i)=>`<div class="mn-item"><h3>Krug ${i+1}</h3>${methodDone(x)}${x.after?txt(x.after):''}</div>`).join('')}</details>`:''}</div>`;
}
screen('method',method,(c,cmd)=>{
  const m=state(c).method,u=ui(c);
  if(cmd==='parts'||cmd==='parts-cancel'){u.parts=cmd==='parts';delete u.draft.parts;return c.refresh()}
  if(cmd==='parts-save'&&!m.round){
    const ids=rows(c).map(x=>x.id);
    const range=k=>{const a=ids.indexOf(read(c,k+'-first')),b=ids.indexOf(read(c,k+'-to'));return a>=0&&b>=a?ids.slice(a,b+1):[]};
    const q=read(c,'mq'),a=range('mm'),b=range('mr');
    if(!get(c,q)||!a.length||!b.length)return c.toast('Odaberi pitanje te početak i kraj obaju dijelova redom kojim se čitaju.');
    if(new Set([q,...a,...b]).size!==1+a.length+b.length)return c.toast('Pitanje, metodologija i rezultati trebaju biti u različitim odlomcima.');
    const parts={question:q,method:a,results:b};
    if(JSON.stringify(parts)!==JSON.stringify(m.parts))delete u.draft.assessment;
    m.parts=parts;u.parts=false;delete u.draft.parts;return c.refresh('Odabir je spremljen.');
  }
  if(!c.teacher)return;
  if(cmd==='method-save'&&!m.round){
    const p=m.parts||defaultParts(c),level=read(c,'level'),note=read(c,'review');
    const validLevel=Object.hasOwn(methodOptions,level);
    if(!validLevel||!note)return promptField(c,validLevel?'review':'level','Odaberi procjenu i obrazloži je prije otvaranja rezultata.');
    m.round={level,note,question:get(c,p.question).text,method:partText(c,p.method),results:partText(c,p.results),version:c.version,at:c.now()};
    delete u.draft.assessment;
    record(c,'Procijenjena je metoda','Mentor je zabilježio procjenu prije otvaranja rezultata.',p.question);
    return c.refresh('Prva procjena je spremljena. Rezultati su sada vidljivi.');
  }
  if((cmd==='method-share'||cmd==='method-reply')&&m.round){
    const {feed,topic,block,prefix,same}=methodDiscussion(c);
    if(!canSend(feed,topic))return;
    if(cmd==='method-share'&&!topic&&same){
      const body=prefix+methodOptions[m.round.level]+'\n\n'+m.round.note;
      return c.comment(block,body);
    }
    if(cmd==='method-reply'&&topic){
      const body=read(c,'method-reply');
      if(!body)return promptField(c,'method-reply','Upiši odgovor studentu.');
      const draft=u.draft['reply:'+topic.number]??={};
      draft['method-reply']=c.root.querySelector('#mn-method-reply').value;
      draft.preview={body:body.normalize('NFC'),offset:topic.replies.length};
      return window.D30.host.reply(topic,body);
    }
    return;
  }
  if(cmd==='after'&&m.round&&!m.round.after){
    const s=read(c,'after');if(!s)return c.toast('Upiši osvrt na rezultate.');
    m.round.after=s;delete u.draft.reflection;return c.refresh('Osvrt je spremljen uz početnu procjenu.');
  }
  if(cmd==='method-next'&&m.round){m.past.push(m.round);delete m.round;delete u.draft.reflection;return c.refresh('Rezultati su ponovno skriveni u ovom prikazu.')}
},c=>{
  placeReviewActions(c,['method-share','method-reply']);
  keepDraft(c,'parts',['mq','mm-first','mm-to','mr-first','mr-to']);
  keepDraft(c,'assessment',['level','review']);
  keepDraft(c,'reflection',['after']);
  const {topic,block}=methodDiscussion(c);
  if(topic){
    const key='reply:'+topic.number,draft=ui(c).draft[key],preview=draft?.preview;
    // Opening the send dialog is not a confirmation. Retain unsent edits across tool switches.
    if(preview&&topic.replies.slice(preview.offset).some(r=>r.role==='teacher'&&r.body===preview.body)){
      if(draft['method-reply'].trim().normalize('NFC')===preview.body)delete ui(c).draft[key];
      else delete draft.preview;
    }
    keepDraft(c,key,['method-reply']);
  }
  return observeDiscussion(c,'method',block,topic&&'reply:'+topic.number);
});


// 38. Both contributors react to the same immutable excerpt, even if the editor changes.
const clarity=(c,id)=>state(c).clarity.filter(x=>x.block===id);
const both=r=>!!(r?.answers.student&&r?.answers.mentor);
const questions={mentor:'Što sam razumio iz odlomka?',student:'Što želim reći ovim odlomkom?'};
const interpretation='Moje tumačenje\n',jointNote='Zajednička bilješka\n';
function meaningDiscussion(c,r,n){
  const feed=conversation(c);
  if(!feed||!r?.answers.mentor)return {round:r};
  const prefix=roundTitle('Što smo razumjeli?',r,n);
  const topic=matchRound(feed,'understanding',r.block,r.text,prefix);
  const replies=topic?.replies||[];
  const student=replies.filter(x=>x.role==='student').map(x=>x.body).join('\n\n');
  const sent=prefix=>replies.some(x=>x.role==='teacher'&&x.body.startsWith(prefix));
  const round={...r,answers:{mentor:r.answers.mentor,student:student?{text:student}:null}};
  return {round,feed,prefix,topic,shared:sent(interpretation),published:sent(jointNote)};
}
function meaningExchange(c,detail){
  const {feed,round:r,topic,shared,published}=detail;
  if(!feed)return '';
  const status=unavailable(feed,topic);
  if(!both(r)){
    const changedText=r.text!==get(c,r.block)?.text;
    const message=status||(topic?'Čeka se odgovor studenta u razgovoru '+topic.number+'.':
      changedText?'Odlomak se promijenio. Za poziv otvori novi krug.':'Poziv iz izbornika Nastavnik sadrži samo pitanje.');
    const privacy=shared?'Tumačenje je poslano.':'Tvoje tumačenje ostaje privatno dok ne potvrdiš slanje.';
    const notice=feed.available&&feed.submitted&&!shared?
      'Odgovor je privatan. Rad je predan pa slanje nije dostupno.':message+' '+privacy;
    const invite=!status&&!topic&&!changedText?action('meaning-invite','Pozovi studenta','MessageSquare'):'';
    return `<div class="d-between">${note(notice)}<div class="d-row">${invite}${switchRole(c)}</div></div>`;
  }
  if(status)return note(status);
  return `<div class="d-row">${shared?tag('Tumačenje poslano','Check'):action('meaning-share','Pregledaj tumačenje za studenta','MessageSquare')}
    ${r.next?(published?tag('Bilješka poslana','Check'):action('meaning-publish','Pregledaj bilješku za studenta','MessageSquare')):''}</div>`;
}
function paired(c,r,side,d){
  const me=side===role(c),answer=r?.answers[side],visible=answer&&(me||both(r));
  const body=visible?`${txt(answer.text)}${note(answer.at?'Potvrđeno · '+answer.at:'Potvrđeno u komentarima')}`:me?`${area('meaning','Tvoj privatni odgovor',d||'','Objasni glavnu misao vlastitim riječima.')}
    ${note('Druga strana vidi tvoj odgovor tek nakon obje potvrde.')}${action('meaning-confirm','Potvrdi odgovor','LockKeyhole','primary')}`:
    `<div class="mn-seal">${icon('LockKeyhole',20)}<div><strong>${answer?'Odgovor je zapečaćen':'Čeka se odgovor'}</strong>
    ${note('Usporedba se otvara nakon obje potvrde.')}</div></div>`;
  return `<article class="d-card d-stack mn-side mn-${side}"><div class="d-between">${tag(labelRole(side),side==='mentor'?'GraduationCap':'UserRound')}
    ${me?mini('Tvoja strana'):''}</div><h2>${questions[side]}</h2>${body}</article>`;
}
const meaningBlock=c=>focus(c,'meaning',c.demo?'b':'');
const meaningDraft=c=>'meaning:'+role(c)+':'+meaningBlock(c)?.id;
function understanding(c){
  const b=meaningBlock(c);if(!b)return noText(c);
  const series=clarity(c,b.id),detail=meaningDiscussion(c,series.at(-1),series.length),r=detail.round,mine=r?.answers[role(c)];
  const past=series.slice(0,-1).map((x,i)=>meaningDiscussion(c,x,i+1).round);
  const current=r?.text??b.text,complete=both(r),u=ui(c);
  const old=changed(current,b.text);
  const card=`<div class="mn-pair">${paired(c,r,'student',u.draft[meaningDraft(c)])}<span class="mn-bridge">${icon(complete?'Columns2':'LockKeyhole',19)}</span>
    ${paired(c,r,'mentor',u.draft[meaningDraft(c)])}</div>`;
  const below=complete?`<section class="d-card d-stack"><div class="d-between"><h3>Gdje se razumijevanja razlikuju?</h3>
    ${action('meaning-next','Novi krug na aktualnom tekstu','RefreshCcw','soft')}</div>
    ${r.next?txt(r.next):`${area('next','Zajednička bilješka','','Što treba pojasniti prije sljedećeg čitanja?')}
    <div>${action('meaning-next-note','Spremi bilješku','Check','primary')}</div>`}</section>`:detail.feed?(old||detail.topic?.closed?action('meaning-next','Novi krug na aktualnom tekstu','RefreshCcw'):''):mine?`<div class="d-between">${note('Tvoj odgovor ostaje zatvoren drugoj strani do njezine potvrde.') }${switchRole(c)}</div>`:'';
  return `<div class="d-stack">${picker(c,'meaning-block',b,'Odlomak za neovisno čitanje',x=>{
      const rounds=clarity(c,x.id),z=meaningDiscussion(c,rounds.at(-1),rounds.length).round;return both(z)?' · Usporedba':z?' · U tijeku':''
    })}
    ${paper(current,'Krug '+(series.length||1)+' · '+(r?.heading||b.heading||'Rad'),r?'Zajednička snimka · '+r.version:'Obje strane čitaju isti odlomak.')}
    <div class="d-between">${old?tag('U radu postoji novija izmjena','History'):tag(complete?'Oba odgovora potvrđena':'Neovisno čitanje',complete?'CheckCheck':'EyeOff')}${jump(b.id)}</div>
    ${card}${meaningExchange(c,detail)}${below}
    ${past.length?`<details class="d-card"><summary>Raniji krugovi · ${past.length}</summary>${past.map((x,i)=>x.answers[role(c)]?`<div class="mn-item">${paper(x.text,'Krug '+(i+1))}<div class="d-grid">${paired(c,x,'student')}${paired(c,x,'mentor')}</div>${x.next?txt(x.next):''}</div>`:'').join('')}</details>`:''}</div>`;
}
screen('understanding',understanding,(c,cmd)=>{
  const b=meaningBlock(c);if(!b)return;
  const a=state(c),u=ui(c);let r=clarity(c,b.id).at(-1);
  if(cmd==='meaning-confirm'&&!r?.answers[role(c)]){
    const text=read(c,'meaning');if(!text)return promptField(c,'meaning','Najprije upiši svoje razumijevanje odlomka.');
    if(!r){r={...stamp(c,b),answers:{}};a.clarity.push(r)}
    r.answers[role(c)]={text,at:c.now()};delete u.draft[meaningDraft(c)];
    if(both(r))record(c,'Otvorena je usporedba','Student i mentor potvrdili su svoja neovisna čitanja.',b.id);
    return c.refresh(both(r)?'Oba odgovora sada su vidljiva.':'Odgovor je spremljen i skriven drugoj strani.');
  }
  const detail=meaningDiscussion(c,r,clarity(c,b.id).length),{feed,topic,round}=detail;
  if(cmd==='meaning-invite'&&canSend(feed,topic)&&!topic&&r.text===b.text){
    return c.comment(b.id,detail.prefix+'Što želiš reći ovim odlomkom? Opiši glavnu misao vlastitim riječima.');
  }
  if(!both(round)&&!(feed&&cmd==='meaning-next'&&(topic?.closed||changed(r.text,b.text))))return;
  if(topic&&canSend(feed,topic)){
    if(cmd==='meaning-share'&&!detail.shared)return window.D30.host.reply(topic,interpretation+r.answers.mentor.text);
    if(cmd==='meaning-publish'&&r.next&&!detail.published)return window.D30.host.reply(topic,jointNote+r.next);
  }
  if(cmd==='meaning-next-note'&&!r.next){
    const t=read(c,'next');if(!t)return c.toast('Upiši što treba pojasniti.');
    r.next=t;delete u.draft['next:'+b.id];return c.refresh(feed?'Bilješka je spremljena privatno.':'Zajednička je bilješka spremljena.');
  }
  if(cmd==='meaning-next'){
    delete u.draft['next:'+b.id];
    a.clarity.push({...stamp(c,b),answers:{}});
    return c.refresh(both(round)?'Novi krug je otvoren. Prethodna usporedba ostaje dostupna.':'Novi krug je otvoren. Tvoj prethodni odgovor ostaje dostupan.');
  }
},c=>{
  placeReviewActions(c,['meaning-invite','meaning-share','meaning-publish']);
  bind(c,'meaning-block',id=>pick(c,'meaning',id));
  const notice=()=>conversation(c)?.submitted?
    'Potvrdom spremaš privatno tumačenje. Slanje je zaključano.':
    'Potvrdom spremaš privatno tumačenje. Dijeliš ga zasebno.';
  const updateHint=publicationHint(c,'meaning-confirm',['meaning'],notice(),c.root.querySelector('.mn-mentor .d-note'));
  c.root.querySelector('textarea#mn-meaning')?.addEventListener('input',e=>{ui(c).draft[meaningDraft(c)]=e.target.value});
  const b=meaningBlock(c);
  if(b)keepDraft(c,'next:'+b.id,['next']);
  if(b&&clarity(c,b.id).at(-1)?.answers.mentor)return observeDiscussion(c,'understanding',b.id);
  if(updateHint){
    // A submission can arrive while the teacher is typing. Keep the live field and selection intact.
    const update=()=>updateHint(notice());
    window.addEventListener('studio-discussion',update);
    return ()=>window.removeEventListener('studio-discussion',update);
  }
});

// 39. Group guidance is authored from scratch. No student work, names or private notes are imported.
const exampleGuide=()=>({group:'Seminarska grupa A',title:'Provjera prije predaje',intro:'Provjerite mogu li drugi čitatelji pratiti put od pitanja do zaključka.',items:['Označi istraživačko pitanje.','Provjeri koju mjeru opisuje metodologija.','Pronađi tvrdnju koja traži dodatno obrazloženje.']});
const draftGuide=c=>state(c).guideDraft??(c.demo&&!state(c).guides.length?exampleGuide():{items:[]});
function guideInput(c){
  return {title:read(c,'guide-title'),group:read(c,'group'),intro:read(c,'guide-body'),items:read(c,'steps').split(/\n+/).map(s=>s.trim()).filter(Boolean)};
}
function guideCard(c,g,preview=false){
  const checks=preview?(ui(c).previewChecks??={}):(ui(c).guideChecks??={});
  return `<article class="d-paper mn-guide d-stack">${mini((preview?'Pregled · ':'')+(g.group||'Grupa'))}
    <h2>${h(g.title||'Naslov upute')}</h2>${txt(g.intro||'Sadržaj upute')}
    ${g.items.length?`<div>${g.items.map((s,i)=>`<label class="mn-step"><input type="checkbox" data-mstep="${h(role(c)+'-'+(g.id||'preview')+'-'+i)}" ${checks[role(c)+'-'+(g.id||'preview')+'-'+i]?'checked':''}><span>${h(s)}</span></label>`).join('')}</div>
    ${note('Oznake su osobni podsjetnik u ovom prikazu. Mentor ih ne vidi.')}`:''}</article>`;
}
function groupGuide(c){
  const a=state(c),u=ui(c),g=draftGuide(c),saved=a.guides;
  const history=saved.map(x=>`<div class="d-stack">${guideCard(c,x)}${c.teacher?`<div class="d-between">${note(x.at)}${action('guide-hide','Ukloni iz studentskog prikaza','EyeOff','quiet',x.id)}</div>`:''}</div>`).join('');
  const guard=note('Lokalni primjer bez slanja grupi. Uputa ne preuzima tekst, komentare ni podatke o studentu.');
  if(!c.teacher)return `<div class="d-stack">${guard}${history||empty('Nema uputa za grupu. U ulozi mentora možeš pripremiti prvu.')}<div>${switchRole(c)}</div></div>`;
  const preview=`<div id="mn-preview">${guideCard(c,g,true)}</div>`;
  return `<div class="d-stack"><div class="d-grid"><section class="d-card d-stack"><div class="d-between"><h2>Nova uputa</h2>${tag('Privatni nacrt','EyeOff')}</div>
    ${line('group','Grupa',g.group,'Naziv grupe bez osobnih podataka')}${line('guide-title','Naslov',g.title,'Što provjeriti?')}
    ${area('guide-body','Poruka grupi',g.intro,'Napiši opću uputu bez navođenja konkretnih radova.')}
    ${area('steps','Koraci, svaki u novom retku',g.items.join('\n'),'Neobvezno')}
    <div class="d-row">${action('guide-share','Prikaži grupi u primjeru','Users','primary')}${action('guide-draft','Spremi nacrt','Save')}</div>
    </section><div class="d-stack"><div class="d-between">${mini('Kako vidi student')}${tag('Pregled','Eye')}</div>${preview}${guard}</div></div>
    ${saved.length?`<h2>U studentskom prikazu</h2>${history}`:''}</div>`;
}
screen('groupGuide',groupGuide,(c,cmd,id)=>{
  if(!c.teacher)return;
  const a=state(c);
  if(cmd==='guide-hide'){a.guides=a.guides.filter(x=>x.id!==id);return c.refresh('Uputa više nije u studentskom prikazu.')}
  const g=guideInput(c);
  if(cmd==='guide-draft'){a.guideDraft=g;delete ui(c).draft.guide;return c.refresh('Nacrt je spremljen u nastavničkom prikazu.')}
  if(cmd==='guide-share'){
    if(!g.group||!g.title||!g.intro)return c.toast('Upiši naziv grupe, naslov i poruku.');
    a.guides.unshift({...g,id:c.uid(),at:c.now()});a.guideDraft={items:[]};delete ui(c).draft.guide;delete ui(c).previewChecks;
    return c.refresh(c.privateReview&&!c.imported?'Uputa je spremljena u privatnom primjeru.':'Uputa je vidljiva studentu u ovom primjeru.');
  }
},c=>{
  const preview=c.root.querySelector('#mn-preview');
  if(c.teacher&&preview){
    const fields=['group','guide-title','guide-body','steps'];
    keepDraft(c,'guide',fields);
    const render=()=>{preview.innerHTML=guideCard(c,guideInput(c),true)};
    if(ui(c).draft.guide)render();
    for(const id of fields)c.root.querySelector('#mn-'+id)?.addEventListener('input',()=>{
      if(id==='steps')delete ui(c).previewChecks;
      render();
    });
    preview.addEventListener('change',e=>{
      if(e.target.matches('input[data-mstep]'))ui(c).previewChecks[e.target.dataset.mstep]=e.target.checked;
    });
  }
  c.root.querySelectorAll('input[data-mstep]:not(#mn-preview input)').forEach(x=>x.addEventListener('change',()=>{ui(c).guideChecks[x.dataset.mstep]=x.checked}));
});


// 40. A lens changes attention and prompts. It never classifies writing quality.
const lenses=[
  {name:'Metodologija',icon:'FlaskConical',target:/metod|postupak|istraživački nacrt/i,focus:'Je li postupak moguće ponoviti?',checks:['Tko je uključen i kako je odabran?','Koji podatak odgovara na postavljeno pitanje?','Što ograničava primjenu nalaza?'],key:'method',link:'Najprije pročitaj metodu'},
  {name:'Argumentacija',icon:'Waypoints',target:/rasprav|zaključ|analiz|rezultat/i,focus:'Kako se iz dokaza dolazi do tvrdnje?',checks:['Izdvoji jednu tvrdnju.','Na kojem se podatku temelji?','Postoji li drugo tumačenje?'],key:'map',link:'Karta argumenata'},
  {name:'Struktura',icon:'ListTree',target:/uvod|zaključ|sažetak/i,focus:'Što se mijenja od uvoda do zaključka?',checks:['Što najavljuje uvod?','Povezuje li se odlomak s prethodnim?','Gdje čitatelj dobiva odgovor?'],key:'arrange',link:'Raspored poglavlja'},
  {name:'Literatura',icon:'BookOpenText',target:/literatur|izvor|okvir|teorij/i,focus:'Gdje prestaje izvor, a počinje tumačenje?',checks:['Što je preuzeto iz izvora?','Koje mjesto u izvoru podupire tvrdnju?','Postoji li potpuni zapis u literaturi?'],key:'split',link:'Usporedno čitanje'}
];
function lensBlock(c){
  const u=ui(c),lens=lenses[u.lens],first=rows(c).find(x=>lens.target.test(x.heading));
  return focus(c,'lens'+u.lens,first?.id);
}
const isVisible=(c,n)=>n.visibility==='shared'||n.by===role(c);
function lensView(c){
  const u=ui(c),lens=lenses[u.lens],b=lensBlock(c),list=rows(c),idx=list.indexOf(b);
  const tabs=`<div class="mn-tabs">${lenses.map((l,i)=>`<button type="button" class="mn-tab" data-do="mn-lens" data-id="${i}" aria-pressed="${i===u.lens}">${icon(l.icon,19)} ${h(l.name)}</button>`).join('')}</div>`;
  if(!b)return tabs+noText(c);
  const notes=state(c).notes.filter(x=>x.lens===u.lens&&isVisible(c,x));
  const saved=notes.map(n=>`<div class="mn-item"><div class="d-between">${tag(c.privateReview||n.visibility==='private'?'Samo za mene':labelRole(n.by)+' · podijeljeno',c.privateReview||n.visibility==='private'?'LockKeyhole':'Users')}
    ${note(n.at)}</div>${txt(n.text)}<div class="d-quote">${h(short(n.snippet,140))}</div>
    ${get(c,n.block)?`<div>${action('lens-go','Vrati se na odlomak','ScanText','quiet',n.block)}</div>`:note('Odlomak je uklonjen.')}</div>`).join('');
  return `<div class="d-stack">${tabs}<div class="d-split"><div class="d-stack">
    ${picker(c,'lens-pick',b,'Čitaj uz odabranu perspektivu')}
    <article class="d-paper mn-paper">${mini(position(c,b))}
    ${u.lens===2&&idx>0?`<div class="mn-context">${h(short(list[idx-1].text,128))}</div>`:''}${txt(b.text)}
    ${u.lens===2&&idx+1<list.length?`<div class="mn-context">${h(short(list[idx+1].text,128))}</div>`:''}</article>
    <div class="d-between">${idx?action('lens-go','Prethodni','ArrowLeft','soft',list[idx-1].id):''}${jump(b.id)}${idx+1<list.length?action('lens-go','Sljedeći','ArrowRight','soft',list[idx+1].id):''}</div>
    ${u.lens===3?`<details class="d-card"><summary>Izvori rada · ${c.sources.length}</summary>${c.sources.map(s=>`<div class="mn-item">${txt([s.who,s.year,s.name].filter(Boolean).join(' · '))}</div>`).join('')||note('Nema unesenih izvora.')}</details>`:''}
    </div><aside class="d-card d-stack">${mini(lens.name)}<h2>${h(lens.focus)}</h2>
    <div class="mn-prompts">${lens.checks.map((s,i)=>`<div><span>${num(i)}</span>${h(s)}</div>`).join('')}</div>
    ${area('lens-text','Bilješka uz odlomak',u.draft[lensDraft(c)]||'','Što primjećuješ pri ovom čitanju?')}
    ${opt('privacy','Vidljivost',c.privateReview?(c.comment?{private:visibility.private,shared:'Pripremi komentar za studenta'}:{private:visibility.private}):visibility,'private')}
    ${action('lens-save','Spremi bilješku','Check','primary')}${action('lens-other',lens.link,'ArrowUpRight','quiet')}</aside></div>
    ${saved?`<section class="d-card d-stack"><h2>Bilješke · ${h(lens.name)}</h2>${saved}</section>`:''}</div>`;
}
const lensDraft=c=>'lens:'+role(c)+':'+ui(c).lens+':'+lensBlock(c)?.id;
screen('lenses',lensView,(c,cmd,id)=>{
  const u=ui(c),b=lensBlock(c);
  if(cmd==='lens'&&lenses[+id]){u.lens=+id;return c.refresh()}
  if(!b)return;
  if(cmd==='lens-other')return c.go(lenses[u.lens].key,{block:b.id});
  if(cmd==='lens-go')return pick(c,'lens'+u.lens,id);
  if(cmd==='lens-save'){
    const text=read(c,'lens-text');if(!text)return promptField(c,'lens-text','Upiši bilješku uz odabrani odlomak.');
    const privacy=read(c,'privacy')==='shared'?'shared':'private';
    if(c.privateReview&&privacy==='shared'){
      if(!c.comment)return c.toast('Komentar možeš dodati samo uz odlomak otvorenog rada.');
      return c.comment(b.id,text);
    }
    state(c).notes.unshift({lens:u.lens,visibility:privacy,by:role(c),text,at:c.now(),block:b.id,snippet:short(b.text,190)});
    delete u.draft[lensDraft(c)];return c.refresh(privacy==='shared'?'Bilješka je vidljiva objema ulogama.':'Privatna bilješka je spremljena.');
  }
},c=>{
  if(c.privateReview)c.root.querySelector('#mn-privacy')?.addEventListener('change',()=>{
    const button=c.root.querySelector('[data-do="mn-lens-save"]');
    if(button)button.replaceChildren(...button.querySelectorAll('svg'),read(c,'privacy')==='shared'?'Pregledaj komentar':'Spremi bilješku');
  });
  bind(c,'lens-pick',id=>pick(c,'lens'+ui(c).lens,id));
  c.root.querySelector('#mn-lens-text')?.addEventListener('input',e=>{ui(c).draft[lensDraft(c)]=e.target.value});
});


// 41 and 42 share the original passage and the selected course of action.
function seed(c){
  const a=state(c);if(a.seeded)return a;a.seeded=true;
  const b=get(c,'b'),g=get(c,'g');
  if(c.demo&&b)a.advice.push({...stamp(c,b),id:c.uid(),example:true,title:'Što upitnik zapravo mjeri?',options:[
    'Uskladi istraživačko pitanje s podacima o već poduzetim aktivnostima. Pojasni što se tada može zaključiti.',
    'Zadrži pitanje o spremnosti pa objasni što bi još trebalo izmjeriti i jasno označi ograničenje dostupnih podataka.'
  ]});
  if(c.demo&&g&&changed(g.text,'Anketni upitnik ispunilo je 120 studenata. Poziv na sudjelovanje podijeljen je u studentskim grupama.')){
    a.agreements.push({...stamp(c,g),text:'Anketni upitnik ispunilo je 120 studenata. Poziv na sudjelovanje podijeljen je u studentskim grupama.',
      id:c.uid(),version:'Ogledna ranija verzija',title:'Opiši tko je primio poziv i kako su odabrani sudionici.',example:true,by:'mentor',phase:'open',history:[]});
  }
  return a;
}
function current(c,k){
  const list=seed(c)[k],u=ui(c);
  if(c.args?.block&&u.last[k]!==c.args){
    const row=list.find(x=>x.block===c.args.block);
    u[k]=row?.id;u.last[k]=c.args;
  }
  return list.find(x=>x.id===u[k])||list[0];
}
function agreement(c,b,title,from=''){
  const x={...b,id:c.uid(),title,from,phase:'proposal',by:role(c),history:[]};
  seed(c).agreements.unshift(x);ui(c).agreements=x.id;
  return x;
}
function navEntry(c,key,item,list,label,create){
  return `<div class="d-between"><div class="mn-grow">${list.length?opt(key,label,Object.fromEntries(list.map((x,i)=>[x.id,num(i)+' · '+short(x.title,80)])),item?.id):''}</div>${create||''}</div>`;
}
const sampleTag=x=>x.example?tag('Ogledni primjer','BookOpen'):'';
const adviceBody=r=>[r.title,'A) '+r.options[0],'B) '+r.options[1],'Koji smjer biraš i zašto?'].join('\n');
function adviceActions(c,r,live){
  const canTransfer=live&&!changed(live.text,r.text);
  const body=adviceBody(r),shorten=canTransfer&&body.length>2000;
  const editor=shorten?area('advice-summary','Skrati komentar na najviše 2000 znakova. Izvorni prijedlozi ostaju spremljeni.',body,'',body.length):'';
  const transfer=canTransfer?action('advice-comment',shorten?'Prenesi sažetak u komentar':'Prenesi oba prijedloga u komentar','MessageSquareText'):'';
  const message=canTransfer?'Prijedlozi su privatni. Komentar je u izborniku.':'Prijedlozi su privatni. Odlomak se promijenio.';
  return `${editor}<div class="d-between mn-advice-actions">${note(message)}${transfer}${switchRole(c)}</div>`;
}
function advice(c){
  const real=!!D30.host.nativeTools&&!c.imported;
  const a=seed(c),u=ui(c),r=current(c,'advice'),b=focus(c,'advice-new',c.demo?'b':'');
  if(!b&&!r)return noText(c);
  if(c.teacher&&(u.newAdvice||!r)&&b)return `<div class="d-split"><section class="d-stack">${picker(c,'advice-new',b,'Mjesto za doradu')}${paper(b.text,position(c,b))}</section>
    ${real?'<div class="d-stack mn-advice-draft">':''}<aside class="d-card d-stack"><h2>Dva moguća smjera</h2>${line('topic','Odluka pred studentom','','Što treba razriješiti?')}
      ${area('opt-a','Prijedlog A','','Opiši pristup i što student njime dobiva.')}${area('opt-b','Prijedlog B','','Ponudi drugi pristup i njegovo ograničenje.')}
      ${action('advice-create','Prikaži studentu','Milestone','primary')}${r?action('advice-cancel','Odustani','','quiet'):''}</aside>${real?'</div>':''}</div>`;
  if(!r)return `<section class="d-card d-stack"><h2>Čeka se mentorov prijedlog</h2>${note('Mentor može izdvojiti odlomak i ponuditi dva smjera dorade.')}<div>${switchRole(c)}</div></section>`;
  const chosen=r.choice,live=get(c,r.block);
  const control=navEntry(c,'advice',r,a.advice,'Odluka',b&&c.teacher?action('advice-new','Novi savjeti','Plus'):'');
  const alternatives=r.options.map((s,i)=>`<article class="d-card d-stack mn-option ${chosen?.index===i?'mn-selected':''}">
    <div class="d-between"><span class="mn-letter">${i?'B':'A'}</span>${chosen?.index===i?tag('Odabrano','Check'):mini('Prijedlog '+(i?'B':'A'))}</div>${txt(s)}</article>`).join('');
  const question=`<div class="d-stack"><div class="d-between"><h2>${h(r.title)}</h2>${sampleTag(r)}</div>${paper(r.text,r.heading+' · '+r.version)}
    ${!live?note('Izvorni je odlomak uklonjen.'):changed(live.text,r.text)?note('U radu postoji noviji odlomak. Savjeti se odnose na ovu snimku.'):''}</div>`;
  const result=real?adviceActions(c,r,live):chosen?`<section class="d-card d-stack">${mini('Obrazloženje studenta')}${txt(chosen.why)}
    <div class="d-between">${note('Izbor je povezan s prijedlogom dogovora.')}${action('advice-open','Otvori dogovor','ArrowRight','primary',chosen.link)}</div></section>`:c.teacher?`<div class="d-between">${note('Student bira smjer i obrazlaže izbor.')}${switchRole(c)}</div>`:
    `<section class="d-card d-stack"><h3>Koji smjer želiš predložiti mentoru?</h3>
      ${opt('choice','Moj izbor',{'':'Odaberi smjer',a:'Prijedlog A',b:'Prijedlog B'},'')}
      ${area('why','Zašto baš taj smjer?','','Što dobivaš tim izborom i što ostaje otvoreno?')}
      <div class="d-between">${note('Izbor i obrazloženje postat će vidljivi mentoru.')}${action('advice-choose','Predloži dogovor','ArrowRight','primary')}</div></section>`;
  return `<div class="d-stack">${control}${question}<div class="d-grid">${alternatives}</div>${result}</div>`;
}
screen('advice',advice,(c,cmd,id)=>{
  const a=seed(c),r=current(c,'advice'),u=ui(c);
  if(c.teacher&&cmd==='advice-new'){u.newAdvice=true;return c.refresh()}
  if(cmd==='advice-cancel'){delete u.draft['advice:'+read(c,'advice-new')];u.newAdvice=false;return c.refresh()}
  if(c.teacher&&cmd==='advice-create'){
    const b=focus(c,'advice-new',c.demo?'b':''),title=read(c,'topic'),options=[read(c,'opt-a'),read(c,'opt-b')];
    if(!b||!title||options.some(x=>!x)){
      const missing=!b?'advice-new':!title?'topic':!options[0]?'opt-a':'opt-b';
      return promptField(c,missing,'Upiši temu i oba prijedloga.');
    }
    if(!changed(...options))return promptField(c,'opt-b','Prijedlozi trebaju prikazati dva različita pristupa.');
    u.advice=c.uid();a.advice.unshift({...stamp(c,b),id:u.advice,title,options});u.newAdvice=false;
    delete u.draft['advice:'+b.id];
    return c.refresh(c.privateReview?'Prijedlozi su spremljeni privatno. Prije slanja potvrdi komentar.':'Student može usporediti oba prijedloga.');
  }
  if(!r)return;
  if(cmd==='advice-comment'&&c.teacher&&!c.imported&&D30.host.nativeTools){
    const block=get(c,r.block);
    if(!block||changed(block.text,r.text))return c.toast('Odlomak se promijenio. Provjeri rad.');
    const original=adviceBody(r),body=original.length>2000?read(c,'advice-summary'):original;
    if(!body||body.length>2000){
      c.root.querySelector('#mn-advice-summary')?.focus();
      return c.toast(body?'Za komentar skrati prijedloge na ukupno 2000 znakova.':'Upiši sažetak prijedloga.');
    }
    return D30.host.comment(r.block,body);
  }
  if(cmd==='advice-open'&&r.choice?.link===id){u.agreements=id;u.newAgreement=false;return c.go('agreements')}
  if(!c.teacher&&cmd==='advice-choose'&&!r.choice){
    const v=read(c,'choice'),why=read(c,'why');
    if(!['a','b'].includes(v)||!why)return c.toast('Odaberi prijedlog i obrazloži izbor.');
    const index=v==='a'?0:1,{block,heading,text,version}=r;
    const x=agreement(c,{block,heading,text,version},r.options[index],r.id);
    r.choice={index,why,link:x.id};
    record(c,'Predložen je smjer dorade','Student je odabrao jedan od dvaju smjerova i obrazložio izbor.',block);
    u.newAgreement=false;c.save();return c.go('agreements');
  }
},c=>{
  bind(c,'advice',id=>{ui(c).advice=id;c.refresh()});
  bind(c,'advice-new',id=>pick(c,'advice-new',id));
  keepDraft(c,'advice:'+read(c,'advice-new'),['topic','opt-a','opt-b']);
  if(c.root.querySelector('#mn-advice-summary'))keepDraft(c,'summary:'+current(c,'advice').id,['advice-summary']);
  publicationHint(c,'advice-create',['topic','opt-a','opt-b'],'Student će ih vidjeti tek kad ih preneseš u komentar i potvrdiš slanje.');
  placeReviewActions(c,['advice-comment']);
});

// Word-bounded highlight between the common prefix and suffix of two passages.
function diff(a,b,title1,title2){
  const words=s=>String(s).match(/\s+|[\p{L}\p{N}\p{M}]+|[^\s]/gu)||[];
  const x=words(a),y=words(b);
  let l=0,r=0;
  while(l<Math.min(x.length,y.length)&&x[l]===y[l])l++;
  while(r<Math.min(x.length,y.length)-l&&x.at(-1-r)===y.at(-1-r))r++;
  const parts=[x,y].map((tokens,index)=>{
    const stop=tokens.length-r,delta=tokens.slice(l,stop).join('');
    return h(tokens.slice(0,l).join(''))+(delta?'<mark class="mn-'+(index?'add':'remove')+'">'+h(delta)+'</mark>':'')+h(tokens.slice(stop).join(''));
  });
  return `<div class="d-grid mn-diff">${[title1,title2].map((s,i)=>`<article class="d-paper mn-paper">${mini(s)}<div class="mn-text">${parts[i]}</div></article>`).join('')}</div>`;
}
const stages={proposal:'Prijedlog',open:'Čeka doradu',pending:'Čeka mentora',returned:'Vraćeno na doradu',accepted:'Potvrđeno',declined:'Dogovor nije prihvaćen'};
function agreementActionCard(c,r,live){
  const student=!c.teacher,mine=r.by===role(c),u=ui(c),ready=live&&changed(r.text,live.text),review=r.review;
  const ask=`<details><summary>Vrati na doradu</summary><div class="mn-item">${area('return','Što nedostaje?','','Preciziraj promjenu koju očekuješ.')}${action('return','Zatraži doradu','Undo2','soft')}</div></details>`;
  if(r.phase==='proposal')return mine?`<div class="d-between">${note('Prijedlog čeka potvrdu druge strane.')}${switchRole(c)}</div>`:
    `<div class="d-stack"><h3>Odgovara li ti predloženi dogovor?</h3>
      <div class="d-row">${action('approve','Potvrdi dogovor','Check','primary')}${action('decline','Ne prihvaćam','','quiet')}</div></div>`;
  if(r.phase==='declined')return note('Prijedlog je zatvoren. Novi dogovor možeš otvoriti uz aktualni odlomak.');
  if(r.phase==='pending')return student?`<div class="d-between">${note('Doradu treba pregledati mentor.')}${switchRole(c)}</div>`:
    `<div class="d-stack"><h3>${review.trial?'Prihvatiti probnu doradu?':'Je li snimka u skladu s dogovorom?'}</h3>
      ${!review.trial&&(!live||changed(review.text,live.text))?`<div class="mn-alert">Sadržaj rada promijenio se nakon predaje. Za potvrdu treba nova snimka.</div>`:`<div>${action('accept',review.trial?'Potvrdi probu':'Potvrdi doradu','CheckCheck','primary')}</div>`}${ask}</div>`;
  if(r.phase==='accepted'){
    const reverted=!review.trial&&live&&!changed(live.text,r.text)&&changed(live.text,review.text);
    const differs=live&&changed(live.text,review.text);
    return `<div class="d-stack"><div class="d-between">${tag(review.trial?'Prihvaćena je samo proba':'Mentor je potvrdio snimku','CheckCheck')}${note(r.at)}</div>
      ${review.trial?note('Proba je odvojena od rada. Tekst u editoru ostao je nepromijenjen.'):reverted?`<div class="mn-alert">${icon('History',18)} Vraćen je izvorni tekst. Provjerite treba li obnoviti dogovor.</div>`:
      differs?note('Tekst se promijenio nakon potvrde. Potvrda se odnosi na prethodnu snimku.'):live?note('Tekst odgovara potvrđenoj snimci.'):note('Potvrđeni je odlomak uklonjen.')}
      ${differs?diff(review.text,live.text,'Potvrđena snimka','Trenutno u radu'):''}
      ${live&&(differs||review.trial)?`<div>${action('reopen','Ponovno otvori doradu','RefreshCcw')}</div>`:''}</div>`;
  }
  if(!student)return `<div class="d-between">${note('Student može predati trenutačni odlomak ili zasebnu probu.')}${switchRole(c)}</div>`;
  const trial=u.trial===r.id;
  return `<div class="d-stack">
    ${r.reason?`<div class="d-stack">${mini('Mentor traži doradu')}${txt(r.reason)}</div>`:''}
    ${!trial?`<div class="d-row">${ready?action('send-current','Predaj izmjenu iz rada','Check','primary'):''}
    ${live&&c.canEdit?jump(live.id,'Uredi u radu'):''}
    ${action('trial','Isprobaj odvojenu doradu','CopyPlus')}</div>
    ${note(ready?'Predaje se snimka trenutačnog odlomka.':c.canEdit?'Najprije izmijeni odlomak u radu ili napiši probnu doradu.':'U ovom prikazu možeš isprobati izmjenu na zasebnoj kopiji.')}`:
    `${area('trial','Probna verzija odlomka',u.draft['trial:'+r.id]??r.lastTrial??live?.text??r.text,'Napiši probnu izmjenu.',12000)}
      ${note('Mentor vidi probu tek nakon predaje. Tekst u radu ostaje nepromijenjen.')}
      <div class="d-row">${action('send-trial','Predaj probu mentoru','Check','primary')}${action('trial-close','Odustani','','quiet')}</div>`}</div>`;
}
function agreements(c){
  const a=seed(c),u=ui(c),r=current(c,'agreements'),b=focus(c,'new-agreement');
  if(!r&&!b)return noText(c);
  if((u.newAgreement||!r)&&b)return `<div class="d-split"><section class="d-stack">${picker(c,'new-agreement',b,'Mjesto u radu')}${paper(b.text,position(c,b),c.version)}</section>
    <aside class="d-card d-stack"><h2>Prijedlog dogovora</h2>${area('promised','Što točno treba promijeniti?','','Opiši promjenu koju ćete zajedno provjeriti.')}
    ${note('Uz prijedlog se čuva snimka odabranog odlomka. Druga strana potvrđuje dogovor.')}
    ${action('proposal','Predloži dogovor','Check','primary')}${r?action('cancel-proposal','Odustani','','quiet'):''}</aside></div>`;
  const live=get(c,r.block),linked=a.advice.find(x=>x.id===r.from);
  const pickerRow=navEntry(c,'agreements',r,a.agreements,'Dogovor',b?action('new-proposal','Novi dogovor','Plus'):'');
  const compare=r.review?r.review.text:live?.text;
  const second=r.review?(r.review.trial?'Predana proba':'Predana snimka · '+r.review.version):'Trenutno u radu';
  const review=compare&&changed(compare,r.text)?diff(r.text,compare,'Prije · '+r.version,second):paper(r.text,'Izvorna snimka · '+r.version,live?'Odlomak se još nije promijenio.':'Odlomak je uklonjen. Sačuvana je ranija snimka.');
  return `<div class="d-stack">${pickerRow}
    <section class="d-card d-stack"><div class="d-between"><div class="d-row">${tag(stages[r.phase],'Milestone')}${sampleTag(r)}${note(r.heading)}</div>${live?jump(r.block):''}</div>
    <h2 class="mn-text">${h(r.title)}</h2>${linked?.choice?`<div class="d-stack">${mini('Obrazloženje izbora · '+(linked.choice.index?'B':'A'))}${txt(linked.choice.why)}</div>`:''}</section>
    ${review}<section class="d-card">${agreementActionCard(c,r,live)}</section>
    ${r.history.length?`<details class="d-card"><summary>Ranije provjere · ${r.history.length}</summary>${r.history.slice().reverse().map(v=>`<div class="mn-item">
      ${tag(v.status)}${paper(v.text,(v.trial?'Proba':'Snimka')+' · '+v.at)}${v.reason?txt(v.reason):''}</div>`).join('')}</details>`:''}
    </div>`;
}

screen('agreements',agreements,(c,cmd)=>{
  const u=ui(c),r=current(c,'agreements');
  if(cmd==='new-proposal'||cmd==='cancel-proposal'){
    if(cmd==='cancel-proposal')delete u.draft['proposal:'+read(c,'new-agreement')];
    u.newAgreement=cmd==='new-proposal';return c.refresh()}
  if(cmd==='proposal'){
    const b=focus(c,'new-agreement'),title=read(c,'promised');
    if(!title||!b)return c.toast('Opiši željenu promjenu uz odabrani odlomak.');
    agreement(c,stamp(c,b),title);u.newAgreement=false;delete u.draft['proposal:'+b.id];
    return c.refresh(c.privateReview&&!c.imported?'Prijedlog dogovora je spremljen privatno.':'Prijedlog čeka potvrdu druge strane.');
  }
  if(!r)return;
  const live=get(c,r.block);
  if(['approve','decline'].includes(cmd)&&r.phase==='proposal'&&role(c)!==r.by){
    if(cmd==='decline'){r.phase='declined';return c.refresh('Prijedlog je zatvoren bez dogovora.')}
    r.phase='open';record(c,'Potvrđen je dogovor','Obje su strane prihvatile dogovor uz snimku odlomka.',r.block);
    return c.refresh('Dogovor je potvrđen.');
  }
  if(!c.teacher&&['open','returned'].includes(r.phase)){
    if(cmd==='trial'||cmd==='trial-close'){u.trial=cmd==='trial'?r.id:'';return c.refresh()}
    if(cmd==='send-current'||cmd==='send-trial'){
      const trial=cmd==='send-trial',text=trial?read(c,'trial'):live?.text;
      if(!text||!changed(text,r.text))return c.toast('Za pregled je potrebna sadržajna promjena u odnosu na izvornu snimku.');
      if(r.phase==='returned'&&!changed(r.history.at(-1)?.text,text))return c.toast('Nakon povrata na doradu najprije izmijeni odlomak.');
      r.review={trial,text,version:c.version,at:c.now()};r.phase='pending';r.reason='';u.trial='';delete u.draft['trial:'+r.id];
      return c.refresh(trial?'Probna dorada je predana. Rad je nepromijenjen.':'Snimka je spremna za mentorov pregled.');
    }
  }
  if(c.teacher&&r.phase==='pending'){
    if(cmd==='return'){
      const reason=read(c,'return');if(!reason)return c.toast('Objasni što još treba dopuniti.');
      r.history.push({...r.review,reason,status:'Vraćeno na doradu'});r.reason=reason;r.phase='returned';
      if(r.review.trial)r.lastTrial=r.review.text;
      delete r.review;record(c,'Zatražena je dorada','Mentor je vratio snimku studentu uz obrazloženje.',r.block);
      return c.refresh('Student može doraditi odlomak.');
    }
    if(cmd==='accept'){
      if(!r.review.trial&&(!live||changed(live.text,r.review.text)))return c.toast('Vrati na doradu i zatraži snimku aktualnog odlomka.');
      r.phase='accepted';r.at=c.now();
      record(c,r.review.trial?'Prihvaćena je proba':'Potvrđena je dorada',r.review.trial?'Mentor je potvrdio odvojenu probu. Rad nije izmijenjen.':'Mentor je pregledao snimku izmijenjenog odlomka.',r.block);
      return c.refresh(r.review.trial?'Proba je prihvaćena. Rad je nepromijenjen.':'Doradu je potvrdio mentor.');
    }
  }
  if(cmd==='reopen'&&r.phase==='accepted'&&live&&(r.review.trial||changed(live.text,r.review.text))){
    r.history.push({...r.review,status:'Potvrđena snimka'});r.phase='open';delete r.review;
    record(c,'Ponovno je otvoren dogovor','Potvrđena snimka sačuvana je za novu usporedbu.',r.block);
    return c.refresh('Prethodna je potvrda sačuvana. Dorada je ponovno otvorena.');
  }
},c=>{
  bind(c,'agreements',id=>{ui(c).agreements=id;c.refresh()});
  keepDraft(c,'proposal:'+read(c,'new-agreement'),['promised']);
  bind(c,'new-agreement',id=>pick(c,'new-agreement',id));
  const r=current(c,'agreements');
  c.root.querySelector('#mn-trial')?.addEventListener('input',e=>{ui(c).draft['trial:'+r.id]=e.target.value});
});
})();
