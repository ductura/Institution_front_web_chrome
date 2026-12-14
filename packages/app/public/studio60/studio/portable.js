(()=>{
const {h,button,field,icon,register,box,select}=D30;
const groups=c=>{
 const rows=[];
 for(const a of c.chapters){
  if(a.fixed)continue;
  if(!a.depth||!rows.length)rows.push({...a,subs:[]});
  else rows.at(-1).subs.push(a)
 }
 return rows
};
const same=(a,b)=>a.join(' ')===(b||[]).join(' ');
const valid=(a,b)=>a.length===b?.length&&new Set(b).size===b.length&&a.every(id=>b.includes(id));
const base=c=>groups(c).map(x=>x.id);
function plan(c){
 const o=base(c),saved=c.data.arrange?.order,tryOut=c.ui.structure;
 return valid(o,tryOut)?tryOut:valid(o,saved)?saved:o
}
function shift(c,i,j){
 const o=[...plan(c)];if(i<0||i>=o.length||j<0||j>=o.length||i===j)return;
 const [x]=o.splice(i,1);o.splice(j,0,x);c.ui.structure=o;c.ui.section=x;c.refresh();
 c.root.querySelector('[data-pickrow="'+j+'"]')?.focus({preventScroll:true})
}
register('arrange',{
 render(c){
  const sections=groups(c),o=base(c),draft=plan(c),saved=c.data.arrange;
  if(o.length<2)return '<p class="d-empty">Za usporedbu rasporeda potrebna su barem dva glavna poglavlja.</p>';
  const changed=!same(o,draft),x=sections.find(v=>v.id===c.ui.section)||sections.find(v=>v.blocks.some(b=>b.id===c.selected))||sections[0];
  return `<div class="d-stack">
   <div class="d-between"><span class="d-note">${c.canEdit?'Premještanje u nacrtu ne mijenja tekst dok ne potvrdiš raspored.':'Redoslijed možeš predložiti bez promjene teksta rada.'}</span>
   ${saved&&valid(o,saved.order)?`<span class="d-tag">${saved.by} · ${h(saved.when)}</span>`:''}</div>
   <div class="d-grid"><section class="d-card d-stack"><div class="d-between"><h2>Probni raspored</h2>${button('resetOrder','Izvorni','RotateCcw','quiet')}</div>
    <div class="d-arr-list">${draft.map((id,j)=>{
      const s=sections.find(a=>a.id===id),i=o.indexOf(id);
      return `<div class="d-arr-row ${id===x.id?'d-arr-on':''}" data-idx="${j}" draggable="true">${icon('GripVertical',16)}
       <button data-do="pickRow" data-pickrow="${j}"><small>${i!==j?`${i+1} → `:''}${j+1}</small><span>${h(s.title)}${s.subs.length?`<i> +${s.subs.length}</i>`:''}</span></button>
       ${['Up','Down'].map((a,k)=>`<button data-do="move${a}" aria-label="${h(s.title)} · pomakni ${k?'dolje':'gore'}" ${(k?j===o.length-1:!j)?'disabled':''}>${icon('Chevron'+a,18)}</button>`).join('')}</div>`
    }).join('')}</div>
    <div class="d-row">${c.canEdit?button('applyOrder','Primijeni na rad','Check','primary',changed?'':'disabled'):''}${button('offerOrder','Spremi prijedlog','Bookmark',c.canEdit?'soft':'primary') }
    ${c.canEdit&&valid(o,c.ui.undoOrder)&&!same(o,c.ui.undoOrder)?button('undoOrder','Vrati redoslijed','Undo2','soft'):''}</div></section>
   <article class="d-paper d-stack"><div class="d-kicker">Pregled · ${draft.indexOf(x.id)+1} / ${o.length}</div><h2>${h(x.title)}</h2>
   ${x.blocks.slice(0,2).map(b=>`<p>${h(b.text.slice(0,720))}${b.text.length>720?'…':''}</p>`).join('')||'<p>Još nema odlomaka.</p>'}
   ${x.subs.map(t=>`<h3>${h(t.title)}</h3>`).join('')}
   <hr class="d-rule"><div class="d-note">Slijedi · ${h(sections.find(t=>t.id===draft[draft.indexOf(x.id)+1])?.title||'Kraj rada')}</div></article></div></div>`
 },
 action(c,cmd,el){
  const i=Number(el.closest('[data-idx]')?.dataset.idx),order=[...plan(c)],original=base(c);
  if(cmd==='pickRow'){c.ui.section=order[i];c.refresh();return}
  if(cmd==='moveDown'||cmd==='moveUp')return shift(c,i,i+(cmd==='moveUp'?-1:1));
  if(cmd==='resetOrder'){c.ui.structure=original;return c.refresh('U pregledu je trenutačni raspored rada.')}
  if(cmd==='offerOrder'){c.data.arrange={order,when:c.now(),by:c.teacher?'Nastavnik':'Student'};return c.refresh(c.privateReview?'Prijedlog redoslijeda spremljen je privatno.':'Prijedlog vide obje uloge u ovom pregledniku.')}
  if(c.canEdit&&['applyOrder','undoOrder'].includes(cmd)){
    const undo=cmd==='undoOrder',p=undo?c.ui.undoOrder:order;
    if(!valid(original,p)||!D30.host.reorder(p))return c.toast('Raspored se promijenio. Ponovno otvori Studio.');
    c.ui.undoOrder=undo?null:original;c.ui.structure=p;c.refresh(undo?'Vraćen je izvorni redoslijed.':'Poglavlja su premještena s pripadajućim tekstom.');
  }
 },
 mount(c){
  let from=-1;for(const row of c.root.querySelectorAll('[data-idx]')){
   row.addEventListener('dragstart',e=>{from=+row.dataset.idx;e.dataTransfer.setData('text/plain',String(from));e.dataTransfer.effectAllowed='move'});
   row.addEventListener('dragover',e=>{if(from>=0){e.preventDefault();row.classList.add('d-arr-over')}});
   row.addEventListener('dragleave',()=>row.classList.remove('d-arr-over'));
   row.addEventListener('dragend',()=>{from=-1;row.classList.remove('d-arr-over')});
   row.addEventListener('drop',e=>{e.preventDefault();row.classList.remove('d-arr-over');if(from>=0)shift(c,from,+row.dataset.idx);from=-1});
  }
 }
});
const version='ductura.continue.1';
function packet(c){
 const b=c.blocks.find(x=>x.id===c.selected)||c.blocks[0],offset=b?.id===c.anchor?.id?c.anchor.offset:0;
 return {format:version,title:c.title,selected:b?.id||'',offset,chapters:c.chapters.map(({title,depth,blocks})=>({title,depth:depth||0,blocks:blocks.map(({id,text,caption})=>({id,text,caption:caption||''}))}))}
}
function parse(text){
 const raw=JSON.parse(text),str=(v,n)=>{if(typeof v!=='string'||v.length>n)throw Error();return v};
 if(raw.format!==version||!Array.isArray(raw.chapters)||!raw.chapters.length||raw.chapters.length>400)throw Error();
 const used=new Set(),blocks=[];
 const chapters=raw.chapters.map((s,i)=>{
  const ch={title:str(s.title,2000),id:'copy'+i,depth:[0,1,2].includes(s.depth)?s.depth:0,blocks:[]};
  if(!Array.isArray(s.blocks)||s.blocks.length>4000)throw Error();
  for(const z of s.blocks){
   const id=str(z.id,125);
   if(!/^[a-zA-Z0-9_-]+$/.test(id)||['__proto__','constructor','prototype'].includes(id)||used.has(id))throw Error();
   used.add(id);
   const b={id,text:str(z.text,240000),caption:str(z.caption??'',1200),chapter:ch.id,heading:ch.title,kind:'p'};
   blocks.push(b);ch.blocks.push(b)
  }
  return ch
 });
 const b=blocks.find(b=>b.id===raw.selected);if(!b||blocks.length>5000)throw Error();
 return {title:str(raw.title,600),blocks,chapters,selected:b.id,offset:Math.max(0,Math.min(b.text.length,Number.isInteger(raw.offset)?raw.offset:0)),version:'Kopija'}
}
function transferSource(c,b){
 return `<p>${!b&&c.privateReview&&c.teacher&&!c.imported?'Za preuzimanje je potreban barem jedan odlomak. Spremljenu kopiju možeš otvoriti odmah.':'Dodirni mjesto u tekstu prije otvaranja Studija ili odaberi odlomak ispod.'}</p>
   ${b?select('d-send-start','Nastavi od',Object.fromEntries(c.blocks.map((r,j)=>[r.id,(j+1)+'. '+(r.text||r.caption||r.heading).slice(0,68)])),b.id):''}
   ${b?`<div class="d-paper"><div class="d-kicker">${h(b.heading)}</div><p>${excerpt(b.text,b.id===c.anchor.id?c.anchor.offset:0)}</p></div>`:''}
   <div class="d-row">${button('packet','Preuzmi za prijenos','Download','primary',b?'':'disabled')}</div>
   <p class="d-note">Datoteka sadrži naslov, naslove poglavlja, obični tekst i mjesto kursora. Slike, oblikovanje, komentari, privitci i povijest ostaju ovdje. Prenesi samo ogledni tekst.</p>`
}
function sourcePicker(c){
 c.root.querySelector('#d-send-start')?.addEventListener('change',e=>{
  const focused=e.target===document.activeElement;
  c.pick(e.target.value);c.refresh();
  if(focused)c.root.querySelector('#d-send-start')?.focus({preventScroll:true});
 });
}
register('transfer',{
 render(c){
  const b=c.blocks.find(x=>x.id===c.selected)||c.blocks[0],f=c.ui.packet;
  return `<div class="d-grid"><section class="d-card d-stack"><div class="d-row"><span class="d-tag">${icon('FileDown',17)} 01</span><h2>Na ovom uređaju</h2></div>
   ${transferSource(c,b)}
   </section><section class="d-card d-stack"><div class="d-row"><span class="d-tag">${icon('FileUp',17)} 02</span><h2>Na drugom uređaju</h2></div>
   <p>Otvori ovaj alat u drugom prototipu ili na drugom uređaju. Odaberi spremljenu datoteku.</p>
   <label class="d-field"><span>Datoteka iz Studija · JSON do 4 MB</span><input id="d-packet" type="file" accept=".json,application/json"></label>
   ${f?`<article class="d-box d-stack"><strong>${h(f.title)}</strong><span>${f.chapters.length} poglavlja · ${f.blocks.length} odlomaka</span><p class="d-quote">${excerpt(f.blocks.find(b=>b.id===f.selected).text,f.offset)}</p>
    <div class="d-row">${button('preview','Pregledaj kopiju','BookOpen','soft')}${c.host==='student'&&!c.teacher?button('resume','Piši u novoj kopiji','PenLine','primary'):''}</div>
    ${c.host!=='student'||c.teacher?'<p class="d-note">Za nastavak pisanja otvori datoteku u studentskom editoru u ulozi studenta.</p>':''}
   </article>`:box('Izvornik ostaje sačuvan','U studentskom editoru nastavljaš u zasebnoj kopiji. U mentorskom pregledu možeš čitati uvezeni tekst i isprobati alate Studija.')}</section></div>`
 },
 action(c,cmd){
  if(cmd==='packet'){
   const data=JSON.stringify(packet(c)),file=new Blob([data],{type:'application/json'});
   if(file.size>4194304)return c.toast('Tekst je veći od 4 MB.');
   try{parse(data)}catch{return c.toast('Ovaj rad prelazi ograničenja prijenosa.')}
   return D30.download(file,'Ductura_nastavak.json');
  }
  const p=c.ui.packet;if(!p)return;
  if(cmd==='preview'){
   if(c.previewPacket)return c.previewPacket(p);
   for(const k of Object.keys(c.ui))delete c.ui[k];
   c.ui.$portable={...p,key:'p.'+c.uid()};c.ui.packet=p;
   c.go('reader',{block:p.selected})
  }
  if(cmd==='resume'&&!D30.host.resume(p))c.toast('Ne mogu sigurno otvoriti kopiju. Provjeri spremanje i aktivnu ulogu.')
 },
 firstText(c,next){
  if(!c.privateReview||c.imported||next.key!==c.key||c.blocks.length||!next.blocks.length)return false;
  // Only rebuild the source card. The file input may still be reading a
  // second manuscript, with its own selection and unrelated paragraph IDs.
  const source=c.root.querySelector('[data-do=packet]')?.closest('section');
  if(!source)return true;
  c.blocks=next.blocks;c.chapters=next.chapters;c.title=next.title;
  const title=source.firstElementChild;
  source.replaceChildren(title);
  source.insertAdjacentHTML('beforeend',transferSource(c,c.blocks[0]));
  sourcePicker(c);
  return false
 },
 mount(c){
  sourcePicker(c);
  const input=c.root.querySelector('#d-packet');
  function report(message){
   if(!c.privateReview)return c.refresh(message);
   const focused=input===document.activeElement;
   c.redraw();
   if(focused)c.root.querySelector('#d-packet')?.focus({preventScroll:true});
   c.toast(message)
  }
  input.addEventListener('change',async()=>{
   const f=input.files[0];if(!f)return;
   let copy;
   try{if(f.size>4194304)throw Error();copy=parse(await f.text())}catch{}
   if(!input.isConnected||input.files[0]!==f)return;
   if(copy){c.ui.packet=copy;report('Datoteka je spremna za pregled.')}
   else{delete c.ui.packet;report('Odaberi ispravnu datoteku iz Studija do 4 MB.')}
  })
 }
});
function excerpt(text,at){
 const i=Math.max(0,at-80),j=Math.min(at+170,text.length);
 return `${i?'…':''}${h(text.slice(i,at))}<span class="d-caret" aria-label="Mjesto nastavka"></span>${h(text.slice(at,j))}${j<text.length?'…':''}`
}
register('reader',{
 render(c){return `<div class="d-stack"><div class="d-row">${button('map','Karta argumenata','Waypoints','primary')}${button('notes','Bilješka uz odlomak','PenLine') }${button('continue','Prijenos','Smartphone')}</div><article class="d-paper d-stack">${c.chapters.map(ch=>`<h2>${h(ch.title)}</h2>${ch.blocks.map(b=>`<p data-drow="${h(b.id)}" class="${b.id===c.selected?'d-arr-over':''}">${h(b.text||b.caption)}</p>`).join('')}`).join('')}</article></div>`},
 action(c,cmd){c.go(cmd==='notes'?'ink':cmd==='continue'?'transfer':'map',{block:c.selected})},
 mount(c){const n=[...c.root.querySelectorAll('[data-drow]')].find(x=>x.dataset.drow===c.selected);requestAnimationFrame(()=>n?.scrollIntoView({block:'center'}))}
})
})();
