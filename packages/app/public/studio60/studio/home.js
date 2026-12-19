(()=>{
const {register,h,icon,groups,entries}=D30;
const paths=[[19,125,94,58],[19,125,100,196],[94,58,192,132],[100,196,192,132],[94,58,243,37],[100,196,257,220],[192,132,313,107],[243,37,313,107],[257,220,313,107],[313,107,405,72],[313,107,412,177],[412,177,478,116],[405,72,478,116],[192,132,257,220],[192,132,243,37]];
function engraving(){
 return `<div class="d-graphic" aria-hidden="true"><svg width="100%" viewBox="-12 -5 518 268" fill="none" stroke="#a68650" stroke-width="1">
 <defs><pattern id="d30-dots" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r=".75" fill="#80602c" opacity=".27" stroke="none"/></pattern></defs>
 <rect x="-20" y="0" width="560" height="270" fill="url(#d30-dots)" stroke="none"/>
 <g opacity=".43"><ellipse cx="198" cy="132" rx="157" ry="78" transform="rotate(-23 198 132)"/><circle cx="192" cy="132" r="118" stroke-dasharray="3 5"/><circle cx="192" cy="132" r="107"/><circle cx="313" cy="107" r="90"/><circle cx="313" cy="107" r="95" stroke-dasharray="1 3"/></g>
 ${paths.map(([x,y,a,b])=>`<path d="M${x} ${y}L${a} ${b}" stroke-width="1.25"/>`).join('')}
 ${[...new Set(paths.flatMap(([x,y,a,b])=>[x+','+y,a+','+b]))].map((p,i)=>`<g transform="translate(${p})"><circle r="${i===3?34:i===6?19:8}" fill="#fdfbf4"/><circle r="${i===3?29:i===6?15:4}" fill="${i===3?'#262825':i%3===0?'#ab7832':'#dab675'}" stroke="none"/></g>`).join('')}
 <image href="swallow.svg" x="170" y="115" width="42" height="36"/>
 <circle r="4.3" fill="#7e5420" stroke="none"><animateMotion dur="9s" repeatCount="indefinite" path="M19 125 L94 58 L243 37 L313 107 L412 177 L478 116 L405 72 L313 107 L257 220 L100 196 Z"/></circle>
 </svg></div>`
}
const normalize=t=>t.toLocaleLowerCase('hr').normalize('NFD').replace(/\p{M}/gu,'');
const aliases={map:'veze argument teza',pdf:'izvori knjiga stranica citati literatura',values:'varijable brojevi podaci',tags:'oznake označavanje',arrange:'struktura presloži sadržaj',evidence:'csv tablica excel',rubric:'rubrika vrednovanje samoprocjena nastavnik kriterij mišljenje',blind:'anonimno',peer:'student anonimno kolega recenzija',defense:'pitanja simulacija što ako hipotetski',readiness:'spremnost predaja',hints:'pomoć savjeti pogreške',coMentor:'komentor',voice:'zvuk snimka mikrofon audio',ink:'crtanje rukopis olovka',transfer:'mobitel računalo prijenos uređaji izvoz uvoz',board:'skica bijela',indexes:'slike formule redni brojevi',glossary:'rječnik terminologija provjera sinonimi',split:'dva podijeljen dvostruki',portfolio:'refleksija'};
Object.assign(aliases,{
 alternatives:'varijanta a/b usporedba verzije odlomak eksperiment',promises:'obećanja uvod odgovori pitanje',impact:'izbaci isključi izvor makni ukloni test literatura ovisnost',calculations:'matematika broj formula račun udio postotni bodovi izračun tablica',bilingual:'hrvatski engleski prijevod abstract dvojezični',shelf:'spremište premještanje odlomaka kopija izvadi',method:'metodologija bez rezultata skriveni pregled',understanding:'provjera razumljivosti namjera čitatelj shvaćanje usporedba',groupGuide:'generacija razred grupna objava poduka upute',lenses:'perspektiva pregled mišljenje',advice:'alternativa upute preporuke mentora',agreements:'odluka usporedba dogovor izmjene',matrix:'radovi izvori uzorak usporedba',debate:'slaganje neslaganja autori mreža suprotnost',citation:'kontekst citat pdf navod stranica',journal:'istraživanje odluke razlozi metode',reproduce:'ponovljivost protokol ponavljanje',charts:'graf podaci podrijetlo tablica',writing:'rečenica tipkovnica brzo mobitel radijalni kružni izbornik dodirni zadrži vrati pametni alati nastavi kontekst',overview:'stranice zumiranje prostorni poredak',desk:'kartice bilješke radni stol pdf',live:'uživo dokaz suprotno argument povjerenstvo pitanje profesor',slides:'slajdovi prezentacija izlaganje govor',preflight:'konačna predaja prijelom profil dokument',passport:'putovnica odluke povijest priča napredak'
});
const related=(t,teacher)=>/\d/.test(t)?['calculations','charts','values','impact','live']: /[„“”"(]/.test(t)?['citation','impact','pdf','matrix','live']:teacher?['understanding','advice','rubric','ink','live']:['alternatives','shelf','understanding','map','live'];
const pick=(ids,block='')=>ids.map(id=>entries.find(t=>t.id===id)).map(t=>`<button data-dgo="${t.id}" data-on-selection ${block?'data-dblock="'+h(block)+'"':''}>${icon(t.icon,16)} ${t.title}</button>`).join('');
register('home',{
 render(c){
 const hero=c.teacher?'Od pitanja do obrane':'Od ideje do obrane';
 const marked=c.quote.trim(),focus=marked&&c.blocks.find(b=>b.text.includes(marked));
 const active=c.data.committee?.rounds?.at(-1);
 const resume=c.data.continuity?.[c.teacher?'teacher':'student'];
 const section=c.blocks.find(b=>b.id===resume?.id);
 return `${marked?`<section class="d-paper d-stack d-onselect"><div class="d-kicker">Označeno u radu</div><div class="d-quote">${h(marked.slice(0,170))}${marked.length>170?'…':''}</div>
 <div class="d-row">${pick(related(marked,c.teacher),c.selected||focus?.id)}</div></section>`:''}<section class="d-hero" ${marked?'hidden':''}><div><div class="d-kicker">Ductura &nbsp; / &nbsp; ${c.teacher?'Mentorski rad':'Radna bilježnica'}</div><h1 tabindex="-1" id="d30-title">${hero}</h1>
 <p>${c.teacher?'Postavi pitanje uz tvrdnju i pogledaj na kojim dokazima student temelji svoj odgovor.':'Istraži kako bi se tvoj argument promijenio kad bi izostavio jedan izvor.'}</p>
 <div class="d-row">${c.teacher?`<button data-dgo="live">${icon('Speech')} Obrana uživo</button><button data-dgo="understanding">Što smo razumjeli? ${icon('ArrowUpRight',16)}</button>`:`<button data-dgo="impact">${icon('Waypoints')} Bez ovog izvora</button><button data-dgo="live">Obrana uživo ${icon('ArrowUpRight',16)}</button>`}</div></div>${engraving()}</section>
 ${!marked&&(section||active&&!active.closed)?`<div class="x60-history">${section?`<button data-dgo="writing" data-dblock="${h(section.id)}">${icon('BookmarkCheck',16)} <span>Nastavi · ${h(section.heading)}</span>${icon('ChevronRight',16)}</button>`:''}${active&&!active.closed?`<button data-dgo="live">${icon('MessagesSquare',17)} Obrana u tijeku ${icon('ChevronRight',15)}</button>`:''}</div>`:''}
 <div class="d-between d-findbar"><div class="d-row x60-switch" role="group" aria-label="Izbor alata"><button type="button" data-era="2">Novo <small>31–60</small></button><button type="button" data-era="1">Prvih 30</button><button type="button" data-era="0">Sve</button></div><label class="d-search">${icon('Search',18)}<input type="search" autocomplete="off" aria-label="Pretraži sve alate" placeholder="Naziv ili broj od 1 do 60"></label></div>
 <div class="d-directory">${groups.map(([group,i,sub])=>`<section><h3>${icon(i,19)} ${group}</h3>${sub.map(([id,title,ic,desc,n])=>`<button data-dgo="${id}" title="${h(desc)}">${icon(ic,17)}<span>${h(title)}</span>${icon('ChevronRight',14)}</button>`).join('')}</section>`).join('')}</div>
 <p role="status" class="d-empty" hidden>Nema rezultata. Pokušaj dio naziva ili broj alata od 1 do 60.</p>
 <div class="d-note d-local d-between"><span>${icon('HardDrive',16)} ${c.imported?'Otvorena je kopija za čitanje.':c.privateReview?'Pregled rada · bilješke su privatne.':'Ogledni rad ostaje u ovom pregledniku.'}</span><button data-sys="close">${icon(c.teacher?'BookOpen':'PenLine',16)} ${c.teacher?'Pregledaj rad':'Natrag na rad'}</button></div>`
 },
 mount(c){
  const q=c.root.querySelector('input'),list=c.root.querySelector('.d-directory'),modes=[...c.root.querySelectorAll('[data-era]')];
  let view=c.ui.directory??2;
  const filter=()=>{
    const s=normalize(q.value.trim());
    for(const mode of modes)mode.setAttribute('aria-pressed',String(+mode.dataset.era===(s?0:view)));
    for(const n of list.querySelectorAll('button')){
      const t=entries.find(x=>x.id===n.dataset.dgo);
      n.hidden=s?(/^\d+$/.test(s)?!t.n.split(', ').includes(String(+s)):!normalize([t.title,t.group,t.desc,aliases[t.id]||''].join(' ')).includes(s)):!!view&&(parseInt(t.n,10)>30)!==(view===2)
    }
    for(const g of list.children)g.hidden=!g.querySelector('button:not([hidden])');
    c.root.querySelector('.d-empty').hidden=!!list.querySelector('button:not([hidden])')
  };
  modes.forEach(b=>b.addEventListener('click',()=>{view=c.ui.directory=+b.dataset.era;q.value='';filter()}));
  q.addEventListener('input',filter);
  q.addEventListener('keydown',e=>{if(e.key==='Enter')list.querySelector('button:not([hidden])')?.click()});
  filter()
 }
});
})();
