/* Ductura Studio · local notes on sources, argument dependencies and citation context. */
(() => {
  'use strict';
  const {register,h,icon,button,field,select}=window.D30;
  const PDF='src-sample-anketa', A='demo-anketa', B='demo-pozivi', C='demo-okvir';
  const fields={method:'Metoda',sample:'Uzorak',finding:'Nalaz',limit:'Ograničenje'};
  const rels={agree:'Slaganje',add:'Dopuna',differ:'Neslaganje'};
  const depKinds={data:'Podatak',claim:'Tvrdnja',context:'Kontekst'};
  const statuses={open:'Za provjeru',matches:'Odgovara kontekstu',qualify:'Treba navesti ogradu',wider:'Treba proširiti kontekst',changed:'Značenje se razlikuje'};
  const relGlyph={agree:'=',add:'+',differ:'≠'};
  const get=(c,key)=>c.root.querySelector('#lit-'+key);
  // Keep unfinished forms in this review's UI only, scoped to the edited item.
  function rememberForm(c,u,key,id,names){
    if(!c.privateReview||!c.teacher||c.imported)return;
    if(u[key]?.id!==id)u[key]={id};
    window.D30.tableDraft(u[key],names.map(name=>get(c,name)));
    return u[key];
  }
  const val=(c,key)=>(get(c,key)?.value||'').trim();
  const on=(c,key,fn)=>get(c,key)?.addEventListener('change',ev=>fn(ev.target.value));
  const cut=(s,n=60)=>s?.length>n?s.slice(0,n-1).trimEnd()+'…':s||'';
  const btn=(cmd,label,glyph='',style='soft',id='',extra='')=>button('lit-'+cmd,label,glyph,style,(id?'data-id="'+h(id)+'" ':'')+extra);
  const mini=(cmd,glyph,label,id='')=>btn(cmd,'',glyph,'quiet',id,'title="'+h(label)+'" aria-label="'+h(label)+'"');
  const lbl=(id,title,opts,value)=>select('lit-'+id,title,opts,value);
  const inp=(id,title,value='',placeholder='',type='text')=>field('lit-'+id,title,value,placeholder,type);
  const area=(id,title,value='',placeholder='')=>inp(id,title,value,placeholder,'area');
  const options=arr=>Object.fromEntries(arr);
  const block=(c,id)=>c.blocks.find(b=>b.id===id);
  const paras=c=>c.blocks.filter(b=>b.kind==='p' && b.text?.trim());
  const choices=(c,empty)=>options([...(empty?[['',empty]]:[]),...paras(c).map(b=>[b.id,b.heading+' · '+cut(b.text,58)])]);
  const label=s=>[s.who,s.year].filter(Boolean).join(' · ') || s.name;
  const entry=(d,id)=>d.rows.find(r=>r.id===id);
  const picklist=(d,skip)=>options(d.rows.filter(s=>s.id!==skip).map(s=>[s.id,cut(s.who?[label(s),s.name].join(' — '):s.name,110)]));
  const tag=s=>s?.demo?'<span class="lit-demo">Ogledni prilog</span>':s?.ref?'<span class="lit-demo">Literatura rada</span>':s?.file?'<span class="lit-demo">Lokalni PDF</span>':'';
  const wrap=html=>'<div class="lit-wrap d-stack">'+html+'</div>';
  const err=(c,msg)=>{c.toast(msg);};
  const goFocus=(c,id)=>{const el=get(c,id);if(el && typeof requestAnimationFrame!=='undefined')requestAnimationFrame(()=>{if(el.isConnected){el.focus({preventScroll:true});el.scrollIntoView({block:'nearest'});}});};
  const state0=c=>{
    const d={rows:[],links:[],relations:[],excerpts:[]};
    if(!c.demo)return d;
    d.rows=[
      {id:A,who:'Skupina A',name:'Ogledni prilog ankete',file:PDF,demo:true,method:'Upitnik s dvije skupine',sample:'120 studenata, po 60 u skupini',finding:'Aktivnost navodi 38 od 60 naspram 24 od 60 studenata.',limit:'Prigodni uzorak. Uzrok razlike nije utvrđen.'},
      {id:B,who:'Skupina B',name:'Poziv na javnu raspravu',demo:true,method:'Pregled otvorenih odgovora',sample:'19 sudionika javne rasprave',finding:'Izravan poziv prijatelja ili kolege spominje 13 sudionika.',limit:'Odgovori opisuju samo jednu vrstu aktivnosti.'},
      {id:C,who:'Skupina C',name:'Kako brojiti aktivnosti',demo:true,method:'Usporedba dviju definicija',sample:'Ogledni primjeri aktivnosti',finding:'Šira definicija uključuje i dijeljenje poziva na mreži.',limit:'Drukčiji kriteriji mijenjaju opseg usporedbe.'}
    ];
    d.relations=[
      {id:'r-ab',from:A,to:B,type:'add',note:'Odgovori o osobnom pozivu dopunjuju usporedbu skupina.'},
      {id:'r-ac',from:A,to:C,type:'differ',note:'Računa li se i dijeljenje poziva na mreži ili samo sudjelovanje izvan nje?'},
      {id:'r-bc',from:B,to:C,type:'agree',note:'Odlazak na javnu raspravu ubraja se u aktivnosti u oba prikaza.'}
    ];
    const usable=(id,rx)=>rx.test(block(c,id)?.text||'');
    for(const [id,source,b,type,target,rx] of [
      ['d1',A,'g','data','i',/120/],['d2',A,'j','data','n',/38.*24/],
      ['d3',A,'h','context','l',/upitnika/i],['d4',B,'k','data','o',/19.*13/],
      ['d5',C,'h','context','',/upitnika/i],['d6',C,'e','context','',/snimku/]
    ])if(usable(b,rx))d.links.push({id,source,block:b,type,target:block(c,target)?target:'',demo:true});
    if(usable('g',/120/))d.excerpts.push({
      id:'sample-g',source:A,block:'g',page:'1',demo:true,mark:'s-g',status:'open',note:'',
      before:'Sudionici ankete\n120 studenata u dobi od 18 do 25 godina.',
      quote:'Poziv na sudjelovanje\nStudentske grupe triju zagrebačkih fakulteta.',
      after:'Skupine za usporedbu\nDvije skupine od po 60 sudionika.'
    });
    return d;
  };
  function model(c){
    const d=c.data.lit60??=state0(c);
    // Bring in real reference metadata only. Research notes always come from the reader.
    for(const ref of c.sources||[]){
      if(!ref.id || d.rows.some(r=>r.ref===ref.id))continue;
      d.rows.push({id:'ref-'+ref.id,ref:ref.id,who:ref.who||'',year:ref.year||'',name:ref.name||ref.who||'Izvor iz literature'});
    }
    for(const f of c.data.srcPdf?.files||[]){
      if(!d.rows.some(r=>r.file===f.id))d.rows.push({id:'file-'+f.id,file:f.id,who:'',name:f.name||'Lokalni PDF'});
    }
    if(c.ui.lit60?.doc!==d)c.ui.lit60={doc:d,chosen:[],filter:'all',by:'order',relFilter:'all',off:false};
    const u=c.ui.lit60;
    if(!entry(d,u.source)){u.source=d.rows[0]?.id||'';u.off=false;}
    return {d,u,s:entry(d,u.source)};
  }
  function pdfMarks(c,s){
    return (c.data.srcPdf?.marks||[]).filter(m=>(s?.ref&&m.source===s.ref)||(s?.file&&m.file===s.file));
  }
  function openPDF(c,s,bid,page,markId){
    const marks=pdfMarks(c,s);
    const m=marks.find(x=>x.id===markId&&x.block===bid&&(!page||x.page===Number(page)))||marks.find(x=>x.block===bid&&(!page||x.page===Number(page)));
    const file=m?.file||s.file||marks[0]?.file;
    const b=block(c,bid)||block(c,m?.block)||paras(c)[0];
    const max=file===PDF?2:c.data.srcPdf?.files?.find(x=>x.id===file)?.pages;
    const n=m?.page||Math.max(1,Math.min(Number(page)||1,max||1));
    if(file && max){
      const defaultRect=file===PDF&&n===1&&markId==='s-g'?[6.5,40.5,87,12.5]:null;
      c.ui.srcPdf={initialized:true,lastArg:b?.id,file,block:b?.id||'',source:s.ref||m?.source||'',page:n,mark:m?.id||'',
        rect:defaultRect||m?.rect?.slice()||null,quote:m?.quote||'',quoteAt:m?.quoteAt,anchor:c.anchor};
    }else delete c.ui.srcPdf;
    c.go('pdf',{block:b?.id,source:s.ref});
  }
  const empty=(text,action='matrix',label='Otvori matricu')=>wrap('<div class="d-card d-stack"><p>'+h(text)+'</p><div>'+btn(action,label,'Table2','primary')+'</div></div>');
  function shared(c,cmd,el){
    const id=el.dataset.id,{d,u}=model(c);
    if(cmd==='lit-jump'){c.jump(id);return true;}
    if(cmd==='lit-map'){c.go('map',{block:id});return true;}
    if(['lit-impact','lit-matrix','lit-debate','lit-citation'].includes(cmd)){
      if(entry(d,id)){u.source=id;u.off=false;u.active='';u.editDep='';}
      const target=cmd.slice(4);
      if(target==='citation'){
        const requested=el.dataset.block;
        const saved=u.citeDraft?.tableDraft;
        if(saved&&(saved['lit-cite-ref']!==u.source||(requested&&requested!==saved['lit-cite-anchor'])))delete u.citeDraft;
        u.excerpt=d.excerpts.find(x=>x.source===u.source && (!el.dataset.block||x.block===el.dataset.block))?.id||'';
        u.citeSource=u.source;u.writeCite=!u.excerpt;u.editCite='';u.askCite=false;
      }
      if(target==='matrix'){if(!u.rowDraft?.tableDraft)u.editRow='';u.filter='all';}
      if(target==='debate'){u.edgeFocus=id||'';u.editRel='';u.relFilter='all';}
      c.go(target,el.dataset.block?{block:el.dataset.block}:{});return true;
    }
    return false;
  }
  // Source links are observations, never a score or an inference about validity.
  function dependencies(c,d){
    const result=[];
    const insert=x=>{if(!result.some(l=>l.source===x.source&&l.block===x.block&&l.target===x.target))result.push(x);};
    for(const x of d.links)insert(x);
    // Read canonical citations from the current host snapshot, never from a
    // previous edition's private notes. Only manual links can be changed here.
    if(c.privateReview&&!c.imported){
      for(const ref of c.sources||[]){
        const row=d.rows.find(item=>item.ref===ref.id);
        if(!row)continue;
        for(const id of ref.blocks||[]){
          if(block(c,id))insert({source:row.id,block:id,type:'context',from:'Citat u radu',target:''});
        }
      }
    }
    for(const s of d.rows)for(const m of pdfMarks(c,s)){
      if(!result.some(l=>l.block===m.block&&l.source===s.id))insert({source:s.id,block:m.block,type:'context',from:'PDF',target:''});
    }
    for(const x of d.excerpts)if(x.block&&!result.some(l=>l.block===x.block&&l.source===x.source))insert({source:x.source,block:x.block,type:'context',from:'Citat',target:''});
    return result;
  }
  function network(c,d,s){
    const all=dependencies(c,d), own=all.filter(l=>l.source===s.id);
    const direct=[],targets=[],pairs=[];
    const add=(arr,b)=>{if(b && !arr.some(v=>v.id===b.id))arr.push(b);};
    const pair=(a,b,kind)=>{
      if(!b || !block(c,b) || a===b)return;
      add(targets,block(c,b));
      if(!pairs.some(p=>p.a===a && p.b===b))pairs.push({a,b,kind});
    };
    const map=c.data.reasoning;
    for(const x of own){
      const b=block(c,x.block);
      if(!b)continue;
      add(direct,b);
      pair(b.id,x.target,'Ručno povezana posljedica');
      if(!map)continue;
      for(const node of map.nodes.filter(n=>n.block===b.id && n.onMap)){
        for(const e of map.edges.filter(e=>e.from===node.id)){
          const target=map.nodes.find(n=>n.onMap && n.id===e.to);
          if(target)pair(b.id,target.block,'Karta argumenata');
        }
      }
    }
    const others=id=>d.rows.filter(r=>r.id!==s.id && all.some(x=>x.source===r.id&&x.block===id));
    const links=id=>own.filter(l=>l.block===id);
    return {direct,targets,pairs,others,links,own,pending:own.filter(x=>!block(c,x.block))};
  }
  function impactNode(c,b,g,u,which){
    const direct=which==='a';
    const other=g.others(b.id),refs=g.links(b.id);
    const i=c.blocks.indexOf(b)+1;
    const name=direct?[...new Set(refs.map(l=>l.from||depKinds[l.type]))].join(' · '):b.heading;
    const status=!direct?'Posredna veza':u.off?(other.length?'Preostali izvori u karti · '+other.length:'Nema druge veze u karti'):b.heading;
    return `<button type="button" class="lit-node ${u.active===which+b.id?'is-lit-on':''} ${direct && u.off && !other.length?'is-lit-gap':''}" data-do="lit-focus" data-id="${h(b.id)}" data-arm="${which}" aria-pressed="${u.active===which+b.id}">
      <span class="lit-node-top"><b>${String(i).padStart(2,'0')}</b> ${h(name)} ${icon('ChevronRight',15)}</span>
      <span class="lit-snippet">${h(cut(b.text,86))}</span>
      <span class="lit-node-status">${icon(direct?(u.off?'Unlink2':'Link2'):'Waypoints',13)} ${h(status)}</span>
    </button>`;
  }
  function makeImpact(c){
    const {d,u,s}=model(c);
    if(!s)return empty('Najprije dodaj izvor u matricu literature.');
    const g=network(c,d,s);
    const arm=u.active?.[0]||'a';
    const chosen=(arm==='a'?g.direct:g.targets).find(b=>b.id===u.active?.slice(1))||g.direct[0];
    if(chosen && (!u.active||u.active.slice(1)!==chosen.id))u.active='a'+chosen.id;
    const direct=chosen&&u.active==='a'+chosen.id;
    const count=g.direct.filter(b=>!g.others(b.id).length).length;
    const links=chosen?g.links(chosen.id):[];
    const side=chosen?g.others(chosen.id):[];
    const edit=d.links.find(x=>x.id===u.editDep&&x.source===s.id);
    const form=u.editDep || !g.direct.length;
    return wrap(`<div class="lit-tools">
      ${lbl('source','Izvor za provjeru',picklist(d),s.id)}
      <div class="d-row">${btn('mute',u.off?'Vrati izvor':'Isključi izvor',u.off?'Undo2':'Unlink2','primary','',g.direct.length?'aria-pressed="'+u.off+'"':'disabled')}
      ${g.direct.length?btn('link-add','Dodaj vezu','Plus'):''}</div>
    </div>
    <div class="lit-board ${u.off?'is-lit-muted':''}">
      <div class="lit-board-bar"><span>${icon(u.off?'GitCompare':'Waypoints',17)} ${u.off?'Simulacija bez izvora':'Veze u radu'}</span><small>${u.off?'Izravni odlomci bez druge veze u karti · '+count:'Izravni odlomci · '+g.direct.length+'   /   Posredni · '+g.targets.length}</small></div>
      ${g.direct.length?`<div class="lit-flow ${!g.targets.length?'lit-flow-two':''}">
        <svg aria-hidden="true" class="lit-wires" width="100%" height="100%"></svg>
        <div class="lit-origin" data-arm="s">
          <div class="lit-cover"><span>${icon(u.off?'Unlink2':'BookOpenText',21)}</span><i></i><i></i><i></i></div>
          <div><small>${s.demo?'Ogledni prilog':s.file?'Lokalni PDF':'Odabrani izvor'}</small>
          <strong>${h(cut(s.name,80))}</strong>${s.who?'<span>'+h(label(s))+'</span>':''}</div>
        </div>
        <div class="lit-lane">${g.direct.map(b=>impactNode(c,b,g,u,'a')).join('')}</div>
        ${g.targets.length?'<div class="lit-lane lit-lane-last">'+g.targets.map(b=>impactNode(c,b,g,u,'b')).join('')+'</div>':''}
      </div>`:'<div class="lit-no-links">Uz ovaj izvor još nema povezanih odlomaka.</div>'}
      <div class="lit-key"><span><i></i> Izravna veza</span>${g.targets.length?'<span><i></i> Povezan odlomak</span>':''}<em>Rad ostaje nepromijenjen.</em></div>
    </div>
    ${u.off?'<div class="lit-disclaimer">'+icon('Info',17)+'<span>Prikaz prati zabilježene veze. Odlomak bez druge veze može imati dodatno uporište. Procijeni ga u kontekstu rada.</span></div>':''}
    ${form?`<section class="d-card d-stack">
      <div class="d-between"><h3>${edit?'Uredi vezu':'Poveži izvor s radom'}</h3>${g.direct.length?mini('link-stop','X','Zatvori uređivanje'):''}</div>
      ${paras(c).length?`<div class="d-grid">${lbl('anchor','Izravna veza s odlomkom',choices(c),edit?.block||chosen?.id||c.selected)}${lbl('role','Uloga izvora',depKinds,edit?.type||'claim')}</div>
      ${lbl('target','Koji se odlomak oslanja na njega?',choices(c,'Bez dodatne veze'),edit?.target||'')}
      <div class="d-row">${btn('link-save','Spremi vezu','Check','primary')}${edit?btn('link-delete','Ukloni vezu','Unlink2','quiet',edit.id):''}</div>`:`<p class="d-note">${c.privateReview&&c.teacher&&!c.imported?'Izvor možeš povezati s odlomkom kad student započne rad.':'Najprije dodaj odlomak u rad.'}</p>`}
    </section>`:chosen?`<section class="d-card d-stack">
      <div class="d-between"><span class="d-kicker">${h(chosen.heading)} · ${direct?'Izravna veza':'Posredna veza'}</span>${btn('jump','Na odlomak','ArrowUpRight','quiet',chosen.id)}</div>
      <div class="d-quote">${h(chosen.text)}</div>
      ${!direct?'<p class="d-note">Povezano preko odlomka '+h(g.pairs.filter(p=>p.b===chosen.id).map(p=>c.blocks.indexOf(block(c,p.a))+1).join(', '))+'. Promjena izvora ne određuje valjanost zaključka.</p>':''}
      ${side.length?'<div class="d-row"><span class="d-note">Drugi povezani izvori</span>'+side.map(x=>btn('source-alt',cut(label(x),45),'BookOpen','soft',x.id)).join('')+'</div>':''}
      <div class="d-row">
        ${links.map(l=>l.id?btn('link-edit','Uredi vezu'+(links.length>1?' · '+depKinds[l.type]:''),'Pencil','soft',l.id):'').join('')}
        ${direct?btn('citation','Kontekst citata','Quote','quiet',s.id,'data-block="'+h(chosen.id)+'"'):''}
        ${btn('map','Karta argumenata','Waypoints','quiet',chosen.id)}
      </div>
    </section>`:''}
    ${g.pending.map(l=>'<div class="d-between"><span class="d-note">Odlomak više nije dostupan.</span>'+(l.id?btn('link-edit','Premjesti vezu','Link2','quiet',l.id):'')+'</div>').join('')}
    <div class="d-row">${btn('matrix','Matrica literature','Table2','quiet',s.id)}${btn('debate','Odnosi među izvorima','GitCompare','quiet',s.id)}</div>`);
  }
  function mountImpact(c){
    const {d,u,s}=model(c);
    if(!s)return;
    const graph=network(c,d,s);
    on(c,'source',id=>{u.source=id;u.off=false;u.active='';u.editDep='';c.refresh();});
    if(u.editDep)goFocus(c,'anchor');
    const flow=c.root.querySelector('.lit-flow');
    if(!flow)return;
    const paths=flow.querySelector('.lit-wires');
    const nodes=[...flow.querySelectorAll('[data-arm]')];
    const by=(arm,id)=>nodes.find(n=>n.dataset.arm===arm && (!id||n.dataset.id===id));
    const draw=()=>{
      const frame=flow.getBoundingClientRect();
      let svg='';
      const edge=(from,to,last=false)=>{
        if(!from||!to)return;
        const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
        const vertical=a.right>b.left+1;
        if(vertical && !last){
          const x1=a.left-frame.left+12, y1=a.bottom-frame.top;
          const x2=b.left-frame.left,y2=b.top+b.height/2-frame.top;
          const cx=Math.max(6,x2-10);
          svg+=`<g><path d="M ${x1} ${y1} Q ${cx} ${y1+5} ${cx} ${y1+15} V ${y2-8} Q ${cx} ${y2} ${x2} ${y2}"/><circle cx="${x2}" cy="${y2}" r="2.6"/></g>`;
          return;
        }
        const x=(vertical?a.left+a.width/2:a.right)-frame.left;
        const y=(vertical?a.bottom:a.top+a.height/2)-frame.top;
        const x2=(vertical?b.left+b.width/2:b.left)-frame.left;
        const y2=(vertical?b.top:b.top+b.height/2)-frame.top;
        const [mx,my]=[(x+x2)/2,(y+y2)/2];
        const control=vertical?`${x} ${my} ${x2} ${my}`:`${mx} ${y} ${mx} ${y2}`;
        const active=from.classList.contains('is-lit-on')||to.classList.contains('is-lit-on');
        svg+=`<g class="${last?'lit-indirect':''} ${active?'lit-traced':''}"><path d="M ${x} ${y} C ${control} ${x2} ${y2}"/><circle cx="${x}" cy="${y}" r="3"/><circle cx="${x2}" cy="${y2}" r="3"/>
        ${u.off&&!last?`<g class="lit-sever" transform="translate(${mx} ${my})"><circle r="8"/><path d="M-3 -3L3 3 M-3 3L3 -3"/></g>`:''}</g>`;
      };
      for(const b of graph.direct)edge(by('s'),by('a',b.id));
      for(const p of graph.pairs)edge(by('a',p.a),by('b',p.b),true);
      paths.innerHTML=svg;
    };
    draw();
    if(typeof ResizeObserver==='undefined')return;
    const observer=new ResizeObserver(draw);
    for(const node of [flow,...nodes])observer.observe(node);
    return ()=>observer.disconnect();
  }
  register('impact',{
    render:makeImpact,mount:mountImpact,
    action(c,cmd,el){
      if(shared(c,cmd,el))return;
      const {d,u,s}=model(c),id=el.dataset.id;
      switch(cmd){
        case 'lit-source-alt':u.source=id;u.off=false;u.active='';u.editDep='';break;
        case 'lit-mute':u.off=!u.off;break;
        case 'lit-focus':u.active=el.dataset.arm+id;u.editDep='';c.pick(id);break;
        case 'lit-link-add':u.editDep='new';break;
        case 'lit-link-edit':u.editDep=id;break;
        case 'lit-link-stop':u.editDep='';break;
        case 'lit-link-delete':d.links=d.links.filter(x=>x.id!==id);u.editDep='';u.active='';break;
        case 'lit-link-save':{
          const x=d.links.find(e=>e.id===u.editDep&&e.source===s.id),block=val(c,'anchor'),target=val(c,'target'),type=val(c,'role');
          if(!block)return err(c,'Odaberi odlomak.');
          if(target===block)return err(c,'Za posrednu vezu odaberi drugi odlomak.');
          if(d.links.some(l=>l!==x&&l.source===s.id&&l.block===block&&l.target===target))return err(c,'Veza već postoji. Uredi je uz odlomak.');
          const link={id:x?.id||c.uid(),source:s.id,block,type,target};
          if(x)Object.assign(x,link);else d.links.push(link);
          u.editDep='';u.active='a'+block;u.off=false;
          c.record?.('Veza s izvorom','Povezan je odlomak i zabilježena uloga izvora.',block);
          return c.refresh('Veza je spremljena u karti.');
        }
        default:return;
      }
      c.refresh();
    }
  });


  // The matrix stores annotations separately from the work's reference list.
  function visibleRows(d,u){
    const visible=d.rows.filter(r=>u.filter==='chosen'?u.chosen.includes(r.id):u.filter==='blank'?Object.keys(fields).some(k=>!r[k]?.trim()):true);
    if(u.by==='author')visible.sort((a,b)=>label(a).localeCompare(label(b),'hr'));
    return visible;
  }
  function matrixForm(d,u){
    const row=entry(d,u.editRow);
    const canDelete=row&&!row.demo&&!row.ref&&!row.file;
    return `<section class="d-card d-stack">
      <div class="d-between"><h3>${row?'Uredi izvor u matrici':'Dodaj izvor u matricu'}</h3>${mini('row-cancel','X','Odustani')}</div>
      ${row?.demo?'<p class="d-note">Ogledni prilog služi samo za vježbu.</p>':''}
      ${inp('title','Naslov izvora',row?.name)}
      <div class="lit-author-form">${inp('author','Autor ili skupina',row?.who)}${inp('year','Godina',row?.year)}</div>
      <div class="d-grid">${Object.entries(fields).map(([k,title])=>area(k,title,row?.[k])).join('')}</div>
      <div class="d-row">${btn('row-save',row?'Spremi':'Dodaj izvor','Check','primary')}${btn('row-cancel','Odustani','','quiet')}
      ${canDelete&&!u.remove?btn('row-ask','Ukloni','Trash2','quiet'):''}</div>
      ${canDelete&&u.remove?'<div class="d-row"><span class="d-note">Ukloniti ovaj izvor, njegove veze i bilješke o citatima iz ove matrice?</span>'+btn('row-delete','Ukloni izvor','Trash2','danger',row.id)+btn('row-keep','Zadrži','','quiet')+'</div>':''}
    </section>`;
  }
  function makeMatrix(c){
    const {d,u}=model(c);
    const rows=visibleRows(d,u), selected=d.rows.filter(r=>u.chosen.includes(r.id));
    if(u.editRow)return wrap(matrixForm(d,u));
    return wrap(`<div class="lit-tools">
      <div class="d-row">
        ${lbl('list','Prikaži',{all:'Sve izvore',chosen:'Odabrane izvore',blank:'Nepotpune zapise'},u.filter)}
        ${lbl('sort','Redoslijed',{order:'Po unosu',author:'Po autoru'},u.by)}
      </div>
      <div class="d-row">
        ${btn('row-add','Novi izvor','Plus','primary')}
        ${rows.length?btn('export','Preuzmi CSV','Download','quiet'):''}
      </div>
    </div>
    <div class="d-between">
      <span class="d-note">${d.rows.length?'Uredi bilješke izravno u ćelijama. Literatura u radu ostaje nepromijenjena.':'Dodaj prvi izvor ili ga unesi u literaturu rada.'}</span>
      <span class="d-note" id="lit-save-note" role="status"></span>
    </div>
    ${d.rows.some(r=>r.demo)?'<div class="lit-disclaimer">'+icon('BookOpenText',17)+' Skupine A, B i C izmišljeni su primjeri za usporedbu. Podaci iz priloga služe samo za vježbu.</div>':''}
    ${d.rows.length?`<div class="d-between lit-compare">
      <label class="lit-check"><input id="lit-all" type="checkbox" ${rows.length&&rows.every(r=>u.chosen.includes(r.id))?'checked':''} ${!rows.length?'disabled':''}> Odaberi sve u prikazu</label>
      <div class="d-row"><span class="d-note">Odabrano · ${selected.length}</span>
        ${u.filter==='chosen'?btn('row-all','Prikaži sve','List','quiet'):btn('row-compare','Usporedi','Columns2','soft','',selected.length<2?'disabled':'')}
        ${selected.length===2?btn('row-pair','Poveži par','GitCompare','soft'):''}
      </div>
    </div>`:''}
    ${rows.length?`<div class="lit-table-wrap">
      <table class="lit-grid"><thead><tr><th scope="col">Autor i izvor</th>${Object.values(fields).map(t=>'<th scope="col">'+t+'</th>').join('')}</tr></thead>
      <tbody>${rows.map(r=>`<tr class="${u.chosen.includes(r.id)?'is-lit-picked':''}">
        <th scope="row">
          <label class="lit-check"><input type="checkbox" data-lit-row="${h(r.id)}" ${u.chosen.includes(r.id)?'checked':''}><strong>${h(cut(label(r),72))}</strong></label>
          ${r.who?'<div class="lit-title">'+h(r.name)+'</div>':''}${tag(r)}
          <div class="d-row lit-rtools">
            ${mini('row-edit','Pencil','Uredi izvor',r.id)}
            ${mini('impact','Waypoints','Provjeri ovisnosti',r.id)}
            ${mini('citation','Quote','Pogledaj citat',r.id)}
            ${mini('debate','GitCompare','Poveži izvore',r.id)}
          </div>
        </th>
        ${Object.entries(fields).map(([key,title])=>`<td><label><span>${title}</span><textarea rows="4" data-lit-cell="${h(r.id)}" data-col="${key}" aria-label="${h(title+' · '+label(r))}" placeholder="Dodaj bilješku">${h(r[key])}</textarea></label></td>`).join('')}
      </tr>`).join('')}</tbody></table>
    </div>`:'<div class="d-empty">Nema izvora za ovaj prikaz.</div>'}`);
  }
  function saveCSV(rows){
    const safe=v=>{
      let value=String(v??'');
      if(/^\s*[=+\-@]/.test(value))value="'"+value;
      return '"'+value.replace(/"/g,'""')+'"';
    };
    const grid=[['Autor','Godina','Naslov',...Object.values(fields),'Podrijetlo'],...rows.map(r=>[r.who,r.year,r.name,...Object.keys(fields).map(k=>r[k]),r.demo?'Ogledni prilog':r.ref?'Literatura rada':r.file?'Lokalni PDF':'Ručni unos'])];
    const csv=grid.map(row=>row.map(safe).join(';')).join('\r\n');
    D30.download(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}),'Ductura-matrica-literature.csv');
  }
  register('matrix',{
    render:makeMatrix,
    mount(c){
      const {d,u}=model(c);
      if(u.editRow){
        rememberForm(c,u,'rowDraft',u.editRow,['title','author','year',...Object.keys(fields)]);
        goFocus(c,'title');return;
      }
      on(c,'list',v=>{u.filter=v;c.refresh();});
      on(c,'sort',v=>{u.by=v;c.refresh();});
      on(c,'all',()=>{
        const ids=visibleRows(d,u).map(s=>s.id);
        u.chosen=get(c,'all').checked?[...new Set([...u.chosen,...ids])]:u.chosen.filter(id=>!ids.includes(id));c.refresh();
      });
      for(const check of c.root.querySelectorAll('[data-lit-row]')){
        check.addEventListener('change',()=>{
          const id=check.dataset.litRow;
          u.chosen=check.checked?[...new Set([...u.chosen,id])]:u.chosen.filter(x=>x!==id);c.refresh();
        });
      }
      let pending=0;
      const save=()=>{
        clearTimeout(pending);pending=0;
        const ok=c.save();
        const note=get(c,'save-note');
        if(note)note.textContent=ok===false?'Promjene su dostupne u ovoj kartici.':'Spremljeno u matrici';
      };
      for(const input of c.root.querySelectorAll('[data-lit-cell]')){
        const resize=()=>{input.style.height='auto';input.style.height=Math.min(360,Math.max(86,input.scrollHeight+3))+'px';};
        resize();
        input.addEventListener('input',()=>{
          const row=entry(d,input.dataset.litCell);
          if(!row)return;
          row[input.dataset.col]=input.value;
          resize();clearTimeout(pending);
          get(c,'save-note').textContent='Spremam…';
          pending=setTimeout(save,330);
        });
        input.addEventListener('blur',()=>{if(pending)save();});
      }
      return ()=>{if(pending)save();};
    },
    action(c,cmd,el){
      if(shared(c,cmd,el))return;
      const {d,u}=model(c),id=el.dataset.id;
      switch(cmd){
        case 'lit-row-add':u.editRow='new';u.remove=false;break;
        case 'lit-row-edit':u.editRow=id;u.remove=false;break;
        case 'lit-row-ask':u.remove=true;break;
        case 'lit-row-keep':u.remove=false;break;
        case 'lit-row-cancel':delete u.rowDraft;u.editRow='';u.remove=false;break;
        case 'lit-row-all':u.filter='all';break;
        case 'lit-row-compare':u.filter='chosen';break;
        case 'lit-row-pair':
          if(u.chosen.length!==2)return;
          u.editRel='new';u.relFrom=u.chosen[0];u.relTo=u.chosen[1];u.edgeFocus='';u.relFilter='all';return c.go('debate');
        case 'lit-row-save':{
          const name=val(c,'title');
          if(!name)return err(c,'Upiši naslov izvora.');
          const row={name,who:val(c,'author'),year:val(c,'year'),...options(Object.keys(fields).map(k=>[k,val(c,k)]))};
          const existing=entry(d,u.editRow);
          if(existing)Object.assign(existing,row);
          else{row.id=c.uid();d.rows.unshift(row);u.source=row.id;u.off=false;u.active='';u.editDep='';u.filter='all';}
          delete u.rowDraft;u.editRow='';u.remove=false;
          return c.refresh('Izvor je spremljen u matrici.');
        }
        case 'lit-row-delete':{
          const source=entry(d,id);
          if(!source || source.demo || source.ref || source.file || !u.remove)return;
          d.rows=d.rows.filter(s=>s.id!==id);
          d.links=d.links.filter(l=>l.source!==id);
          d.relations=d.relations.filter(l=>l.from!==id&&l.to!==id);
          d.excerpts=d.excerpts.filter(l=>l.source!==id);
          delete u.rowDraft;u.chosen=u.chosen.filter(i=>i!==id);u.remove=false;u.editRow='';u.edgeFocus='';
          return c.refresh('Izvor je uklonjen iz matrice.');
        }
        case 'lit-export':return saveCSV(visibleRows(d,u));
        default:return;
      }
      c.refresh();
    }
  });

  // User-declared relationships only. A map marker opens the corresponding notes.
  const relNote=(rel)=>`<span class="lit-rel lit-${rel.type}"><i>${relGlyph[rel.type]}</i> ${rels[rel.type]}</span>`;
  function wheel(d,u,edges){
    const nodes=d.rows.filter(r=>edges.some(e=>[e.from,e.to].includes(r.id)));
    if(!nodes.length)return '<p class="d-empty">Za ovaj prikaz još nema zabilježenih odnosa.</p>';
    const many=nodes.length>6;
    const W=600,H=many?Math.ceil(nodes.length/2)*126+20:394;
    const positions=new Map(nodes.map((n,i)=>{
      const a=2*Math.PI*i/nodes.length-Math.PI/2;
      if(many)return [n.id,[i%2?485:115,73+126*Math.floor(i/2)]];
      if(nodes.length===2)return [n.id,[i===0?123:477,194]];
      return [n.id,[300+197*Math.cos(a),197+132*Math.sin(a)]];
    }));
    const point=(id)=>positions.get(id);
    const pairs=new Map();
    const pairKey=e=>JSON.stringify([e.from,e.to].sort());
    for(const e of edges){
      const k=pairKey(e);
      if(!pairs.has(k))pairs.set(k,[]);
      pairs.get(k).push(e);
    }
    return `<div class="lit-wheel ${many?'lit-wheel-many':''}" style="aspect-ratio:${W}/${H}">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        ${edges.map((e,i)=>{
          const [x,y]=point(e.from),[x2,y2]=point(e.to);
          const group=pairs.get(pairKey(e));
          const spread=(group.indexOf(e)-(group.length-1)/2)*Math.min(83,250/group.length)*(e.from<e.to?1:-1);
          const length=Math.hypot(y2-y,x2-x)||1;
          const cx=(many?(x===x2?300:(x+x2)/2):300)+spread*(y2-y)/length;
          const cy=(many?(y+y2)/2:199)-spread*(x2-x)/length;
          const pX=(x+2*cx+x2)/4,pY=(y+2*cy+y2)/4;
          return `<g class="lit-${e.type}"><path d="M ${x} ${y} Q ${cx} ${cy} ${x2} ${y2}"></path>
            <circle cx="${pX}" cy="${pY}" r="16"></circle>
            <text x="${pX}" y="${pY+7}" text-anchor="middle">${relGlyph[e.type]}</text></g>`;
        }).join('')}
      </svg>
      ${nodes.map((r,i)=>{
        const [x,y]=point(r.id);
        return `<button type="button" class="lit-author ${u.edgeFocus===r.id?'is-lit-picked':''}" data-do="lit-author" data-id="${h(r.id)}" style="left:${x/W*100}%;top:${y/H*100}%" title="${h(r.name)}" aria-pressed="${u.edgeFocus===r.id}">
          <strong>${h(cut(label(r),31))}</strong><small>${h(cut(r.name,42))}</small>
        </button>`;
      }).join('')}
    </div>`;
  }
  function relForm(d,u){
    const x=d.relations.find(r=>r.id===u.editRel);
    return `<section class="d-card d-stack">
      <div class="d-between"><h3>${x?'Uredi odnos':'Poveži dva izvora'}</h3>${mini('rel-stop','X','Zatvori uređivanje')}</div>
      ${lbl('first','Prvi izvor',picklist(d),x?.from||u.relFrom||d.rows[0].id)}
      ${lbl('second','Drugi izvor',picklist(d),x?.to||u.relTo||d.rows[1].id)}
      ${lbl('relation','Kako se odnose?',rels,x?.type||'agree')}
      ${area('reason','Oko čega se slažu ili razlikuju?',x?.note,'Zapiši svoju usporedbu')}
      <div class="d-row">${btn('rel-save','Spremi odnos','Check','primary')}${x?btn('rel-delete','Ukloni','Trash2','quiet',x.id):''}</div>
    </section>`;
  }
  function makeDebate(c){
    const {d,u}=model(c);
    if(d.rows.length<2)return empty('Za usporedbu dodaj barem dva izvora u matricu.');
    const filter=u.relFilter||'all';
    const edges=d.relations.filter(e=>entry(d,e.from)&&entry(d,e.to)&&
      (filter==='all'||e.type===filter)&&(!u.edgeFocus||[e.to,e.from].includes(u.edgeFocus)));
    return wrap(`<div class="lit-tools">
      <div class="d-row">
        ${lbl('rel-filter','Odnos',{all:'Svi odnosi',...rels},filter)}
        ${lbl('rel-who','Izvor',{'':'Svi izvori',...picklist(d)},u.edgeFocus||'')}
      </div>
      <div class="d-row">${btn('rel-add','Poveži izvore','Plus','primary')}${btn('matrix','Matrica','Table2','quiet')}</div>
    </div>
    <div class="lit-duet">
      <section class="d-card d-stack">
        <div class="d-row lit-legend">${Object.keys(rels).map(type=>relNote({type})).join('')}</div>
        <div class="lit-wheel-frame">${wheel(d,u,edges)}</div>
        <div class="d-between"><span class="d-note">Odaberi autora za prikaz njegovih veza.</span>${u.edgeFocus||filter!=='all'?btn('rel-clear','Pokaži sve','RotateCcw','quiet'):''}</div>
        ${edges.some(e=>e.id.startsWith('r-'))?'<p class="d-note">Odnosi između skupina A, B i C ogledni su primjeri. Ostale usporedbe unose čitatelji.</p>':''}
      </section>
      <div class="d-stack">
        ${u.editRel?relForm(d,u):edges.length?edges.map(e=>`<section class="d-card d-stack lit-edge lit-${e.type}">
          <div class="d-between">${relNote(e)}${mini('rel-edit','Pencil','Uredi odnos',e.id)}</div>
          <strong>${h(label(entry(d,e.from)))} <span class="lit-x">/</span> ${h(label(entry(d,e.to)))}</strong>
          <p>${h(e.note)}</p>
        </section>`).join(''):'<div class="d-card d-stack"><h3>Dodaj svoju usporedbu</h3><span class="d-note">Odaberi dva izvora i zapiši kako se njihovi nalazi odnose jedan prema drugome.</span><div>'+btn('rel-add','Poveži izvore','Plus')+'</div></div>'}
      </div>
    </div>`);
  }
  register('debate',{
    render:makeDebate,
    mount(c){
      const {u}=model(c);
      on(c,'rel-filter',id=>{u.relFilter=id;u.editRel='';c.refresh();});
      on(c,'rel-who',id=>{u.edgeFocus=id;u.editRel='';c.refresh();});
      if(u.editRel){
        const pair=()=>JSON.stringify([u.relFrom,u.relTo]);
        const draft=rememberForm(c,u,'relationDraft',u.editRel==='new'?pair():u.editRel,['first','second','relation','reason']);
        if(draft&&u.editRel==='new'){
          on(c,'first',id=>{u.relFrom=id;draft.id=pair();});
          on(c,'second',id=>{u.relTo=id;draft.id=pair();});
        }
        goFocus(c,'first');
      }
    },
    action(c,cmd,el){
      if(shared(c,cmd,el))return;
      const {d,u}=model(c),id=el.dataset.id;
      switch(cmd){
        case 'lit-author':u.edgeFocus=u.edgeFocus===id?'':id;u.editRel='';break;
        case 'lit-rel-clear':u.edgeFocus='';u.relFilter='all';break;
        case 'lit-rel-add':
          u.relFrom=u.edgeFocus||d.rows[0].id;u.relTo=d.rows.find(x=>x.id!==u.relFrom)?.id;u.editRel='new';break;
        case 'lit-rel-edit':u.editRel=id;break;
        case 'lit-rel-delete':delete u.relationDraft;d.relations=d.relations.filter(e=>e.id!==id);u.editRel='';break;
        case 'lit-rel-stop':delete u.relationDraft;u.editRel='';break;
        case 'lit-rel-save':{
          const from=val(c,'first'),to=val(c,'second'),type=val(c,'relation'),note=val(c,'reason');
          if(from===to||!entry(d,from)||!entry(d,to))return err(c,'Odaberi dva različita izvora.');
          if(!note)return err(c,'Zapiši po čemu su izvori povezani.');
          const old=d.relations.find(e=>e.id===u.editRel);
          const relation={id:old?.id||c.uid(),from,to,type,note};
          if(old)Object.assign(old,relation);else d.relations.unshift(relation);
          delete u.relationDraft;u.editRel='';u.relFilter='all';u.edgeFocus='';
          c.record?.('Usporedba izvora','Zabilježen je odnos između dvaju izvora u matrici.','');
          return c.refresh('Odnos je spremljen.');
        }
        default:return;
      }
      c.refresh();
    }
  });

  // Citation text is pasted or transcribed by the reader. A PDF link opens the original page.
  function citationForm(c,d,u){
    const x=d.excerpts.find(e=>e.id===u.editCite);
    const s=entry(d,x?.source||u.citeSource)||d.rows[0];
    const b=block(c,x?x.block:c.args?.block||c.selected);
    const files=c.data.srcPdf?.files||[];
    return `<div class="lit-duet">
      <section class="d-card d-stack">
        <div class="d-between"><h3>${x?'Uredi izvadak':'Novi izvadak'}</h3>
        ${d.excerpts.length?mini('cite-back','X','Odustani'):''}</div>
        <div class="lit-source-form">${lbl('cite-ref','Izvor',picklist(d),s.id)}${inp('page','Stranica',x?.page||'','npr. 15','number')}</div>
        ${files.length?lbl('cite-file','Lokalni PDF uz ovaj izvadak',options([['','Prema izvoru u matrici'],...files.map(f=>[f.id,f.name])]),x?.file||''):''}
        ${lbl('cite-anchor','Odlomak u radu',choices(c,'Bez poveznice s radom'),b?.id||'')}
        <details class="lit-paste" ${x?'':'open'}>
          <summary>Označi navod u zalijepljenom tekstu</summary>
          <div class="d-stack">
            ${area('raw','Tekst iz izvora','','Zalijepi odlomak iz izvora i označi riječi koje želiš citirati.')}
            <div>${btn('extract','Razdvoji oko odabira','Highlighter')}</div>
          </div>
        </details>
        <p class="d-note">Možeš i ručno ispuniti tri polja. Prepiši točan tekst s izvornika.</p>
      </section>
      <section class="d-card d-stack">
        ${area('before','Tekst prije navoda',x?.before)}
        ${area('quote','Navod',x?.quote)}
        ${area('after','Tekst poslije navoda',x?.after)}
        <div class="d-row">${btn('cite-save','Spremi izvadak','Check','primary')}${d.excerpts.length?btn('cite-back','Odustani','','quiet'):''}${x?btn('cite-remove','Ukloni','Trash2','quiet',x.id):''}</div>
        ${u.askCite&&x?'<div class="d-row">Ukloniti izvadak i bilješku o provjeri? '+btn('cite-delete','Ukloni izvadak','Trash2','danger',x.id)+'</div>':''}
      </section>
    </div>`;
  }
  function showCite(c){
    const {d,u}=model(c);
    if(!d.rows.length)return empty('Najprije dodaj izvor u matricu literature.');
    if(c.args?.block && u.citeArg!==c.args){
      const match=d.excerpts.find(e=>e.block===c.args.block&&(!u.citeSource || e.source===u.citeSource));
      if(match){u.excerpt=match.id;u.writeCite=false;}
      else {u.writeCite=true;u.editCite='';}
    }
    u.citeArg=c.args;
    const x=d.excerpts.find(e=>e.id===u.excerpt)||d.excerpts[0];
    if(u.writeCite||!x)return wrap(citationForm(c,d,u));
    const s=entry(d,x.source);
    const b=block(c,x.block);
    const canOpen=x.file?c.data.srcPdf?.files?.some(f=>f.id===x.file):s?.file===PDF||c.data.srcPdf?.files?.some(f=>f.id===s?.file)||!!pdfMarks(c,s).length;
    const neighbors=paras(c).filter(p=>p.chapter===b?.chapter),i=neighbors.indexOf(b);
    const note=(v,label)=>v?'<p>'+h(v)+'</p>':'<small>'+label+' nije unesen.</small>';
    return wrap(`<div class="lit-tools">
      ${lbl('excerpt','Spremljeni izvadak',options(d.excerpts.map(item=>{
        const src=entry(d,item.source);
        return [item.id,cut([src?.who||src?.name,item.page?'str. '+item.page:'',item.quote].filter(Boolean).join(' · '),115)];
      })),x.id)}
      <div class="d-row">${btn('cite-add','Novi izvadak','Plus','primary')}${btn('cite-edit','Uredi','Pencil','soft',x.id)}</div>
    </div>
    <div class="lit-duet">
      <div class="d-stack">
        <section class="d-paper lit-excerpt">
          <div class="d-between"><span class="lit-biblio">${h(label(s))}</span>${x.page?'<small>str. '+h(x.page)+'</small>':''}</div>
          <h2>${h(s.name)}</h2>
          <div class="lit-passage"><span>Prije</span>${note(x.before,'Prethodni tekst')}</div>
          <div class="lit-passage lit-center"><span>Navod</span><p><mark>${h(x.quote)}</mark></p></div>
          <div class="lit-passage"><span>Poslije</span>${note(x.after,'Sljedeći tekst')}</div>
          <footer>${s.demo?'Ogledni prilog za vježbu':'Ručni prijepis'} · ${x.demo?'Primjer izvornog teksta':'Tekst koji je unio čitatelj'}</footer>
        </section>
        <div class="d-row">
          ${canOpen?btn('cite-pdf','Otvori stranicu PDF-a','FileSearch','soft',x.id):btn('cite-addpdf','Dodaj PDF','FileUp','soft',x.id)}
          ${btn('impact','Provjeri veze','Waypoints','quiet',s.id)}
        </div>
      </div>
      <div class="d-stack">
        <section class="d-card d-stack">
          <div class="d-between"><span class="d-kicker">U radu</span>${b?btn('jump','Na odlomak','ArrowUpRight','quiet',b.id):''}</div>
          ${b?`<div class="d-quote">${h(b.text)}</div>
          ${neighbors[i-1]||neighbors[i+1]?`<details><summary>Susjedni odlomci</summary>
            ${neighbors[i-1]?'<div class="lit-neighbor"><strong>Prije</strong><p>'+h(neighbors[i-1].text)+'</p></div>':''}
            ${neighbors[i+1]?'<div class="lit-neighbor"><strong>Poslije</strong><p>'+h(neighbors[i+1].text)+'</p></div>':''}
          </details>`:''}`:'<p class="d-note">Izvadak nema dostupan odlomak. Uredi ga za povezivanje s radom.</p>'}
        </section>
        <section class="d-card d-stack">
          <div class="d-between"><h3>Provjera konteksta</h3><span class="d-tag">${h(statuses[x.status]||statuses.open)}</span></div>
          ${lbl('status','Moja procjena',statuses,x.status)}
          ${area('comment','Bilješka o značenju',x.note,'Postoji li ograda koja mijenja smisao navoda?')}
          <div>${btn('review-cite','Spremi provjeru','Check','primary',x.id)}</div>
        </section>
      </div>
    </div>`);
  }
  register('citation',{
    render:showCite,
    mount(c){
      const {u}=model(c);
      on(c,'excerpt',id=>{u.excerpt=id;u.writeCite=false;c.refresh();});
      const excerpt=get(c,'excerpt')?.value;
      if(excerpt&&get(c,'comment')&&c.privateReview&&c.teacher&&!c.imported){
        const drafts=u.reviewDrafts??=new Map();
        if(!drafts.has(excerpt))drafts.set(excerpt,{});
        window.D30.tableDraft(drafts.get(excerpt),[get(c,'status'),get(c,'comment')]);
      }
      const p=get(c,'page');
      if(p){
        p.min='1';p.step='1';
        const id=u.editCite||'new:'+get(c,'cite-ref').value;
        const draft=rememberForm(c,u,'citeDraft',id,['cite-ref','page','cite-file','cite-anchor','raw','before','quote','after']);
        if(draft&&!u.editCite)on(c,'cite-ref',source=>{u.citeSource=source;draft.id='new:'+source;});
      }
    },
    action(c,cmd,el){
      if(shared(c,cmd,el))return;
      const {d,u}=model(c),id=el.dataset.id;
      const x=d.excerpts.find(v=>v.id===id);
      switch(cmd){
        case 'lit-cite-add':
          u.writeCite=true;u.editCite='';u.askCite=false;u.citeSource=d.excerpts.find(i=>i.id===u.excerpt)?.source||u.source;break;
        case 'lit-cite-edit':u.writeCite=true;u.editCite=id;u.askCite=false;break;
        case 'lit-cite-back':delete u.citeDraft;u.writeCite=false;u.editCite='';u.askCite=false;break;
        case 'lit-cite-remove':u.askCite=true;break;
        case 'lit-cite-delete':
          if(!u.askCite)return;
          u.reviewDrafts?.delete(id);delete u.citeDraft;d.excerpts=d.excerpts.filter(v=>v.id!==id);u.writeCite=false;u.askCite=false;u.editCite='';u.excerpt='';break;
        case 'lit-extract':{
          const text=get(c,'raw'),start=text.selectionStart,end=text.selectionEnd;
          if(start===end||!text.value.slice(start,end).trim())return err(c,'Označi riječi u zalijepljenom tekstu.');
          get(c,'before').value=text.value.slice(0,start).trim();
          get(c,'quote').value=text.value.slice(start,end).trim();
          get(c,'after').value=text.value.slice(end).trim();
          get(c,'quote').dispatchEvent(new Event('input'));
          goFocus(c,'quote');return;
        }
        case 'lit-cite-save':{
          const old=d.excerpts.find(v=>v.id===u.editCite);
          const source=val(c,'cite-ref'),quote=val(c,'quote'),page=val(c,'page'),bid=val(c,'cite-anchor');
          if(!source || !quote)return err(c,'Odaberi izvor i upiši navod.');
          if(page && (!Number.isSafeInteger(+page)|| +page<1))return err(c,'Broj stranice mora biti pozitivan cijeli broj.');
          const s=entry(d,source),file=val(c,'cite-file');
          const max=(file||s.file)===PDF?2:c.data.srcPdf?.files?.find(f=>f.id===(file||s.file))?.pages;
          if(page && max && +page>max)return err(c,'Odabrani PDF ima ukupno '+max+' str.');
          const mark=pdfMarks(c,file?{file}:s).find(m=>m.block===bid && (!page || +page===m.page));
          const item={id:old?.id||c.uid(),before:val(c,'before'),after:val(c,'after'),quote,page:page||String(mark?.page||''),source,block:bid,
            file,mark:mark?.id||'',note:old?.note||'',status:'open',demo:false};
          if(old)Object.assign(old,item);else d.excerpts.unshift(item);
          delete u.citeDraft;u.writeCite=false;u.excerpt=item.id;u.citeSource=source;u.editCite='';u.askCite=false;
          return c.refresh('Izvadak je spremljen za provjeru.');
        }
        case 'lit-review-cite':
          if(!x)return;
          u.reviewDrafts?.delete(id);
          x.note=val(c,'comment');x.status=val(c,'status');
          c.record?.('Ručna provjera citata','Zabilježena je čitateljska provjera konteksta navoda.',x.block||'');
          return c.refresh('Provjera je spremljena.');
        case 'lit-cite-pdf':if(x)openPDF(c,x.file?{file:x.file}:entry(d,x.source),x.block,x.page,x.mark);return;
        case 'lit-cite-addpdf':{
          if(!x)return;
          delete c.ui.srcPdf;
          return c.go('pdf',{block:x.block,source:entry(d,x.source)?.ref});
        }
        default:return;
      }
      c.refresh();
    }
  });
})();
