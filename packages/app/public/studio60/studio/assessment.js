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
  function pickCriterion(c,key){
    const u=ui(c);u.picked=key;u.form='';u.confirm='';u.link=false;
  }
  function status(k,role,c){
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
  function evaluation(c,k){
    const a=k.answers[who(c)],both=k.answers.student&&k.answers.mentor;
    const past=k.history.length?`<details><summary>${c.privateReview?'Prethodne procjene':'Prethodne usporedbe'} · ${k.history.length}</summary>${k.history.map((v,i)=>`<h3>${i+1}. krug · ${h(v.title)}</h3>${small(v.desc)}${compare(k,v.answers)}`).join('')}</details>`:'';
    const intro=`<div class="d-between"><span class="d-kicker">${k.history.length+1}. krug</span>${icon(both?'Columns2':'ClipboardPenLine',20)}</div>`;
    if(both)return `<aside class="d-card d-stack">${intro}<h2>Usporedba procjena</h2>${compare(k)}
      ${small('Procjene su unijeli student i mentor. Svaka se odnosi na svoj trenutak pregleda.')}
      ${c.teacher?button('as-round','Otvori novi krug','RefreshCcw','soft'):''}${past}</aside>`;
    if(a)return `<aside class="d-card d-stack">${intro}<h2>${h(levels[a.level])}</h2>${escLines(a.note)}
      ${small(c.privateReview?'Privatna procjena u Studiju. Za službenu procjenu otvori Alate aplikacije.':'Tvoja je procjena predana. Druga će biti vidljiva kad obje strane potvrde ovaj kriterij.')}
      ${c.privateReview?button('as-round','Otvori novi krug','RefreshCcw','soft'):button('as-toggle',c.teacher?'Isprobaj kao student':'Isprobaj kao mentor','UserRound','soft')}${past}</aside>`;
    const d=draft(c);
    return `<aside class="d-card d-stack">${intro}<h2>${c.teacher?'Tvoja procjena':'Samoprocjena'}</h2>
      <div class="as-choices">${Object.entries(levels).map(([v,label])=>`<label class="as-choice"><input type="radio" name="as-rating" value="${v}" ${d.level===v?'checked':''}><span>${label}</span></label>`).join('')}</div>
      ${field('as-explain','Obrazloženje',d.note||'','Na čemu temeljiš ovu procjenu?','area','maxlength="2000"')}
      ${button('as-submit',c.teacher?'Potvrdi procjenu':'Predaj samoprocjenu','Check','primary')}
      <div class="d-note">${icon('LockKeyhole',15)} ${c.privateReview?'Ova procjena ostaje privatna.':'Usporedba se prikazuje tek nakon obje potvrde za ovaj kriterij.'}</div>${past}</aside>`;
  }
  function rubric(c){
    const a=state(c),u=ui(c),role=who(c);
    if(c.args?.block&&u.lastArgs!==c.args){
      const target=a.criteria.find(k=>k.links.some(x=>x.id===c.args.block));
      if(target)pickCriterion(c,target.id);
      u.lastArgs=c.args;
    }
    const k=active(c),locked=Object.keys(k.answers).length>0;
    const total=a.criteria.length,done=a.criteria.filter(x=>x.answers[role]).length;
    const spec=u.form==='edit'?k:null;
    const left=`<aside class="d-card d-stack as-rail"><div class="d-between"><h3>Kriteriji</h3><span class="d-note">${done} / ${total} predano</span></div>
      <div class="as-steps" aria-hidden="true">${a.criteria.map(x=>`<i class="${x.answers[role]?'complete':''}"></i>`).join('')}</div>
      <div class="as-rail-list">${a.criteria.map((x,i)=>`<button type="button" class="as-nav" data-do="as-pick" ${idAttr(x.id)} aria-pressed="${x.id===k.id&&!u.form}"><span class="as-number">${String(i+1).padStart(2,'0')}</span><span>${h(x.title)}<small>${h(status(x,role,c))} · Odlomci ${x.links.length}</small></span>${icon(x.answers[role]?'CircleCheck':'ChevronRight',16)}</button>`).join('')}</div>
      <div class="as-mobile-select">${select('as-choose','Prikaži kriterij',Object.fromEntries(a.criteria.map((x,i)=>[x.id,(i+1)+'. '+x.title+' · '+status(x,role,c)])),k.id)}</div>
      <div class="d-row">${c.teacher?button('as-new','Novi kriterij','Plus','soft'):''}${button('as-go-standards','Standardi','BookMarked','quiet')}</div></aside>`;
    if(c.teacher&&u.form&&(u.form==='new'||!locked))return `<div class="as-rubric">${left}<section class="d-card d-stack as-wide"><h2>${spec?'Uredi kriterij':'Novi kriterij'}</h2>
      ${field('as-title','Naziv kriterija',spec?.title||'','Npr. Valjanost mjerenja','text','maxlength="90"')}
      ${field('as-desc','Što treba provjeriti?',spec?.desc||'','Kako student pokazuje da je kriterij ispunjen?','area','maxlength="750"')}
      <div class="d-row">${button('as-save-criterion','Spremi kriterij','Check','primary')}${button('as-cancel','Odustani','','quiet')}</div></section></div>`;
    const list=para(c),focus=list.find(x=>x.id===c.args?.block)||list.find(x=>x.id===c.selected)||list[0];
    const canLink=c.teacher&&!locked;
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
      <div class="d-between"><span class="d-note">Povezani odlomci · ${k.links.length}</span>${canLink&&list.length&&!u.link?button('as-link','Poveži odlomak','Plus','soft'):''}</div>
      ${c.teacher&&locked?small('Nakon prve potvrde kriterij i poveznice ostaju zaključani do sljedećeg kruga.'):''}</section>
      ${attach}${passages?'<section class="d-paper as-read">'+passages+'</section>':empty('Nema povezanih odlomaka za ovaj kriterij.')}</div>${evaluation(c,k)}</div>`;
  }
  function rubricAction(c,cmd,el){
    const a=state(c),u=ui(c),k=active(c),id=el.dataset.id,canEdit=c.teacher&&!Object.keys(k.answers).length;
    switch(cmd){
      case 'as-pick':pickCriterion(c,id);return c.refresh();
      case 'as-cancel':pickCriterion(c,k.id);return c.refresh();
      case 'as-go-standards':return c.go('standards');
      case 'as-toggle':return c.toggleRole();
      case 'as-new':if(c.teacher){u.form='new';u.link=false;c.refresh()}return;
      case 'as-edit':if(canEdit){u.form='edit';c.refresh()}return;
      case 'as-save-criterion':{
        if(!c.teacher)return;
        const title=read(c,'title'),desc=read(c,'desc');
        if(!title||!desc)return err(c,'Upiši naziv i uvjet kriterija.');
        if(a.criteria.some(x=>x.title.toLowerCase()===title.toLowerCase()&&!(u.form==='edit'&&x.id===k.id)))return err(c,'Kriterij s tim nazivom već postoji.');
        if(u.form==='new'){
          const row=criteria(c,title,desc);a.criteria.push(row);pickCriterion(c,row.id)
        }else if(canEdit){Object.assign(k,{title,desc});pickCriterion(c,k.id)}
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
        if(!Object.hasOwn(levels,level))return err(c,'Odaberi jednu od tri mogućnosti.');
        k.answers[who(c)]={level,note:read(c,'explain'),at:c.now(),version:c.version};
        delete u.drafts[which(c)];u.link=false;c.refresh('Procjena je spremljena u primjeru.');return
      }
      case 'as-round':if(c.teacher&&(c.privateReview||k.answers.student)&&k.answers.mentor){
        k.history.push({title:k.title,desc:k.desc,answers:k.answers});k.answers={};c.refresh('Prethodna usporedba ostaje dostupna.')
      }return;
    }
  }
  register('rubric',{render:rubric,action:rubricAction,mount(c){
    const root=scope(c);
    root.querySelector('#as-choose')?.addEventListener('change',e=>{pickCriterion(c,e.target.value);c.refresh()});
    root.querySelector('#as-paragraph')?.addEventListener('change',e=>{root.querySelector('#as-clip').textContent=para(c).find(x=>x.id===e.target.value)?.text||''});
    root.querySelector('#as-explain')?.addEventListener('input',e=>{draft(c).note=e.target.value});
    root.querySelectorAll('input[name="as-rating"]').forEach(x=>x.addEventListener('change',()=>{draft(c).level=x.value}));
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
  function blind(c){
    const {code,notes}=state(c).blind,list=para(c),focus=blindTarget(c),u=ui(c);
    const chapters=[...new Set(list.map(b=>b.chapter))];
    const visible=notes.filter(x=>x.shared||c.teacher);
    const publish=c.comment?'Prenesi osvrt u komentar':'Prikaži studentu';
    const current=chapters.indexOf(focus?.chapter);
    const body=focus?`<section class="d-stack">
      ${select('as-ch','Dio rada',Object.fromEntries(chapters.map((n,i)=>[i,'Dio '+(i+1)+' · '+mask(c,list.find(x=>x.chapter===n).heading||'Tekst')])),current)}
      <article class="d-paper as-read"><div class="as-index">${icon('EyeOff',16)} ${h(code)} &nbsp; / &nbsp; ${h(mask(c,focus.heading||'Tekst'))}</div>
      ${list.filter(x=>x.chapter===focus.chapter).map(x=>`<button type="button" class="as-blind-line" data-do="as-blind-pick" ${idAttr(list.indexOf(x))} aria-pressed="${x===focus}"><span class="as-number">${String(list.indexOf(x)+1).padStart(2,'0')}</span><span>${h(mask(c,x.text))}</span></button>`).join('')}</article>
      <div class="d-between">${current?button('as-before','Prethodni dio','ArrowLeft','soft'):'<span></span>'}${current+1<chapters.length?button('as-after','Sljedeći dio','ArrowRight','soft'):''}</div></section>`:empty('U radu još nema odlomaka za čitanje.');
    const form=c.teacher&&focus?`<aside class="d-card d-stack"><div class="d-between"><h3>Odlomak ${list.indexOf(focus)+1}</h3>${badge('Bez potpisa','EyeOff')}</div>
      <div class="d-quote">${h(short(mask(c,focus.text),134))}</div>
      ${field('as-blind-note','Povratna informacija',mask(c,u.drafts[blindKey(c)]),'Što bi čitatelju pomoglo da bolje razumije ovaj dio?','area','maxlength="2000"')}
      <div class="d-row">${c.comment?small('Nacrt je privatan. Komentar u radu ima tvoje ime i šalje se tek nakon potvrde.'):''}${c.privateReview&&!c.comment?'':button('as-blind-share',publish,'Check','primary')}${button('as-blind-draft','Spremi nacrt','Save','soft')}</div></aside>`:'';
    const feed=visible.slice().reverse().map(n=>{
      const idx=list.findIndex(x=>x.id===n.block);
      return `<section class="as-entry"><div class="d-between"><strong>${idx===-1?'Uklonjen odlomak':'Odlomak '+(idx+1)}</strong>${badge(!c.privateReview&&n.shared?'Podijeljeno':'Nacrt')}</div>
        ${escLines(mask(c,n.text))}<div class="d-row">
        ${idx===-1?'':button('as-blind-pick','Pronađi','ScanText','quiet',idAttr(idx))}
        ${(c.privateReview?c.comment&&idx!==-1:!n.shared)&&c.teacher?button('as-blind-publish',publish,'Eye','soft',idAttr(n.id)):''}</div></section>`;
    }).join('');
    return `<div class="d-stack"><div class="d-between"><div class="d-row">${badge('Rad '+code,'EyeOff')}${small('Prikaz skriva poznata imena i adrese e-pošte. Sadržaj može odati identitet.')}</div></div>
      <div class="d-split">${body}<div class="d-stack">${form}<section class="d-card d-stack"><h2>Osvrti · ${visible.length}</h2>
      ${feed||small(c.teacher?'Odaberi odlomak u tekstu i napiši osvrt bez potpisa.':'Nema podijeljenih osvrta. Isprobaj pregled rada u ulozi mentora.')}
      ${button('as-toggle',c.teacher?'Pogledaj kao student':'Isprobaj kao mentor','UserRound','soft')}</section></div></div></div>`;
  }
  function choosePart(c,offset,absolute){
    const list=para(c),ch=[...new Set(list.map(b=>b.chapter))];
    const target=absolute??(ch.indexOf(blindTarget(c)?.chapter)+offset);
    const dest=list.find(b=>b.chapter===ch[target]);
    if(dest){ui(c).blindId=dest.id;if(c.privateReview)c.pick(dest.id);c.refresh()}
  }
  register('blind',{render:blind,action(c,cmd,el){
    const {notes}=state(c).blind,u=ui(c),id=el.dataset.id;
    if(cmd==='as-toggle')return c.toggleRole();
    if(cmd==='as-before'||cmd==='as-after')return choosePart(c,cmd==='as-before'?-1:1);
    if(cmd==='as-blind-pick'){u.blindId=para(c)[+id]?.id;if(c.privateReview)c.pick(u.blindId);return c.refresh()}
    if(!c.teacher)return;
    if(cmd==='as-blind-publish'){
      const note=notes.find(x=>x.id===id);
      if(c.privateReview)return note&&c.comment?.(note.block,mask(c,note.text));
      if(note){note.shared=true;c.refresh('Osvrt je vidljiv studentu.')}return;
    }
    if(cmd==='as-blind-draft'||cmd==='as-blind-share'){
      const text=mask(c,read(c,'blind-note'));
      if(!text)return err(c,'Upiši osvrt na označeni odlomak.');
      if(c.privateReview&&cmd==='as-blind-share')return c.comment?.(blindTarget(c).id,text);
      notes.push({id:c.uid(),block:blindTarget(c).id,text,shared:cmd==='as-blind-share'});
      delete u.drafts[blindKey(c)];c.refresh(cmd==='as-blind-share'?'Osvrt je vidljiv studentu.':'Nacrt je spremljen.');
    }
  },mount(c){
    c.root.querySelector('#as-ch')?.addEventListener('change',e=>choosePart(c,0,+e.target.value));
    c.root.querySelector('#as-blind-note')?.addEventListener('input',e=>{ui(c).drafts[blindKey(c)]=e.target.value});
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
    u.stdForm='';u.sampleFilter='';
    if(c.privateReview)return c.refresh();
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
    const cards=examples.map(x=>`<article class="d-paper as-read"><div class="as-index">${icon(x.kind==='good'?'Check':'PenLine',16)} ${h(reviewTypes[x.kind])} · ${h(x.criterion)}</div><h2>${h(x.label)}</h2><div class="as-citation">„${h(x.text)}”</div><div class="as-caption">${h(x.why)}</div></article>`).join('');
    return `<div class="d-stack">${chooser}<div class="d-grid"><div class="d-stack">${intro}</div><div class="d-stack">
      <div class="d-between"><h2>Primjeri · ${s.samples.length}</h2>${c.teacher&&s.items.length?button('as-std-form','Dodaj primjer','Plus','soft',idAttr('example')):''}</div>
      <div class="d-row">${Object.entries({'':'Svi',...reviewTypes}).map(([key,title])=>button('as-std-filter',title,'',(u.sampleFilter||'')===key?'soft':'quiet',idAttr(key)+' aria-pressed="'+((u.sampleFilter||'')===key)+'"')).join('')}</div>
      ${cards||empty('Nema primjera u ovom odabiru.')}</div></div></div>`;
  }
  register('standards',{render:standards,action(c,cmd,el){
    const a=state(c),u=ui(c),s=selectedSet(c),id=el.dataset.id;
    if(cmd==='as-toggle')return c.toggleRole();
    if(cmd==='as-to-rubric')return c.go('rubric');
    if(cmd==='as-std-filter'){u.sampleFilter=id;return c.refresh()}
    if(!c.teacher)return;
    if(cmd==='as-std-form'||cmd==='as-std-cancel'){u.stdForm=id||'';return c.refresh()}
    if(cmd==='as-std-use'){
      if(!s.items.length)return;
      const conflicts=s.items.find(item=>a.criteria.some(x=>x.title.toLowerCase()===item.title.toLowerCase()&&x.desc!==item.desc));
      if(conflicts)return err(c,'U radu već postoji drukčiji kriterij „'+conflicts.title+'”. Prvo mu promijeni naziv.');
      for(const row of s.items){
        if(!a.criteria.some(x=>x.title.toLowerCase()===row.title.toLowerCase()))a.criteria.push(criteria(c,row.title,row.desc));
      }
      a.published=[JSON.parse(JSON.stringify(s))];a.publishedId=s.id;
      return c.refresh('Student sada vidi ovaj skup i primjere.');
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
  },mount(c){c.root.querySelector('#as-set')?.addEventListener('change',e=>{ui(c).setId=e.target.value;ui(c).sampleFilter='';c.refresh()})}});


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
      ${c.teacher&&p.phase==='open'?`${field('as-task','Uputa recenzentu',p.task,'','area','maxlength="600"')}<div>${button('as-task-save','Spremi uputu','Save','soft')}</div>`:escLines(p.task)}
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
    const p=peerState(c),u=ui(c);
    if(cmd==='as-toggle')return c.toggleRole();
    if(cmd==='as-pair'&&exercises[+el.dataset.id]){u.peer=+el.dataset.id;return c.refresh()}
    if(c.teacher&&cmd==='as-task-save'&&p.phase==='open'){
      const task=mask(c,read(c,'task'));
      if(!task)return err(c,'Upiši zadatak za čitanje.');
      p.task=task;return c.refresh('Uputa je spremljena.');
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
    for(const key of Object.keys(reviewFields)){
      c.root.querySelector('#as-peer-'+key)?.addEventListener('input',e=>{peerDraft(c)[key]=e.target.value});
    }
    c.root.querySelector('#as-peer-passage')?.addEventListener('change',e=>{
      peerDraft(c).passage=e.target.value;
      c.root.querySelectorAll('.as-peer-p').forEach(el=>{el.dataset.current=String(el.dataset.part===e.target.value)});
    });
  }});
})();
