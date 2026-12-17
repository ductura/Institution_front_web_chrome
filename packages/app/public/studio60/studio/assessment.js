/* Ductura · structured review tools. Only the two human roles make assessments.
   Unsigned simulations. The blind view is a display filter, not an access boundary. */
(() => {
  'use strict';
  const {register,h,icon,button,field,select} = window.D30;
  const levels = {revisit:'Dopuniti',partial:'Djelomično',met:'Ispunjeno'};
  const titles = [
    ['Metoda i uzorak','Može li čitatelj utvrditi tko je sudjelovao i na koga se nalazi odnose?', ['g','i']],
    ['Istraživačko pitanje','Povezuje li pitanje ono što se istražuje s onime što se mjeri?', ['b','h']],
    ['Pojmovi i izvori','Jesu li ključni pojmovi definirani i potkrijepljeni izvorom?', ['d','s']],
    ['Tumačenje nalaza','Može li se iz prikazanih podataka provjeriti svaka usporedba?', ['j','l']],
    ['Zaključak','Razlikuje li se povezanost od uzroka u završnom odgovoru?', ['n']]
  ];
  const short=(s,n=72)=>String(s).length<=n?String(s):String(s).slice(0,n-1).trimEnd()+'…';
  const para=c=>c.blocks.filter(b=>b.text?.trim()&&!/^h[1-6]$/.test(b.kind));
  const read=(c,id)=>(c.root.querySelector('#as-'+id)?.value||'').trim();
  const idAttr=id=>'data-id="'+h(id)+'"';
  const escLines=s=>'<div class="as-text">'+h(s||'')+'</div>';
  const badge=(s,i='')=>'<span class="d-tag as-badge">'+(i?icon(i,14):'')+h(s)+'</span>';
  const empty=s=>'<div class="d-empty">'+h(s)+'</div>';
  const small=s=>'<p class="d-note">'+h(s)+'</p>';
  const criteria=(c,title,desc,ids=[])=>({id:'c'+c.uid(),title,desc,links:ids.map(id=>para(c).find(x=>x.id===id)).filter(Boolean).map(b=>({id:b.id,quote:b.text})),history:[],answers:{}});
  function state(c){
    return c.data.assessment??={
      id:'a'+c.uid(),criteria:titles.map(([name,desc,ids])=>criteria(c,name,desc,c.demo?ids:[])),
      blind:{code:'R-'+c.uid().slice(0,4).toUpperCase(),notes:[]},
      peers:[],published:[],publishedId:''
    };
  }
  function ui(c){
    const a=state(c);
    if(c.ui.asData?.id!==a.id)c.ui.asData={id:a.id,drafts:{},picked:'',peer:0};
    return c.ui.asData;
  }
  const who=c=>c.teacher?'mentor':'student';
  const active=c=>state(c).criteria.find(k=>k.id===ui(c).picked)||state(c).criteria[0];
  const which=c=>active(c).id+'-'+who(c)+'-'+active(c).history.length;
  const draft=c=>ui(c).drafts[which(c)]??={};
  const err=(c,msg)=>c.toast(msg);
  const scope=c=>c.root;
  function paragraphSelect(c,id,label,selected){
    const blocks=para(c);
    return select('as-'+id,label,Object.fromEntries(blocks.map((b,i)=>[b.id,(i+1)+' · '+short(b.heading||'Rad',20)+' — '+short(b.text,58)])),selected||blocks[0]?.id||'');
  }
  // The host provides only conversations started by this mentor. Student answers
  // are read on demand so deletion or correction also updates past comparisons.
  // Never write a conversation, a reply draft or a student's level into k.answers.
  const realReview=c=>c.privateReview&&c.teacher&&!c.imported;
  const discussion=c=>realReview(c)&&window.D30.host.discussion?.();
  const canSend=c=>discussion(c)?.available&&!discussion(c).submitted;
  // The host polls comments across the whole work. A comment's anchor revision
  // is an editor revision, not the ordinal of the submission shown in Studio.
  const edition=c=>'Inačica rada: '+(c.version||'Radni nacrt');
  const exampleHeader=c=>'Mjerila i primjeri\n'+edition(c)+'\n';
  const topics=(c,kind)=>(discussion(c)?.topics||[]).filter(t=>{
    if(t.kind!==kind)return false;
    const line=t.body.split('\n',4)[kind==='rubric'?3:1]||'';
    // Unlabelled invitations predate edition scoping and belong only to the draft.
    return line.startsWith('Inačica rada:')?line===edition(c):!c.version;
  });
  const assessmentKey=(k,round)=>('Kriteriji i procjene\nKriterij: '+k.title+'\nKrug: '+round+'\n').normalize('NFC');
  const forCriterion=(c,k,round=k.history.length+1)=>topics(c,'rubric')
    .filter(t=>t.body.startsWith(assessmentKey(k,round))).sort((a,b)=>a.number-b.number);
  const lockedCriterion=(c,k)=>Object.keys(k.answers).length>0||realReview(c)&&forCriterion(c,k).length>0;
  const selfLevel=reply=>reply.role==='student'&&Object.keys(levels).find(key=>reply.body.split('\n')[0].trim()==='Samoprocjena: '+levels[key]);
  function comparison(c,k,round){
    if(!realReview(c))return k.answers;
    const mentor=k.answers.mentor;
    if(!mentor)return {};
    for(const topic of forCriterion(c,k,round).slice().reverse()){
      const response=topic.replies.findLast(selfLevel);
      if(!response)continue;
      return {mentor,student:{level:selfLevel(response),note:response.body.split('\n').slice(1).join('\n').trim(),
        at:'Razgovor '+topic.number,version:c.version||'Radni nacrt'}};
    }
    return {mentor};
  }
  function blocked(c){
    if(discussion(c)?.submitted)return small('Rad je predan. Za odgovor studenta najprije vrati rad na doradu.');
    if(!discussion(c)?.available)return small('Razgovor trenutačno nije dostupan.');
    if(!para(c).length)return small('Za komentar je potreban odlomak rada.');
    return '';
  }
  function conversation(c,t,k){
    const u=ui(c),level=k?.answers.mentor?.level;
    const waiting=k&&!level;
    const replies=waiting?small('Nakon svoje procjene ovdje možeš vidjeti odgovore studenta.'):
      t.replies.map(r=>'<div class="as-entry"><span class="d-kicker">'+(r.role==='student'?'Student':'Mentor')+'</span>'+escLines(r.body)+'</div>').join('');
    const share=level&&t.replies.some(selfLevel)&&!t.replies.some(r=>r.role==='teacher'&&r.body==='Procjena mentora: '+levels[level]);
    const compose=!waiting&&!t.closed&&canSend(c);
    return `<section class="d-card d-stack"><div class="d-between">${badge('Razgovor '+t.number,'MessageCircle')}${t.closed?badge('Zatvoreno'):''}</div>
      ${t.quote?'<div class="d-quote">'+h(t.quote)+'</div>':''}${escLines(t.body)}
      ${para(c).some(b=>b.id===t.block)?button('as-jump','Otvori u radu','ArrowUpRight','quiet',idAttr(t.block)):''}
      ${replies||small('Još nema odgovora.')}
      ${compose&&share?small('Možeš podijeliti samo svoju razinu. Privatno obrazloženje ostaje u Studiju.')+button('as-discussion-level','Pregledaj procjenu za studenta','Send','soft',idAttr(t.number)):''}
      ${compose?field('as-reply-'+t.number,'Poruka studentu',u.replies?.[t.number]||'','Napiši odgovor','area','maxlength="2000" data-as-topic="'+t.number+'"')+
        button('as-discussion-answer','Pregledaj odgovor','Send','soft',idAttr(t.number)):''}</section>`;
  }
  function rubricDiscussion(c,k){
    if(!realReview(c))return '';
    const threads=forCriterion(c,k),u=ui(c);
    const reason=blocked(c);
    // A locked submission with no conversation explains the next step alongside the rating.
    if(reason&&!threads.length&&(!k.answers.mentor||discussion(c)?.submitted))return '';
    const invite=reason||(!threads.some(t=>!t.closed)?`<section class="d-card d-stack">
      <h3>Samoprocjena studenta</h3>${paragraphSelect(c,'rubric-block','Odlomak za komentar',u.rubricBlock||k.links[0]?.id||c.selected)}
      ${small('Poziv sadrži kriterij, broj kruga i inačicu rada. Za povezivanje odgovora zadrži prva četiri retka. Tvoja procjena i bilješke ostaju privatne.')}
      ${button('as-discussion-invite','Pozovi na samoprocjenu','Send','soft')}</section>`:'');
    return invite+threads.map(t=>conversation(c,t,k)).join('');
  }
  const inviteHint=c=>blocked(c)||small('Odaberi kriterij i odlomak za poziv na samoprocjenu. Usporedba se prikazuje nakon tvoje potvrde i odgovora studenta.');
  function assessmentInfo(c){
    if(!realReview(c))return;
    // Keep an unfinished criterion or response intact while the teacher reads the guidance.
    c.root.querySelector('#as-info')?.remove();
    c.root.insertAdjacentHTML('afterbegin',`<section id="as-info" tabindex="-1" aria-labelledby="as-info-title" class="d-card d-stack">
      <div class="d-between"><h2 id="as-info-title">Privatnost i samoprocjena</h2>${button('as-close-info','Zatvori','X','quiet')}</div>
      ${small('Tvoja procjena i obrazloženje ostaju privatni. Nakon samoprocjene studenta možeš zasebno podijeliti svoju razinu u komentaru.')}
      ${inviteHint(c)}</section>`);
    c.root.querySelector('#as-info').focus();
  }
  function exampleComposer(c,s,x){
    if(!realReview(c))return '';
    const u=ui(c),index=s.samples.indexOf(x);
    if(u.example?.set!==s.id||u.example?.index!==index)return canSend(c)&&para(c).length?
      button('as-discussion-share','Podijeli primjer','Send','soft',idAttr(index)):'';
    if(blocked(c))return '';
    return `<section class="d-card d-stack">${paragraphSelect(c,'example-block','Odlomak za komentar',u.example.block)}
      ${field('as-example-message','Primjer i mjerilo za studenta',u.example.body,'','area','maxlength="2000"')}
      ${small('Provjeri primjer i ukloni osobne podatke. U komentar se prenosi ovaj tekst s naslovom „Mjerila i primjeri” i inačicom rada.')}
      <div class="d-row">${button('as-discussion-example','Pregledaj komentar','Send','primary',idAttr(index))}${button('as-discussion-cancel','Odustani','','quiet')}</div></section>`;
  }
  function exchange(c,cmd,id,kind){
    if(!realReview(c)||!canSend(c))return;
    const u=ui(c),k=kind==='rubric'?active(c):null;
    const initial=(fieldName,body)=>{
      const block=para(c).find(b=>b.id===read(c,fieldName));
      if(!block)return err(c,'Odaberi odlomak.');
      if(body.length>2000)return err(c,'Skrati komentar s naslovom na najviše 2000 znakova.');
      return c.comment(block.id,body);
    };
    if(k&&cmd==='as-discussion-invite'){
      if(forCriterion(c,k).some(t=>!t.closed))return;
      return initial('rubric-block',assessmentKey(k,k.history.length+1)+edition(c)+'\n'+k.desc+'\n\nOdaberi razinu i obrazloži samoprocjenu.');
    }
    if(!k){
      const s=selectedSet(c),x=s.samples[+id];
      if(cmd==='as-discussion-cancel'){u.example=null;return c.refresh()}
      if(x&&cmd==='as-discussion-share'){
        const item=s.items.find(i=>i.title===x.criterion);
        if(!item)return;
        u.example={index:+id,set:s.id,block:c.selected,body:'Kriterij: '+item.title+'\n'+item.desc+'\n\n'+reviewTypes[x.kind]+'\n'+x.label+'\n„'+x.text+'”\n'+x.why+'\n\nŠto iz ovog primjera možeš primijeniti u radu?'};
        c.refresh();c.root.querySelector('#as-example-message')?.focus();return;
      }
      if(x&&cmd==='as-discussion-example'&&u.example?.set===s.id&&u.example.index===+id){
        const body=read(c,'example-message');
        if(!body)return err(c,'Upiši primjer za studenta.');
        return initial('example-block',exampleHeader(c)+body);
      }
    }
    const topic=(k?forCriterion(c,k):topics(c,kind)).find(t=>t.number===+id);
    if(!topic||topic.closed||k&&!k.answers.mentor)return;
    if(cmd==='as-discussion-level'&&k&&topic.replies.some(selfLevel)){
      return window.D30.host.reply(topic,'Procjena mentora: '+levels[k.answers.mentor.level]);
    }
    if(cmd==='as-discussion-answer'){
      const body=read(c,'reply-'+topic.number);
      if(!body)return err(c,'Upiši odgovor za studenta.');
      return window.D30.host.reply(topic,body);
    }
  }
  // The host can deliver a first paragraph while these tools are still open.
  // Leave active controls, forms and the privacy panel untouched.
  const passive=c=>realReview(c)&&!c.root.matches(':focus-within')&&!c.root.querySelector('#as-info');
  function bindRubricBlock(c){
    const picker=c.root.querySelector('#as-rubric-block');
    if(picker)picker.onchange=()=>{ui(c).rubricBlock=picker.value};
  }
  function listen(c,kind){
    if(!realReview(c))return;
    const u=ui(c);
    if(kind==='standards'?u.stdForm:u.form||u.link)return;
    c.root.querySelectorAll('[data-as-topic]').forEach(input=>input.oninput=()=>{
      (u.replies??={})[input.dataset.asTopic]=input.value;
    });
    bindRubricBlock(c);
    const message=c.root.querySelector('#as-example-message');
    if(message){
      const select=c.root.querySelector('#as-example-block');
      select.onchange=()=>{u.example.block=select.value};
      message.oninput=()=>{u.example.body=message.value};
    }
    const snapshot=()=>JSON.stringify([discussion(c)?.available,discussion(c)?.submitted,topics(c,kind)]);
    const oldCounts=new Map(topics(c,kind).map(t=>[t.number,t.count]));
    const before=snapshot(),update=()=>{
      if(before===snapshot())return;
      // Preserve the live textarea even when an edit has not fired input yet.
      const current=c.root.querySelector('textarea:focus,select:focus,input[name="as-rating"]:focus');
      if(current?.dataset.asTopic)(u.replies??={})[current.dataset.asTopic]=current.value;
      if(current?.id==='as-example-message'&&u.example)u.example.body=current.value;
      if(current?.id==='as-explain')draft(c).note=current.value;
      for(const t of topics(c,kind)){
        if(kind==='standards'&&!oldCounts.has(t.number)&&u.example&&t.body===exampleHeader(c)+u.example.body.trim())u.example=null;
        if(t.count===oldCounts.get(t.number))continue;
        const last=t.replies.at(-1);
        if(last?.role==='teacher'&&last.body===u.replies?.[t.number]?.trim())delete u.replies[t.number];
      }
      const info=c.root.querySelector('#as-info');
      c.refresh();
      if(info)assessmentInfo(c);
      if(!current)return;
      const next=current.id?c.root.querySelector('#'+current.id):
        [...c.root.querySelectorAll('input[name="as-rating"]')].find(x=>x.value===current.value);
      if(!next||next.value!==current.value)return;
      next.focus({preventScroll:true});
      if(!next.matches('textarea'))return;
      next.setSelectionRange(current.selectionStart,current.selectionEnd,current.selectionDirection);
      next.scrollTop=current.scrollTop;
    };
    window.addEventListener('studio-discussion',update);
    return ()=>window.removeEventListener('studio-discussion',update);
  }
  // Keep the new criterion separate from edits to each criterion and round.
  const criterionKey=c=>ui(c).form==='new'?'new':which(c);
  const showCriterion=c=>realReview(c)?c.redraw():c.refresh();
  function pickCriterion(c,key){
    const u=ui(c);u.picked=key;u.rubricBlock='';u.form='';u.confirm='';u.link=false;
  }
  function status(k,role,c){
    if(realReview(c)){
      const threads=forCriterion(c,k);
      if(threads.some(t=>t.replies.some(selfLevel)))return k.answers.mentor?'Usporedba':'Samoprocjena primljena';
      if(threads.some(t=>!t.closed))return 'Čeka samoprocjenu';
    }
    if(c.privateReview&&k.answers[role])return 'Privatna procjena';
    if(k.answers.student&&k.answers.mentor)return 'Usporedba';
    return k.answers[role]?'Predano':'Otvoreno'
  }
  function compare(k,answers=k.answers){
    return '<div class="as-compare">'+['student','mentor'].map(role=>{
      const r=answers[role];if(!r)return '';
      return `<section><div class="d-kicker">${role==='student'?'Student':'Mentor'}</div><h3>${h(levels[r.level])}</h3>
        ${r.note?escLines(r.note):small('Bez dodatne bilješke.')}<div class="d-note">${h(r.at)} · ${h(r.version)}</div></section>`
    }).join('')+'</div>'
  }
  const nextRound=()=>button('as-round','Otvori novi krug','RefreshCcw','soft');
  function evaluation(c,k,answers){
    const a=answers[who(c)],both=answers.student&&answers.mentor;
    const past=k.history.length?`<details><summary>${c.privateReview?'Prethodne procjene':'Prethodne usporedbe'} · ${k.history.length}</summary>${k.history.map((v,i)=>`<h3>${i+1}. krug · ${h(v.title)}</h3>${small(v.desc)}${compare(k,comparison(c,v,i+1))}`).join('')}</details>`:'';
    const intro=`<div class="d-between"><span class="d-kicker">${k.history.length+1}. krug</span>${icon(both?'Columns2':'ClipboardPenLine',20)}</div>`;
    if(both)return `<aside class="d-card d-stack">${intro}<h2>Usporedba procjena</h2>${compare(k,answers)}
      ${small(realReview(c)?'Usporedba prikazuje posljednju samoprocjenu iz komentara i tvoju privatnu procjenu.':'Procjene su unijeli student i mentor. Svaka se odnosi na svoj trenutak pregleda.')}
      ${c.teacher?nextRound():''}${past}</aside>`;
    const submitted=discussion(c)?.submitted&&!forCriterion(c,k).length;
    const privacy=submitted?'Privatna procjena. Za odgovor studenta vrati rad na doradu.':
      'Privatno u Studiju. Službena procjena je u Alatima aplikacije.';
    if(a)return `<aside class="d-card d-stack">${intro}<h2>${h(levels[a.level])}</h2>${escLines(a.note)}
      ${small(c.privateReview?privacy:'Tvoja je procjena predana. Druga će biti vidljiva kad obje strane potvrde ovaj kriterij.')}
      ${c.privateReview&&!realReview(c)?nextRound():button('as-toggle',c.teacher?'Isprobaj kao student':'Isprobaj kao mentor','UserRound','soft')}${past}</aside>`;
    const info=c.privateReview&&!realReview(c)?'Ova procjena ostaje privatna.':'Usporedba se prikazuje tek nakon obje potvrde za ovaj kriterij.';
    const d=draft(c);
    return `<aside class="d-card d-stack">${intro}<h2>${c.teacher?'Tvoja procjena':'Samoprocjena'}</h2>
      <div class="as-choices">${Object.entries(levels).map(([v,label])=>`<label class="as-choice"><input type="radio" name="as-rating" value="${v}" ${d.level===v?'checked':''}><span>${label}</span></label>`).join('')}</div>
      ${field('as-explain','Obrazloženje',d.note||'','Na čemu temeljiš ovu procjenu?','area','maxlength="2000"')}
      ${button('as-submit',c.teacher?'Potvrdi procjenu':'Predaj samoprocjenu','Check','primary','aria-describedby="as-rating-info"')}
      <div class="d-note" id="as-rating-info"><span class="as-rating-intro">${icon('LockKeyhole',15)} ${info}</span>${realReview(c)?
        `<span class="as-rating-privacy">${icon('LockKeyhole',15)} Privatna procjena. Usporedba nakon obje potvrde.</span>`:''}</div>${past}</aside>`;
  }
  const linkButton=()=>button('as-link','Poveži odlomak','Plus','soft');
  function firstRubricText(c,next){
    if(!realReview(c)||ui(c).form||ui(c).link||next&&next.key!==c.key)return false;
    if(passive(c))return true;
    // A teacher can already be typing a rating when the first paragraph arrives.
    // Add just the missing controls without replacing the live input or its selection.
    const row=c.root.querySelector('[data-as-links]'),k=active(c);
    if(!row||c.blocks.length||!next||!para(next).length||lockedCriterion(c,k))return false;
    c.blocks=next.blocks;
    row.insertAdjacentHTML('beforeend',linkButton());
    if(canSend(c)){
      const hint=c.root.querySelector('#as-info > p:last-child');
      if(hint)hint.outerHTML=inviteHint(c);
      row.closest('section').parentElement.insertAdjacentHTML('beforeend',rubricDiscussion(c,k));
      bindRubricBlock(c);
    }
    return false;
  }
  function rubric(c){
    const a=state(c),u=ui(c),role=who(c);
    if(c.args?.block&&u.lastArgs!==c.args){
      const target=a.criteria.find(k=>k.links.some(x=>x.id===c.args.block));
      if(target)pickCriterion(c,target.id);
      u.lastArgs=c.args;
    }
    const k=active(c),locked=lockedCriterion(c,k);
    const total=a.criteria.length,done=a.criteria.filter(x=>x.answers[role]).length;
    const editing=u.form==='edit',spec=(realReview(c)&&u.criterionDrafts?.get(criterionKey(c)))||(editing?k:null);
    const left=`<aside class="d-card d-stack as-rail"><div class="d-between"><h3>Kriteriji</h3><span class="d-note">${done} / ${total} ${realReview(c)&&done?'procijenjeno':'predano'}</span></div>
      <div class="as-steps" aria-hidden="true">${a.criteria.map(x=>`<i class="${x.answers[role]?'complete':''}"></i>`).join('')}</div>
      <div class="as-rail-list">${a.criteria.map((x,i)=>`<button type="button" class="as-nav" data-do="as-pick" ${idAttr(x.id)} aria-pressed="${x.id===k.id&&!u.form}"><span class="as-number">${String(i+1).padStart(2,'0')}</span><span>${h(x.title)}<small>${h(status(x,role,c))} · Odlomci ${x.links.length}</small></span>${icon(x.answers[role]?'CircleCheck':'ChevronRight',16)}</button>`).join('')}</div>
      <div class="as-mobile-select">${select('as-choose','Prikaži kriterij',Object.fromEntries(a.criteria.map((x,i)=>[x.id,(i+1)+'. '+x.title+' · '+status(x,role,c)])),k.id)}</div>
      <div class="d-row">${c.teacher?button('as-new','Novi kriterij','Plus','soft'):''}${button('as-go-standards','Standardi','BookMarked','quiet')}</div></aside>`;
    if(c.teacher&&u.form&&(u.form==='new'||!locked))return `<div class="as-rubric">${left}<section class="d-card d-stack as-wide"><h2>${editing?'Uredi kriterij':'Novi kriterij'}</h2>
      ${field('as-title','Naziv kriterija',spec?.title||'','Npr. Valjanost mjerenja','text','maxlength="90"')}
      ${field('as-desc','Što treba provjeriti?',spec?.desc||'','Kako student pokazuje da je kriterij ispunjen?','area','maxlength="750"')}
      <div class="d-row">${button('as-save-criterion','Spremi kriterij','Check','primary')}${button('as-cancel','Odustani','','quiet')}</div></section></div>`;
    const list=para(c),focus=list.find(x=>x.id===c.args?.block)||list.find(x=>x.id===c.selected)||list[0];
    const canLink=c.teacher&&!locked;
    const answers=comparison(c,k,k.history.length+1);
    // The extra action moves to the teacher menu at mount, with an inline fallback.
    const lockNotice=realReview(c)&&answers.mentor&&!answers.student
      ?`<p class="d-note as-lock">Nakon prve potvrde kriterij i poveznice ostaju zaključani do sljedećeg kruga.<button type="button" data-do="as-round" data-close-menu title="U novom krugu možeš ponovno uređivati kriterij i poveznice.">${icon('RefreshCcw',17)} Otvori novi krug</button></p>`
      :small(realReview(c)?'Nakon slanja poziva ili potvrde procjene kriterij i poveznice ostaju zaključani do sljedećeg kruga.':'Nakon prve potvrde kriterij i poveznice ostaju zaključani do sljedećeg kruga.');
    const attach=canLink&&u.link&&list.length?`<div class="d-card d-stack">${paragraphSelect(c,'paragraph','Odaberi odlomak',focus?.id)}
      <div id="as-clip" class="d-quote">${h(focus?.text||'')}</div><div class="d-row">${button('as-add-link','Poveži','Link2','primary')}${button('as-cancel','Odustani','','quiet')}</div></div>`:'';
    const passages=k.links.map((x,i)=>{
      const b=list.find(y=>y.id===x.id);
      return `<div class="as-passage"><div class="d-between"><span class="as-index">${b?h(b.heading||'Rad')+' · '+String(list.indexOf(b)+1).padStart(2,'0'):'Odlomak je uklonjen'}</span>
      ${canLink?button('as-detach','Odvoji','Unlink2','quiet',idAttr(i)):''}</div>
      <div class="as-citation">${h(b?.text||x.quote)}</div>
      ${b&&x.quote!==b.text?'<details><summary>Odlomak se promijenio</summary>'+escLines(x.quote)+'</details>':''}
      ${b?button('as-jump','Otvori u radu','ArrowUpRight','quiet',idAttr(x.id)):''}</div>`;
    }).join('');
    return `<div class="as-rubric">${left}<div class="d-stack">
      <section class="d-card d-stack"><div class="d-between"><span class="d-kicker">Kriterij ${a.criteria.indexOf(k)+1}</span>${canLink?button('as-edit','Uredi','PenLine','quiet'):''}</div>
      <h2>${h(k.title)}</h2>${escLines(k.desc)}
      <div class="d-between" data-as-links><span class="d-note">Povezani odlomci · ${k.links.length}</span>${canLink&&list.length&&!u.link?linkButton():''}</div>
      ${c.teacher&&locked?lockNotice:''}</section>
      ${attach}${passages?'<section class="d-paper as-read">'+passages+'</section>':empty('Nema povezanih odlomaka za ovaj kriterij.')}${rubricDiscussion(c,k)}</div>${evaluation(c,k,answers)}</div>`;
  }
  function rubricAction(c,cmd,el){
    const a=state(c),u=ui(c),k=active(c),id=el.dataset.id,canEdit=c.teacher&&!lockedCriterion(c,k);
    if(cmd.startsWith('as-discussion-'))return exchange(c,cmd,id,'rubric');
    switch(cmd){
      case 'as-assessment-info':return assessmentInfo(c);
      case 'as-close-info':
        c.root.querySelector('#as-info')?.remove();
        return c.root.closest('.d30')?.querySelector('[data-sys=teacher]')?.focus();
      case 'as-pick':{
        const keyboard=realReview(c)&&el.matches?.(':focus-visible');
        pickCriterion(c,id);showCriterion(c);
        if(keyboard)c.root.querySelector('.as-nav[aria-pressed=true]')?.focus({preventScroll:true});
        return
      }
      case 'as-cancel':
        if(u.form)u.criterionDrafts?.delete(criterionKey(c));
        pickCriterion(c,k.id);return showCriterion(c);
      case 'as-go-standards':return c.go('standards');
      case 'as-toggle':return c.toggleRole();
      case 'as-new':if(c.teacher){u.form='new';u.link=false;showCriterion(c)}return;
      case 'as-edit':if(canEdit){u.form='edit';showCriterion(c)}return;
      case 'as-save-criterion':{
        if(!c.teacher)return;
        const title=read(c,'title'),desc=read(c,'desc');
        if(!title||!desc)return err(c,'Upiši naziv i uvjet kriterija.');
        if(a.criteria.some(x=>x.title.toLowerCase()===title.toLowerCase()&&!(u.form==='edit'&&x.id===k.id)))return err(c,'Kriterij s tim nazivom već postoji.');
        const key=criterionKey(c);
        if(u.form==='new'){
          const row=criteria(c,title,desc);a.criteria.push(row);pickCriterion(c,row.id)
        }else if(canEdit&&u.form==='edit'){Object.assign(k,{title,desc});pickCriterion(c,k.id)}
        else return;
        u.criterionDrafts?.delete(key);
        c.refresh('Kriterij je spremljen.');return
      }
      case 'as-link':if(canEdit){u.link=true;c.refresh()}return;
      case 'as-add-link':{
        if(!canEdit)return;
        const target=para(c).find(x=>x.id===read(c,'paragraph'));
        if(!target||k.links.some(x=>x.id===target.id))return err(c,'Odaberi odlomak koji još nije povezan.');
        k.links.push({id:target.id,quote:target.text});u.link=false;c.pick(target.id);c.refresh('Odlomak je povezan.');return
      }
      case 'as-detach':if(canEdit){k.links.splice(+id,1);c.refresh('Uklonjena je samo veza s kriterijem.')}return;
      case 'as-jump':return c.jump(id);
      case 'as-submit':{
        if(k.answers[who(c)])return;
        const level=scope(c).querySelector('input[name="as-rating"]:checked')?.value;
        if(!Object.hasOwn(levels,level)){
          if(realReview(c))c.root.querySelector('input[name="as-rating"]')?.focus();
          return err(c,'Odaberi jednu od tri mogućnosti.');
        }
        k.answers[who(c)]={level,note:read(c,'explain'),at:c.now(),version:c.version};
        const keyboard=realReview(c)&&el.matches?.(':focus-visible');
        delete u.drafts[which(c)];u.link=false;c.refresh(c.privateReview?'Privatna procjena je spremljena.':'Procjena je spremljena u primjeru.');
        if(keyboard){
          const result=c.root.querySelector('.as-rubric > aside:last-child > h2');
          if(result){result.tabIndex=-1;result.focus()}
        }
        return
      }
      case 'as-round':if(c.teacher&&(c.privateReview||k.answers.student)&&k.answers.mentor){
        const focusRating=realReview(c)&&el.matches?.('[data-close-menu],:focus-visible');
        k.history.push({title:k.title,desc:k.desc,answers:k.answers});k.answers={};c.refresh('Prethodna usporedba ostaje dostupna.');
        if(focusRating)c.root.querySelector('input[name="as-rating"]')?.focus()
      }return;
    }
  }
  register('rubric',{render:rubric,action:rubricAction,firstText:firstRubricText,mount(c){
    const root=scope(c);
    const round=root.querySelector('.as-lock [data-do=as-round]');
    if(round)root.closest('.d30')?.querySelector('#d-teacher [data-do=as-assessment-info]')?.after(round);
    if(realReview(c)&&root.querySelector('#as-title')){
      const title=root.querySelector('#as-title'),desc=root.querySelector('#as-desc');
      const key=criterionKey(c),drafts=ui(c).criterionDrafts??=new Map();
      const remember=()=>drafts.set(key,{title:title.value,desc:desc.value});
      title.oninput=remember;
      desc.oninput=remember;
    }
    root.querySelector('#as-choose')?.addEventListener('change',e=>{
      const focused=realReview(c)&&e.target===root.ownerDocument.activeElement;
      pickCriterion(c,e.target.value);showCriterion(c);
      if(focused)root.querySelector('#as-choose')?.focus({preventScroll:true});
    });
    root.querySelector('#as-paragraph')?.addEventListener('change',e=>{root.querySelector('#as-clip').textContent=para(c).find(x=>x.id===e.target.value)?.text||''});
    root.querySelector('#as-explain')?.addEventListener('input',e=>{draft(c).note=e.target.value});
    root.querySelectorAll('input[name="as-rating"]').forEach(x=>x.addEventListener('change',()=>{draft(c).level=x.value}));
    return listen(c,'rubric');
  }});


  // Hiding known names reduces bias in the demo. This does not anonymise a real submission.
  function mask(c,raw){
    const names=[c.author,c.mentor,c.title].filter(Boolean).map(s=>s.trim());
    [c.author,c.mentor].filter(Boolean).forEach(s=>names.push(...s.split(/[^\p{L}]+/u).filter(w=>w.length>1)));
    let out=String(raw||'').replace(/https?:\/\/\S+|\S+@\S+|\b\d{7,}\b/giu,'[skriveno]');
    for(const n of names.filter(Boolean).sort((a,b)=>b.length-a.length)){
      const term=n.replace(/[.*+?^\$\{\}()|[\]\\]/g,'\\$&');
      out=out.replace(new RegExp('(?<![\\p{L}\\p{M}])'+term+'(?![\\p{L}\\p{M}])','giu'),'[skriveno]');
    }
    return out;
  }
  const blindTarget=c=>para(c).find(x=>x.id===(ui(c).blindId||(c.privateReview&&c.selected)))||para(c)[0];
  const blindKey=c=>'blind-'+blindTarget(c)?.id;
  // Compare the reviewed passage without putting its contents in private notes.
  function passageTag(block){
    let hash=2166136261;
    for(let i=0;i<block.text.length;i++)hash=Math.imul(hash^block.text.charCodeAt(i),16777619);
    return block.text.length+'-'+(hash>>>0);
  }
  function reviewChange(c,block,tag,action,saved=false){
    if(!realReview(c)||!block||(!tag&&!saved)||tag===passageTag(block))return action;
    const label=tag?'Odlomak je izmijenjen. Provjeri novi tekst.':'Stariji osvrt. Provjeri sadašnji odlomak.';
    return `<details class="as-changed"><summary>${label}</summary>
      <div class="d-stack"><div class="d-quote">${h(mask(c,block.text))}</div>
      ${small('Osvrt je i dalje privatan. Slanje potvrđuješ zasebno.')}
      <div>${action}</div></div></details>`;
  }
  function blind(c){
    const {code,notes}=state(c).blind,list=para(c),focus=blindTarget(c),u=ui(c);
    // The teacher menu comments on this passage. Keep the workspace selection for other tools.
    if(c.privateReview&&focus)c.selected=focus.id;
    const chapters=[...new Set(list.map(b=>b.chapter))];
    const visible=notes.filter(x=>x.shared||c.teacher);
    const publish='Prikaži studentu';
    const notice='Nacrt je privatan. Slanje pod svojim imenom potvrđuješ zasebno.';
    const preview=c.comment?'aria-describedby="as-comment-info" title="'+h(notice)+'"':'';
    const signature=c.comment?`<span class="d-tag as-badge" id="as-comment-info" title="${h(notice)}">${icon('UserRound',14)}Komentar ima tvoje ime</span>`:'';
    const current=chapters.indexOf(focus?.chapter);
    const body=focus?`<section class="d-stack">
      ${select('as-ch','Dio rada',Object.fromEntries(chapters.map((n,i)=>[i,'Dio '+(i+1)+' · '+mask(c,list.find(x=>x.chapter===n).heading||'Tekst')])),current)}
      <article class="d-paper as-read"><div class="as-index">${icon('EyeOff',16)} ${h(code)} &nbsp; / &nbsp; ${h(mask(c,focus.heading||'Tekst'))}</div>
      ${list.filter(x=>x.chapter===focus.chapter).map(x=>`<button type="button" class="as-blind-line" data-do="as-blind-pick" ${idAttr(list.indexOf(x))} aria-pressed="${x===focus}"><span class="as-number">${String(list.indexOf(x)+1).padStart(2,'0')}</span><span>${h(mask(c,x.text))}</span></button>`).join('')}</article>
      <div class="d-between">${current?button('as-before','Prethodni dio','ArrowLeft','soft'):'<span></span>'}${current+1<chapters.length?button('as-after','Sljedeći dio','ArrowRight','soft'):''}</div></section>`:empty('U radu još nema odlomaka za čitanje.');
    const form=c.teacher&&focus?`<aside class="d-card d-stack${c.comment&&!visible.length?' as-blind-start':''}"><div class="d-between"><h3>Odlomak ${list.indexOf(focus)+1}</h3>
      ${c.comment&&!visible.length?`<span class="as-signature">${badge('Bez potpisa','EyeOff')}${signature}</span>`:signature||badge('Bez potpisa','EyeOff')}</div>
      <div class="d-quote">${h(short(mask(c,focus.text),134))}</div>
      ${field('as-blind-note','Povratna informacija',mask(c,u.drafts[blindKey(c)]),'Što bi čitatelju pomoglo da bolje razumije ovaj dio?','area','maxlength="2000" '+preview)}
      <div class="d-row">${c.privateReview&&!c.comment?'':reviewChange(c,focus,u.blindTags?.[focus.id],button('as-blind-share',publish,'Check','primary',preview))}${button('as-blind-draft','Spremi nacrt','Save','soft')}</div>
      </aside>`:'';
    const feed=visible.slice().reverse().map(n=>{
      const idx=list.findIndex(x=>x.id===n.block);
      return `<section class="as-entry"><div class="d-between"><strong>${idx===-1?'Uklonjen odlomak':'Odlomak '+(idx+1)}</strong>${badge(!c.privateReview&&n.shared?'Podijeljeno':'Nacrt')}</div>
        ${escLines(mask(c,n.text))}<div class="d-row">
        ${idx===-1?'':button('as-blind-pick','Pronađi','ScanText','quiet',idAttr(idx))}
        ${(c.privateReview?c.comment&&idx!==-1:!n.shared)&&c.teacher?reviewChange(c,list[idx],n.passageTag,button('as-blind-publish',publish,'Eye','soft',idAttr(n.id)+' '+preview),true):''}</div></section>`;
    }).join('');
    return `<div class="d-stack"><div class="d-between"><div class="d-row">${badge('Rad '+code,'EyeOff')}${small('Prikaz skriva poznata imena i adrese e-pošte. Sadržaj može odati identitet.')}</div></div>
      <div class="d-split">${body}<div class="d-stack">${form}<section class="d-card d-stack"><h2>Osvrti · ${visible.length}</h2>
      ${feed||small(c.comment?'Odaberi odlomak i napiši privatni nacrt.':c.teacher?'Odaberi odlomak u tekstu i napiši osvrt bez potpisa.':'Nema podijeljenih osvrta. Isprobaj pregled rada u ulozi mentora.')}
      ${button('as-toggle',c.teacher?'Pogledaj kao student':'Isprobaj kao mentor','UserRound','soft')}</section></div></div></div>`;
  }
  function choosePart(c,offset,absolute){
    const list=para(c),ch=[...new Set(list.map(b=>b.chapter))];
    const target=absolute??(ch.indexOf(blindTarget(c)?.chapter)+offset);
    const dest=list.find(b=>b.chapter===ch[target]);
    if(dest){ui(c).blindId=dest.id;realReview(c)?c.redraw():c.refresh()}
  }
  register('blind',{render:blind,firstText:passive,action(c,cmd,el){
    const {notes}=state(c).blind,u=ui(c),id=el.dataset.id;
    if(cmd==='as-toggle')return c.toggleRole();
    if(cmd==='as-before'||cmd==='as-after'){
      const keyboard=realReview(c)&&el.matches?.(':focus-visible');
      choosePart(c,cmd==='as-before'?-1:1);
      if(keyboard)c.root.querySelector('.as-blind-line[aria-pressed=true]')?.focus();
      return;
    }
    if(cmd==='as-blind-pick'){
      const locate=realReview(c)&&(el.closest('.as-entry')||el.matches(':focus-visible'));
      u.blindId=para(c)[+id]?.id;realReview(c)?c.redraw():c.refresh();
      if(locate)c.root.querySelector('.as-blind-line[aria-pressed=true]')?.focus();
      return;
    }
    if(!c.teacher)return;
    if(cmd==='as-blind-publish'){
      const note=notes.find(x=>x.id===id);
      if(c.privateReview)return note&&c.comment?.(note.block,mask(c,note.text));
      if(note){note.shared=true;c.refresh('Osvrt je vidljiv studentu.')}return;
    }
    if(cmd==='as-blind-draft'||cmd==='as-blind-share'){
      const text=mask(c,read(c,'blind-note'));
      if(!text){
        if(realReview(c))c.root.querySelector('#as-blind-note')?.focus();
        return err(c,'Upiši osvrt na označeni odlomak.');
      }
      if(c.privateReview&&cmd==='as-blind-share')return c.comment?.(blindTarget(c).id,text);
      const keyboard=realReview(c)&&el.matches?.(':focus-visible');
      const block=blindTarget(c);
      const note={id:c.uid(),block:block.id,text,shared:cmd==='as-blind-share'};
      if(realReview(c)){
        note.passageTag=u.blindTags?.[block.id]||passageTag(block);
        if(u.blindTags)delete u.blindTags[block.id];
      }
      notes.push(note);
      delete u.drafts[blindKey(c)];c.refresh(cmd==='as-blind-share'?'Osvrt je vidljiv studentu.':'Nacrt je spremljen.');
      if(keyboard)c.root.querySelector('.as-entry [data-do=as-blind-pick]')?.focus();
    }
  },mount(c){
    c.root.querySelector('#as-ch')?.addEventListener('change',e=>{
      const focused=e.target===c.root.ownerDocument.activeElement;
      choosePart(c,0,+e.target.value);
      if(focused)c.root.querySelector('#as-ch')?.focus({preventScroll:true});
    });
    c.root.querySelector('#as-blind-note')?.addEventListener('input',e=>{
      const u=ui(c),block=blindTarget(c);
      u.drafts[blindKey(c)]=e.target.value;
      if(realReview(c)){
        const tags=u.blindTags??={};
        if(e.target.value.trim())tags[block.id]??=passageTag(block);
        else delete tags[block.id];
      }
    });
  }});


  // A teaching collection belongs to one browser. The current paper gets a snapshot only.
  const SETS='ductura.d30.assessment.sets';
  const reviewTypes={good:'Dobar primjer',problem:'Za doradu'};
  const defaultSets=()=>[
    {id:'sample1',title:'Od pitanja do zaključka',course:'Metode istraživanja',type:'Seminarski rad',items:titles.map(([title,desc])=>({title,desc})),samples:[
      {label:'Dobro ograničen zaključak',kind:'good',text:'Iz tih se podataka ne može zaključiti da je baš izloženost objavama potaknula sudjelovanje.',why:'Autor razlikuje ono što nalazi pokazuju od zaključka o uzroku koji bi tražio drukčiji nacrt istraživanja.',criterion:titles[4][0]},
      {label:'Namjera ili postupak?',kind:'problem',text:'U ovom radu istražujem vezu između praćenja političkih sadržaja na internetu i spremnosti mladih da se uključe u politički život izvan mreže.',why:'Upitnik u primjeru pita što su ispitanici već učinili. Pitanje o spremnosti traži drukčiju mjeru.',criterion:titles[1][0]}]},
    {id:'sample2',title:'Dokazi i ograničenja',course:'Analiza podataka',type:'Izvještaj',items:[
      {title:'Usporedivost skupina',desc:'Može li čitatelj provjeriti brojeve i veličine skupina koje se uspoređuju?'},
      {title:'Doseg tvrdnji',desc:'Je li izdvojeno kome se nalazi mogu pripisati?'}],samples:[
      {label:'Vidljivi nazivnici',kind:'good',text:'Među 60 studenata koji svakodnevno prate političke objave njih 38 navelo je barem jednu aktivnost izvan mreže. U jednako velikoj skupini onih koji takve sadržaje prate rjeđe to su navela 24 studenta.',why:'Veličina obiju skupina navedena je uz nalaze. Čitatelj može sam provjeriti usporedbu.',criterion:'Usporedivost skupina'},
      {label:'Nedovoljno podataka',kind:'problem',text:'Studenti koji češće prate političke sadržaje u našem su uzorku češće naveli barem jednu aktivnost izvan mreže.',why:'Nedostaju veličine skupina i broj odgovora u svakoj. Kolika je razlika?',criterion:'Usporedivost skupina'}]}
  ];
  let library;
  function sets(c){
    if(realReview(c)){
      // Browsing an example must not copy its fictional passages into a later private save.
      const u=ui(c);
      if(!u.sets){
        const merged=new Map(defaultSets().map(s=>[s.id,s]));
        for(const s of state(c).collection||[])merged.set(s.id,s);
        u.sets=[...merged.values()];
      }
      return u.sets;
    }
    if(c.privateReview)return state(c).collection??=defaultSets();
    if(library)return library;
    try{
      const data=JSON.parse(window.localStorage.getItem(SETS));
      if(Array.isArray(data)&&data.length&&data.every(x=>typeof x.id==='string'&&Array.isArray(x.items)&&Array.isArray(x.samples)))library=data;
    }catch{}
    return library??=defaultSets();
  }
  function saveSets(c){
    const u=ui(c);
    delete u.stdDraft;u.stdForm='';u.sampleFilter='';u.example=null;
    if(realReview(c)){
      const saved=state(c).collection??=[],edited=selectedSet(c);
      if(edited&&!saved.includes(edited))saved.push(edited);
    }
    if(c.privateReview)return c.refresh(realReview(c)?'Zbirka je spremljena u privatne bilješke.':undefined);
    try{window.localStorage.setItem(SETS,JSON.stringify(sets(c)));c.refresh('Zbirka je spremljena u ovom pregledniku.')}
    catch{c.refresh('Zbirka je dostupna samo dok je otvorena ova stranica.')}
  }
  function selectedSet(c){
    const a=state(c);
    if(!c.teacher)return a.published[0]||(c.demo?defaultSets()[0]:null);
    const all=sets(c);
    return all.find(s=>s.id===(ui(c).setId||a.publishedId))||all[0];
  }
  function standardForm(c,s){
    const u=ui(c),mode=u.stdForm;
    const finish=(title='Spremi u zbirku')=>`<div class="d-row">${button('as-std-save',title,'Save','primary')}${button('as-std-cancel','Odustani','','quiet')}</div>`;
    if(mode==='new')return `<section class="d-card d-stack"><h2>Novi skup standarda</h2>
      ${field('as-set-title','Naziv skupa','','Npr. Pregled literature','text','maxlength="100"')}
      <div class="d-grid">${field('as-set-course','Kolegij','','Naziv kolegija','text','maxlength="120"')}${field('as-set-kind','Vrsta rada','','Npr. Završni rad','text','maxlength="80"')}</div>
      ${select('as-copy','Koje kriterije želiš preuzeti?',{current:'Kriterije ovog rada',empty:'Želim početi bez kriterija'},'current')}
      ${small('Odlomci, procjene i imena ostat će u radu.')}${finish('Izradi skup')}</section>`;
    if(mode==='criterion')return `<section class="d-card d-stack"><h2>Dodaj kriterij u skup</h2>${field('as-std-name','Naziv','','Npr. Definicija pojmova','text','maxlength="90"')}
      ${field('as-std-description','Što treba provjeriti?','','Opiši uvjet svojim riječima.','area','maxlength="750"')}${finish()}</section>`;
    if(mode==='example')return `<section class="d-card d-stack"><h2>Novi primjer</h2>${small('Koristi izmišljeni tekst bez osobnih podataka. Primjer će se prikazati tek kad primijeniš skup na rad.')}
      <div class="d-grid">${select('as-example-kind','Vrsta primjera',reviewTypes,'good')}${select('as-example-criterion','Kriterij',Object.fromEntries(s.items.map((x,i)=>[i,x.title])),'0')}</div>
      ${field('as-example-title','Naslov','','Kratak naziv primjera','text','maxlength="100"')}
      ${field('as-example-text','Ogledni odlomak','','Upiši vlastiti primjer.','area','maxlength="1600"')}
      ${field('as-example-why','Što se može naučiti iz primjera?','','Objasni zašto ovaj primjer pomaže.','area','maxlength="1200"')}${finish()}</section>`;
    return '';
  }
  function standards(c){
    const a=state(c),u=ui(c),s=selectedSet(c);
    if(!s)return `<div class="d-card d-stack"><h2>Nema odabranog skupa</h2>${small('Mentor može izdvojiti kriterije i primjere koji se odnose na ovaj rad.')}<div>${button('as-toggle','Isprobaj kao mentor','UserRound','soft')}</div></div>`;
    if(c.teacher&&u.stdForm)return standardForm(c,s);
    const applied=JSON.stringify(a.published[0])===JSON.stringify(s);
    const examples=s.samples.filter(x=>!u.sampleFilter||x.kind===u.sampleFilter);
    const chooser=c.teacher?`<section class="d-card d-between"><div class="as-grow">${select('as-set','Moja zbirka',Object.fromEntries(sets(c).map(x=>[x.id,x.course+' · '+x.type+' / '+x.title])),s.id)}</div>${button('as-std-form','Novi skup','Plus','soft',idAttr('new'))}</section>`:'';
    const intro=`<section class="d-card d-stack"><div class="d-row">${badge(s.type,'BookMarked')}${small(s.course)}</div><h2>${h(s.title)}</h2>
      ${s.id.startsWith('sample')?small('Ogledni skup za vježbu. Službena pravila provjeri na fakultetu.') :''}
      ${s.items.map((item,i)=>`<div class="as-entry"><h3><span class="as-number">${String(i+1).padStart(2,'0')}</span> ${h(item.title)}</h3>${escLines(item.desc)}</div>`).join('')||small('Dodaj prvi kriterij kako bi mogao povezati primjere.')}
      <div class="d-row">${c.teacher?button('as-std-form','Dodaj kriterij','Plus','soft',idAttr('criterion')):''}${button('as-to-rubric','Kriteriji rada','ArrowUpRight','quiet')}</div>
      ${c.teacher?(applied?badge('Odabrano za ovaj rad','Check'):s.items.length?`<div class="d-rule"></div>${small(c.privateReview?'Odabrani skup i primjeri spremaju se u privatnu radionicu za ovaj rad.':'Student vidi odabrani skup i njegove primjere. Novi se kriteriji dodaju radu, a postojeće procjene i kriteriji ostaju sačuvani.')}${button('as-std-use','Primijeni na ovaj rad','BookCheck','primary')}`:''):''}</section>`;
    const cards=examples.map(x=>`<article class="d-paper as-read"><div class="as-index">${icon(x.kind==='good'?'Check':'PenLine',16)} ${h(reviewTypes[x.kind])} · ${h(x.criterion)}</div><h2>${h(x.label)}</h2><div class="as-citation">„${h(x.text)}”</div><div class="as-caption">${h(x.why)}</div></article>${exampleComposer(c,s,x)}`).join('');
    return `<div class="d-stack">${chooser}<div class="d-grid"><div class="d-stack">${intro}</div><div class="d-stack">
      <div class="d-between"><h2>Primjeri · ${s.samples.length}</h2>${c.teacher&&s.items.length?button('as-std-form','Dodaj primjer','Plus','soft',idAttr('example')):''}</div>
      <div class="d-row">${Object.entries({'':'Svi',...reviewTypes}).map(([key,title])=>button('as-std-filter',title,'',(u.sampleFilter||'')===key?'soft':'quiet',idAttr(key)+' aria-pressed="'+((u.sampleFilter||'')===key)+'"')).join('')}</div>
      ${cards||empty('Nema primjera u ovom odabiru.')}</div></div>
      ${realReview(c)?blocked(c)+topics(c,'standards').map(t=>conversation(c,t)).join(''):''}</div>`;
  }
  register('standards',{render:standards,firstText:c=>passive(c)&&!ui(c).stdForm&&!ui(c).example,action(c,cmd,el){
    const a=state(c),u=ui(c),s=selectedSet(c),id=el.dataset.id;
    if(cmd.startsWith('as-discussion-'))return exchange(c,cmd,id,'standards');
    if(cmd==='as-jump'&&realReview(c))return c.jump(id);
    if(cmd==='as-toggle')return c.toggleRole();
    if(cmd==='as-to-rubric')return c.go('rubric');
    if(cmd==='as-std-filter'){u.sampleFilter=id;return c.refresh()}
    if(!c.teacher)return;
    if(cmd==='as-std-form'||cmd==='as-std-cancel'){delete u.stdDraft;u.stdForm=id||'';return c.refresh()}
    if(cmd==='as-std-use'){
      if(!s.items.length)return;
      const conflicts=s.items.find(item=>a.criteria.some(x=>x.title.toLowerCase()===item.title.toLowerCase()&&x.desc!==item.desc));
      if(conflicts)return err(c,'U radu već postoji drukčiji kriterij „'+conflicts.title+'”. Prvo mu promijeni naziv.');
      for(const row of s.items){
        if(!a.criteria.some(x=>x.title.toLowerCase()===row.title.toLowerCase()))a.criteria.push(criteria(c,row.title,row.desc));
      }
      a.published=[JSON.parse(JSON.stringify(s))];a.publishedId=s.id;
      return c.refresh(c.privateReview?'Odabrano za privatnu radionicu.':'Student sada vidi ovaj skup i primjere.');
    }
    if(cmd!=='as-std-save')return;
    if(u.stdForm==='new'){
      const title=read(c,'set-title'),course=read(c,'set-course'),type=read(c,'set-kind');
      if(!title||!course||!type)return err(c,'Popuni naziv, kolegij i vrstu rada.');
      const items=read(c,'copy')==='current'?a.criteria.map(({title,desc})=>({title,desc})):[];
      u.setId='s'+c.uid();sets(c).push({id:u.setId,title,course,type,items,samples:[]});
    }else if(u.stdForm==='criterion'){
      const title=read(c,'std-name'),desc=read(c,'std-description');
      if(!title||!desc)return err(c,'Ispuni oba polja.');
      if(s.items.some(x=>x.title.toLowerCase()===title.toLowerCase()))return err(c,'Upiši drugi naziv kriterija.');
      s.items.push({title,desc});
    }else if(u.stdForm==='example'){
      const kind=read(c,'example-kind'),criterion=s.items[+read(c,'example-criterion')]?.title;
      const label=read(c,'example-title'),text=read(c,'example-text'),why=read(c,'example-why');
      if(!label||!text||!why||!criterion||!Object.hasOwn(reviewTypes,kind))return err(c,'Dopuni primjer i objasni što pokazuje.');
      s.samples.unshift({kind,criterion,label,text,why});
    }else return;
    saveSets(c)
  },mount(c){c.root.querySelector('#as-set')?.addEventListener('change',e=>{ui(c).setId=e.target.value;ui(c).sampleFilter='';ui(c).example=null;c.refresh()});
    const u=ui(c);
    // Retain the unfinished form only in the signed review's view state.
    if(realReview(c)&&u.stdForm){
      const values=u.stdDraft??=new Map();
      for(const field of c.root.querySelectorAll('input[id^=as-],textarea[id^=as-],select[id^=as-]')){
        if(values.has(field.id))field.value=values.get(field.id);
        const remember=()=>values.set(field.id,field.value);
        field.addEventListener('input',remember);
        field.addEventListener('change',remember);
      }
    }
    return listen(c,'standards');
  }});


  // Both passages come from the supplied synthetic sample. The current paper is never shared.
  const exercises=[
    {code:'Javor 17',reviewer:'Bor 32',task:'Poveži nalaze s ograničenjima uzorka.',parts:[
      'U istraživanju je sudjelovalo 120 studenata u dobi od 18 do 25 godina. Poziv na sudjelovanje u anketi podijeljen je u studentskim grupama triju zagrebačkih fakulteta.',
      'Uzorak je prigodan. Rezultati se odnose na ispitanike koji su se odazvali pozivu.'
    ]},
    {code:'Lipa 04',reviewer:'Brijest 15',task:'Provjeri podudaraju li se cilj i mjerenje.',parts:[
      'U ovom radu istražujem vezu između praćenja političkih sadržaja na internetu i spremnosti mladih da se uključe u politički život izvan mreže.',
      'Prvi dio upitnika obuhvatio je učestalost susreta s političkim sadržajima. U drugom dijelu ispitanici su naveli koje su aktivnosti poduzeli u proteklih dvanaest mjeseci.'
    ]}
  ];
  const peerState=c=>state(c).peers[ui(c).peer]??={phase:'open',task:exercises[ui(c).peer].task};
  const peerDraft=c=>ui(c).drafts['peer'+ui(c).peer]??={};
  const phaseNames={open:'Otvoreno',pending:'Čeka pregled',revise:'Vraćeno na doradu',shared:'Podijeljeno',closed:'Odgovoreno'};
  const reviewFields={strength:'Što je jasno i zašto?',question:'Pitanje za autora',next:'Prijedlog za doradu'};
  function peer(c){
    const u=ui(c),ex=exercises[u.peer],p=peerState(c),draft=peerDraft(c);
    const sent=p.phase==='shared'||p.phase==='closed',writing=p.phase==='open'||p.phase==='revise';
    const current=(draft.passage||p.review?.passage||'1');
    const paper=`<div class="d-stack"><article class="d-paper as-read"><div class="as-index">${icon('UserRound',16)} Autor · ${ex.code}</div>
      ${ex.parts.map((x,i)=>`<div class="as-peer-p" data-part="${i+1}" data-current="${current===String(i+1)}"><span class="as-number">${String(i+1).padStart(2,'0')}</span><span>${h(x)}</span></div>`).join('')}</article>
      <section class="d-card d-stack"><div class="d-between"><span class="d-kicker">Zadatak za čitanje</span>${badge(phaseNames[p.phase])}</div>
      ${c.teacher&&p.phase==='open'?`${field('as-task','Uputa recenzentu',draft.task??p.task,'','area','maxlength="600"')}<div>${button('as-task-save','Spremi uputu','Save','soft')}</div>`:escLines(p.task)}
      ${small('Ovo je lokalna vježba s izmišljenim odlomcima i pseudonimima. Tvoj rad ostaje u editoru.')}
      </section></div>`;
    const review=p.review?`<div class="as-entry"><span class="d-kicker">Odlomak ${h(p.review.passage)} · ${ex.reviewer}</span>
      ${Object.entries(reviewFields).map(([field,label])=>`<h3>${h(label)}</h3>${escLines(mask(c,p.review[field]))}`).join('')}</div>`:'';
    let side='';
    if(!c.teacher&&writing){
      side=`<h2>Napiši osvrt</h2>${p.reason?`<div class="d-quote">Mentor traži doradu. ${h(mask(c,p.reason))}</div>`:''}
      ${select('as-peer-passage','Na koji se odlomak odnosi osvrt?',{'1':'Prvi odlomak','2':'Drugi odlomak'},current)}
      ${Object.entries(reviewFields).map(([key,label])=>field('as-peer-'+key,label,mask(c,draft[key]??p.review?.[key]??''),'','area','maxlength="900"')).join('')}
      ${button('as-peer-send','Predaj mentoru na pregled','ArrowRight','primary')}`;
    }else if(c.teacher&&writing){
      side=`<h2>${p.phase==='open'?'Vježba za recenzenta':'Čeka se dorada'}</h2>
      ${p.reason?escLines(mask(c,p.reason)):small('Odaberi par i prilagodi uputu. Prije prikaza autoru možeš pregledati osvrt i vratiti ga recenzentu na doradu.')}
      ${review}${button('as-toggle','Isprobaj kao recenzent','UserRound','primary')}`;
    }else if(p.phase==='pending'){
      side=`<h2>${c.teacher?'Pregledaj osvrt':'Osvrt čeka mentora'}</h2>${review}
      ${c.teacher?`${button('as-peer-approve','Odobri prikaz autoru','Check','primary')}<details><summary>Vrati na doradu</summary><div class="d-stack">
      ${field('as-reason','Što treba dopuniti?','','Kratka uputa recenzentu','area','maxlength="900"')}
      ${button('as-peer-revise','Zatraži doradu','Undo2','soft')}</div></details>`:button('as-toggle','Isprobaj kao mentor','UserRound','soft')}`;
    }else if(sent){
      side=`<h2>Osvrt za autora</h2>${review}${p.reply?`<div class="as-entry"><h3>${ex.code} · Odgovor</h3>${escLines(mask(c,p.reply))}</div>`:c.teacher?button('as-toggle','Isprobaj kao autor','UserRound','soft'):`
      ${field('as-response','Tvoj odgovor u ulozi autora','','Što želiš promijeniti nakon čitanja osvrta?','area','maxlength="900"')}
      ${button('as-peer-reply','Spremi odgovor','Check','primary')}`}`;
    }
    return `<div class="d-stack"><div class="d-between"><div class="d-row">${exercises.map((x,i)=>button('as-pair',x.code+' / '+x.reviewer,'Users',i===u.peer?'soft':'quiet',idAttr(i)+' aria-pressed="'+(i===u.peer)+'"')).join('')}</div>
      ${badge('Vježba pod pseudonimom','EyeOff')}</div><div class="d-split">${paper}<aside class="d-card d-stack as-peer"><div class="d-kicker">${c.teacher?'Mentor':sent?'Autor · '+ex.code:'Recenzent · '+ex.reviewer}</div>${side}</aside></div></div>`;
  }
  register('peer',{render:peer,action(c,cmd,el){
    if(cmd==='as-peer-assignment'&&c.privateReview&&!c.imported&&c.teacher)return window.D30.host.peerReview();
    const p=peerState(c),u=ui(c);
    if(cmd==='as-toggle')return c.toggleRole();
    if(cmd==='as-pair'&&exercises[+el.dataset.id]){u.peer=+el.dataset.id;return c.refresh()}
    if(c.teacher&&cmd==='as-task-save'&&p.phase==='open'){
      const task=mask(c,read(c,'task'));
      if(!task)return err(c,'Upiši zadatak za čitanje.');
      p.task=task;delete peerDraft(c).task;return c.refresh('Uputa je spremljena.');
    }
    if(!c.teacher&&cmd==='as-peer-send'&&['open','revise'].includes(p.phase)){
      const answer=Object.fromEntries(Object.keys(reviewFields).map(key=>[key,mask(c,read(c,'peer-'+key))]));
      if(Object.values(answer).some(x=>!x))return err(c,'Ispuni sva tri polja osvrta.');
      p.review={...answer,passage:read(c,'peer-passage')};p.phase='pending';
      delete u.drafts['peer'+u.peer];return c.refresh('Osvrt je spreman za pregled u ulozi mentora.');
    }
    if(c.teacher&&p.phase==='pending'){
      if(cmd==='as-peer-revise'){
        const reason=mask(c,read(c,'reason'));if(!reason)return err(c,'Objasni što treba dopuniti.');
        p.phase='revise';p.reason=reason;return c.refresh('Osvrt je vraćen recenzentu na doradu.');
      }
      if(cmd==='as-peer-approve'){p.phase='shared';return c.refresh('Autor sada može pročitati osvrt.')}
    }
    if(!c.teacher&&cmd==='as-peer-reply'&&p.phase==='shared'){
      const reply=mask(c,read(c,'response'));if(!reply)return err(c,'Upiši odgovor.');
      p.reply=reply;p.phase='closed';c.refresh('Odgovor je spremljen.');
    }
  },mount(c){
    // Switching pairs refreshes and saves the tool. Keep unconfirmed instructions in UI state only.
    if(c.privateReview)c.root.querySelector('#as-task')?.addEventListener('input',e=>{peerDraft(c).task=e.target.value});
    for(const key of Object.keys(reviewFields)){
      c.root.querySelector('#as-peer-'+key)?.addEventListener('input',e=>{peerDraft(c)[key]=e.target.value});
    }
    c.root.querySelector('#as-peer-passage')?.addEventListener('change',e=>{
      peerDraft(c).passage=e.target.value;
      c.root.querySelectorAll('.as-peer-p').forEach(el=>{el.dataset.current=String(el.dataset.part===e.target.value)});
    });
  }});
})();
