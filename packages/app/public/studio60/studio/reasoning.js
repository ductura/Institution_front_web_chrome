/* Ductura · argumentation, paragraph roles and versioned research plans */
(() => {
  'use strict';
  const {register,h,icon,button,field,select} = window.D30;
  const types = {
    question:['Istraživačko pitanje','Pitanje','CircleHelp',0],
    theory:['Teorijski pojam','Pojam','BookOpen',1],
    claim:['Tvrdnja','Tvrdnja','Flag',1],
    hypothesis:['Hipoteza','Hipoteza','Lightbulb',1],
    method:['Metoda','Metoda','ListChecks',1],
    argument:['Argument','Argument','Layers',2],
    evidence:['Podatak ili dokaz','Dokaz','ChartNoAxesColumn',2],
    example:['Primjer','Primjer','BookMarked',2],
    counter:['Protuargument','Protuargument','GitCompare',2],
    interpretation:['Interpretacija','Tumačenje','ScanText',2],
    limitation:['Ograničenje','Ograničenje','Scan',2],
    conclusion:['Zaključak','Zaključak','CheckCheck',3]
  };
  const roles = Object.fromEntries(Object.entries(types).map(([k,v])=>[k,v[0]]));
  const links = {grounds:'Daje temelj',supports:'Podupire',tests:'Provjerava',limits:'Ograničava',illustrates:'Ilustrira',connects:'Povezuje se'};
  const modeWrite = c => !c.teacher && !c.frozen;
  const canMap = c => modeWrite(c) || teacherReview(c);
  const byId = (c,id) => c.blocks.find(b=>b.id===id);
  const candidates = c => c.blocks.filter(b=>b.text?.trim() && !/^h[1-6]$/.test(b.kind));
  const cut = (s,n=49) => s && s.length>n ? s.slice(0,n-1).trimEnd()+'…' : (s||'');
  const attr = id => `data-id="${h(id)}"`;
  const act = (cmd,label,ic,variant='',id='') => button('rg-'+cmd,label,ic,variant,id?attr(id):'');
  const get = (c,id) => c.root.querySelector('#rg-'+id)?.value.trim()||'';
  const opts = c => Object.fromEntries(candidates(c).map((b,i)=>[b.id,`${i+1}. ${b.heading||'Rad'} · ${cut(b.text,65)}`]));
  const paragraph = (c,id,cl='d-quote') => byId(c,id)?.text ? `<div class="${cl} rg-excerpt">${h(byId(c,id).text)}</div>` :
    '<p class="d-note">Izvorni odlomak nije dostupan u ovoj verziji rada.</p>';
  const badge = k => `<span class="rg-badge">${icon(types[k][2],15)}${h(types[k][0])}</span>`;
  const row = list => `<div class="d-row">${list.filter(Boolean).join('')}</div>`;
  const warning = '<p class="rg-error" role="alert" hidden></p>';
  function fail(c,msg){
    const box=c.root.querySelector('.rg-error');
    if(!box)return c.toast(msg);
    box.textContent=msg;box.hidden=false;box.scrollIntoView({block:'nearest'});
  }
  function base(c){
    const empty={nodes:[],edges:[],registrations:[]};
    if(!c.demo)return empty;
    // The sample labels belong only to the fictional manuscript.
    empty.nodes=[
      ['rq','b','question','Jesu li praćenje objava i sudjelovanje povezani?'],
      ['th','s','theory','Politička participacija'],
      ['me','g','method','Uzorak od 120 studenata'],
      ['ev','j','evidence','38 od 60 prema 24 od 60'],
      ['al','l','counter','Prethodni interes za politiku'],
      ['en','n','conclusion','Povezanost ne dokazuje uzrok'],
      ['ex','e','example','Tri različite aktivnosti'],
      ['li','i','limitation','Prigodni uzorak'],
      ['in','o','interpretation','Put konkretne poruke']
    ].map(([id,block,type,label],i)=>({id,block,type,label,onMap:i<6}));
    empty.edges=[
      ['rq','th','connects'],['rq','plan','connects'],['rq','me','connects'],
      ['th','ev','grounds'],['plan','ev','connects'],['plan','al','connects'],
      ['me','al','connects'],['ev','en','supports'],['al','en','limits']
    ].map(([from,to,type],i)=>({from,to,type,id:'link'+i}));
    empty.registrations=[{
      id:'first',name:'Polazište istraživanja',block:'b',version:'V1',date:'17. 11. 2026.',sample:true,
      hypothesis:'Studenti koji svakodnevno prate političke objave češće će navesti barem jednu političku aktivnost izvan mreže.',
      method:'Usporediti udjele studenata u dvjema skupinama prema učestalosti praćenja objava. Upitnikom obuhvatiti proteklih dvanaest mjeseci.',
      criterion:'Usporediti udjele u uzorku. Povezanost sama po sebi ne utvrđuje uzročnost.',reason:''
    }];
    return empty;
  }
  function store(c){
    const data=c.data.reasoning??=base(c);
    // Session cursor is reset on a change of document, view or role.
    const scope=[c.title,c.version,c.teacher,c.host].join('|');
    if(c.ui.reasoning?.scope!==scope)c.ui.reasoning={scope};
    return [data,c.ui.reasoning];
  }
  function allNodes(d){
    const r=d.registrations.at(-1);
    const list=d.nodes.filter(n=>n.onMap);
    if(r)list.splice(Math.min(2,list.length),0,{id:'plan',type:'hypothesis',block:r.block,label:r.name,registered:true});
    return list;
  }
  const lookup=(d,id)=>allNodes(d).find(n=>n.id===id)||d.nodes.find(n=>n.id===id);
  const nameOf=(c,n)=>n.label||cut(byId(c,n.block)?.text,52)||'Nedostupan odlomak';
  const neighbors=(d,id)=>d.edges.filter(e=>e.from===id||e.to===id);
  const related=(e,id)=>e.from===id?e.to:e.from;
  const missing=(c,n)=>!byId(c,n.block)?.text;
  function activeNode(c,d,u){
    const ns=allNodes(d);
    const key=c.args?.block||'';
    if(key && (u.mapArg!==key || u.mapArgs!==c.args)){
      const n=ns.find(x=>x.block===key);
      if(n)u.active=n.id;
      else if(byId(c,key))u.suggest=key;
      u.mapArg=key;u.mapArgs=c.args;
    }
    const n=ns.find(x=>x.id===u.active)||ns.find(x=>x.id==='en')||ns[0];
    u.active=n?.id;
    return n;
  }
  const nodeButton=(c,n,active,near)=>{
    const [full,brief,ic]=types[n.type];
    const isActive=active?.id===n.id;
    return `<button type="button" class="rg-node ${isActive?'rg-selected':near.has(n.id)?'rg-near':'rg-far'}" data-do="rg-select" ${attr(n.id)} aria-pressed="${isActive}" aria-label="${h(full+' · '+nameOf(c,n))}">
       <span class="rg-label">${icon(missing(c,n)?'TriangleAlert':ic,15)}${h(brief)}${n.registered?icon('LockKeyhole',12):''}</span>
       <span class="rg-node-text">${h(cut(nameOf(c,n),78))}</span>
     </button>`;
  };
  function renderGraph(c,d,u,current){
    const linksHere=neighbors(d,current?.id);
    const near=new Set(linksHere.map(e=>related(e,current?.id)));
    const ns=allNodes(d).filter(n=>!u.local||near.has(n.id)||n.id===current?.id);
    const levels=[0,1,2,3].map(rank=>ns.filter(n=>types[n.type][3]===rank)).filter(a=>a.length);
    return `<div class="rg-chart" role="group" aria-label="Povezani dijelovi argumenta">
      <svg class="rg-paths" aria-hidden="true"></svg>
      ${levels.map(a=>`<div class="rg-tier rg-count-${Math.min(3,a.length)}">${a.map(n=>nodeButton(c,n,current,near)).join('')}</div>`).join('')}
      </div>`;
  }
  function draw(c){
    const [d,u]=store(c),chart=c.root.querySelector('.rg-chart');
    if(!chart)return;
    const svg=chart.querySelector('svg'),bounds=chart.getBoundingClientRect();
    const points=new Map();
    for(const node of chart.querySelectorAll('.rg-node')){
      const r=node.getBoundingClientRect(),l=r.left-bounds.left,t=r.top-bounds.top;
      points.set(node.dataset.id,{x:l+r.width/2,y:t+r.height/2,t,l,r:l+r.width,b:t+r.height});
    }
    const highlight=e=>e.from===u.active||e.to===u.active;
    const chunks=[];
    for(const e of [...d.edges].sort((a,b)=>Number(highlight(a))-Number(highlight(b)))){
      const a=points.get(e.from),b=points.get(e.to);if(!a||!b)continue;
      let path,x1,y1,x2,y2,arrow='';
      const s=b.y>a.y?1:-1;
      if(Math.abs(b.y-a.y)<22){
        const direction=b.x>a.x?1:-1;
        x1=direction>0?a.r:a.l;x2=direction>0?b.l:b.r;y1=a.y;y2=b.y;
        if(Math.abs(x2-x1)<46)path=`M${x1},${y1} L${x2},${y2}`;
        else {
          x1=a.x;x2=b.x;y1=a.t;y2=b.t;
          path=`M${x1} ${y1} C${x1} ${y1-32} ${x2} ${y2-32} ${x2} ${y2}`;
        }
      } else {
        x1=a.x;x2=b.x;y1=s>0?a.b:a.t;y2=s>0?b.t:b.b;
        const dy=Math.abs(y2-y1);
        if(dy>125){
          const track=(x1+x2)/2<bounds.width/2?9:bounds.width-9;
          path=`M${x1} ${y1} C${x1} ${y1+s*24} ${track} ${y1+s*9} ${track} ${y1+s*39} L${track} ${y2-s*39} C${track} ${y2-s*9} ${x2} ${y2-s*24} ${x2} ${y2}`;
        }else{
          const mid=(y1+y2)/2;
          path=`M${x1} ${y1} C${x1} ${mid+7*s} ${x2} ${mid-7*s} ${x2} ${y2}`;
        }
        if(highlight(e))arrow=`<path d="M${x2-3} ${y2-8*s} L${x2} ${y2-4*s} L${x2+3} ${y2-8*s}"/>`;
      }
      chunks.push(`<g class="${highlight(e)?'rg-lit':''}"><path d="${path}" ${e.type==='limits'?'stroke-dasharray="4 4"':''}/><circle cx="${x1}" cy="${y1}" r="2"/><circle cx="${x2}" cy="${y2}" r="2"/>${arrow}</g>`);
    }
    svg.innerHTML=chunks.join('');
  }
  function mount(c){
    let observer,raf;
    const [,u]=store(c);
    const chart=c.root.querySelector('.rg-chart');
    if(chart){
      draw(c);
      if(window.ResizeObserver){
        observer=new ResizeObserver(()=>draw(c));
        observer.observe(chart);for(const n of chart.querySelectorAll('.rg-node'))observer.observe(n);
      }
    }
    const picker=c.root.querySelector('#rg-block');
    const sync=()=>{const preview=c.root.querySelector('.rg-picked');if(preview)preview.textContent=byId(c,picker.value)?.text||''};
    picker?.addEventListener('change',sync);
    const review=c.root.querySelector('[data-hypothesis]');
    const keepDraft=()=>{
      const drafts=u.reviewDrafts??=new Map();
      drafts.set(review.dataset.hypothesis,{
        note:review.querySelector('#rg-private').value,
        question:review.querySelector('#rg-question')?.value??drafts.get(review.dataset.hypothesis)?.question,
        finding:picker?.value||''
      });
    };
    review?.addEventListener('input',keepDraft);
    review?.addEventListener('change',keepDraft);
    const filters=['chapter','role'].map(k=>c.root.querySelector('#rg-'+k)).filter(Boolean);
    const filter=event=>{
      u[event.target.id.slice(3)]=event.target.value;u.focus=event.target.id;teacherReview(c)?c.redraw():c.refresh();
    };
    for(const f of filters)f.addEventListener('change',filter);
    if(u.focus){c.root.querySelector('#'+u.focus)?.focus({preventScroll:true});delete u.focus}
    const seek=u.seek;delete u.seek;
    if(seek)raf=requestAnimationFrame(()=>{
       const el=c.root.querySelector('.rg-'+seek);
       if(el && (seek!=='inspect'||!chart||c.root.clientWidth<=865||el.classList.contains('d-card')))el.scrollIntoView({block:seek==='inspect'||seek==='form'?'start':'nearest'});
    });
    return ()=>{
      if(review){
        // A restored field can change without dispatching input. Keep it in the current view only.
        keepDraft();
        review.removeEventListener('input',keepDraft);
        review.removeEventListener('change',keepDraft);
      }
      observer?.disconnect();if(raf)cancelAnimationFrame(raf);
      picker?.removeEventListener('change',sync);
      for(const f of filters)f.removeEventListener('change',filter);
    };
  }
  function nodeForm(c,d,u,fromTags){
    const n=d.nodes.find(x=>x.id===u.edit?.id),start=u.edit?.block||n?.block||c.selected;
    const id=candidates(c).some(b=>b.id===start)?start:candidates(c)[0]?.id;
    if(!id)return `<div class="d-empty"${waitForText(c)}>${teacherReview(c)?'Nema dostupnih odlomaka za označavanje.':'Najprije napiši odlomak u radu.'}</div>`+act('cancel','Natrag','ArrowLeft');
    const type=n?.type||u.edit?.type||'claim';
    return `<aside class="d-card d-stack rg-inspect">
      <div class="d-between"><h2>${n?'Uredi oznaku':fromTags?'Nova oznaka':'Dodaj na kartu'}</h2>${act('cancel','Zatvori','X','quiet')}</div>
      ${teacherReview(c)?'<p class="d-note">Oznake i veze ostaju na tvojoj privatnoj karti. Tekst rada ostaje neizmijenjen.</p>':''}
      ${select('rg-block','Odlomak',opts(c),id)}
      <div class="d-quote rg-picked">${h(byId(c,id).text)}</div>
      ${select('rg-type','Uloga odlomka',roles,type)}
      ${field('rg-caption','Kratki naslov',n?.label||'','Početak odlomka ako ostaviš prazno','text','maxlength="100"')}
      <label class="rg-check"><input id="rg-show" type="checkbox" ${(n?n.onMap:true)?'checked':''}>Prikaži na karti</label>
      ${warning}
      ${row([act(fromTags?'save-tag':'save-node','Spremi oznaku','Check','primary'),n&&act('remove-node','Ukloni','Trash2','quiet',n.id)])}
      ${u.confirm===n?.id&&n?`<div class="d-stack"><p>Ukloniti oznaku i sve njezine veze? Tekst ostaje u radu.</p>${act(fromTags?'confirm-tag':'confirm-node','Da, ukloni','Trash2','danger',n.id)}</div>`:''}
      </aside>`;
  }
  function edgeForm(c,d,u,current){
    const e=d.edges.find(x=>x.id===u.edge.id);
    const points=allNodes(d).filter(n=>n.id!==current.id);
    const id=e?related(e,current.id):points.find(n=>!neighbors(d,current.id).some(l=>related(l,current.id)===n.id))?.id||points[0]?.id;
    return `<aside class="d-card d-stack rg-inspect">
      <div class="d-between"><h2>${e?'Uredi vezu':'Poveži dijelove'}</h2>${act('cancel','Zatvori','X','quiet')}</div>
      ${badge(current.type)}<div class="d-quote">${h(nameOf(c,current))}</div>
      ${select('rg-other','Drugi dio',Object.fromEntries(points.map(p=>[p.id,types[p.type][1]+' · '+cut(nameOf(c,p),40)])),id)}
      ${select('rg-dir','Smjer veze',{'out':'Od odabranog dijela prema drugom','in':'Od drugog dijela prema odabranom'},e?e.to===current.id?'in':'out':types[current.type][3]>1?'in':'out')}
      ${select('rg-rel','Odnos',links,e?.type||'supports')}
      ${field('rg-note','Obrazloženje',e?.note||'','Opiši vezu svojim riječima','area','maxlength="1300"')}
      ${warning}
      ${row([act('save-edge','Spremi vezu','Link2','primary'),e&&act('remove-edge','Ukloni vezu','Unlink2','quiet',e.id)])}
      </aside>`;
  }
  function inspect(c,d,u,n){
    const can=canMap(c),block=byId(c,n.block),siblings=neighbors(d,n.id),reg=d.registrations.at(-1);
    const marked=teacherReview(c)&&n.type==='hypothesis'&&d.markedHypotheses?.some(item=>item.block===n.block);
    const flow=siblings.map(e=>{
      const to=lookup(d,related(e,n.id));if(!to)return '';
      let forward=e.from===n.id;
      const label=forward?links[e.type]:({grounds:'Polazište',supports:'Potpora',tests:'Provjera',limits:'Ograničenje',illustrates:'Primjer',connects:'Povezano'})[e.type];
      return `<div class="rg-edge"><button type="button" data-do="rg-select" ${attr(to.id)}>${icon(forward?'ArrowRight':'ArrowLeft',16)}
        <span><small>${h(label)}</small><b>${h(cut(nameOf(c,to),65))}</b>${e.note?`<em>${h(e.note)}</em>`:''}</span></button>
        ${can?`<button type="button" class="rg-pen" data-do="rg-edge" ${attr(e.id)} aria-label="Uredi vezu · ${h(nameOf(c,to))}" title="Uredi vezu">${icon('PenLine',15)}</button>`:''}</div>`;
    }).join('');
    return `<aside class="d-stack rg-inspect">
      <div class="d-paper rg-leaf">
        <div class="d-between">${badge(n.type)}
        ${n.registered?act('register','Otvori prijavu','ArrowUpRight','quiet'):can?act('node','Uredi','PenLine','quiet',n.id):''}</div>
        <h2>${h(nameOf(c,n))}</h2>
        ${n.registered?`<p class="rg-excerpt">${h(reg.hypothesis)}</p>`:paragraph(c,n.block,'rg-text')}
        ${block?`<div class="rg-open">${act('jump',block.heading||'U radu','ArrowUpRight','quiet',n.block)}</div>`:''}
      </div>
      ${row([block&&act('defense',c.teacher?'Pitanje za obranu':'Vježbaj obranu','Speech','primary',n.block),n.type==='evidence'&&act('evidence','Podaci','Table2','soft',n.block),
        marked&&act('register','Otvori hipotezu','ArrowUpRight','soft',n.block),
        teacherReview(c)&&!marked&&n.type==='hypothesis'&&block&&act('review-from-map','Označi hipotezu','Lightbulb','soft',n.block),
        block&&teacherReview(c)&&act('comment','Komentar uz odlomak','MessageSquare','soft',n.block)])}
      <div class="d-card"><div class="d-between"><strong>Veze · ${siblings.length}</strong>${can&&allNodes(d).length>1?act('edge','Poveži','Link2','soft'):''}</div>
      ${flow||'<p class="d-note">Ovaj dio još nema veze s drugim dijelovima.</p>'}</div>
      <div class="rg-mobile-only">${act('back','Natrag na kartu','ArrowUp','quiet')}</div>
    </aside>`;
  }
  function map(c){
    const [d,u]=store(c),n=activeNode(c,d,u),ns=allNodes(d),can=canMap(c);
    const shown=!u.local||!n?null:new Set([n.id,...neighbors(d,n.id).map(e=>related(e,n.id))]);
    const edgeCount=shown?d.edges.filter(e=>shown.has(e.from)&&shown.has(e.to)).length:d.edges.length;
    const side=can&&u.edit?nodeForm(c,d,u,false):can&&u.edge&&n?edgeForm(c,d,u,n):n?inspect(c,d,u,n):'';
    const empty=teacherReview(c)&&!c.blocks.length?'Oznake možeš dodati kad student napiše odlomak.':
      teacherReview(c)?'Oznake će se pojaviti kad na karti <button type="button" class="rg-inline" data-do="rg-node" aria-label="Označi odlomak na karti">označiš odlomak</button>.':
      can?'Dodaj prvi odlomak ili prijavi hipotezu.':'Oznake će se pojaviti kad student poveže odlomke.';
    return `<div class="rg-wrap d-stack">
      <div class="d-between">
       <div class="d-row">${act('tags','Oznake odlomaka','Bookmark','soft')}
       ${act('register','Prijava hipoteza','FileCheck2','quiet')}</div>
       ${modeWrite(c)?act('node','Dodaj na kartu','Plus','primary'):''}
      </div>
      ${u.suggest&&can&&!u.edit?`<div class="d-card d-between"><p class="d-note">Odabrani odlomak još nema mjesto na karti.</p>${act('new-tag','Označi odlomak','Plus','soft',u.suggest)}</div>`:''}
      <div class="rg-map">
        <div class="rg-stage">
           <div class="d-between rg-toolbar">
             <span class="d-kicker">${icon('Waypoints',16)} Dijelovi · ${shown?.size??ns.length}  /  Veze · ${edgeCount}</span>
             ${ns.length>1?act('filter',u.local?'Prikaži sve':'Samo povezano',u.local?'LayoutGrid':'Focus','quiet'):''}
           </div>
           ${n?renderGraph(c,d,u,n):`<div class="d-empty"${waitForText(c)}>Karta je prazna. ${empty}</div>`}
           ${n?'<div class="rg-legend"><span>Veza</span><span>Ograničenje</span></div>':''}
        </div>
        ${side}
      </div>
    </div>`;
  }


  function tags(c){
    const [d,u]=store(c),can=canMap(c),ps=candidates(c);
    const all=new Map(ps.map((b,i)=>[b.id,{b,i,tags:d.nodes.filter(n=>n.block===b.id)}]));
    const tagged=[...all.values()].filter(x=>x.tags.length).length;
    const chs=Object.fromEntries(c.chapters.map(x=>[x.id,x.title]));
    const here=[...all.values()].filter(({b,tags})=>(!u.chapter||u.chapter===b.chapter)&&
      (!u.role||(u.role==='blank'?!tags.length:tags.some(t=>t.type===u.role))));
    const orphaned=d.nodes.filter(n=>!all.has(n.block));
    let last;
    const tagButtons=ns=>ns.map(n=>`<div class="rg-tag">${badge(n.type)}
      ${n.label?`<span>${h(n.label)}</span>`:''}
      ${can?act('node','Uredi','PenLine','quiet',n.id):''}
      ${n.onMap?act('locate','Na karti','Waypoints','quiet',n.id):''}
    </div>`).join('');
    return `<div class="rg-wrap d-stack">
      <div class="d-between"><strong>Označeno odlomaka · ${tagged} / ${ps.length}</strong>${act('locate','Karta argumenata','Waypoints','soft')}</div>
      <div class="rg-filters">
        ${select('rg-chapter','Poglavlje',{'':'Sva poglavlja',...chs},u.chapter||'')}
        ${select('rg-role','Uloga odlomka',{'':'Sve uloge',blank:'Bez oznake',...roles},u.role||'')}
        ${act('clear','Poništi filtre','RotateCcw','quiet')}
      </div>
      ${can&&u.edit?nodeForm(c,d,u,true):''}
      ${orphaned.length&&!u.role&&!u.chapter?`<div class="d-card d-stack"><strong>Odlomci koji više nisu u radu</strong><p class="d-note">Provjeri oznake i poveži ih s postojećim odlomcima.</p>${tagButtons(orphaned)}</div>`:''}
      <div class="rg-register">
        ${here.map(({b,i,tags})=>{
          const heading=b.chapter!==last;last=b.chapter;
          const label=tags.length?'Još oznaka':'Označi';
          const description=tags.length?`Još oznaka za odlomak ${i+1}`:`Označi odlomak ${i+1}`;
          const number=String(i+1).padStart(2,'0');
          const marker=teacherReview(c)?
            `<button class="rg-mark" type="button" data-do="rg-new-tag" ${attr(b.id)} aria-label="${description}" title="${description}">${number}</button>`:
            `<small>${number}</small>`;
          return `${heading?`<h2>${h(b.heading||chs[b.chapter]||'Rad')}</h2>`:''}
            <article class="rg-entry ${u.tagBlock===b.id?'rg-entry-selected':''}" data-rg-block="${h(b.id)}">
              ${marker}
              <div><p>${h(b.text)}</p><div class="rg-taglist">${tagButtons(tags)}</div></div>
              <div class="rg-end">${modeWrite(c)?act('new-tag',label,'Plus','soft',b.id):''}${c.teacher?act('defense','Pitanje','Speech','soft',b.id):''}
              ${act('jump','U radu','ArrowUpRight','quiet',b.id)}</div>
            </article>`;
        }).join('')||'<div class="d-empty">Nema odlomaka za prikaz.</div>'}
      </div>
    </div>`;
  }
  function regForm(c,d){
    const previous=d.registrations.at(-1),initial=previous?.block||c.selected;
    const id=candidates(c).some(b=>b.id===initial)?initial:candidates(c)[0]?.id;
    if(!id)return `<div class="d-empty">Prije prijave hipoteze napiši barem jedan odlomak u radu.</div>${act('close-form','Natrag','ArrowLeft')}`;
    return `<div class="d-card d-stack rg-form">
      <div class="d-between"><h2>${previous?'Izmjena plana':'Novi plan'}</h2>${act('close-form','Odustani','X','quiet')}</div>
      ${field('rg-name','Naziv prijave',previous?.name||'','Kratki naslov plana','text','maxlength="100"')}
      ${select('rg-block','Povezani odlomak',opts(c),id)}
      <div class="d-quote rg-picked">${h(byId(c,id).text)}</div>
      ${field('rg-hypothesis','Hipoteza',previous?.hypothesis||'','Koju povezanost očekuješ?','area','maxlength="3000"')}
      ${field('rg-method','Uzorak i metoda',previous?.method||'','Kako ćeš provjeriti hipotezu?','area','maxlength="3000"')}
      ${field('rg-criterion','Kriterij provjere',previous?.criterion||'','Što bi poduprlo ili osporilo hipotezu?','area','maxlength="2000"')}
      ${previous?field('rg-reason','Zašto mijenjaš plan?','','Što se promijenilo od prethodne prijave?','area','maxlength="2000"'):''}
      <label class="rg-check"><input id="rg-reviewed" type="checkbox">Provjerio/la sam plan i želim zaključati ovu verziju.</label>
      ${warning}
      ${row([act('lock','Zaključaj prijavu','LockKeyhole','primary'),act('close-form','Odustani','X','quiet')])}
    </div>`;
  }
  function compare(c,d,r){
    const observations=(d.observations||[]).filter(o=>o.reg===r.id).reverse();
    const sample=observations[0]?.block||d.nodes.find(n=>n.type==='evidence'&&byId(c,n.block))?.block||c.selected;
    const id=candidates(c).some(b=>b.id===sample)?sample:candidates(c)[0]?.id;
    return `<div class="d-stack rg-record">
      <div class="d-between">${act('view','Na prijavu','ArrowLeft','soft',r.id)}<span class="d-note">${h(r.name)}</span></div>
      <div class="d-paper rg-leaf">
        <h3>Prijavljena hipoteza</h3><p>${h(r.hypothesis)}</p>
        <details><summary>Kriterij provjere</summary><p>${h(r.criterion)}</p></details>
      </div>
      ${id?`<div class="d-card d-stack">
        ${select('rg-block','Nalaz u radu',opts(c),id)}
        <div class="d-quote rg-picked">${h(byId(c,id).text)}</div>
        ${modeWrite(c)?field('rg-observation','Tvoje tumačenje','','Kako nalaz odgovara na hipotezu? Koja ograničenja treba uzeti u obzir?','area','maxlength="3000"')+warning+row([act('observe','Zabilježi usporedbu','BookMarked','primary')]):''}
      </div>`:''}
      ${observations.map(o=>`<div class="d-card d-stack"><div class="d-between"><strong>Usporedba</strong><small>${h(o.date)} · ${h(o.version)}</small></div>
        <div class="d-quote">${h(o.anchor)}</div><p>${h(o.note)}</p>
        ${byId(c,o.block)?row([act('jump','U radu','ArrowUpRight','quiet',o.block),act('defense',c.teacher?'Pitanje za obranu':'Vježbaj obranu','Speech','soft',o.block)]):''}</div>`).join('')}
    </div>`;
  }
  // Review annotations are private. A marked paragraph is not a student's registered plan.
  const teacherReview=c=>c.privateReview&&c.teacher&&!c.imported;
  const waitForText=c=>teacherReview(c)&&!c.blocks.length?' data-await-first-text':'';
  function reviewHypotheses(c,d,u){
    const marked=d.markedHypotheses||[];
    if(!marked.length&&!u.addHypothesis)return `<div class="rg-wrap d-stack"${waitForText(c)}><div class="rg-plans">
      <aside class="d-stack">
        <div class="d-between"><h2>Povijest oznaka</h2></div>
        <p class="d-note">Ovdje će se prikazati svaka hipoteza koju označiš.</p>
        <p class="d-note">Oznake i bilješke vidljive su samo tebi. Rad ostaje neizmijenjen. Pitanje za studenta možeš zasebno pripremiti kao komentar.</p>
      </aside>
      <div class="d-card d-stack"><h2>Plan prije analize</h2><p>${c.blocks.length?'Odaberi odlomak i':'Kad stigne tekst,'} <button type="button" class="rg-inline" data-do="rg-review-add">označi hipotezu</button>.</p></div>
    </div></div>`;
    const current=marked.find(x=>x.block===u.reviewBlock)||marked.at(-1);
    const blocks=candidates(c);
    const available=blocks.filter(b=>!marked.some(item=>item.block===b.id));
    const candidate=available.find(b=>b.id===c.selected)||available[0];
    const adding=!current||u.addHypothesis;
    const timeline=marked.map((item,i)=>`<button type="button" class="rg-moment" data-do="rg-review-open"
      ${attr(item.block)} aria-pressed="${!adding&&item===current}">
      <span class="rg-dot">${icon('Lightbulb',16)}</span>
      <span><small>Hipoteza ${i+1}</small><b>${h(cut(byId(c,item.block)?.text,58)||'Odlomak nije dostupan')}</b>
      <time>${h(item.date)}</time></span></button>`).join('');
    const choose=list=>Object.fromEntries(list.map(b=>[b.id,`${blocks.indexOf(b)+1}. ${cut(b.text,70)}`]));
    let record;
    if(adding){
      record=candidate?`<div class="d-card d-stack rg-form">
        <h2>Hipoteza u radu</h2>
        ${select('rg-block','Odlomak s hipotezom',choose(available),candidate.id)}
        <div class="d-quote rg-picked">${h(candidate.text)}</div>
        ${row([act('review-mark','Označi hipotezu','Lightbulb','primary'),
          act('review-cancel','Odustani','X','quiet')])}
      </div>`:`<div class="d-empty"${waitForText(c)}>Nema dostupnih odlomaka za označavanje. ${act('review-cancel','Natrag','ArrowLeft','quiet')}</div>`;
    }else{
      const block=byId(c,current.block), draft=u.reviewDrafts?.get(current.block);
      const findings=blocks.filter(b=>b!==block);
      const finding=findings.find(b=>b.id===(draft?.finding??current.finding));
      const comparing=block&&findings.length&&u.reviewComparison===current.block;
      const heading=comparing?`<div class="d-between">
          ${act('review-return','Na hipotezu','ArrowLeft','soft',current.block)}
          <span class="d-note">${h(block.heading||'Hipoteza u radu')}</span>
        </div>
        <div class="d-paper rg-leaf">
          <h3>Označena hipoteza</h3><p>${h(block.text)}</p>
        </div>`:`<div class="d-paper rg-leaf">
          <div class="d-between">${badge('hypothesis')}<span class="rg-date">${h(c.version)}</span></div>
          <h2>${h(block?.heading||'Hipoteza u radu')}</h2>
          ${paragraph(c,current.block,'rg-text')}
        </div>
        ${row([block&&findings.length&&act('review-compare','Usporedi s nalazom','GitCompare','primary',current.block),
          block&&act('jump','Odlomak u radu','ArrowUpRight','soft',block.id),
          block&&act('review-map','Prikaži na karti','Waypoints','soft',block.id),
          block&&act('defense','Pitanje za obranu','Speech','quiet',block.id)])}`;
      record=`<div class="rg-record d-stack">
        ${heading}
        <div class="d-card d-stack" data-hypothesis="${h(current.block)}">
          ${findings.length?`${select('rg-block',comparing?'Nalaz u radu':'Usporedi s nalazom',{'':'Odaberi nalaz u radu',...choose(findings)},finding?.id||'')}
          <div class="d-quote rg-picked">${h(finding?.text||'')}</div>`:''}
          ${field('rg-private','Privatna bilješka',draft?.note??current.note,'Kako se nalaz odnosi na hipotezu?','area','maxlength="3000"')}
          ${row([act('review-save','Spremi bilješku','BookMarked','primary',current.block)])}
          ${block&&!comparing?`${field('rg-question','Pitanje studentu',draft?.question||'','Što treba pojasniti?','area','maxlength="2000"')}
            <p class="d-note">U komentar se prenosi samo pitanje. Prije slanja možeš ga urediti.</p>
            ${row([act('review-question','Pripremi komentar','MessageCircle','soft',current.block)])}`:''}
          ${warning}
        </div>
      </div>`;
    }
    return `<div class="rg-wrap d-stack"><div class="rg-plans">
      <aside class="d-stack">
        <h2>Označene hipoteze</h2>
        ${timeline?`<div class="rg-timeline">${timeline}</div>`:''}
        ${!adding&&candidate?row([act('review-add','Dodaj hipotezu','Plus','soft')]):''}
        <p class="d-note">Oznake i bilješke vidljive su samo tebi. Studentski rad ostaje nepromijenjen.</p>
      </aside>${record}
    </div></div>`;
  }
  function reviewAction(c,d,u,task,id,el){
    if(!teacherReview(c))return;
    if(task==='review-from-map'&&d.nodes.some(n=>n.block===id&&n.onMap&&n.type==='hypothesis')&&byId(c,id)){
      c.pick(id);u.hypothesisOrigin='map';u.addHypothesis=true;u.seek='form';delete u.reviewComparison;
      // The shell focuses the new heading after mount. Move focus once navigation finishes.
      c.go('hypotheses');
      return c.root.querySelector('#rg-block')?.focus({preventScroll:true});
    }
    if(task==='review-add'){u.hypothesisOrigin=el.closest('#d-teacher')?'menu':'panel';u.addHypothesis=true;u.seek='form';u.focus='rg-block';return c.refresh()}
    if(task==='review-cancel'){
      const origin=u.hypothesisOrigin;
      delete u.hypothesisOrigin;u.addHypothesis=false;
      if(origin==='map'){
        u.seek='inspect';
        c.go('map');
        return c.root.querySelector('[data-do=rg-review-from-map]')?.focus({preventScroll:true});
      }
      c.refresh();
      const trigger=origin!=='menu'&&c.root.querySelector('[data-do=rg-review-add]');
      (trigger||document.querySelector('[data-sys=teacher]'))?.focus();
      return;
    }
    const marked=d.markedHypotheses??=[];
    if(task==='review-mark'||task==='review-open'){
      const block=task==='review-mark'?get(c,'block'):id;
      if(!marked.some(item=>item.block===block)){
        if(task!=='review-mark'||!byId(c,block))return;
        marked.push({block,date:c.now(),note:''});
      }
      delete u.hypothesisOrigin;delete u.reviewComparison;u.reviewBlock=block;u.addHypothesis=false;u.seek='record';c.pick(block);
      return c.refresh();
    }
    const item=marked.find(x=>x.block===id);
    if(!item||c.root.querySelector('[data-hypothesis]')?.dataset.hypothesis!==id)return;
    if(task==='review-compare'&&byId(c,id)){
      u.reviewComparison=id;u.focus='rg-block';u.seek='record';
      return c.refresh();
    }
    if(task==='review-return'){
      delete u.reviewComparison;u.seek='record';u.focus='rg-block';
      return c.refresh();
    }
    if(task==='review-map'&&byId(c,id)){
      // Reuse the teacher's own label and links. The note and question stay in the review.
      let node=d.nodes.find(n=>n.block===id&&n.type==='hypothesis');
      if(!node){
        node={id:c.uid(),block:id,type:'hypothesis',label:'',onMap:false};
        d.nodes.push(node);
      }
      if(!node.onMap){node.onMap=true;c.save()}
      u.active=node.id;u.local=false;delete u.edit;delete u.edge;delete u.suggest;delete u.confirm;
      c.pick(id);
      return c.go('map');
    }
    if(task==='review-save'){
      item.note=get(c,'private');
      item.finding=get(c,'block');
      if(u.reviewComparison===id){delete u.reviewComparison;u.seek='record';u.focus='rg-block'}
      return c.refresh();
    }
    if(task==='review-question'&&byId(c,id)&&c.comment){
      const question=get(c,'question');
      if(!question)return fail(c,'Upiši pitanje za studenta.');
      return c.comment(id,question);
    }
  }
  function hypotheses(c){
    const [d,u]=store(c),can=modeWrite(c),rs=d.registrations;
    if(teacherReview(c))return reviewHypotheses(c,d,u);
    const selected=rs.findIndex(x=>x.id===u.viewReg),i=selected!==-1?selected:rs.length-1;
    const r=rs[i],prior=rs[i-1],form=can&&u.form;
    const labels={hypothesis:'Hipoteza',method:'Uzorak i metoda',criterion:'Kriterij provjere'};
    const timeline=rs.length?`<div class="rg-timeline">${rs.map((s,j)=>`<button type="button" class="rg-moment" data-do="rg-view" ${attr(s.id)} aria-pressed="${!form&&i===j}">
        <span class="rg-dot">${icon('LockKeyhole',16)}</span>
        <span><small>${j===0?'Prva prijava':'Izmjena '+j} · ${h(s.version)}</small><b>${h(s.name)}</b><time>${h(s.date)}${s.sample?' · primjer':''}</time></span></button>`).reverse().join('')}</div>`:
      '<p class="d-note">Ovdje će se prikazati svaka zaključana verzija plana.</p>';
    const record=r?`<div class="rg-record d-stack">
       <div class="d-paper rg-leaf">
        <div class="d-between"><span class="rg-badge">${icon('LockKeyhole',15)}${r.sample?'Primjer prijave':'Zaključana prijava'}</span><span class="rg-date">${h(r.date)} · ${h(r.version)}</span></div>
        <h2>${h(r.name)}</h2>
        ${r.reason?`<section class="rg-reason"><h3>Razlog izmjene</h3><p>${h(r.reason)}</p></section>`:''}
        ${Object.entries(labels).map(([k,label])=>`<section><h3>${label}</h3><p>${h(r[k])}</p>
          ${prior&&prior[k]!==r[k]?`<details><summary>Prije izmjene</summary><p>${h(prior[k])}</p></details>`:''}</section>`).join('')}
        ${r.anchor?`<details><summary>Odlomak pri prijavi</summary><p>${h(r.anchor)}</p></details>`:''}
       </div>
       ${row([act('compare','Usporedi s nalazom','GitCompare','primary',r.id),byId(c,r.block)&&act('jump','Odlomak u radu','ArrowUpRight','soft',r.block),i===rs.length-1&&act('locate','Prikaži na karti','Waypoints','soft','plan'),byId(c,r.block)&&act('defense',c.teacher?'Pitanje za obranu':'Vježbaj obranu','Speech','quiet',r.block)])}
    </div>`:`<div class="d-card d-stack"><h2>Plan prije analize</h2><p>${can?'Zapiši hipotezu, metodu i kriterij provjere. Zaključani plan automatski će se pojaviti na karti argumenata.':'Student još nije prijavio hipotezu.'}</p>${can?row([act('open-form','Prijavi hipotezu','Plus','primary')]):''}</div>`;
    return `<div class="rg-wrap d-stack"><div class="rg-plans">
      <aside class="d-stack">
        <div class="d-between"><h2>Povijest prijava</h2>${can&&r&&!form?act('open-form','Zabilježi izmjenu','Plus','primary'):''}</div>
        ${timeline}
        <p class="d-note">Prijave se čuvaju u ovom pregledniku. Svaka izmjena otvara novu verziju i traži obrazloženje. Prototip ne šalje prijave u službeni registar.</p>
      </aside>
      ${form?regForm(c,d):r&&u.compare?compare(c,d,r):record}
    </div></div>`;
  }
  function action(c,cmd,el){
    if(!cmd.startsWith('rg-'))return;
    const [d,u]=store(c),id=el.dataset.id,task=cmd.slice(3);
    if(task.startsWith('review-'))return reviewAction(c,d,u,task,id,el);
    const close=()=>{delete u.edit;delete u.edge;delete u.confirm;delete u.suggest;delete u.form;delete u.compare;};
    const show=(seek,msg)=>{u.seek=seek;c.refresh(msg)};
    const openNode=n=>{if(n){u.active=n.id;if(byId(c,n.block))c.pick(n.block)}};
    switch(task){
      case 'select':close();openNode(lookup(d,id));return show('inspect');
      case 'locate':close();openNode(lookup(d,id));u.local=false;u.mapArg='';return c.go('map');
      case 'tags':close();return c.go('tags');
      case 'register':
        close();delete u.viewReg;
        if(teacherReview(c)&&id){delete u.reviewComparison;u.reviewBlock=id;u.addHypothesis=false;u.seek='record'}
        return c.go('hypotheses');
      case 'filter':u.local=!u.local;return c.refresh();
      case 'jump':return c.jump(id);
      case 'defense':c.pick(id);return c.go('defense',{block:id});
      case 'comment':if(teacherReview(c)&&byId(c,id))return c.comment(id);return;
      case 'evidence':if(!teacherReview(c)||byId(c,id))c.pick(id);return c.go('evidence',{block:id});
      case 'back':return c.root.querySelector('.rg-stage')?.scrollIntoView({block:'start'});
      case 'clear':u.chapter=u.role='';return c.refresh();
      case 'view':close();u.viewReg=id;return show('record');
      case 'compare':close();u.viewReg=id;u.compare=true;return show('record');
      case 'cancel':case 'close-form':{
        const origin=u.edit?.origin;
        close();c.refresh();
        if(origin==='panel')c.root.querySelector('.rg-stage [data-do=rg-node]')?.focus();
        if(origin==='menu')document.querySelector('[data-sys=teacher]')?.focus();
        return;
      }
    }
    // Private annotations share the graph editor. Registration and observation
    // actions retain the student's original write gate.
    if(!canMap(c))return;
    const prune=node=>{d.edges=d.edges.filter(e=>e.from!==node&&e.to!==node)};
    switch(task){
      case 'node':case 'new-tag':
        close();u.edit=task==='node'?{id}:{block:id,type:types[u.role]?u.role:'claim'};
        if(teacherReview(c)){
          if(el.closest('#d-teacher'))u.edit.origin='menu';
          else if(el.matches('.rg-inline'))u.edit.origin='panel';
          u.focus='rg-block';
        }
        return show('inspect');
      case 'edge':close();u.edge={id};return show('inspect');
      case 'remove-node':u.confirm=id;return show('inspect');
      case 'confirm-tag':case 'confirm-node':
        if(!id||u.confirm!==id||u.edit?.id!==id)return;
        d.nodes=d.nodes.filter(x=>x.id!==id);prune(id);close();
        return c.refresh('Oznaka je uklonjena.');
      case 'save-tag':case 'save-node':{
        const block=get(c,'block'),type=get(c,'type'),label=get(c,'caption'),onMap=!!c.root.querySelector('#rg-show')?.checked;
        if(!Object.hasOwn(types,type)||!candidates(c).some(b=>b.id===block))return fail(c,'Odaberi ulogu i odlomak.');
        if(d.nodes.some(n=>n.id!==u.edit?.id&&n.block===block&&n.type===type))return fail(c,'Odlomak već ima ovu ulogu. Odaberi drugu oznaku.');
        const old=d.nodes.find(n=>n.id===u.edit?.id);
        if(old&&old.onMap&&!onMap&&neighbors(d,old.id).length&&!u.edit.hide){
          u.edit.hide=true;
          return fail(c,'Skrivanje s karte uklonit će i veze ove oznake. Ponovno spremi za potvrdu.');
        }
        const n={id:old?.id||c.uid(),block,type,label,onMap};
        if(old)Object.assign(old,n);else d.nodes.push(n);
        if(!onMap)prune(n.id);else openNode(n);
        if(task==='save-tag')u.tagBlock=block;
        if(task==='save-tag'&&u.role&&u.role!==type)u.role='';
        if(task==='save-tag'&&u.chapter&&u.chapter!==byId(c,block).chapter)u.chapter='';
        close();return show(task==='save-tag'?'entry-selected':'inspect','Oznaka je spremljena.');
      }
      case 'remove-edge':
        if(!id||u.edge?.id!==id)return;
        d.edges=d.edges.filter(e=>e.id!==id);close();return c.refresh('Veza je uklonjena.');
      case 'save-edge':{
        const other=get(c,'other'),type=get(c,'rel'),note=get(c,'note');
        const [from,to]=get(c,'dir')==='out'?[u.active,other]:[other,u.active];
        if(!Object.hasOwn(links,type)||from===to||![from,to].every(id=>allNodes(d).some(n=>n.id===id)))return fail(c,'Odaberi dva različita dijela karte.');
        if(neighbors(d,from).some(e=>related(e,from)===to&&e.id!==u.edge?.id))return fail(c,'Veza već postoji. Uredi je ili odaberi drugi dio.');
        const old=d.edges.find(e=>e.id===u.edge?.id);
        const e={id:old?.id||c.uid(),from,to,type,note};
        if(old)Object.assign(old,e);else d.edges.push(e);
        close();return show('inspect','Veza je spremljena.');
      }
      case 'open-form':if(!modeWrite(c))return;close();u.form=true;return show('form');
      case 'observe':{
        if(!modeWrite(c))return;
        const reg=d.registrations.find(r=>r.id===u.viewReg),b=byId(c,get(c,'block')),note=get(c,'observation');
        if(!u.compare||!reg||!b||!note)return fail(c,'Odaberi nalaz i unesi svoje tumačenje.');
        (d.observations??=[]).push({reg:reg.id,block:b.id,anchor:b.text,note,date:c.now(),version:c.version});
        c.pick(b.id);return c.refresh('Usporedba je zabilježena uz odabranu prijavu.');
      }
      case 'lock':{
        if(!modeWrite(c))return;
        if(!u.form)return;
        const latest=d.registrations.at(-1);
        const record=Object.fromEntries(['name','block','hypothesis','method','criterion','reason'].map(k=>[k,get(c,k)]));
        const b=byId(c,record.block);
        if(!b||!record.name||!record.hypothesis||!record.method||!record.criterion)return fail(c,'Odaberi odlomak i popuni sva polja plana.');
        if(latest&&!record.reason)return fail(c,'Obrazloži izmjenu plana.');
        if(latest&&['name','block','hypothesis','method','criterion'].every(k=>latest[k]===record[k])&&(!latest.anchor||latest.anchor===b.text))return fail(c,'Plan je jednak zadnjoj prijavi. Unesi izmjenu koju želiš zabilježiti.');
        if(!c.root.querySelector('#rg-reviewed')?.checked)return fail(c,'Potvrdi da je plan spreman za zaključavanje.');
        const snap={...record,id:c.uid(),date:c.now(),version:c.version,anchor:b.text};
        d.registrations.push(snap);close();u.viewReg=snap.id;u.active='plan';c.pick(b.id);
        return show('record','Verzija plana je zaključana.');
      }
    }
  }
  register('map',{render:map,action,mount});
  register('tags',{render:tags,action,mount,firstText(c){
    const filter=c.root.querySelector('.rg-filters select:focus');
    if(!filter)return true;
    return ()=>{
      store(c)[1].focus=filter.id;
      c.redraw();
    };
  }});
  register('hypotheses',{render:hypotheses,action,mount});
})();
