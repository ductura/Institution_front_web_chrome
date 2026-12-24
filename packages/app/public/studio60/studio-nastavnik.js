// Napravila skripta (node scripts/studio-nastavnik/slozi.mjs). Ne uređuj.
// Izvor: docs/uzori/studio-nastavnik/studio-nastavnik.js; host, poruke i D30.boot() izrezani, jer ih daje live-host.js.
// Studio za nastavnika: domaćin alata u prozoru nad predanim radom i kratka početna.
(() => {
'use strict';
const D = window.D30, { h, icon, register, groups, entries } = D;


const normalize = t => t.toLocaleLowerCase('hr').normalize('NFD').replace(/\p{M}/gu, '');
const alat = id => entries.find(t => t.id === id);
const zaOznaku = t => /\d/.test(t) ? ['calculations', 'charts', 'values', 'impact', 'live'] : /[„“”"(]/.test(t) ? ['citation', 'impact', 'pdf', 'matrix', 'live'] : ['understanding', 'advice', 'rubric', 'ink', 'live'];
const redak = (id, blok = '', opis = '') => { const t = alat(id); return t ? `<button type="button" class="su-red" data-dgo="${t.id}"${blok ? ` data-on-selection data-dblock="${h(blok)}"` : ''}>${icon(t.icon, 17)}<span><b>${h(t.title)}</b><small>${h(opis || t.desc)}</small></span>${icon('ChevronRight', 15)}</button>` : ''; };
const izvora = n => { const d = n % 10, s = n % 100; return n + (d === 1 && s !== 11 ? ' izvor' : d > 1 && d < 5 && (s < 12 || s > 14) ? ' izvora' : ' izvora'); };
const pogledi = [['diff', 'Usporedba verzija'], ['remarks', 'Komentari'], ['review', 'Završni osvrt'], ['preview', 'Prikaz studenta'], ['receipt', 'O predaji']];

register('home', {
  render(c) {
    const oznaka = c.quote.trim(), ovdje = c.blocks.find(b => b.id === c.selected) || c.blocks[0];
    const bez = c.data.continuity?.teacher, nastavak = c.blocks.find(b => b.id === bez?.id);
    const obrana = c.data.committee?.rounds?.at(-1);
    let vrh;
    if (oznaka) {
      vrh = `<h2>Označeno u radu</h2><blockquote class="su-citat">${h(oznaka.slice(0, 260))}${oznaka.length > 260 ? '…' : ''}</blockquote>
        <div class="su-redci">${zaOznaku(oznaka).map(id => redak(id, ovdje?.id)).join('')}</div>`;
    } else {
      const r = [
        nastavak && redak('writing', nastavak.id, `Nastavi u dijelu „${nastavak.heading}”.`),
        redak('live', '', obrana && !obrana.closed ? 'Obrana je u tijeku. Nastavi od zadnjeg pitanja.' : 'Postavi pitanje uz tvrdnju iz rada.'),
        c.sources.length && redak('impact', ovdje?.id, `Rad ima ${izvora(c.sources.length)}. Pogledaj što ostaje kad jedan izostaviš.`),
        redak('rubric'),
        ovdje && redak('understanding', ovdje.id, `Odlomak na kojem si stao: „${ovdje.text.slice(0, 70).replace(/\s+\S*$/, '')}…”`),
      ].filter(Boolean);
      vrh = `<h2>Za ovaj rad</h2><div class="su-redci">${r.slice(0, 4).join('')}</div>`;
    }
    return `<div class="su-pocetna"><h1 tabindex="-1" id="d30-title" class="su-naslov">${oznaka ? 'Što želiš s ovim dijelom?' : 'Što želiš provjeriti?'}</h1>
      <label class="d-search su-trazi">${icon('Search', 17)}<input type="search" autocomplete="off" aria-label="Pretraži sve alate" placeholder="Pretraži alate"></label>
      <section class="su-vrh">${vrh}</section>
      <section class="su-pogledi su-vrh"><h2>Pogledi na rad</h2><div>${pogledi.filter(([k]) => D.host.views?.().includes(k)).map(([k, t]) => `<button type="button" data-pogled="${k}">${h(t)}</button>`).join('')}</div></section>
      <section class="su-svi"><h2>Svi alati</h2><div class="su-popis">${groups.map(([g, , sub]) => `<section><h3>${h(g)}</h3>${sub.map(([id, t, ic, opis]) => `<button type="button" data-dgo="${id}" title="${h(opis)}">${icon(ic, 16)}<span>${h(t)}</span></button>`).join('')}</section>`).join('')}</div>
      <p role="status" class="su-nema" hidden>Nema takvog alata. Pokušaj s drugom riječi.</p></section>
      ${c.imported ? '' : '<p class="su-dno" data-save-home></p>'}${c.imported || c.privateReview ? `<p class="d-local su-dno">${c.imported ? 'Otvorena je kopija za čitanje.' : 'Pregled rada, bilješke su privatne.'}</p>` : ''}</div>`;
  },
  mount(c) {
    const q = c.root.querySelector('input'), popis = c.root.querySelector('.su-popis');
    const trazi = () => {
      const s = normalize(q.value.trim());
      for (const v of c.root.querySelectorAll('.su-vrh')) v.hidden = !!s;
      for (const n of popis.querySelectorAll('button')) {
        const t = alat(n.dataset.dgo);
        n.hidden = /^\d+$/.test(s) ? !String(t.n || '').split(', ').includes(String(+s)) : !normalize([t.title, t.group, t.desc, window.STUDIO_ALIASES?.[t.id] || ''].join(' ')).includes(s);
      }
      for (const g of popis.children) g.hidden = !g.querySelector('button:not([hidden])');
      c.root.querySelector('.su-nema').hidden = !!popis.querySelector('button:not([hidden])');
    };
    if (!c.root.querySelector('[data-pogled]')) c.root.querySelector('.su-pogledi')?.remove();
    q.addEventListener('input', trazi);
    q.addEventListener('keydown', e => { if (e.key === 'Enter') popis.querySelector('button:not([hidden])')?.click(); });
    for (const n of c.root.querySelectorAll('[data-pogled]')) n.addEventListener('click', () => { D.host.view?.(n.dataset.pogled); });
  },
});

addEventListener('DOMContentLoaded', () => {
const ljuska = document.querySelector('.d30');
if (!ljuska) return;
// Zaglavlje alata postaje zaglavlje prozora: znak, naziv, rad, „Svi alati” i zatvaranje.
function zaglavlje() {
  const g = ljuska.querySelector('.d-head');
  if (!g || g.querySelector('.su-glava')) return;
  const n = document.createElement('div');
  n.className = 'su-glava';
  n.innerHTML = `<img src="./znak.svg" width="22" height="22" alt=""><strong>Studio</strong><span class="su-rad">${h([D.host.read?.()?.author, D.host.read?.()?.title].filter(Boolean).join(', '))}</span>
    <button type="button" class="su-alati" data-dgo="home">${icon('LayoutGrid', 16)}<span>Svi alati</span></button>
    <button type="button" class="su-x" data-sys="close" aria-label="Zatvori Studio i vrati se na rad" title="Natrag na rad">${icon('X', 19)}</button>`;
  // Radnje starog zaglavlja premještaju se s osluškivačima, bez kopije logike: reprodukcija ostaje u zaglavlju, a izbornik
  // „Nastavnik” postaje prozor „Više” u stilu prozora uzora (dialog iz style.css), koji core.js i dalje otvara i zatvara svojim #d-teacher.
  const stari = [...g.children].filter(el => el.matches('[data-sys=work-replay],[data-sys=teacher],#d-teacher,[data-sys=role]'));
  const fokus = document.activeElement;
  let preselio = false;
  g.replaceChildren(n);
  const alati = n.querySelector('.su-alati');
  const meni = stari.find(el => el.id === 'd-teacher'), tipka = stari.find(el => el.dataset.sys === 'teacher');
  let povrat = stari.find(el => el.dataset.sys === 'work-replay');
  // Fokus se vraća samo ako je upravo fokusirani element premješten; polju u kojem nastavnik piše fokus se ne dira.
  preselio = !!fokus && stari.some(el => el === fokus || el.contains(fokus));
  for (const el of stari) {
    if (el === meni || (meni && el === povrat)) continue;
    if (el === tipka) { el.querySelectorAll('svg').forEach(s => s.remove()); const t = el.querySelector('span'); if (t) t.textContent = 'Više'; el.title = 'Više'; el.classList.remove('d-role'); el.classList.add('su-vise-gumb'); }
    alati.before(el);
  }
  if (meni && tipka) {
    const okno = document.createElement('dialog');
    okno.className = 'su-vise';
    okno.setAttribute('aria-labelledby', 'su-vise-naslov');
    meni.insertAdjacentHTML('afterbegin', `<div class="modal-title"><h2 id="su-vise-naslov">Više</h2><button type="button" class="su-vise-x" aria-label="Zatvori Više" title="Zatvori">${icon('X', 19)}</button></div>`);
    const tijelo = document.createElement('div');
    tijelo.className = 'modal-body';
    // Radnje u prozoru su redovi kao „Za ovaj rad” u uzoru: ikona, naziv, strelica; bilješke idu ispod popisa kao sitan tekst.
    // „Reprodukcija rada” u zaglavlju i redak „Reprodukcija” u izborniku otvaraju isto (host.replay za odabrani odlomak): u prozoru ostaje jedan redak.
    const redReplay = meni.querySelector('[data-sys=replay], [data-do=wr-replay]');
    if (povrat && redReplay) { if (redReplay.dataset.sys === 'replay') redReplay.disabled = povrat.disabled; povrat.remove(); povrat = null; }
    if (povrat) { povrat.classList.remove('d-work-replay'); meni.querySelector('.modal-title').after(povrat); }
    for (const r of meni.querySelectorAll('button:not(.su-vise-x)')) {
      const ikona = r.querySelector('svg'), naziv = r === povrat || r.dataset.sys === 'replay' ? 'Reprodukcija rada' : r.textContent.replace(/\s+/g, ' ').trim();
      r.textContent = '';
      const b = document.createElement('b'), s = document.createElement('span');
      b.textContent = naziv; s.append(b);
      if (ikona) r.append(ikona);
      r.append(s); r.insertAdjacentHTML('beforeend', icon('ChevronRight', 15)); r.classList.add('su-red');
    }
    meni.append(...meni.querySelectorAll('.d-note'));
    tijelo.append(meni);
    okno.append(tijelo);
    alati.before(okno);
    // #d-teacher.hidden vodi core.js (klik na gumb, Esc); prozor samo prati to stanje.
    const uskladi = () => {
      if (!meni.hidden && !okno.open) okno.showModal();
      else if (meni.hidden && okno.open) { okno.close(); setTimeout(() => { const a = document.activeElement; if (!a || a === document.body) (tipka.isConnected ? tipka : document.querySelector('[data-sys=teacher]'))?.focus(); }); }
    };
    new MutationObserver(uskladi).observe(meni, { attributes: true, attributeFilter: ['hidden'] });
    // Esc, X i klik na pozadinu zatvaraju prozor u istom koraku, prije nego što fokus ponovno dobije gumb „Više” (modalni prozor odbija fokus izvan sebe);
    // izbornik se zatvara istim klikom na gumb kao i prije, pa core.js zna njegovo stanje.
    const zatvori = vrati => { if (okno.open) okno.close(); if (!meni.hidden) tipka.click(); const zivi = () => tipka.isConnected ? tipka : document.querySelector('[data-sys=teacher]'); if (vrati) zivi()?.focus(); setTimeout(() => { const a = document.activeElement; if (!a || a === document.body) zivi()?.focus(); }); };
    okno.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zatvori(true); } });
    meni.querySelector('.su-vise-x').addEventListener('click', e => { e.stopPropagation(); zatvori(true); });
    okno.addEventListener('click', e => { if (e.target === okno) zatvori(true); });
    // Radnja iz prozora zatvara prozor (modalni prozor ne smije ostati nad radom); fokus tada ostaje gdje ga je radnja postavila.
    // Prozor se zatvara prije nego što radnja (core.js) fokusira svoj element: modalni prozor odbija fokus izvan sebe.
    okno.addEventListener('click', e => { if (e.target.closest('button.su-red:not(:disabled)')) { window.dispatchEvent(new Event('studio-menu-row')); okno.close(); setTimeout(() => zatvori(false)); } }, true);
    // core.js može sam zatvoriti izbornik i tražiti fokus za gumb „Više”, što modalni prozor odbija: ako je fokus ostao bez mjesta, vraća se na gumb.
    okno.addEventListener('close', () => { if (!meni.hidden) tipka.click(); const a = document.activeElement; if (!a || a === document.body) tipka.focus(); });
  }
  // Premještanje čvora oduzima mu fokus: ako je core.js upravo fokusirao premješteni gumb, vrati ga.
  if (preselio && fokus.isConnected && document.activeElement !== fokus && !fokus.hidden) fokus.focus({ preventScroll: true });
}
new MutationObserver(zaglavlje).observe(ljuska, { childList: true, subtree: true });
// Tekstovi iz podataka mogu donijeti „·”; u sučelju ga nema.
const bezTocke = s => s.replace(/\s*·\s*/g, ', ');
new MutationObserver(ms => {
  for (const m of ms) for (const n of m.type === 'characterData' ? [m.target] : m.addedNodes) {
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    for (let t = n.nodeType === 3 ? n : w.nextNode(); t; t = w.nextNode()) if (t.nodeValue.includes('·')) t.nodeValue = bezTocke(t.nodeValue);
  }
}).observe(ljuska, { childList: true, subtree: true, characterData: true });

}, { once: true });
})();
