/* Ductura · Research evidence, glossary and consistency tools. Local JSON only. */
(() => {
  const {register,h,icon,button,field,select}=window.D30;
  const btn=(cmd,label,i='',style='soft',data={})=>button('ev-'+cmd,label,i,style,Object.entries(data).map(([k,v])=>`data-${k}="${h(String(v))}"`).join(' '));
  const tag=t=>`<span class="d-tag">${h(t)}</span>`;
  const note=t=>`<p class="d-note">${h(t)}</p>`;
  const lookup=(ctx,id)=>ctx.root.querySelector('#ev-'+id);
  const read=(ctx,id)=>lookup(ctx,id)?.value.trim()||'';
  const para=ctx=>ctx.blocks.filter(b=>b.kind==='p'&&b.text.trim());
  const find=(ctx,id)=>para(ctx).find(b=>b.id===id);
  const lower=t=>t.toLocaleLowerCase('hr');
  const review=ctx=>ctx.privateReview&&ctx.teacher&&!ctx.imported;
  const allow=ctx=>review(ctx)||(!ctx.teacher&&!ctx.frozen);
  const nval=t=>/^[+-]?\d+(?:[.,]\d+)?$/.test(t)?Number(t.replace(',','.')):NaN;
  const numeric=t=>String(t).length<=18&&Number.isFinite(nval(t));
  const nums=text=>Array.from(text.matchAll(/(?<![\p{L}\d])[+-]?\d+(?:[.,]\d+)?(?![\p{L}\d])/gu),m=>({raw:m[0],at:m.index}));
  // Avoid losing significant digits when a cell contains a long integer or decimal.
  function sameNumber(a,b){
    if(!numeric(a)||!numeric(b))return false;
    const [x,y='']=a.split(/[.,]/),[v,w='']=b.split(/[.,]/);
    return BigInt(x+y)*10n**BigInt(w.length)===BigInt(v+w)*10n**BigInt(y.length);
  }
  function anchor(block,t){
    return {pid:block.id,token:t.raw,left:block.text.slice(Math.max(0,t.at-16),t.at),right:block.text.slice(t.at+t.raw.length,t.at+t.raw.length+16)};
  }
  function locate(block,link){
    if(!block)return null;
    const matches=nums(block.text).filter(t=>{
      const a=anchor(block,t);
      return (a.left===link.left&&a.right===link.right)||((a.left===link.left&&a.left.length>4||a.right===link.right&&a.right.length>4)&&t.raw===link.token);
    });
    return matches.length===1?matches[0]:null;
  }
  function excerpt(text,t){
    const from=Math.max(0,t.at-52),to=t.at+t.raw.length;
    return `<div class="d-quote">${from?'…':''}${h(text.slice(from,t.at))}<mark class="ev-mark">${h(t.raw)}</mark>${h(text.slice(to,to+68))}${text.length>to+68?'…':''}</div>`;
  }
  function init(ctx){
    const s={sets:[],links:[],terms:{teacher:[],student:[]},log:[]};
    if(!ctx.demo)return s;
    s.sets=[
      {id:'groups',name:'Aktivnosti izvan mreže',origin:'Primjer ankete · dvije skupine',headers:['Praćenje objava','Ukupno','Aktivni'],rows:[['Svaki dan','60','38'],['Rjeđe','60','24']],blocks:['j','n']},
      {id:'sample',name:'Uzorak i javna rasprava',origin:'Primjer ankete · sudionici',headers:['Pokazatelj','Broj'],rows:[['Uzorak','120'],['Javna rasprava','19'],['Izravan poziv','13']],blocks:['g','k']}
    ];
    for(const [sid,r,c,pid] of [['groups',0,2,'j'],['groups',1,2,'j'],['groups',0,1,'j'],['sample',0,1,'g'],['sample',1,1,'k'],['sample',2,1,'k']]){
      const raw=s.sets.find(d=>d.id===sid).rows[r][c],block=find(ctx,pid);
      if(!block)continue;
      const t=nums(block.text).find(x=>x.raw===raw);
      if(t)s.links.push({id:ctx.uid(),sid,r,c,...anchor(block,t)});
    }
    for(const role of Object.keys(s.terms))s.terms[role]=[
      {id:'p',name:'Politička participacija',abbr:'',translation:'Political participation',definition:'Povezano s definicijom u teorijskom okviru.',forms:['političku participaciju','političkom participacijom'],variants:['sudjelovanje u politici','sudjelovanje mladih u politici']},
      {id:'a',name:'Aktivnost izvan mreže',abbr:'',translation:'Offline activity',definition:'Izraz iz prikaza rezultata.',forms:['aktivnosti izvan mreže'],variants:['sudjelovanje izvan mreže']},
      {id:'u',name:'Prigodni uzorak',abbr:'',translation:'Convenience sample',definition:'Povezano s ograničenjima uzorka.',forms:['prigodnom uzorku'],variants:[]}
    ];
    return s;
  }
  function state(ctx){
    const s=ctx.data.research??=init(ctx);
    const u=ctx.ui.ev??={};
    const role=ctx.teacher?'teacher':'student';
    if(u.role!==role){Object.assign(u,{role,edit:null,importing:false,remove:false,confirm:false});}
    if(ctx.args?.block&&u.arg!==ctx.args){
      u.arg=ctx.args;u.pid=ctx.args.block;
      const attached=s.sets.find(d=>d.blocks.includes(u.pid));
      if(review(ctx)){
        // A map node can point to a number without a separate whole-paragraph attachment.
        const related=links(ctx,s).filter(a=>a.link.pid===u.pid&&numeric(a.v));
        const matches=related.filter(a=>a.t);
        const active=matches.find(({link:l})=>l.sid===u.sid&&l.r===u.r&&l.c===u.c);
        // With only a lost anchor, show it for repair instead of an unrelated first table.
        const match=active||matches.find(a=>a.link.sid===u.sid)||matches[0]||(!attached&&related[0]);
        const link=match?.link;
        pick(u,link?.sid??attached?.id,link?.r,link?.c);
      }else u.sid=attached?.id;
    }
    return {s,u,terms:s.terms[role]};
  }
  function links(ctx,s){
    return s.links.map(link=>{
      const d=s.sets.find(x=>x.id===link.sid),block=find(ctx,link.pid),t=locate(block,link),v=d?.rows[link.r]?.[link.c];
      return {link,d,block,t,v,status:!t?'lost':sameNumber(v,t.raw)?'ok':'diff'};
    });
  }
  function hits(ctx,term){
    const choices=[term.name,term.abbr,...term.forms,...term.variants].filter(Boolean).sort((a,b)=>b.length-a.length);
    const reg=new RegExp('(?<![\\p{L}\\p{N}])(?:'+choices.map(a=>a.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&')).join('|')+')(?![\\p{L}\\p{N}])','giu');
    return para(ctx).flatMap(block=>Array.from(block.text.matchAll(reg),m=>({block,t:{raw:m[0],at:m.index},variant:term.variants.some(a=>lower(m[0])===lower(a))})));
  }
  function parseCSV(raw){
    // A final tab denotes an empty column in TSV and must survive the preview and save.
    const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/^(?: *\n)+/,'');
    if(!text||text.length>100000)throw Error('Zalijepi tablicu do 100 000 znakova.');
    const first=text.split('\n')[0].replace(/"(?:[^"]|"")*"/g,'');
    const sep=first.includes('\t')?'\t':first.includes(';')?';':',';
    const rows=[];let row=[],v='',quoted=false;
    for(let i=0;i<=text.length;i++){
      const c=text[i]??'\n';
      if(c==='"'&&quoted&&text[i+1]==='"'){v+='"';i++;}
      else if(c==='"')quoted=!quoted;
      else if(!quoted&&(c===sep||c==='\n')){
        row.push(v.trim());v='';
        if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[];}
      }else v+=c;
    }
    const headers=rows.shift();
    if(quoted||!headers||headers.length<2||headers.length>12||headers.some(a=>!a)||new Set(headers.map(lower)).size!==headers.length)throw Error('Prvi red treba imati od 2 do 12 različitih naziva stupaca. Provjeri i navodnike.');
    if(!rows.length||rows.length>200||rows.some(a=>a.length!==headers.length))throw Error('Unesi od 1 do 200 redaka s jednakim brojem stupaca.');
    return {headers,rows};
  }
  function getSet(s,u){return s.sets.find(d=>d.id===u.sid)||s.sets[0];}
  function pick(u,sid,r,c){Object.assign(u,{sid,r,c,importing:false,remove:false});}
  const label=(d,r,c)=>d.headers[c]+' · '+(c&&d.rows[r][0]||'redak '+(r+1));
  // A named group and two count columns, never a guess based on column position alone.
  function activityColumns(d){
    if(d.headers.length!==3)return;
    const names=d.headers.map(lower),total=names.indexOf('ukupno'),active=names.indexOf('aktivni');
    if(total<1||active<1)return;
    const count=value=>/^\d+$/.test(value)&&numeric(value)&&Number.isSafeInteger(Number(value));
    if(d.rows.every(r=>r[0].trim()&&count(r[total])&&count(r[active])))return {total,active};
  }
  function cell(d,u){
    if(!numeric(d.rows[u.r]?.[u.c])){
      u.r=d.rows.findIndex(row=>row.some(numeric));
      u.c=activityColumns(d)?.active??d.rows[u.r]?.findIndex(numeric);
    }
    return d.rows[u.r]?.[u.c];
  }
  function table(d,u,preview=false){
    return `<div class="ev-table"><table><thead><tr>${d.headers.map(s=>`<th>${h(s)}</th>`).join('')}</tr></thead><tbody>${d.rows.map((row,r)=>`<tr>${row.map((v,c)=>`<td>${!preview&&numeric(v)?btn('cell',v,'','ev-cell '+(u.r===r&&u.c===c?'ev-on':''),{r,c,sid:d.id}):h(v||'—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  const goAudit=()=>btn('audit','Provjeri rad','ListChecks');
  const jump=id=>btn('jump','U tekst','ArrowUpRight','quiet',{pid:id});
  function top(ctx,s,d){
    return `<div class="ev-top">${select('ev-set','Skup podataka',Object.fromEntries(s.sets.map(a=>[a.id,a.name])),d.id)}<div class="d-row">${goAudit()}${review(ctx)?btn('calculate','Živi izračuni','Sigma'):''}${allow(ctx)?btn('new-table','Uvezi tablicu','Plus','primary'):''}</div></div>`;
  }
  function extract(ctx,u){
    const choices=para(ctx).filter(b=>nums(b.text).some(t=>numeric(t.raw)));
    if(!ctx.blocks.length)return '<p class="d-note" id="ev-await-extract">Brojeve možeš izdvojiti kad student unese tekst.</p>';
    if(!choices.length)return note('U prikazanim odlomcima nema brojeva za izdvajanje.');
    return `<div class="ev-well d-stack">${select('ev-paragraph','Brojevi iz odlomka',options(choices),u.pid||ctx.selected)}
      <div>${btn('numbers','Izdvoji brojeve','Sigma')}</div>
      ${note('Provjeri izdvojene brojke prije spremanja. Prijepis iz rada nije neovisna provjera izvora.')}</div>`;
  }
  function initial(ctx,s,u){
    if(allow(ctx)&&u.importing)return `<div class="d-grid"><div class="d-card d-stack"><h2>Nova tablica</h2>${review(ctx)?extract(ctx,u):''}${field('ev-name','Naziv skupa','','Npr. Odaziv po godinama') }${field('ev-origin','Podrijetlo podataka','','Naziv datoteke ili bilješka')}<input type="file" id="ev-upload" aria-label="Odaberi CSV" accept=".csv,.tsv,.txt,text/csv">${field('ev-raw','Ili zalijepi tablicu','','Skupina;Broj\nA;10\nB;15','area')}${note(review(ctx)?'Prvi red čine nazivi stupaca. Uvezi CSV ili TSV bez osobnih podataka. Spremanjem dodaješ sadržaj tablice u privatne bilješke uz ovaj rad.':'Prvi red čine nazivi stupaca. Koristi tabulator, zarez ili točku sa zarezom. Samo ogledni podaci bez osobnih podataka.')}<div class="d-row">${btn('confirm-table','Spremi tablicu','Check','primary')}${btn('cancel','Odustani','','quiet')}</div></div><div class="d-stack"><div class="d-card d-stack"><div class="d-between"><h2>Pregled</h2>${review(ctx)?'':btn('example','Isprobaj primjer')}</div><div id="ev-preview">${note('Prikazat će se prvih pet redaka.')}</div></div></div></div>`;
    const tip='<button type="button" class="ev-add-table" data-do="ev-add-table">Uvezi tablicu</button> '+
      (ctx.blocks.length?'ili izdvoji brojeve iz rada. Podaci ostaju privatni.':'za privatnu provjeru. Kad stigne tekst, poveži brojeve.');
    if(!s.sets.length)return `<div class="d-card d-stack"${review(ctx)&&!ctx.blocks.length?' data-await-first-text':''}><h2>Još nema podataka</h2>${review(ctx)?`<p class="d-note">${tip}</p>`:note('Student može povezati retke iz tablice s pojedinim brojevima u radu.')}<div>${allow(ctx)&&!review(ctx)?btn('new-table','Uvezi tablicu','Plus','primary'):goAudit()}</div></div>`;
    return '';
  }


  function attachPicker(ctx,d,u){
    if(review(ctx)&&!ctx.blocks.length)return '<span hidden id="ev-await-attach"></span>';
    const free=para(ctx).filter(b=>!d.blocks.includes(b.id));
    return free.length?`<div class="ev-well d-stack">${select('ev-attach','Dodaj vezu s odlomkom',options(free),u.pid||ctx.selected)}<div>${btn('attach','Poveži odlomak','Link')}</div></div>`:'';
  }
  function evidence(ctx){
    const {s,u}=state(ctx),empty=initial(ctx,s,u);if(empty)return empty;
    const d=getSet(s,u),ls=links(ctx,s).filter(a=>a.d===d),w=allow(ctx);
    const atts=[...new Set([...d.blocks,...ls.map(a=>a.link.pid)])];
    const columns=activityColumns(d);
    const chart=columns?`<div class="ev-plot">${d.rows.map(r=>{
      const name=r[0],total=r[columns.total],active=r[columns.active];
      const pct=Number(total)>0?Number(active)/Number(total)*100:NaN;
      return `<div class="ev-legend"><span>${h(name)}</span><strong>${h(active)} / ${h(total)}</strong><span>${Number.isFinite(pct)?pct.toLocaleString('hr',{maximumFractionDigits:1})+' %':'—'}</span></div><div class="ev-track"><i style="width:${Math.min(100,pct||0)}%"></i></div>`;
    }).join('')}</div>`:'';
    return `<div class="d-stack">${top(ctx,s,d)}<div class="d-split"><div class="d-stack"><div class="d-card d-stack"><div class="d-between"><h2>${h(d.name)}</h2>${tag(d.rows.length+' × '+d.headers.length)}</div>${note(d.origin)}${chart}${table(d,{})}${note('Odaberi broj u tablici za pregled povezanih mjesta u radu.')}<div class="d-between">${btn('values','Veze s tekstom','Link','soft',{sid:d.id})}${w?btn('remove','Ukloni skup','Trash2','quiet'):''}</div>${u.remove&&w?`<div class="ev-well d-stack"><p>Ukloniti ovu tablicu i sve njezine veze? Tekst rada ostaje isti.</p><div class="d-row">${btn('delete','Ukloni','Trash2','danger') }${btn('cancel','Odustani')}</div></div>`:''}</div></div>
      <div class="d-stack"><div class="d-card d-stack"><div class="d-between"><h2>Povezani odlomci</h2>${tag(atts.length)}</div>${atts.map(pid=>{
        const block=find(ctx,pid),count=ls.filter(a=>a.link.pid===pid).length;
        return `<div class="ev-part"><strong>${h(block?.heading||'Nedostupan odlomak')}</strong>${note(block?block.text.slice(0,104)+(block.text.length>104?'…':''):'Odlomak nije u ovoj inačici rada.')}<div class="d-row">${count?tag('Brojevi · '+count):''}${block?jump(pid):''}${w&&d.blocks.includes(pid)?btn('detach','Odspoji odlomak','','quiet',{pid}):''}</div></div>`;
      }).join('')||note('Nema povezanih odlomaka.')}${w?attachPicker(ctx,d,u):''}${note('Veze s pojedinim brojevima uređuju se odvojeno.')}</div></div></div></div>`;
  }
  const options=blocks=>Object.fromEntries(blocks.map(b=>[b.id,b.heading+' · '+b.text.slice(0,48)+'…']));
  const tokenOpts=b=>Object.fromEntries(nums(b.text).map(t=>[t.at,t.raw+' · '+b.text.slice(Math.max(0,t.at-16),t.at+23)]));
  const tokenSelect=(b,v)=>select('ev-token','Broj u odlomku',tokenOpts(b),nums(b.text).find(x=>sameNumber(x.raw,v))?.at);
  function numberPicker(ctx,u,v,linked){
    if(review(ctx)&&!ctx.blocks.length)return '<span hidden id="ev-await-number"></span>';
    const blocks=para(ctx).filter(b=>nums(b.text).length),chosen=blocks.find(b=>b.id===(u.pid||ctx.selected))||blocks[0];
    return chosen?`<details ${linked?'':'open'}><summary>Poveži još jedan broj</summary><div class="ev-well d-stack">${select('ev-pid','Odlomak',options(blocks),chosen.id)}<div id="ev-pick">${tokenSelect(chosen,v)}</div><div>${btn('link','Poveži s ćelijom','Link')}</div></div></details>`:'';
  }
  function values(ctx){
    const {s,u}=state(ctx),empty=initial(ctx,s,u);if(empty)return empty;
    const d=getSet(s,u),v=cell(d,u),ls=links(ctx,s).filter(a=>a.d===d&&a.link.r===u.r&&a.link.c===u.c),w=allow(ctx);
    const logs=s.log.filter(a=>a.sid===d.id&&a.r===u.r&&a.c===u.c);
    const changes=ls.map(({link,block,t,status})=>`<div class="ev-part"><div class="d-between"><strong>${h(block?.heading||'Nepoznat odlomak')}</strong>${tag(status==='lost'?'Provjeri vezu':status==='diff'?t.raw+' → '+v:'Usklađeno')}</div>
      ${t?excerpt(block.text,t):note('Mjesto više nije jednoznačno. Provjeri odlomak i po potrebi ponovno poveži broj.')}
      <div class="d-row">${status==='diff'&&!ctx.teacher&&ctx.canEdit&&w?btn('sync','U tekstu zamijeni '+t.raw+' s '+v,'Check','primary',{id:link.id}):''}${block?jump(link.pid):''}${w?btn('unlink','Odspoji broj','','quiet',{id:link.id}):''}</div></div>`).join('');
    return `<div class="d-stack">${top(ctx,s,d)}<div class="d-split"><div class="d-stack"><div class="d-card d-stack"><div class="d-between"><h2>Izvor vrijednosti</h2>${btn('evidence','O skupu','Table2','quiet',{sid:d.id})}</div>${table(d,u)}
        ${v!==undefined?`<div class="ev-well d-stack"><span class="d-kicker">${h(label(d,u.r,u.c))}</span>${w?`<div class="ev-top">${field('ev-value','Vrijednost u tablici',v)}${btn('set-value','Spremi u tablicu','Check','primary')}</div>${note(review(ctx)?'Promjena utječe samo na tvoju kopiju tablice. Tekst rada ostaje isti.':'Tekst ostaje isti dok ne potvrdiš pojedinu zamjenu.')}`:`<h2>${h(v)}</h2>${note('Student uređuje podatke i potvrđuje zamjene.') }`}</div>`:note('Ova tablica nema brojeva. Za vezu s cijelim odlomkom odaberi „O skupu”.')}
        ${logs.length?`<details><summary>Promjene u ćeliji · ${logs.length}</summary>${logs.map(a=>`<div class="ev-history"><strong>${h(a.old)} → ${h(a.v)}</strong>${note(a.when)}</div>`).join('')}</details>`:''}</div></div>
      <div class="d-stack"><div class="d-card d-stack"><div class="d-between"><h2>Broj u tekstu</h2>${tag(ls.length)}</div>${changes||note('Nijedno mjesto u radu nije povezano s ovom ćelijom.')}
      ${v!==undefined&&w?numberPicker(ctx,u,v,ls.length):''}</div></div></div></div>`;
  }
  function glossary(ctx){
    const {s,u,terms}=state(ctx),term=terms.find(t=>t.id===u.term)||terms[0],editing=u.edit==='new'?{}:term;
    const found=term?hits(ctx,term):[],count=found.filter(a=>a.variant).length;
    const form=u.edit?`<div class="d-card d-stack"><h2>${u.edit==='new'?'Novi pojam':'Uredi pojam'}</h2>${field('ev-term','Odabrani naziv',editing?.name||ctx.quote||'') }<div class="d-grid">${field('ev-abbr','Kratica',editing?.abbr)}${field('ev-trans','Prijevod',editing?.translation)}</div>${field('ev-def','Moja definicija ili bilješka',editing?.definition,'','area')}${field('ev-forms','Oblici koje prihvaćam',editing?.forms?.join(', '),'Odvoji zarezima')}${field('ev-vars','Drugi izrazi koje želim provjeriti',editing?.variants?.join(', '),'Odvoji zarezima')}<div class="d-row">${btn('save-term','Spremi pojam','Check','primary')}${btn('cancel','Odustani')}</div></div>`:'';
    const details=term?`<div class="d-card d-stack"><div class="d-between"><div class="d-kicker">Odabrani naziv</div><div class="d-row">${btn('edit','Uredi','Pencil','quiet') }${btn('remove-term','Ukloni','Trash2','quiet')}</div></div>${u.confirm?`<div class="d-row">${btn('delete-term','Potvrdi uklanjanje','','danger')}${btn('cancel','Odustani')}</div>`:''}
      <h2>${h(term.name)} ${term.abbr?tag(term.abbr):''}</h2>${term.translation?note(term.translation):''}${term.definition?`<div class="d-quote">${h(term.definition)}</div>`:''}
      ${term.forms.length?note('Prihvaćeni oblici · '+term.forms.join(', ')):''}${term.variants.length?note('Za provjeru · '+term.variants.join(', ')):''}
      <div class="d-between"><h3>Pojavljivanja · ${found.length}</h3>${count?tag('Za provjeru · '+count):''}</div>
      ${found.slice(0,100).map(({block,t,variant})=>`<div class="ev-part"><div class="d-between"><span>${h(block.heading)}</span>${variant?tag('Drugi izraz'):''}</div>${excerpt(block.text,t)}<div>${jump(block.id)}</div></div>`).join('')||note('Još nema podudaranja u radu. Dodaj padežne oblike ili druge izraze.') }${found.length>100?note('Prikazano je prvih 100 mjesta.'):''}</div>`:'';
    return `<div class="ev-gloss"><div class="d-stack"><div class="d-card d-stack"><div class="d-between"><h2>Moji pojmovi</h2>${tag(terms.length)}</div>${note(ctx.teacher?'Osobni popis nastavnika za ovaj rad.':'Osobni popis studenta za ovaj rad.')}${btn('new','Dodaj pojam','Plus','primary')}<div class="ev-list">${terms.slice().sort((a,b)=>a.name.localeCompare(b.name,'hr')).map(t=>btn('term',t.name,'','ev-term '+(term===t&&!u.edit?'ev-on':''),{id:t.id})).join('')}</div>${goAudit()}</div></div><div class="d-stack">${form||details||note('Dodaj prvi pojam i izraze koje želiš usporediti.')}</div></div>`;
  }


  function audit(ctx){
    const {s,terms}=state(ctx),ls=links(ctx,s),problems=[],variants=[];
    const row=(title,desc,action)=>`<div class="ev-part"><strong>${h(title)}</strong>${note(desc)}<div>${action}</div></div>`;
    const see=(sid,r,c)=>btn('values','Provjeri podatak','ArrowRight','soft',{sid,r,c});
    for(const {link:a,d,t,v,status} of ls){
      if(status==='ok')continue;
      problems.push(row(label(d,a.r,a.c),t?'U tekstu je '+t.raw+', a u tablici '+v+'.':'Broj više nije moguće jednoznačno pronaći.',see(d.id,a.r,a.c)));
    }
    const group=s.sets.find(d=>d.id==='groups'),sample=s.sets.find(d=>d.id==='sample');
    for(const d of s.sets){
      const columns=activityColumns(d);
      if(!columns)continue;
      d.rows.forEach((r,i)=>{
        if(+r[columns.active]>+r[columns.total])problems.push(row(r[0],'Aktivnih ima više nego sudionika u skupini.',see(d.id,i,columns.active)));
      });
    }
    // Only the example declares a relationship between the two data sets.
    if(group){
      const sum=group.rows.reduce((n,r)=>n+Number(r[1]),0);
      if(sample&&sum!==+sample.rows[0][1])problems.push(row('Veličina uzorka','Zbroj skupina je '+sum+', a u uzorku je '+sample.rows[0][1]+'.',see(sample.id,0,1)));
      if(group.rows.length>=2&&group.rows[0][1]!==group.rows[1][1]&&find(ctx,'j')?.text.includes('jednako velikoj'))problems.push(row('Usporedba skupina','U tekstu piše „jednako velikoj”, ali skupine imaju različit broj sudionika.',see(group.id,1,1)));
    }
    if(sample)sample.rows.slice(1).forEach(([name,total],i)=>{
      if(+total>+sample.rows[i][1])problems.push(row(name,'Broj je veći od pripadajuće skupine.',see(sample.id,i+1,1)));
    });
    for(const b of para(ctx))for(const t of nums(b.text)){
      if(/^\s*%/.test(b.text.slice(t.at+t.raw.length))&&(nval(t.raw)>100||nval(t.raw)<0))problems.push(row(b.heading,t.raw+' % je izvan uobičajenog raspona udjela. Provjeri je li riječ o promjeni ili udjelu.',jump(b.id)));
    }
    for(const t of terms){
      const other=hits(ctx,t).filter(a=>a.variant);
      if(other.length)variants.push(row(t.name,'Drugi izrazi u radu · '+Array.from(new Set(other.map(a=>'„'+a.t.raw+'”'))).join(', '),btn('open-term','Usporedi izraze','ArrowRight','quiet',{id:t.id})));
    }
    const intro=para(ctx).filter(b=>/uvod/i.test(b.heading)),end=para(ctx).filter(b=>/zaključ/i.test(b.heading));
    const a=intro.find(b=>/istražujem|istraživanjem|cilj|pitanje|analizir|svrha/i.test(b.text))||intro[0],z=end[0];
    const pair=(b,name)=>`<div class="ev-part"><div class="d-between"><span class="d-kicker">${name}</span>${b?jump(b.id):''}</div>${b?`<div class="d-quote">${h(b.text)}</div>`:note('Odgovarajuće poglavlje nije pronađeno.')}</div>`;
    return `<div class="d-grid"><div class="d-stack"><div class="d-card d-stack"><div class="d-between"><h2>Provjera brojeva</h2>${tag('Za pregled · '+problems.length)}</div>${note('Veze s tablicama · '+ls.length+'  /  usklađeno · '+ls.filter(a=>a.status==='ok').length)}${problems.join('')||note('Nema odstupanja u provjerenim vezama, veličinama oglednih skupina i rasponima postotaka.')}<div>${btn('evidence','Pregledaj podatke','Table2')}</div></div>
      <div class="d-card d-stack"><div class="d-between"><h2>Nazivi u radu</h2>${tag('Pojmovi · '+terms.length)}</div>${variants.join('')||note('Nisu pronađeni drugi izrazi označeni u tvojem pojmovniku.')}<div>${btn('open-term','Otvori pojmovnik','BookMarked')}</div></div></div>
      <div class="d-stack"><div class="d-card d-stack"><h2>Od pitanja do odgovora</h2>${note('Usporedi najavu iz uvoda s početkom zaključka. Jesu li skupina i opseg tvrdnje ostali isti?') }${pair(a,'Uvod') }${pair(z,'Zaključak') }${note('Automatska provjera obuhvaća povezane brojeve i izraze iz pojmovnika. Smisao tvrdnji procjenjuješ samostalno.')}</div></div></div>`;
  }
  // Keep unconfirmed imports in the current review UI only, outside the saved notes.
  function tableDraft(u,fields){
    const inputs=fields.filter(Boolean);
    const remember=()=>{
      const values=u.tableDraft??={};
      for(const field of inputs)values[field.id]=field.value;
    };
    for(const input of inputs){
      if(u.tableDraft?.[input.id]!==undefined)input.value=u.tableDraft[input.id];
      input.addEventListener('input',remember);
    }
    return remember;
  }
  function bindParagraph(ctx){
    const pid=lookup(ctx,'pid');
    if(pid)pid.onchange=()=>{
      const {s,u}=state(ctx);
      if(review(ctx))u.pid=pid.value;
      lookup(ctx,'pick').innerHTML=tokenSelect(find(ctx,pid.value),cell(getSet(s,u),u));
    };
  }
  // Update only the new source controls. An open CSV or numeric edit stays in the same input.
  function firstText(ctx,next){
    if(!review(ctx)||ctx.key!==next.key||ctx.blocks.length||!next.blocks.length)return false;
    const pending=ctx.root.querySelector('#ev-await-extract,#ev-await-number,#ev-await-attach');
    if(!pending)return;
    const {s,u}=state(ctx),d=getSet(s,u);
    ctx.blocks=next.blocks;
    if(pending.id==='ev-await-extract'){
      pending.outerHTML=extract(ctx,u);
      tableDraft(u,[lookup(ctx,'paragraph')]);
    }
    else if(pending.id==='ev-await-attach')pending.outerHTML=attachPicker(ctx,d,u);
    else{
      pending.outerHTML=numberPicker(ctx,u,cell(d,u),false);
      bindParagraph(ctx);
    }
    return false;
  }
  function mount(ctx){
    const set=lookup(ctx,'set'),raw=lookup(ctx,'raw'),file=lookup(ctx,'upload');
    if(set)set.onchange=()=>{pick(state(ctx).u,set.value);ctx.refresh();};
    bindParagraph(ctx);
    if(raw){
      const remember=review(ctx)?tableDraft(ctx.ui.ev,[lookup(ctx,'name'),lookup(ctx,'origin'),lookup(ctx,'paragraph'),raw]):null;
      raw.oninput=()=>{
        remember?.();
        const dest=lookup(ctx,'preview');
        try{const x=parseCSV(raw.value);dest.innerHTML=note('Redaka · '+x.rows.length+'  /  stupaca · '+x.headers.length)+table({...x,rows:x.rows.slice(0,5)},{},true);}
        catch(e){dest.innerHTML=note(e.message);}
      };
      if(raw.value)raw.oninput();
      file.onchange=async()=>{
        const f=file.files[0];if(!f)return;
        if(f.size>100000)return ctx.toast('Odaberi datoteku do 100 kB.');
        try{
          const text=await f.text();
          if(!raw.isConnected||file.files[0]!==f)return;
          raw.value=text;lookup(ctx,'origin').value=f.name;
          if(!read(ctx,'name'))lookup(ctx,'name').value=f.name.replace(/\.[^.]+$/,'');
          raw.oninput();
        }catch(e){ctx.toast('Datoteku nije moguće otvoriti. Zalijepi sadržaj tablice.');}
      };
    }
  }
  function action(ctx,cmd,el){
    const {s,u,terms}=state(ctx),data=el.dataset,d=getSet(s,u),k=cmd.slice(3);
    const refresh=msg=>ctx.refresh(msg),warn=msg=>ctx.toast(msg);
    const term=terms.find(t=>t.id===u.term)||terms[0];
    if(k==='jump')return ctx.jump(data.pid);
    if(k==='audit')return ctx.go('audit');
    if(k==='cancel'){
      if(lookup(ctx,'raw'))delete u.tableDraft;
      const returnTo=review(ctx)&&u.importing?u.importOrigin:null;
      delete u.importOrigin;
      Object.assign(u,{importing:false,remove:false,edit:null,confirm:false});
      refresh();
      if(returnTo==='menu')document.querySelector('[data-sys=teacher]')?.focus();
      if(returnTo==='panel')ctx.root.querySelector('[data-do=ev-add-table],[data-do=ev-new-table]')?.focus();
      return;
    }
    if(['values','cell','evidence'].includes(k)){
      // A round trip through the table overview keeps the exact selected cell.
      const retain=review(ctx)&&d&&data.sid===d.id&&data.r===undefined&&data.c===undefined;
      if(retain)pick(u,d.id,u.r,u.c);
      else pick(u,data.sid||d?.id,data.r===undefined?undefined:+data.r,data.c===undefined?undefined:+data.c);
      if(k==='cell'&&lookup(ctx,'value'))return refresh();
      return ctx.go(k==='evidence'?'evidence':'values');
    }
    if(k==='open-term'||k==='term'){
      Object.assign(u,{term:data.id,edit:null,confirm:false});
      return k==='term'?refresh():ctx.go('glossary');
    }
    if(k==='new'||k==='edit'){u.edit=k;u.confirm=false;return refresh();}
    if(k==='remove-term'){u.confirm=true;return refresh();}
    if(k==='delete-term'&&u.confirm){
      terms.splice(terms.indexOf(term),1);u.confirm=false;u.term=null;return refresh('Pojam je uklonjen.');
    }
    if(k==='save-term'){
      const val=id=>read(ctx,id),list=id=>val(id).split(',').map(a=>a.trim()).filter(Boolean);
      const n={id:u.edit==='new'?ctx.uid():term.id,name:val('term'),translation:val('trans'),definition:val('def'),abbr:val('abbr'),variants:list('vars'),forms:list('forms')};
      if(!n.name)return warn('Unesi naziv pojma.');
      if(terms.some(t=>t.id!==n.id&&lower(t.name)===lower(n.name)))return warn('Taj naziv već postoji.');
      const variants=[n.name,n.abbr,...n.forms,...n.variants].filter(Boolean).map(lower);
      if(variants.length>60||variants.some(a=>a.length>180))return warn('Za jedan pojam stane do 60 izraza, svaki do 180 znakova.');
      if(new Set(variants).size!==variants.length)return warn('Isti izraz upiši samo jednom.');
      if(u.edit==='new')terms.push(n);else Object.assign(term,n);
      u.edit=null;u.term=n.id;return refresh('Pojam je spremljen.');
    }
    if(!allow(ctx))return warn('Podatke uređuje student u otvorenoj inačici.');
    if(k==='new-table'||k==='add-table'){
      if(review(ctx))u.importOrigin=el.closest('#d-teacher')?'menu':'panel';
      u.importing=true;
      refresh();
      if(review(ctx))ctx.root.querySelector('#ev-paragraph,#ev-name')?.focus();
      return;
    }
    if(k==='calculate'&&review(ctx)&&d){
      const matches=links(ctx,s).filter(a=>a.d===d&&a.link.r===u.r&&a.link.c===u.c&&a.t);
      const linked=(matches.find(a=>a.link.pid===u.pid)||matches[0])?.link;
      const attached=d.blocks.includes(u.pid)&&find(ctx,u.pid)?u.pid:d.blocks.find(pid=>find(ctx,pid));
      return ctx.go('calculations',{sid:d.id,block:linked?.pid||attached||ctx.selected});
    }
    if(k==='numbers'&&review(ctx)&&u.importing){
      const b=find(ctx,read(ctx,'paragraph'));
      if(!b)return warn('Odaberi odlomak.');
      const raw=lookup(ctx,'raw');
      if(raw.value.trim())return warn('Prije izdvajanja izbriši prethodni unos iz polja za tablicu.');
      const values=nums(b.text).filter(t=>numeric(t.raw));
      if(!values.length||values.length>200)return warn('Za izdvajanje odaberi odlomak s najviše 200 brojeva.');
      const order=para(ctx).indexOf(b)+1;
      raw.value=['Oznaka;Vrijednost',...values.map((t,i)=>'Broj '+(i+1)+';'+t.raw)].join('\n');
      lookup(ctx,'origin').value='Prijepis brojeva iz odlomka '+order;
      if(!read(ctx,'name'))lookup(ctx,'name').value='Brojevi iz odlomka '+order;
      u.pid=b.id;ctx.pick(b.id);
      return raw.oninput();
    }
    if(k==='example'&&!review(ctx)){
      lookup(ctx,'name').value='Odaziv po skupinama';
      lookup(ctx,'origin').value='Ogledni podaci';
      lookup(ctx,'raw').value='Skupina;Pozvani;Odazvali se\nA;40;23\nB;32;16';
      return lookup(ctx,'raw').oninput();
    }
    if(k==='confirm-table'){
      const name=read(ctx,'name');
      if(!name)return warn('Dodaj naziv skupa.');
      if(s.sets.some(a=>lower(a.name)===lower(name))||review(ctx)&&ctx.data.science?.local?.some(a=>lower(a.name)===lower(name)))return warn('Već postoji skup pod tim nazivom.');
      let parsed;
      try{parsed=parseCSV(lookup(ctx,'raw').value);}catch(e){return warn(e.message);}
      const sid=ctx.uid();
      s.sets.push({...parsed,id:sid,name,origin:read(ctx,'origin')||'Ručni unos',blocks:[],imported:true});
      delete u.tableDraft;delete u.importOrigin;
      pick(u,sid);return refresh('Tablica je spremljena.');
    }
    if(k==='remove'){u.remove=true;return refresh();}
    if(k==='delete'&&u.remove){
      s.sets=s.sets.filter(a=>a!==d);s.links=s.links.filter(a=>a.sid!==d.id);s.log=s.log.filter(a=>a.sid!==d.id);pick(u);
      return refresh('Tablica je uklonjena.');
    }
    if(k==='attach'){
      const id=read(ctx,'attach');if(!find(ctx,id)||d.blocks.includes(id))return;
      d.blocks.push(id);
      if(review(ctx))u.pid=id;
      return refresh('Odlomak je povezan.');
    }
    if(k==='detach'){d.blocks=d.blocks.filter(id=>id!==data.pid);return refresh('Veze s brojevima ostale su sačuvane.');}
    if(k==='set-value'){
      const old=cell(d,u),v=read(ctx,'value');
      if(!numeric(v)||(!d.imported&&!/^(0|[1-9]\d{0,8})$/.test(v)))return warn(d.imported?'Unesi broj od najviše 18 znakova, bez razmaka.':'Za broj sudionika unesi nenegativan cijeli broj do devet znamenki.');
      if(v===old)return warn('Vrijednost je ostala ista.');
      s.log.unshift({sid:d.id,r:u.r,c:u.c,old,v,when:ctx.now()});
      d.rows[u.r][u.c]=v;return refresh('Tablica je ažurirana. Provjeri povezana mjesta.');
    }
    if(k==='link'){
      const block=find(ctx,read(ctx,'pid')),t=block&&nums(block.text).find(x=>x.at===+read(ctx,'token'));
      if(!t||!numeric(cell(d,u)))return warn('Odaberi broj u tekstu i ćeliju s brojem.');
      if(links(ctx,s).some(a=>a.block?.id===block.id&&a.t?.at===t.at))return warn('Ovaj broj već ima vezu. Najprije je odspoji.');
      const loc=anchor(block,t);
      if(!locate(block,loc))return warn('Odabrani broj nema dovoljno jedinstven tekst u okolini.');
      s.links.push({id:ctx.uid(),sid:d.id,r:u.r,c:u.c,...loc});u.pid=block.id;
      return refresh('Broj je povezan.');
    }
    if(k==='unlink'){s.links=s.links.filter(a=>a.id!==data.id);return refresh('Veza s brojem je uklonjena.');}
    if(k==='sync'&&!ctx.teacher&&ctx.canEdit){
      const all=links(ctx,s),a=all.find(x=>x.link.id===data.id);
      if(a?.status!=='diff')return warn('Provjeri vezu prije izmjene.');
      const {block,t,v}=a,after=block.text.slice(t.at+t.raw.length),before=block.text.slice(0,t.at);
      const updated={id:block.id,text:before+v+after};
      let old=t.raw,next=v;
      if(block.text.indexOf(old)!==block.text.lastIndexOf(old)){
        old=a.link.left+t.raw+a.link.right;next=a.link.left+v+a.link.right;
      }
      if(!ctx.replace(block.id,old,next))return warn('Nije moguće sigurno zamijeniti broj. Provjeri ga u tekstu.');
      for(const x of all.filter(x=>x.block?.id===block.id&&x.t)){
        Object.assign(x.link,anchor(updated,{raw:x===a?v:x.t.raw,at:x.t.at+(x.t.at>t.at?v.length-t.raw.length:0)}));
      }
      return refresh('Broj u tekstu je usklađen.');
    }
  }
  window.D30.research = ctx => ctx.data.research ??= init(ctx);
  window.D30.parseTable = parseCSV;
  window.D30.tableDraft = tableDraft;
  for(const [key,render] of Object.entries({evidence,values,glossary,audit}))register(key,{render,mount,action,firstText:key==='audit'?()=>true:firstText});
})();
