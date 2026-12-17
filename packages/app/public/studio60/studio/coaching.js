/* Ductura · shared student and mentor practice space.
   Everything in coaching belongs to the current example. Human decisions only. */
(() => {
  'use strict';
  const {register,h,icon,button,field,select} = window.D30;
  const txt = s => String(s ?? '');
  const cut = (s,n=75) => txt(s).length>n ? txt(s).slice(0,n).trimEnd()+'…' : txt(s);
  const two = n => String(n).padStart(2,'0');
  const paragraphs = c => c.blocks.filter(x=>x.text.trim() && x.kind==='p');
  const paragraph = (c,id) => c.blocks.find(x=>x.id===id);
  const nameOf = (c,id) => paragraph(c,id)?.heading || 'Rad';
  const obj = entries => Object.fromEntries(entries);
  const listOf = (c,exclude='') => obj(paragraphs(c).filter(b=>b.id!==exclude).map(b=>[b.id,b.heading+' · '+cut(b.text)]));
  const attr = id => `data-ccid="${h(id)}"`;
  const b = (id,name,ic='',style='soft',data='')=>button('cc-'+id,name,ic,style,attr(data));
  const actionBtn = (id,name,ic='',data='')=>b(id,name,ic,'primary',data);
  const go = (id,name,ic='',data='')=>b(id,name,ic,'quiet',data);
  const input = (id,label,ph='',value='',t='area') => field('cc-'+id,label,value,ph,t,t==='area'?'maxlength="3000"':'maxlength="180"');
  const selectBox = (id,label,options,choice='') => select('cc-'+id,label,options,choice);
  const element = (c,id) => c.root.querySelector('#cc-'+id);
  const read = (c,id) => element(c,id)?.value?.trim()||'';
  const checked = (c,id) => !!element(c,id)?.checked;
  const msg = (c,s,id='') => { c.toast(s); if(id)element(c,id)?.focus(); };
  const time = c => c.now();
  const pill = (s,ok=false) => `<span class="d-tag ${ok?'d-good':''}">${h(s)}</span>`;
  const eyebrow = s => `<div class="d-kicker">${h(s)}</div>`;
  const note = s => `<p class="d-note">${h(s)}</p>`;
  const blank = (s,waiting=false) => `<div class="d-empty"${waiting?' data-await-first-text':''}>${h(s)}</div>`;
  const quote = s => `<div class="d-quote cc-prose">${h(s)}</div>`;
  const card = x => `<section class="d-card d-stack">${x}</section>`;
  const row = x => `<div class="d-row">${x}</div>`;
  const between = (a,v)=>`<div class="d-between">${a}${v}</div>`;
  const split = (main,rail)=>`<div class="d-split cc-columns"><div class="d-stack">${main}</div><aside class="d-stack">${rail}</aside></div>`;
  const title = s => `<h2>${h(s)}</h2>`;
  const smallTitle = s => `<h3>${h(s)}</h3>`;
  const fold = (label,content,expanded=false) => `<details class="cc-fold" ${expanded?'open':''}><summary>${h(label)}</summary><div class="d-stack">${content}</div></details>`;
  const conversation = (who,s,date='')=>`<div class="cc-bubble">${between('<strong>'+h(who)+'</strong>',date?'<small>'+h(date)+'</small>':'')}<p class="cc-prose">${h(s)}</p></div>`;
  const flip = c=>go('role',c.teacher?'Isprobaj kao student':'Pregledaj kao mentor','UserRound');
  const blockRef = (c,id,snapshot='',open=false,compare=false) => {
    const n=paragraph(c,id),s=snapshot||n?.text;
    if(!s)return note('Nije odabran odlomak rada.');
    if(compare&&live(c)&&n&&snapshot&&snapshot!==n.text)
      return fold((n.heading||'Odlomak')+' · Usporedi uporište',eyebrow('Ranije')+quote(snapshot)+eyebrow('Sada')+quote(n.text)+
        row(go('jump','Otvori u radu','ArrowUpRight',id)+go('map','Karta argumenata','Waypoints',id)),open);
    return fold((n?.heading||'Raniji odlomak')+' · Prikaži uporište',quote(s)+(n&&n.text!==s?note('Tekst je izmijenjen od odabira. Prikazan je sačuvani ulomak.'):'')+(n?row(go('jump','Otvori u radu','ArrowUpRight',id)+go('map','Karta argumenata','Waypoints',id)):note('U aktualnom radu više nema tog odlomka.')),open);
  };
  const first = c=>paragraphs(c).find(x=>x.id===c.selected)?.id||paragraphs(c)[0]?.id||'';
  const states = {earlier:'Za provjeru',practice:'Za vježbu',asked:'Čeka pregled',ready:'Spremno'};
  const skills={argument:'Argumentacija',sources:'Rad s izvorima',method:'Metodologija',data:'Tumačenje podataka',writing:'Akademsko pisanje',defense:'Obrana'};
  const question = (c,id,pid,body,scenario,what)=>({
    id,pid,body,scenario,what,text:paragraph(c,pid)?.text||'',version:c.version,turns:[],altTurns:[]
  });
  const practice = (id,pid,focus,status,comment='')=>({id,pid,focus,status,comment,reflection:''});
  const newCard = (id,work,period,skill,text,shared=false,pid='',excerpt='')=>({id,work,period,skill,text,shared,pid,excerpt,feedback:''});
  function initialize(c){
    const value={questions:[],hints:[],ready:[],partner:'',pairs:[],cards:[]};
    if(!c.demo)return value;
    const known = id=>paragraph(c,id)?.text;
    const counts=known('j')?.includes('38')&&known('k')?.includes('19');
    if(known('j'))value.questions.push(question(c,'cq1','j',
      'Što razlika između dviju skupina govori o političkoj participaciji mladih?',
      counts?'U drugoj skupini 38 od 60 studenata navodi aktivnost izvan mreže, jednako kao u prvoj skupini.':'Obje skupine imaju jednak udio sudionika koji navode aktivnost izvan mreže.',
      'Koji bi dio zaključka sada trebalo promijeniti i zašto?'));
    if(known('i'))value.questions.push(question(c,'cq2','i',
      'Kako način pozivanja sudionika ograničava tumačenje nalaza?',
      'Umjesto poziva u studentskim grupama, uzorak se odabire nasumično s popisa svih upisanih studenata u Zagrebu.',
      'Koja bi se ograničenja time ublažila, a koja bi ostala?'));
    if(known('n'))value.questions.push(question(c,'cq3','n',
      'Na što treba paziti pri razlikovanju povezanosti i uzročnosti u zaključku?',
      'Iste sudionike pratiš tijekom dva semestra i bilježiš njihov početni interes za politiku.',
      'Koje bi dodatno objašnjenje sada mogao provjeriti takav nacrt?'));
    if(known('j')&&known('k'))value.hints.push({
      id:'ch1',pid:'j',text:known('j'),question:'Kako čitatelj zna na koju se skupinu odnosi svaki navedeni broj?',
      steps:['Uz svaki rezultat pronađi ukupnu veličinu skupine.','Pogledaj rezultat koji se odnosi na javnu raspravu. Koga obuhvaća taj podatak?'],
      task:'Pronađi drugi odlomak s brojem sudionika. Objasni na koga se broj odnosi i predloži jasniji zapis.',revealed:0,turns:[]
    });
    if(!counts&&value.hints[0])Object.assign(value.hints[0],{
      question:'Kako će čitatelj prepoznati skupine koje uspoređuješ?',
      steps:['Po čemu se razlikuju skupine?', 'Razmisli na koga se odnosi dio o javnim raspravama.'],
      task:'U drugom odlomku pokaži kako bi preciznije odredio skupinu o kojoj govoriš.'
    });
    value.ready=[
      practice('cr1','b','Povezati pitanje s istraživačkim nacrtom','ready','Veza je objašnjena na konzultacijama.'),
      practice('cr2','i','Objasniti ograničenja uzorka','practice','Poveži način pozivanja sudionika s mogućim razlikama u interesu za politiku.'),
      practice('cr3','j','Protumačiti razliku između skupina','practice'),
      practice('cr4','n','Obrazložiti granice zaključka','practice')
    ].filter(x=>known(x.pid));
    value.partner='Iva Babić';
    if(known('i'))value.pairs.push({id:'cm1',pid:'i',text:known('i'),topic:'Gdje objasniti ograničenja uzorka?',lead:'Ograničenja uključi uz opis prikupljanja podataka.',second:'Detaljno ih obrazloži u raspravi uz tumačenje rezultata.',clarify:'',proposal:'',author:'',final:'',notes:[],partner:value.partner});
    value.cards=[
      newCard('cp3',c.title,'Zimski semestar 2026.','method','Uz opis uzorka sada bilježim i tko je uopće mogao vidjeti poziv na anketu.',true,'i',known('i')||''),
      newCard('cp2','Izborni sustavi u Europi','Ljetni semestar 2026.','argument','U usporedbi sam odvojila obrazloženje odabira slučajeva od vlastitog zaključka.',true),
      newCard('cp1','Povjerenje u institucije','Zimski semestar 2025.','sources','Prvi put vodim bilješke o točnoj stranici uz svaki citat.',false)
    ];
    return value;
  }
  function model(c){return c.data.coaching??=initialize(c)}
  function ui(c){
    const u=c.ui.coaching??={};
    if(u.title!==c.title)c.ui.coaching={title:c.title};
    return c.ui.coaching
  }
  function pick(list,id){return list.find(i=>i.id===id)||list[0]}
  function focusBlock(c,pid){if(paragraph(c,pid))c.pick(pid)}
  function choose(c,id){
    const u=ui(c),q=pick(model(c).questions,id);
    u.question=id;u.composing=false;u.alt=false;u.fromMap='';
    if(q)focusBlock(c,q.pid)
  }
  function fromMap(c){
    const u=ui(c),pid=c.args?.block;
    if(!pid){u.fromMap=null;u.mapMissing=false;return}
    if(!paragraph(c,pid)||u.fromMap===c.args){
      if(u.mapMissing&&c.teacher){u.composing=true;u.mapMissing=false}
      return
    }
    const q=model(c).questions.find(item=>item.pid===pid);
    if(q)u.question=q.id;
    Object.assign(u,{fromMap:c.args,alt:!!(c.args?.whatIf&&q?.what),composing:c.teacher&&!c.args?.practice,request:pid,mapMissing:!c.teacher&&!q});
  }
  function menuItem(id,key,num,label,sub,active,done=false){
    return `<button type="button" class="cc-choice" data-do="cc-${id}" ${attr(key)} aria-pressed="${!!active}">
    <span class="cc-pos ${done?'cc-ok':''}">${done?icon('Check',16):two(num)}</span>
    <span class="cc-text"><b>${h(label)}</b><small>${h(sub)}</small></span>${icon('ChevronRight',15)}</button>`
  }
  function registerScreen(key,render,action,after,firstText){
    register(key,{
      render(c){return '<div class="cc-wrap">'+render(c)+'</div>'},
      action(c,cmd,el,event){
        const id=el.dataset.ccid||'';
        switch(cmd){
          case 'cc-recover':{
            const box=el.closest('[data-cc-thread]'),area=box?.querySelector('textarea');
            const saved=ui(c).feedback?.get(box?.dataset.ccThread);
            if(!area||!saved)return;
            if(area.value.trim())return c.toast('Najprije dovrši ili ukloni trenutačni unos.');
            area.value=saved.text;
            area.dispatchEvent(new Event('input',{bubbles:true}));
            el.remove();area.focus();return
          }
          case 'cc-role':return c.toggleRole();
          case 'cc-jump':return c.jump(id);
          case 'cc-map':focusBlock(c,id);return c.go('map',{block:id});
          case 'cc-defense':focusBlock(c,id);return c.go('defense',id?{block:id,practice:!c.teacher}:{});
          case 'cc-ready':return c.go('readiness');
          case 'cc-portfolio':return c.go('portfolio',{block:id});
          default:if(cmd.startsWith('cc-'))return action(c,cmd.slice(3),id,el,event)
        }
      },
      firstText, mount(c){return after?.(c)}
    })
  }
  function trail(c,list){
    return list.map((t,i)=>fold('Pokušaj '+(i+1)+' · '+(t.decision==='ok'?'Potvrđeno':t.decision==='again'?'Dopuni':'Čeka mentora'),
      (t.target?blockRef(c,t.target,t.excerpt):'')+conversation(c.author||'Student',t.body,t.date)+(t.reply?conversation(c.mentor||'Mentor',t.reply,t.reviewed):''),i===list.length-1)).join('')
  }
  const awaitingReply='Čeka se studentski odgovor.';
  function reviewArea(c,list,kind,id){
    const latest=list.at(-1),waiting=latest&&!latest.decision,done=latest?.decision==='ok';
    const copy=kind==='hint'?'Primjena upute':'Obrazloženje';
    if(!c.teacher){
      if(waiting)return note(copy+' čeka mentora. U primjeru možeš promijeniti ulogu.')+row(flip(c));
      if(done)return row(pill('Mentor je potvrdio odgovor',true)+go('portfolio','Dodaj osvrt','BookmarkPlus',id));
      return ''
    }
    if(!waiting)return done?row(pill('Odgovor je potvrđen',true)+go('ready','Pregled spremnosti','ListChecks')):row(note(latest?'Čeka se dopuna.':awaitingReply)+flip(c));
    return input('reply','Povratna informacija','Što je uvjerljivo, a što još treba obrazložiti?')+
      row(actionBtn(kind+'-accept','Potvrdi odgovor','Check')+b(kind+'-return','Zatraži dopunu','RotateCcw'))
  }
  function review(c,list,accepted){
    const t=list.at(-1),reply=read(c,'reply');
    if(!c.teacher||!t||t.decision)return;
    if(!accepted&&!reply)return msg(c,'Napiši što još treba dopuniti.','reply');
    Object.assign(t,{reply,decision:accepted?'ok':'again',reviewed:time(c)});
    c.refresh(accepted?'Odgovor je potvrđen.':'Student vidi uputu za dopunu.')
  }
  function submit(c,list,body,extra={}){
    if(c.teacher||list.length&&list.at(-1)?.decision!=='again')return;
    if(!body)return msg(c,'Najprije upiši odgovor.','answer');
    list.push({body,date:time(c),...extra});c.refresh('Odgovor je dostupan mentoru u ovom primjeru.')
  }
  function canSend(c,list){return !c.teacher&&(!list.length||list.at(-1)?.decision==='again')}
  function phase(turns){
    const t=turns.at(-1);
    return !t?'Bez odgovora':t.decision==='ok'?'Potvrđeno':t.decision==='again'?'Dopuna':'Čeka pregled'
  }
  // Oral rehearsal is entirely voluntary. The timer never evaluates the answer.
  function timer(){
    return `<div class="cc-countdown" id="cc-clock">
      <svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="22"/><circle id="cc-ring" pathLength="100" stroke-dasharray="100" cx="26" cy="26" r="22"/></svg>
      <span class="cc-digit" id="cc-time">1:30</span>
      ${b('tick','Pokreni probu','Play','soft')+go('reset','Ispočetka','RotateCcw')}
    </div>`
  }
  function faceClock(c){
    if(!element(c,'clock'))return;
    let left=90000,end=0,interval=0;
    const draw=()=>{
      if(end)left=Math.max(0,end-Date.now());
      const seconds=Math.ceil(left/1000);
      element(c,'time').textContent=Math.floor(seconds/60)+':'+two(seconds%60);
      element(c,'ring').setAttribute('stroke-dashoffset',String(100-left/900));
      if(left<=0&&end){
        stop();c.toast('Isteklo je vrijeme za probu. Odgovor možeš dovršiti bez ograničenja.')
      }
    };
    const stop=()=>{clearInterval(interval);interval=0;end=0;label()};
    const label=()=>{c.root.querySelector('[data-do="cc-tick"]').innerHTML=icon(interval?'Pause':'Play',16)+(interval?'Pauza':left>0&&left<90000?'Nastavi':'Pokreni probu')};
    const run=reset=>{
      if(reset){stop();left=90000;draw();label();return}
      if(interval){draw();stop();return}
      if(!left)left=90000;
      end=Date.now()+left;interval=setInterval(draw,250);label()
    };
    ui(c).clock=run;
    return ()=>{clearInterval(interval);if(ui(c).clock===run)delete ui(c).clock}
  }
  function askForm(c){
    const u=ui(c),choices=listOf(c),pid=u.request||first(c);
    const target=paragraph(c,pid);
    if(target&&!Object.hasOwn(choices,pid))Object.defineProperty(choices,pid,{value:target.heading+' · '+cut(target.text),enumerable:true});
    if(!Object.keys(choices).length)return card(blank(live(c)?'Pitanje možeš povezati s odlomkom kad student započne rad.':'Prvo napiši odlomak uz koji će biti vezano pitanje.',live(c)));
    return card(between(title('Novo pitanje'),go('cancel-q','Odustani','X'))+
      selectBox('anchor','Odlomak rada',choices,pid)+
      input('question','Pitanje za obranu','Što student treba obrazložiti?')+
      eyebrow('Što ako? · po izboru')+input('premise','Promijenjena pretpostavka','Promijeni jedan uvjet istraživanja.','', 'text')+
      input('what','Potpitanje','Kako promjena utječe na tumačenje nalaza?','','text')+
      row(actionBtn('save-q','Dodaj pitanje','Plus')))
  }
  function practiceStatus(c,q,alt){
    const d=exchange(c,alt?'whatIf':'practice',q);
    if(d?.stale)return states.earlier;
    return !d?phase(alt?q.altTurns:q.turns):d.decision==='ok'?'Potvrđeno':
      d.decision==='again'?'Dopuna':d.waiting?'Čeka pregled':d.topic?'Čeka odgovor':
      d.submitted?'Bez odgovora':'Privatno';
  }
  function renderDefense(c){
    const m=model(c),u=ui(c);fromMap(c);
    const q=pick(m.questions,u.question),alt=q&&u.alt&&!!q.what,list=q?(alt?q.altTurns:q.turns):[];
    const queue=card(between(smallTitle('Pitanja za vježbu'),pill(String(m.questions.length)))+
      (m.questions.map((x,i)=>menuItem('question',x.id,i+1,nameOf(c,x.pid),cut(x.body,79),q===x&&!u.composing&&!u.mapMissing,practiceStatus(c,x,false)==='Potvrđeno'&&(!x.what||practiceStatus(c,x,true)==='Potvrđeno'))).join('')||blank('Još nema pitanja.'))+
      row((c.teacher?b('ask','Novo pitanje','Plus'):'')+go('ready','Spremnost','ClipboardCheck')));
    if(c.teacher&&(u.composing||!q))return split(askForm(c),queue);
    if(!q||u.mapMissing&&!c.teacher){
      return split(card(smallTitle('Pitanje uz odlomak')+blockRef(c,u.request||first(c),'',true)+note('Za ovaj odlomak još nema pitanja. U mentorskom prikazu možeš ga dodati.')+row(flip(c))),queue)
    }
    const nav=q.what?`<div class="cc-pills"><button type="button" data-do="cc-main" aria-pressed="${!alt}">${icon('Speech',16)}Pitanje</button><button type="button" data-do="cc-alt" aria-pressed="${!!alt}">${icon('Waypoints',16)}Što ako?</button></div>`:'';
    const front=`<section class="d-paper cc-theatre">
      <div class="cc-mark" aria-hidden="true">${Array.from({length:11},(_,i)=>`<i style="--j:${i}"></i>`).join('')}</div>
      <div class="cc-heading">${icon('GraduationCap',22)}<span>${h(nameOf(c,q.pid))}</span><span> / </span><span>${h(q.version)}</span></div>
      ${alt?`<div class="cc-if"><b>Zamisli promjenu</b><p>${h(q.scenario)}</p></div>`:''}
      <h2 class="cc-question">${h(alt?q.what:q.body)}</h2>
      <div class="cc-footline"><span>${alt?'Promijenjeni uvjet':'Usmena vježba'}</span><span>${two(m.questions.indexOf(q)+1)} / ${two(m.questions.length)}</span></div>
    </section>`;
    const studentArea=canSend(c,list)?input('answer','Sažmi svoj odgovor','Objasni svojim riječima i navedi uporište u radu.',u.drafts?.[q.id+(alt?'_alt':'_base')]||'')+row(actionBtn('respond','Predaj odgovor','Send')):'';
    const d=exchange(c,alt?'whatIf':'practice',q),label=practiceStatus(c,q,alt);
    const area=card(between(smallTitle(alt?'Odgovor na potpitanje':'Odgovor na pitanje'),pill(label,label==='Potvrđeno'))+
      (d?sharedPanel(c,q,'def',d):trail(c,list)+studentArea+reviewArea(c,list,'def',q.pid)));
    return split((nav?between(nav,go('jump','U radu','ArrowUpRight',q.pid)):'')+front+
      (!c.teacher?timer():'')+blockRef(c,q.pid,q.text,false,true)+area,queue+
      (c.teacher?card(eyebrow('Rad s mentorom')+note('Pitanje možeš povezati s odlomkom i dodati promjenu uvjeta za drugi krug vježbe.')+row((d?.stale?'':go('new-ready','Uvrsti u pripremu','ListPlus',q.pid))+flip(c))):''))
  }
  // The detail comes before the picker on narrow screens. Move only the
  // Studio scroll area, leaving the page and software keyboard alone.
  function revealDetail(c){
    if(!window.matchMedia('(max-width:820px)').matches)return;
    const detail=c.root.querySelector('.cc-columns > .d-stack:first-child');
    const scroll=c.root.closest('.d-scroll');
    if(detail&&scroll){
      const offset=detail.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
      if(offset<0)scroll.scrollTop+=offset;
    }
  }
  function refreshPractice(c,event,target,message){
    if(!live(c))return c.refresh(message);
    if(message)c.refresh(message);else c.redraw();
    if(event?.detail===0){
      const next=target==='summary'?element(c,'read-note')?.closest('details')?.querySelector('summary'):
        c.root.querySelector(target);
      (next||c.root.querySelector('.cc-choice[aria-pressed=true], [data-do=cc-ready-add]'))?.focus();
    }else if(event&&!message)revealDetail(c);
  }
  // Refresh replaces both switches. Keep keyboard navigation on the selected option.
  function refreshSwitch(c,el){
    const focused=el.matches(':focus-visible');
    if(live(c))c.redraw();else c.refresh();
    if(focused)c.root.querySelector('.cc-pills button[aria-pressed=true]')?.focus();
  }
  function defenseAction(c,cmd,id,el,event){
    const m=model(c),u=ui(c),q=pick(m.questions,u.question);
    const data=q?(u.alt&&q.what?q.altTurns:q.turns):[];
    if(live(c)&&q&&['def-invite','def-accept','def-return'].includes(cmd))return sendShared(c,q,'def',cmd,id);
    switch(cmd){
      case 'tick':case 'reset':return u.clock?.(cmd==='reset');
      case 'ask':if(c.teacher){u.request=first(c);u.composing=true;refreshPractice(c,event,'#cc-anchor')}break;
      case 'cancel-q':delete u.questionForm;if(!q)return c.go('readiness');u.composing=false;refreshPractice(c,event,'[data-do=cc-ask]');break;
      case 'save-q':{
        if(!c.teacher)return;
        const pid=read(c,'anchor'),body=read(c,'question'),scenario=read(c,'premise'),what=read(c,'what');
        if(!pid||!body)return msg(c,'Odaberi ulomak i napiši pitanje.','question');
        if(!!scenario!==!!what)return msg(c,'Popuni oba polja za drugi krug ili ih ostavi praznima.',scenario?'what':'premise');
        const x=question(c,c.uid(),pid,body,scenario,what);
        if(live(c)&&exchange(c,'practice',x).body.length>2000)return msg(c,'Skrati pitanje. U komentar stane do 2000 znakova.','question');
        delete u.questionForm;
        m.questions.unshift(x);choose(c,x.id);u.fromMap=c.args;u.mapMissing=false;
        refreshPractice(c,event,'.cc-pills button[aria-pressed=true]','Pitanje je dostupno za vježbu.');break
      }
      case 'question':{
        const stamp=u.fromMap;choose(c,id);u.fromMap=stamp;u.mapMissing=false;refreshPractice(c,event,'.cc-choice[aria-pressed=true]');break
      }
      case 'alt':case 'main':u.alt=cmd==='alt';refreshSwitch(c,el);break;
      case 'new-ready':{
        if(!c.teacher||!q)return;
        const focus=u.alt&&q.what?q.what:q.body;
        if(exchange(c,u.alt&&q.what?'whatIf':'practice',q)?.stale)return c.redraw();
        let point=m.ready.find(r=>r.focus===focus&&r.pid===q.pid&&!exchange(c,'readiness',r)?.stale);
        if(!point){
          point=practice(c.uid(),q.pid,focus,'practice');
          if(live(c))Object.assign(point,{text:q.text,version:c.version});
          m.ready.unshift(point);
          c.save();
        }
        u.ready=point.id;u.addReady=false;
        c.go('readiness');break
      }
      case 'respond':if(q){const body=read(c,'answer');if(body&&u.drafts)delete u.drafts[q.id+(u.alt&&q.what?'_alt':'_base')];submit(c,data,body)}break;
      case 'def-accept':case 'def-return':review(c,data,cmd==='def-accept');break
    }
  }
  registerScreen('defense',renderDefense,defenseAction,c=>{
    const u=ui(c),q=pick(model(c).questions,u.question),a=element(c,'answer');
    keepForm(c,'questionForm',['question','premise','what']);
    if(a&&q){const key=q.id+(u.alt&&q.what?'_alt':'_base');a.oninput=()=>{(u.drafts??={})[key]=a.value}}
    return live(c)?listen(c,'practice'):faceClock(c)
  });

  // Only a confirmed comment can publish a prompt, one requested hint or a decision.
  // Read the discussion on demand. Do not copy student replies into private notes.
  const live=c=>c.privateReview&&c.teacher&&!c.imported&&!!c.comment;
  const discussion=c=>live(c)&&window.D30.host?.discussion?.();
  const requestHint='Molim sljedeći trag.';
  const accepted={hints:'Primjena je potvrđena.',readiness:'Spremnost je potvrđena.',practice:'Odgovor je potvrđen.',whatIf:'Odgovor je potvrđen.'};
  const returned={hints:'Vrati na doradu',readiness:'Za vježbu',practice:'Vrati na doradu',whatIf:'Vrati na doradu'};
  function application(c,x,body,anchor){
    const match=/^Dokaz iz rada, odlomak ([1-9]\d{0,7}), znak ([1-9]\d{0,7})\n„([\s\S]+?)”\n\nObrazloženje\n([\s\S]+)$/u.exec(body);
    if(!match||!match[3].trim()||!match[4].trim())return;
    if(match[3].trim().normalize('NFC')===anchor.trim().normalize('NFC'))return;
    const target=paragraphs(c)[Number(match[1])-1],start=Number(match[2])-1;
    if(!target||target.id===x.pid||start>=target.text.length)return;
    const offset=[...target.text].slice(0,start).join('').length;
    if(!target.text.startsWith(match[3],offset))return;
    return {target:target.id,excerpt:match[3]};
  }
  function exchange(c,kind,item){
    if(!live(c)||!item)return;
    const hints=kind==='hints',list=hints?model(c).hints:kind==='readiness'?model(c).ready:model(c).questions;
    const number=item.whole?1:list.length-list.indexOf(item);
    const heading={hints:'Smjernice za doradu',readiness:'Priprema za pregled',practice:'Proba obrane',whatIf:'Promijenjena pretpostavka'}[kind];
    const prompt=kind==='practice'?item.body:kind==='whatIf'?item.scenario+'\n\n'+item.what:hints?'Pitanje\n'+item.question+'\n\nPrimijeni drugdje\n'+item.task:item.focus;
    const body=(heading+'\nKrug '+number+', '+(c.version||'nacrt')+'\n'+prompt).normalize('NFC');
    const feed=discussion(c),block=paragraph(c,item.pid);
    const matches=(feed?.topics||[]).filter(t=>t.kind===kind&&t.block===item.pid&&t.body===body);
    const topic=matches.at(-1);
    const changed=!block||(item.text!==undefined&&item.text!==block.text)||
      (item.version!==undefined&&item.version!==c.version)||
      (topic&&(!topic.quote||!block.text.startsWith(topic.quote,topic.start)));
    const stale=!block?'Odlomak je uklonjen.':
      !item.whole&&item.text===undefined?'Izvorni tekst nije sačuvan. Provjeri odlomak prije nove pripreme.':
      item.version!==undefined&&item.version!==c.version?'Otvorena je druga verzija rada. Provjeri odlomak prije nove pripreme.':
      changed?'Odlomak se promijenio. Provjeri rad prije nove vježbe.':'';
    const submitted=feed?.available&&feed.submitted;
    const locked=stale||(!feed?.available?'Razgovor trenutačno nije dostupan.':submitted?'Rad je predan.':
      matches.length>1?'Više je razgovora o istoj vježbi. Provjeri komentare uz rad.':
      topic?.closed?'Razgovor je riješen.':'');
    const replies=topic?.replies||[];
    let count=0,decision='',answered=false;
    for(const reply of replies){
      const line=reply.body.split('\n')[0];
      if(reply.role==='student'){
        answered=true;
        decision='';
      }else if(reply.role==='teacher'){
        // Deleting a request must never rewind a hint the teacher already sent.
        const revealed=hints&&/^Trag ([1-3])$/.exec(line);
        if(revealed)count=Math.max(count,Number(revealed[1]));
        else if(answered&&line===accepted[kind])decision='ok';
        else if(answered&&line===returned[kind])decision='again';
      }
    }
    const last=replies.at(-1),student=last?.role==='student';
    const requested=hints&&student&&last.body.trim()===requestHint;
    const proof=hints&&student&&!requested&&application(c,item,last.body,topic.quote);
    const waiting=student&&!requested;
    const exhausted=requested&&count>=item.steps.length;
    const reveal=requested&&!exhausted?('Trag '+(count+1)+'\n'+item.steps[count]).normalize('NFC'):'';
    const key=topic?topic.number+'-'+topic.count:'';
    return {kind,body,topic,locked,stale,submitted,proof,decision,waiting,reveal,exhausted,count,key};
  }
  const whole=c=>({whole:true,pid:paragraphs(c)[0]?.id,focus:'Pregled cijelog rada\nJe li rad spreman za čitanje?'});
  const sharedStatus=d=>d.decision==='ok'?'ready':d.waiting?'asked':'practice';
  function sharedPanel(c,item,prefix,d){
    const hints=d.kind==='hints',exercise=prefix!=='ready'&&prefix!=='read';
    if(exercise&&!d.topic&&d.submitted){
      const status=`<p class="d-note" data-reserve="${h(awaitingReply)}"><span>${h(d.locked)} Vježba je privatna.</span></p>`;
      return `<div class="cc-submitted">${row(status+flip(c))}</div>`;
    }
    if(!d.topic)return d.locked?note(d.locked):note(hints?
      'U komentar prelaze samo pitanje i zadatak. Tragove otkrivaš pojedinačno na zahtjev studenta.':
      d.kind==='practice'?'Studentu se šalje samo početno pitanje. Promijenjena pretpostavka ostaje privatna.':
      d.kind==='whatIf'?'U zaseban komentar prelaze samo promijenjena pretpostavka i potpitanje.':
      'Privatne bilješke ostaju u Studiju. Studentu se šalje samo pitanje.')+
      row(b(prefix+'-invite',hints?'Pregledaj zadatak za studenta':exercise?'Pregledaj pitanje za studenta':
        item.whole?'Pozovi studenta na pregled rada':'Pozovi studenta na pripremu','Send'));
    const thread=d.topic.replies.map(r=>conversation(r.role==='teacher'?'Mentor':'Student',r.body)).join('');
    if(d.locked)return thread+note(d.locked);
    if(d.decision)ui(c).feedback?.delete(d.kind+'-'+d.topic.number);
    if(d.decision)return thread+note(d.decision==='ok'?'Odgovor je potvrđen.':'Čeka se dopuna.');
    if(d.exhausted)return thread+note('Svi su tragovi već poslani. Student sada može pokazati primjenu na drugom odlomku.');
    if(d.reveal)return thread+row(actionBtn('reveal','Otkrij sljedeći trag','Lightbulb',d.key)+note('Otvoreno '+d.count+' / '+item.steps.length));
    if(!d.waiting)return thread+note('Čeka se studentski odgovor.');
    const invalid=hints&&!d.proof;
    const context=invalid?note('Za potvrdu je potreban navod iz drugog odlomka i obrazloženje. Zatraži dopunu.'):
      d.proof?blockRef(c,d.proof.target,'',true):'';
    const field=exercise?'reply':item.whole?'read-note':'comment';
    const label=exercise?'Potvrdi odgovor':item.whole?'Spremno za pregled':'Potvrdi spremnost';
    const key=d.key+'-'+d.topic.replies.length, threadKey=d.kind+'-'+d.topic.number;
    const saved=ui(c).feedback?.get(threadKey);
    const again=saved&&saved.key!==key;
    return thread+context+`<div data-cc-thread="${h(threadKey)}" data-cc-response="${h(key)}">`+
      input(field,'Povratna informacija studentu','Što je uvjerljivo, a što treba doraditi?',again?'':saved?.text||'')+
      (again?note('Razgovor se promijenio. Prije slanja provjeri prethodni nacrt.')+go('recover','Vrati prethodni nacrt','RotateCcw'):'')+'</div>'+
      row((invalid?'':actionBtn(prefix+(exercise?'-accept':'-ok'),label,'Check',d.key))+
        b(prefix+(exercise?'-return':'-again'),exercise?'Zatraži dopunu':item.whole?'Zatraži doradu':'Za vježbu','RotateCcw','soft',d.key));
  }
  function sendShared(c,item,prefix,cmd,id){
    const hints=prefix==='hint',exercise=hints||prefix==='def';
    const kind=prefix==='def'?(ui(c).alt&&item.what?'whatIf':'practice'):hints?'hints':'readiness';
    const d=exchange(c,kind,item);
    if(!d||d.locked)return c.toast(d?.locked||'Provjeri razgovor uz rad.');
    if(cmd===prefix+'-invite'&&!d.topic){
      if(d.body.length>2000)return c.toast('Skrati tekst zadatka prije slanja.');
      return c.comment(item.pid,d.body);
    }
    if(!d.topic||d.key!==id)return c.toast('Provjeri najnoviji odgovor.');
    if(cmd==='reveal'&&d.reveal)return window.D30.host.reply(d.topic,d.reveal);
    const ok=cmd===prefix+(exercise?'-accept':'-ok');
    if(!d.waiting||ok&&hints&&!d.proof)return;
    if(!ok&&cmd!==prefix+(exercise?'-return':'-again'))return;
    const field=exercise?'reply':item.whole?'read-note':'comment',feedback=read(c,field);
    if(!ok&&!feedback)return msg(c,'Napiši što još treba dopuniti.',field);
    const decision=(ok?accepted:returned)[d.kind];
    window.D30.host.reply(d.topic,decision+(feedback?'\n'+feedback:''));
  }
  // A new exercise belongs to the current review only. Never restore an
  // unfinished prompt against a different text or a new explicit map target.
  function captureDraft(field){
    return {text:field.value,start:field.selectionStart,end:field.selectionEnd,
      direction:field.selectionDirection,scrollTop:field.scrollTop,scrollLeft:field.scrollLeft};
  }
  function restoreDraft(field,draft){
    field.value=draft.text;
    if(draft.start!=null)field.setSelectionRange(draft.start,draft.end,draft.direction);
    field.scrollTop=draft.scrollTop;
    field.scrollLeft=draft.scrollLeft;
  }
  function keepForm(c,key,names){
    const anchor=element(c,'anchor');
    if(!live(c)||!anchor)return false;
    const u=ui(c),draft=u[key],fields=names.map(name=>element(c,name));
    const restore=draft&&(!c.args?.block||draft.pid===c.args.block)&&
      paragraph(c,draft.pid)?.text===draft.text&&[...anchor.options].some(o=>o.value===draft.pid);
    if(restore){
      anchor.value=draft.pid;
      fields.forEach((field,i)=>restoreDraft(field,draft.values[i]));
    }
    let active=restore?draft:null;
    const save=()=>{
      const pid=anchor.value;
      active={pid,text:paragraph(c,pid)?.text,values:fields.map(captureDraft)};
      u[key]=active;
    };
    anchor.addEventListener('change',save);
    for(const field of fields){
      field.addEventListener('input',save);
      // A teacher can move the selection or scroll after the last edit.
      field.addEventListener('blur',()=>{if(active&&u[key]===active)save()});
    }
    return !!restore;
  }
  // Public replies reuse the same field IDs. Keep unsaved private decisions
  // in the current review UI only, separate from both replies and saved notes.
  const decisionKey=(c,item)=>JSON.stringify([c.version,item?.id,item?.pid,item?.text]);
  function keepDecision(c,name,item){
    const field=element(c,name);
    if(!field||field.closest('[data-cc-response],[data-cc-thread]'))return;
    const cache=ui(c).decisions??=new Map(),key=decisionKey(c,item);
    let active=cache.get(key);
    if(active)restoreDraft(field,active);
    const save=()=>{
      active=captureDraft(field);
      cache.set(key,active);
    };
    field.addEventListener('input',save);
    field.addEventListener('blur',()=>{if(active&&cache.get(key)===active)save()});
  }
  function redrawDiscussion(c){
    // Preserve unfinished forms. Never move a private draft into a public reply.
    const fields=[...c.root.querySelectorAll('input[id^=cc-],textarea[id^=cc-],select[id^=cc-]')].map(el=>({
      id:el.id,draft:captureDraft(el),label:el.closest('label')?.querySelector('span')?.textContent,
      response:el.closest('[data-cc-response]')?.dataset.ccResponse,focused:document.activeElement===el
    }));
    c.redraw();
    for(const field of fields){
      const el=c.root.querySelector('#'+field.id);
      if(!el||field.label!==el.closest('label')?.querySelector('span')?.textContent)continue;
      if(field.response!==el.closest('[data-cc-response]')?.dataset.ccResponse)continue;
      if(field.focused)el.focus({preventScroll:true});
      restoreDraft(el,field.draft);
    }
  }
  function listen(c,kind){
    if(!live(c))return;
    const snapshot=()=>{
      const feed=discussion(c);
      return JSON.stringify([feed?.available,feed?.submitted,feed?.topics.filter(t=>t.kind===kind||kind==='practice'&&t.kind==='whatIf')]);
    };
    const previous=snapshot();
    // Only public feedback fields can enter this tab-local cache. A new
    // student turn always starts empty until the teacher opts to restore.
    const cache=ui(c).feedback??=new Map();
    for(const box of c.root.querySelectorAll('[data-cc-thread]')){
      const area=box.querySelector('textarea'),thread=box.dataset.ccThread;
      area?.addEventListener('input',()=>{
        if(area.value)cache.set(thread,{key:box.dataset.ccResponse,text:area.value});
        else cache.delete(thread);
      });
    }
    const update=()=>{
      if(previous===snapshot())return;
      redrawDiscussion(c);
    };
    window.addEventListener('studio-discussion',update);
    return ()=>window.removeEventListener('studio-discussion',update);
  }

  // Describe private actions to assistive technology and show the explanation
  // as soon as the teacher starts interacting with the form.
  function privateGuidance(c,id,description,decided=false){
    const field=element(c,id),form=field?.closest('.d-stack');
    if(!form)return;
    // Keep references and navigation controls outside the decision's description.
    const controls=id==='comment'?[field,...form.querySelectorAll('[data-do="cc-ready-ok"],[data-do="cc-ready-again"]')]:
      form.querySelectorAll('input,textarea,select,button');
    let notice;
    const show=()=>{
      if(notice)return;
      notice=form.querySelector(':scope > .d-note')||form.appendChild(document.createElement('p'));
      notice.className='d-note';
      notice.setAttribute('role','status');
      notice.textContent=description;
    };
    for(const control of controls){
      control.setAttribute('aria-description',description);
      control.title=description;
      control.addEventListener('focus',show,{once:true});
      // Re-rendering a new form under a stationary cursor also fires pointerenter.
      control.addEventListener('pointermove',show,{once:true});
      control.addEventListener('pointerdown',show,{once:true});
    }
    if(decided)show();
  }

  // A preparation item only turns green when a mentor explicitly marks it ready.
  function reading(c){
    const m=model(c),r=m.reading,latest=r?.version===c.version;
    const item=whole(c),d=exchange(c,'readiness',item);
    const label=d?.topic?states[sharedStatus(d)]:!r?'Bez odluke':!latest?'Ranija verzija':r.status==='ready'?'Spremno za pregled':r.status==='asked'?'Čeka odluku':'Doraditi';
    const history=r?note(r.version+' · '+r.date)+(r.request?conversation(c.author||'Student',r.request):'')+(r.message?conversation(c.mentor||'Mentor',r.message):''):'';
    const body=d?.topic?sharedPanel(c,item,'read',d):c.teacher?
      input('read-note','Napomena uz odluku','Što treba provjeriti pri čitanju ili još doraditi?')+
      row(actionBtn('read-ok','Spremno za pregled','Check')+b('read-again','Zatraži doradu','RotateCcw'))+
      (d&&item.pid&&!d.submitted?note('Odluka se sprema privatno.')+sharedPanel(c,item,'read',d):''):
      latest&&r.status!=='practice'?row(flip(c)):
      input('read-request','Napomena uz zahtjev','Što želiš da mentor posebno pogleda?')+
      row(actionBtn('read-ask','Zatraži odluku','Send'));
    return card(between(smallTitle('Je li rad spreman za čitanje?'),pill(label,d?.topic?d.decision==='ok':latest&&r.status==='ready'))+history+
      fold(c.teacher?'Odluka mentora · '+c.version:'Zahtjev za pregled · '+c.version,body,!!d?.topic||!r||!latest||r.status==='asked'&&c.teacher))
  }
  function renderReady(c){
    const m=model(c),u=ui(c);
    const a=live(c)?m.ready.map(item=>{
      const shared=exchange(c,'readiness',item);
      const previous=shared.topic?sharedStatus(shared):item.status;
      return {...item,shared,previous,status:shared.stale?'earlier':previous};
    }):m.ready;
    const r=pick(a,u.ready),n=a.length,current=n-a.filter(x=>x.status==='earlier').length,done=a.filter(x=>x.status==='ready').length;
    const steps=`<div class="cc-tally">${a.map((x,i)=>`<button type="button" class="cc-slice cc-${x.status}" data-do="cc-ready-item" ${attr(x.id)} aria-label="${h(x.focus+' · '+states[x.status])}" title="${h(x.focus)}" aria-pressed="${r===x}"><span>${two(i+1)}</span></button>`).join('')}</div>`;
    const board=reading(c)+card(between(eyebrow('Potvrda mentora'),`<strong class="cc-stat">${done}<small> / ${current}</small></strong>`)+
      (n?steps+(current<n?note('Točke za provjeru nisu uključene u zbroj.'):'')+note(!current?'Dodaj novu točku uz aktualni tekst.':done===current?'Sve su točke pripreme potvrđene.':'Označi točku za pregled. Mentor potvrđuje svaki korak pripreme.'):blank('Mentor ovdje može dodati prvu točku pripreme.'))+
      a.map((x,i)=>menuItem('ready-item',x.id,i+1,x.focus,states[x.status]+' · '+nameOf(c,x.pid),r===x&&!u.addReady,x.status==='ready')).join('')+
      row((c.teacher?b('ready-add','Dodaj točku','Plus'):'')+go('defense','Proba obrane','GraduationCap')));
    if(c.teacher&&(u.addReady||!n))return split(card(
      title('Nova točka pripreme')+(paragraphs(c).length?
      selectBox('anchor','Veži uz odlomak',listOf(c),first(c))+input('focus','Što treba znati obrazložiti?','Napiši konkretan cilj pripreme.','','text')+
      row(actionBtn('ready-save','Dodaj u pripremu','Plus')+(n?go('ready-cancel','Odustani') : '')):blank('Za pripremu treba barem jedan odlomak u radu.'))),board);
    if(!r)return split(card(title('Priprema za obranu')+note('U primjeru možeš dodati ciljeve u mentorskom prikazu.')+row(flip(c))),board);
    const relevant=m.questions.filter(x=>x.pid===r.pid);
    const practiceLink=relevant.map(q=>`<button class="cc-related" type="button" data-do="cc-practice" ${attr(q.id)}>${icon('GraduationCap',19)}<span>${h(q.body)}<small>${h(practiceStatus(c,q,false))}${q.what?' · Što ako? '+h(practiceStatus(c,q,true)):''}</small></span>${icon('ArrowUpRight',15)}</button>`).join('');
    const comment=r.shared?.stale?
      (r.shared.topic?sharedPanel(c,r,'ready',r.shared):note(r.shared.stale))+
      note('Ranija odluka · '+states[r.previous])+(r.comment?conversation('Privatna bilješka',r.comment,r.updated):''):
      r.shared?.topic?sharedPanel(c,r,'ready',r.shared):c.teacher?
      (r.shared&&!r.shared.submitted?sharedPanel(c,r,'ready',r.shared)+note('Odluka ispod ostaje privatna.'): '')+
      input('comment','Uputa ili obrazloženje','Što je uvjerljivo, a što treba još uvježbati?',r.comment)+
      row(actionBtn('ready-ok','Potvrdi spremnost','Check')+b('ready-again','Za vježbu','RotateCcw')) :
      (r.comment?conversation(c.mentor||'Mentor',r.comment,r.updated):'')+
      (r.status==='practice'?input('reason','Kako se pripremaš?','Ukratko opiši što je sada jasnije ili gdje trebaš pomoć.',r.reflection)+row(actionBtn('ready-ask','Zatraži pregled','Send')) :
       r.status==='asked'?row(note('Mentor još nije pregledao ovu točku.')+flip(c)):row(go('portfolio','Dodaj osvrt','BookmarkPlus',r.pid)));
    return split(card(between(eyebrow('Priprema · '+two(a.indexOf(r)+1)),pill(states[r.status],r.status==='ready'))+
      title(r.focus)+blockRef(c,r.pid,live(c)?r.text:'',false,true)+
      (r.reflection&&(c.teacher||r.status!=='practice')?conversation(c.author||'Student',r.reflection,r.asked):'')+comment)+
      ((practiceLink||c.teacher)?card(smallTitle('Pitanja uz isti odlomak')+practiceLink+(c.teacher?row(go('defense','Dodaj pitanje','Plus',r.pid)) : '')):''),board)
  }
  registerScreen('readiness',renderReady,(c,cmd,id,el,event)=>{
    const m=model(c),u=ui(c),r=pick(m.ready,u.ready);
    if(cmd==='ready-item'){
      u.ready=id;u.addReady=false;focusBlock(c,pick(m.ready,id)?.pid);
      return refreshPractice(c,event,el.matches('.cc-slice')?'.cc-slice[aria-pressed=true]':'.cc-choice[aria-pressed=true]')
    }
    if(cmd==='ready-add'||cmd==='ready-cancel'){
      if(cmd==='ready-cancel')delete u.readyForm;
      u.addReady=cmd==='ready-add'&&c.teacher;
      return refreshPractice(c,event,u.addReady?'#cc-anchor':'[data-do=cc-ready-add]')
    }
    if(cmd==='practice'){choose(c,id);u.mapMissing=false;return c.go('defense')}
    if(live(c)){
      const item=whole(c);
      if(id&&['read-ok','read-again','ready-ok','ready-again'].includes(cmd)&&
        !exchange(c,'readiness',cmd.startsWith('read-')?item:r)?.topic)return c.redraw();
      if(cmd==='read-invite'||((cmd==='read-ok'||cmd==='read-again')&&exchange(c,'readiness',item).topic))
        return sendShared(c,item,'read',cmd,id);
      if(r&&['ready-invite','ready-ok','ready-again'].includes(cmd)&&exchange(c,'readiness',r).stale)return c.redraw();
      if(r&&(cmd==='ready-invite'||((cmd==='ready-ok'||cmd==='ready-again')&&exchange(c,'readiness',r).topic)))
        return sendShared(c,r,'ready',cmd,id);
    }
    if(cmd==='read-ask'&&!c.teacher){
      const request=read(c,'read-request');
      if(!request)return msg(c,'Napiši što mentor treba pogledati.','read-request');
      m.reading={request,status:'asked',version:c.version,date:time(c)};
      return c.refresh('Mentor vidi zahtjev u ovom primjeru.')
    }
    if((cmd==='read-ok'||cmd==='read-again')&&c.teacher){
      const message=read(c,'read-note');
      if(!message&&cmd==='read-again')return msg(c,'Napiši što još treba doraditi.','read-note');
      const request=m.reading?.version===c.version?m.reading.request:'';
      u.decisions?.delete(decisionKey(c));
      m.reading={request,message,status:cmd==='read-ok'?'ready':'practice',version:c.version,date:time(c)};
      return refreshPractice(c,event,'summary',(live(c)?'Odluka je privatno zabilježena uz ':'Odluka je zabilježena uz ')+c.version+'.')
    }
    if(cmd==='ready-save'&&c.teacher){
      const pid=read(c,'anchor'),focus=read(c,'focus');
      if(!pid||!focus)return msg(c,'Odaberi odlomak i dodaj cilj.','focus');
      const p=practice(c.uid(),pid,focus,'practice');
      if(live(c))Object.assign(p,{text:paragraph(c,pid)?.text,version:c.version});
      delete u.readyForm;
      m.ready.unshift(p);u.ready=p.id;u.addReady=false;
      return refreshPractice(c,event,'#cc-comment','Dodana je nova točka pripreme.')
    }
    if(!r)return;
    if(cmd==='ready-ask'&&!c.teacher&&r.status==='practice'){
      const reflection=read(c,'reason');
      if(!reflection)return msg(c,'Opiši kako napreduje priprema.','reason');
      Object.assign(r,{reflection,asked:time(c),status:'asked'});return c.refresh('Točka čeka mentorski pregled.')
    }
    if(c.teacher&&(cmd==='ready-ok'||cmd==='ready-again')){
      const comment=read(c,'comment');
      if(cmd==='ready-again'&&!comment)return msg(c,'Napiši što još treba uvježbati.','comment');
      u.decisions?.delete(decisionKey(c,r));
      Object.assign(r,{comment,status:cmd==='ready-ok'?'ready':'practice',updated:time(c)});
      refreshPractice(c,event,'[data-do=cc-'+cmd+']',live(c)?'Odluka je spremljena privatno.':cmd==='ready-ok'?'Spremnost je potvrđena.':'Student vidi uputu za vježbu.')
    }
  },c=>{
    const d=exchange(c,'readiness',whole(c));
    if(live(c)){
      keepForm(c,'readyForm',['focus']);
      keepDecision(c,'read-note');
      const point=pick(model(c).ready,ui(c).ready);
      if(point)keepDecision(c,'comment',point);
    }
    if(d?.submitted&&!d.topic)privateGuidance(c,'read-note','Odluka se sprema privatno. '+d.locked);
    if(d?.submitted&&element(c,'comment')){
      const item=pick(model(c).ready,ui(c).ready);
      privateGuidance(c,'comment',d.locked+' Odluka ostaje privatna.',!!item?.updated);
    }
    return listen(c,'readiness');
  },c=>{
    // A private decision can already be in progress on an empty work.
    return ()=>redrawDiscussion(c);
  });

  // Progressive prompts are written by the mentor. A different target is required for transfer.
  function newHint(c){
    if(paragraphs(c).length<2)return card(blank('Za ovu vježbu trebaju barem dva odlomka.',live(c))+row(go('hint-cancel','Natrag')));
    return card(between(title('Nova vježba'),go('hint-cancel','Odustani','X'))+
      selectBox('anchor','Polazni odlomak',listOf(c),first(c))+
      input('prompt','Početno pitanje','Na što student treba obratiti pozornost?','','text')+
      input('hint-1','Prvi trag','Usmjeri pogled na važan detalj.','','text')+
      input('hint-2','Drugi trag · po izboru','Ponudi dodatnu pomoć bez rješenja.','','text')+
      input('hint-3','Treći trag · po izboru','Napiši posljednju uputu.','','text')+
      input('transfer','Zadatak za drugi odlomak','Kako student može pokazati razumijevanje na drugom mjestu?')+
      row(actionBtn('hint-create','Dodaj vježbu','Plus')))
  }
  function renderHints(c){
    const u=ui(c),m=model(c),x=pick(m.hints,u.hint);
    const status=item=>{
      const d=exchange(c,'hints',item);
      if(d?.stale)return states.earlier;
      return d?.topic?d.decision==='ok'?'Potvrđeno':d.decision==='again'?'Dopuna':d.waiting?'Čeka pregled':d.reveal?'Traži trag':'Čeka odgovor':phase(item.turns);
    };
    const rail=card(between(smallTitle('Vježbe uz rad'),pill(String(m.hints.length)))+
      (m.hints.map((y,i)=>menuItem('hint-select',y.id,i+1,cut(y.question,64),nameOf(c,y.pid)+' · '+status(y),y===x&&!u.addHint,status(y)==='Potvrđeno')).join('')||blank('Još nema uputa.'))+
      row((c.teacher?b('hint-add','Nova vježba','Plus'):'')+flip(c)));
    if(c.teacher&&(!x||u.addHint))return split(newHint(c),rail);
    if(!x)return split(card(title('Upute korak po korak')+note('Kada mentor postavi pitanje, ovdje možeš zatražiti trag i pokazati primjenu na drugom mjestu.')),rail);
    const d=exchange(c,'hints',x);
    const visible=c.teacher?x.steps.length:x.revealed;
    const prompts=`<ol class="cc-hints">${x.steps.map((v,i)=>`<li class="${i<visible?'':'cc-hidden'}"><span>${i<visible?two(i+1):icon('LockKeyhole',15)}</span><div>${i<visible?h(v):'Trag '+(i+1)}</div></li>`).join('')}</ol>`;
    const next=!c.teacher&&visible<x.steps.length?row(b('reveal',visible?'Otkrij sljedeći trag':'Trebam mali trag','Lightbulb')+note('Otvoreno '+visible+' / '+x.steps.length)):'';
    const intro=card(between(eyebrow('01 · Polazni odlomak'),pill(nameOf(c,x.pid)))+title(x.question)+blockRef(c,x.pid,x.text,true,true)+prompts+next);
    if(d)return split(intro+card(between(eyebrow('02 · Primijeni drugdje'),pill(status(x)))+smallTitle(x.task)+
      sharedPanel(c,x,'hint',d)),rail);
    const choices=listOf(c,x.pid);
    const pid=[u.hintPlace?.[x.id],x.turns.at(-1)?.target,c.demo?'k':'',first(c)].find(v=>Object.hasOwn(choices,v))||Object.keys(choices)[0];
    const transfer=canSend(c,x.turns)?(pid?selectBox('target','Drugi odlomak',choices,pid)+
      `<div id="cc-preview" class="d-quote cc-prose">${h(paragraph(c,pid)?.text||'')}</div>`+
      input('answer','Kako se uputa ovdje primjenjuje?','Opiši što bi promijenio i zašto.',u.transferDrafts?.[x.id]||'')+
      row(actionBtn('hint-submit','Predaj primjer','Send')+note('Rad ostaje neizmijenjen.')):blank('Dodaj drugi odlomak prije primjene.')):'';
    return split(intro+card(between(eyebrow('02 · Primijeni drugdje'),pill(phase(x.turns)))+smallTitle(x.task)+trail(c,x.turns)+transfer+reviewArea(c,x.turns,'hint',x.turns.at(-1)?.target||x.pid)),rail)
  }
  registerScreen('hints',renderHints,(c,cmd,id,el,event)=>{
    const m=model(c),u=ui(c),x=pick(m.hints,u.hint);
    if(cmd==='hint-select'){u.hint=id;u.addHint=false;focusBlock(c,pick(m.hints,id)?.pid);return refreshPractice(c,event,'.cc-choice[aria-pressed=true]')}
    if(cmd==='hint-add'||cmd==='hint-cancel'){
      if(cmd==='hint-cancel')delete u.hintForm;
      u.addHint=cmd==='hint-add'&&c.teacher;
      if(!u.addHint&&!m.hints.length)return c.go('map');
      return refreshPractice(c,event,u.addHint?'#cc-anchor':'[data-do=cc-hint-add]')
    }
    if(cmd==='hint-create'&&c.teacher){
      const pid=read(c,'anchor'),question=read(c,'prompt'),steps=[1,2,3].map(i=>read(c,'hint-'+i)).filter(Boolean),task=read(c,'transfer');
      if(!question||!pid)return msg(c,'Odaberi odlomak i postavi pitanje.','prompt');
      if(!steps.length)return msg(c,'Dodaj barem jedan trag.','hint-1');
      if(!task)return msg(c,'Dodaj zadatak za primjenu upute.','transfer');
      const hint={id:c.uid(),pid,text:paragraph(c,pid)?.text||'',question,steps,task,revealed:0,turns:[]};
      if(live(c)){
        hint.version=c.version;
        if(exchange(c,'hints',hint).body.length>2000)return msg(c,'Skrati zadatak. U komentar stane do 2000 znakova.','transfer');
      }
      delete u.hintForm;
      m.hints.unshift(hint);u.hint=hint.id;u.addHint=false;
      return refreshPractice(c,event,'.cc-choice[aria-pressed=true]','Vježba je dodana.')
    }
    if(!x)return;
    if(live(c)&&['hint-invite','reveal','hint-accept','hint-return'].includes(cmd))return sendShared(c,x,'hint',cmd,id);
    if(cmd==='reveal'&&!c.teacher&&x.revealed<x.steps.length){x.revealed++;return c.refresh()}
    if(cmd==='hint-submit'&&canSend(c,x.turns)){
      const target=read(c,'target'),excerpt=paragraph(c,target)?.text,body=read(c,'answer');
      if(!target||target===x.pid||!excerpt)return msg(c,'Odaberi drugi odlomak.','target');
      if(body&&u.transferDrafts)delete u.transferDrafts[x.id];return submit(c,x.turns,body,{target,excerpt})
    }
    if(cmd==='hint-accept'||cmd==='hint-return')review(c,x.turns,cmd==='hint-accept')
  },c=>{
    const u=ui(c),x=pick(model(c).hints,u.hint),t=element(c,'target'),a=element(c,'answer');
    if(t&&x)t.onchange=()=>{(u.hintPlace??={})[x.id]=t.value;element(c,'preview').textContent=paragraph(c,t.value)?.text||''};
    if(a&&x)a.oninput=()=>{(u.transferDrafts??={})[x.id]=a.value}
    keepForm(c,'hintForm',['prompt','hint-1','hint-2','hint-3','transfer']);
    return listen(c,'hints');
  });


  function newPair(c){
    return card(between(title('Uključi komentora'),go('pair-cancel','Odustani','X'))+
      (paragraphs(c).length?
       selectBox('anchor','Dio rada',listOf(c),first(c))+
       input('partner','Ime komentora','Ime i prezime',model(c).partner,'text')+
       input('topic','O čemu želite dogovor?','Jedna odluka vezana uz ovaj odlomak.','','text')+
       input('lead','Mentorski prijedlog','Kako predlažete da se pitanje riješi?')+
       row(actionBtn('pair-create','Otvori raspravu','Users'))+note('U ovom primjeru uloge se izmjenjuju na uređaju.'):
       blank(live(c)?'Za raspravu s komentorom potreban je odlomak iz rada.':'Prvo dodaj odlomak u rad.',live(c))))
  }
  function pairWarning(c,p){
    if(!live(c)||!p)return '';
    const block=paragraph(c,p.pid);
    if(!block||block.kind!=='p'||!block.text.trim())return 'Odlomak je uklonjen.';
    if(!p.text?.trim())return 'Izvorni tekst odlomka nije sačuvan.';
    if(p.version!==undefined&&p.version!==c.version)return 'Rasprava se odnosi na drugu verziju rada.';
    return block.text!==p.text?'Odlomak je izmijenjen.':'';
  }
  function renderPair(c){
    const u=ui(c),m=model(c),p=pick(m.pairs,u.pair);
    const rail=card(between(smallTitle('Dogovori uz rad'),pill(String(m.pairs.length)))+
      (m.pairs.map((y,i)=>{
        const stale=pairWarning(c,y);
        const status=stale?states.earlier:y.final?'Dogovoreno':y.proposal?'Čeka potvrdu':'Otvoreno';
        return menuItem('pair',y.id,i+1,y.topic,nameOf(c,y.pid)+' · '+status,y===p&&!u.addPair,!stale&&!!y.final)
      }).join('')||blank('Još nema dogovora.'))+
      row((c.teacher?b('pair-add','Nova rasprava','Plus'):'')+flip(c)));

    if(c.teacher&&(!p||u.addPair))return split(newPair(c),rail);
    if(!p)return split(card(title('Zajednička uputa')+note('Kad mentori usklade preporuke, ovdje ćeš vidjeti dogovor.')),rail);
    const warning=pairWarning(c,p);
    const who=u.second?'second':'lead',name=k=>k==='lead'?c.mentor||'Mentor':p.partner;
    const people=['lead','second'].map(k=>`<div class="cc-person ${!warning&&c.teacher&&k===who?'cc-active':''}"><small>${k==='lead'?'Mentor':'Komentor'}</small><strong>${h(name(k))}</strong><p class="cc-prose">${h(p[k]||'Čeka se prijedlog.')}</p></div>`).join('');
    const change=k=>`<button type="button" aria-pressed="${who===k}" data-do="cc-side" ${attr(k)}>${k==='lead'?'Mentor':'Komentor'}</button>`;
    const lead=card(between(eyebrow('Usklađivanje preporuka'),pill(warning?states.earlier:p.final?'Dogovoreno':'Otvoreno',!warning&&!!p.final))+title(p.topic)+
      (warning?note(warning+' Rasprava ostaje privatna. Za aktualni tekst otvori novu raspravu.'):'')+
      blockRef(c,p.pid,p.text,false,true)+`<div class="cc-people">${people}</div>`+
      (p.clarify?conversation(c.author||'Student',p.clarify):'')+
      (p.notes.length?fold('Razmjena mišljenja · '+p.notes.length,p.notes.map(x=>conversation(name(x.author),x.text,x.date)).join(''),!p.final):''));
    let area='';
    if(warning){
      const history=p.final||p.proposal;
      return split(lead+(history?card(eyebrow(p.final?'Ranija zajednička uputa':'Raniji prijedlog')+
        quote(history)+note(p.final?[name('lead')+' i '+name('second'),p.date].filter(Boolean).join(' · '):name(p.author))):''),rail)
    }
    if(live(c)&&p.final?.length>2000){
      area=fold('Izvorna zajednička uputa',quote(p.final)+note(name('lead')+' i '+name('second')+' · '+p.date))+
        note('Skrati kopiju na najviše 2000 znakova. Izvorna uputa ostaje privatna i ne mijenja se. Student vidi komentar tek nakon slanja.')+
        field('cc-short','Kopija za komentar',p.final,'Sažmi dogovor za studenta.','area','maxlength="3000" aria-describedby="cc-count"')+
        '<small id="cc-count"></small>'+row(actionBtn('pair-comment','Prenesi uputu u komentar','Send'));
    }else if(p.final)area=eyebrow('Zajednička uputa')+quote(p.final)+note(name('lead')+' i '+name('second')+' · '+p.date)+
      (c.privateReview?note(c.comment?'Uputa je privatna. U komentar se prenosi samo tekst upute uz odabrani odlomak. Student ga vidi tek nakon slanja komentara.':'Uputa ostaje privatna u Studiju.'):'')+
      (c.comment?row(actionBtn('pair-comment','Prenesi uputu u komentar','Send')):p.read?pill('Student je pročitao dogovor',true):c.teacher?row(flip(c)):row(actionBtn('pair-read','Jasno mi je','Check')+go('jump','Otvori odlomak','ArrowUpRight',p.pid)));
    else if(c.teacher){
      area=between(smallTitle('Piše '+name(who)),`<div class="cc-pills">${change('lead')+change('second')}</div>`);
      if(!p.second)area+=who==='second'?input('view','Preporuka komentora','Opiši svoje viđenje.')+row(actionBtn('view','Dodaj preporuku','Plus')):row(b('other','Prijeđi u ulogu komentora','Users'));
      else if(!p.proposal)area+=input('consensus','Prijedlog zajedničke upute','Što točno student treba napraviti?')+row(actionBtn('propose','Zatraži potvrdu druge strane','Send'));
      else if(p.author===who)area+=quote(p.proposal)+note('Čeka se potvrda druge strane.')+row(b('other','Promijeni ulogu za potvrdu','Users'));
      else area+=eyebrow('Prijedlog · '+name(p.author))+quote(p.proposal)+input('objection','Napomena za doradu · po potrebi','Što još treba uskladiti?')+row(actionBtn('agree','Potvrdi dogovor','Check')+b('disagree','Vrati na doradu','RotateCcw'))
    } else area=smallTitle('Čeka se zajednička uputa')+note('Mentori još usklađuju preporuke.')+
      (p.clarify?'':input('clarify','Zatraži pojašnjenje','Što ti još nije jasno?')+row(actionBtn('clarify','Pitaj oba mentora','Send')));
    return split(lead+card(area),rail)
  }
  // The teacher plays both parts locally. Keep unsubmitted text out of saved notes
  // and separate by discussion and writer, even when both edit the same field.
  function rememberPairInput(c){
    const u=ui(c),p=pick(model(c).pairs,u.pair);
    const field=element(c,'view')||element(c,'consensus')||element(c,'objection')||element(c,'short');
    if(!p||!field||!c.teacher)return;
    const drafts=u.pairDrafts??=new WeakMap(),writer=field.id==='cc-short'?'short':u.second?'second':'lead';
    const byWriter=drafts.get(p)||{};
    if(byWriter[writer]?.id===field.id)restoreDraft(field,byWriter[writer]);
    if(writer==='short'){
      const count=element(c,'count');
      const update=()=>{
        const length=field.value.trim().length;
        count.textContent=length+' / 2000'+(length>2000?' · Skrati za još '+(length-2000)+'.':'');
        field.setAttribute('aria-invalid',String(!length||length>2000));
      };
      field.addEventListener('input',update);
      update();
    }
    const save=()=>{
      byWriter[writer]={id:field.id,...captureDraft(field)};
      drafts.set(p,byWriter);
    };
    field.addEventListener('input',save);
    field.addEventListener('blur',()=>{if(drafts.get(p)===byWriter)save()});
  }
  registerScreen('coMentor',renderPair,(c,cmd,id,el,event)=>{
    const u=ui(c),m=model(c),p=pick(m.pairs,u.pair),who=u.second?'second':'lead';
    if(cmd==='pair-open'&&live(c))return window.D30.host.mentors(read(c,'anchor')||p?.pid||first(c));
    if(cmd==='pair'){u.pair=id;u.addPair=false;focusBlock(c,pick(m.pairs,id)?.pid);return refreshPractice(c,event,'.cc-choice[aria-pressed=true]')}
    if(!c.teacher){
      if(cmd==='pair-read'&&p?.final){p.read=true;return c.refresh('Dogovor je pročitan.')}
      if(cmd==='clarify'&&p&&!p.final&&!p.clarify){
        const q=read(c,'clarify');if(!q)return msg(c,'Upiši pitanje.','clarify');
        p.clarify=q;c.refresh('Mentori vide pitanje u primjeru.')
      }
      return
    }
    if(cmd==='pair-add'||cmd==='pair-cancel'){
      if(cmd==='pair-cancel')delete u.pairForm;
      u.addPair=cmd==='pair-add';if(!u.addPair&&!p)return c.go('board');
      return refreshPractice(c,event,u.addPair?'#cc-anchor':'[data-do=cc-pair-add]')
    }
    if(cmd==='pair-create'){
      const partner=read(c,'partner'),pid=read(c,'anchor'),topic=read(c,'topic'),lead=read(c,'lead');
      if(!partner||partner===c.mentor)return msg(c,'Navedi drugu osobu kao komentora.','partner');
      if(!pid||!topic||!lead)return msg(c,'Odaberi ulomak i ispuni prijedlog.',''+(!topic?'topic':'lead'));
      const item={id:c.uid(),pid,topic,lead,partner,text:paragraph(c,pid)?.text||'',second:'',notes:[],final:'',proposal:'',author:'',clarify:''};
      if(live(c))item.version=c.version;
      delete u.pairForm;
      m.partner=partner;m.pairs.unshift(item);u.pair=item.id;u.addPair=false;u.second=true;
      return refreshPractice(c,event,'#cc-view',live(c)?'Prijedlog za drugog mentora spremljen je privatno.':'U primjeru sada piše komentor.')
    }
    const warning=pairWarning(c,p);
    if(warning)return c.toast(warning);
    if(cmd==='pair-comment'&&c.comment&&p?.final){
      if(paragraph(c,p.pid)?.text!==p.text)return c.toast('Odlomak se promijenio. Provjeri rad.');
      const body=live(c)&&p.final.length>2000?read(c,'short'):p.final;
      if(!body||body.length>2000)return msg(c,'Upiši od 1 do 2000 znakova za komentar.','short');
      return c.comment(p.pid,body);
    }
    if(!p||p.final)return;
    switch(cmd){
      case 'other':case 'side':u.second=cmd==='side'?id==='second':!u.second;return refreshSwitch(c,el);
      case 'view':
        if(!u.second||p.second)return;
        if(!read(c,'view'))return msg(c,'Napiši preporuku.','view');
        u.pairDrafts?.delete(p);
        p.second=read(c,'view');return c.refresh('Obje su preporuke uz odlomak.');
      case 'propose':
        if(!p.second||p.proposal)return;
        if(!read(c,'consensus'))return msg(c,'Predloži zajedničku uputu.','consensus');
        u.pairDrafts?.delete(p);
        p.proposal=read(c,'consensus');p.author=who;return c.refresh('Prijedlog čeka drugu stranu.');
      case 'agree':case 'disagree':
        if(!p.proposal||p.author===who)return;
        if(cmd==='disagree'&&!read(c,'objection'))return msg(c,'Objasni što treba uskladiti.','objection');
        u.pairDrafts?.delete(p);
        if(cmd==='agree'){p.final=p.proposal;p.date=time(c);return c.refresh(c.privateReview?'Uputa je potvrđena u privatnom pregledu.':'Student vidi zajedničku uputu.')}
        p.notes.push({author:p.author,text:p.proposal,date:time(c)},{author:who,text:read(c,'objection'),date:time(c)});
        p.proposal='';p.author='';return c.refresh('Oba mentora mogu predložiti novu uputu.')
    }
  },c=>{
    if(!c.privateReview)return;
    const restored=keepForm(c,'pairForm',['partner','topic','lead']);
    privateGuidance(c,'partner','Vježba je privatna. Pišeš oba prijedloga.',restored);
    rememberPairInput(c);
  });

  // One portfolio belongs to this local project. Other works are referenced by title only.
  function workNames(c){return [...new Set([c.title,...(c.workTitles||[]),...model(c).cards.map(x=>x.work)].filter(Boolean))]}
  function addCard(c){
    const u=ui(c),works=workNames(c),options=obj([...works.map((x,i)=>['work'+i,x]),['custom','Drugi rad…']]);
    return card(between(title('Novi osvrt'),go('card-cancel','Odustani','X'))+
      selectBox('work','Rad',options,'work0')+`<div id="cc-custom" hidden>${input('custom-title','Naslov rada','Upiši naslov.','','text')}</div>`+
      `<div id="cc-origin">${selectBox('anchor','Primjer iz rada · po izboru',{'':'Bez odlomka',...listOf(c)},u.origin||'')}</div>`+
      `<div class="d-grid">${selectBox('skill','Vještina',skills,'argument')+input('period','Razdoblje','Semestar ili datum',c.now().split(',')[0],'text')}</div>`+
      input('reflection','Što želim ponoviti u sljedećem radu?','Zabilježi svoj napredak ili jedan novi cilj.')+
      `<label class="cc-share"><input type="checkbox" id="cc-share">Prikaži i mentoru</label>`+
      row(actionBtn('card-save','Spremi osvrt','BookmarkPlus')))
  }
  function showCard(c,t){
    const u=ui(c);
    return `<article class="cc-record d-card d-stack">${between(eyebrow(t.period),pill(skills[t.skill]))}
    ${title(t.work)}${quote(t.text)}${t.pid?blockRef(c,t.pid,t.excerpt):''}
    ${t.feedback?conversation(c.mentor||'Mentor',t.feedback):''}
    ${c.teacher?(u.comment===t.id?input('feedback','Komentar mentora','Koji sljedeći korak predlažeš?',t.feedback)+row(actionBtn('card-post','Spremi komentar','Send',t.id)+go('card-stop','Odustani')):row(go('card-reply',t.feedback?'Uredi komentar':'Ostavi komentar','MessageSquareText',t.id))):
      between(note(t.shared?'Prikazano mentoru':'Samo u studentskom prikazu'),go('card-share',t.shared?'Sakrij od mentora':'Prikaži mentoru',t.shared?'EyeOff':'Eye',t.id))}
    </article>`
  }
  const sharedPortfolio=c=>c.privateReview&&!c.imported&&c.teacher&&window.D30.host?.portfolio;
  const portfolioPrivacy='Student odlučuje koje osvrte dijeli. Dijeljenje može opozvati.';
  function sharedCount(){
    const summary=window.D30.host.portfolioSummary?.();
    if(summary===null)return null;
    return summary?.available&&Number.isSafeInteger(summary.count)&&summary.count>=0?summary.count:undefined;
  }
  function mountPortfolio(c){
    // Only the number of shared reflections crosses into the workbook. Keep
    // active controls and focus in place when the teacher's access changes.
    const filter=c.root.querySelector('.cc-filter');
    const status=c.root.querySelector('.d-empty');
    const works=c.root.querySelector('.d-tag');
    const info=c.root.querySelector('.d-note');
    status.setAttribute('role','status');
    filter.setAttribute('aria-description',portfolioPrivacy);
    const update=()=>{
      const count=sharedCount();
      status.textContent=count===null?'Učitavanje podijeljenih osvrta…':
        count===undefined?'Podijeljeni osvrti trenutačno nisu dostupni.':
        count===0?'Nema podijeljenih osvrta.':'Za pregled odaberi Sve vještine.';
      // The number of distinct works cannot be inferred from a positive count.
      works.hidden=count!==0;
      works.textContent=count===0?'Radova · 0':'';
      filter.querySelector('b').textContent=count??'–';
      filter.title=count===0?'Osvježi podijeljene osvrte':'Otvori podijeljene osvrte';
      info.textContent=count===0?'Ovdje su osvrti koje student želi pokazati.':portfolioPrivacy;
    };
    // The host invalidates pending requests while hidden and fetches on return.
    const refresh=()=>window.D30.host.requestPortfolioSummary?.();
    window.addEventListener('studio-portfolio-summary',update);
    document.addEventListener('visibilitychange',refresh);
    update();
    refresh();
    return ()=>{
      document.removeEventListener('visibilitychange',refresh);
      window.removeEventListener('studio-portfolio-summary',update);
    };
  }
  function renderPortfolio(c){
    // Never use private practice cards to fill a live teacher's portfolio.
    const shared=sharedPortfolio(c);
    const u=ui(c),m=model(c);
    if(c.args?.block&&u.lastArgs!==c.args&&!c.teacher){u.origin=c.args.block;u.addCard=true;u.lastArgs=c.args}
    const all=shared?[]:m.cards.filter(t=>!c.teacher||t.shared),works=[...new Set(all.map(t=>t.work))];
    const bySkill=Object.entries(skills).filter(([id])=>all.some(t=>t.skill===id));
    const filter=bySkill.some(([s])=>s===u.skill)?u.skill:'';
    const list=filter?all.filter(t=>t.skill===filter):all;
    const action=(id,key,name,n)=>`<button type="button" class="cc-filter" data-do="cc-${id}" ${attr(key)} aria-pressed="${filter===key}"><span>${h(name)}</span><b>${n}</b></button>`;
    const panel=card(between(eyebrow('Osvrti po vještini'),pill(shared?'':'Radova · '+works.length))+
      `<div class="cc-filters">${action('filter','','Sve vještine',shared?'–':all.length)+bySkill.map(([k,label])=>action('filter',k,label,all.filter(x=>x.skill===k).length)).join('')}</div>`+
      note(c.teacher?'Ovdje su osvrti koje student želi pokazati.':'Portfelj se čuva uz ovaj rad na uređaju. Drugi rad možeš povezati naslovom.')+row(flip(c)));
    const main=(!c.teacher&&u.addCard?addCard(c):between(smallTitle(c.teacher?'Podijeljeni osvrti':'Moji osvrti'),c.teacher?'':actionBtn('card-add','Novi osvrt','Plus')))+
      (list.length?`<div class="cc-timeline">${list.map(t=>showCard(c,t)).join('')}</div>`:blank(shared?'':c.teacher?'Nema podijeljenih osvrta.':'Zabilježi prvi osvrt o radu.'));
    return split(main,panel)
  }
  registerScreen('portfolio',renderPortfolio,(c,cmd,id,el)=>{
    if(sharedPortfolio(c)){
      if(cmd==='filter'&&sharedCount()===0)return window.D30.host.requestPortfolioSummary?.();
      if(cmd==='portfolio-open'||cmd==='filter')window.D30.host.portfolio(el);
      return;
    }
    const m=model(c),u=ui(c),t=m.cards.find(y=>y.id===id);
    if(cmd==='filter'){u.skill=id;return c.refresh()}
    if(c.teacher){
      if(cmd==='card-stop'){u.comment='';return c.refresh()}
      if(!t?.shared)return;
      if(cmd==='card-reply'){u.comment=id;return c.refresh()}
      if(cmd==='card-post'){
        if(!read(c,'feedback'))return msg(c,'Napiši komentar.','feedback');
        t.feedback=read(c,'feedback');u.comment='';return c.refresh('Komentar je spremljen.')
      }
      return
    }
    if(cmd==='card-add'||cmd==='card-cancel'){u.origin='';u.addCard=cmd==='card-add';return c.refresh()}
    if(cmd==='card-share'&&t){t.shared=!t.shared;return c.refresh(t.shared?'Osvrt je prikazan mentoru.':'Osvrt je skriven od mentora.')}
    if(cmd==='card-save'){
      const key=read(c,'work'),work=key==='custom'?read(c,'custom-title'):workNames(c)[Number(key.slice(4))],pid=key==='work0'?read(c,'anchor'):'';
      const text=read(c,'reflection'),period=read(c,'period');
      if(!work)return msg(c,'Unesi naslov rada.','custom-title');
      if(!period||!text)return msg(c,'Unesi razdoblje i napiši osvrt.',period?'reflection':'period');
      m.cards.unshift(newCard(c.uid(),work,period,read(c,'skill'),text,checked(c,'share'),pid,paragraph(c,pid)?.text||''));
      u.addCard=false;u.skill='';u.origin='';c.refresh('Osvrt je spremljen u portfelj.')
    }
  },c=>{
    if(sharedPortfolio(c))return mountPortfolio(c);
    const v=element(c,'work');if(v)v.onchange=()=>{element(c,'custom').hidden=v.value!=='custom';element(c,'origin').hidden=v.value!=='work0'}
  });
})();
