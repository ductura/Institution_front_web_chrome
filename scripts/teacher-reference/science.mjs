// The submitted analysis uses a private table instead of the ZIP's local demo copy.
export function adapt({ n, j }) {
  if (n !== 34 && !(n === 48 && j === 2)) return;
  const importing = n === 34;
  const card = document.querySelector(importing ? '#sc-name' : '.sc-table .sc-hi')?.closest('.d-card');
  const notice = card?.querySelector(':scope > p.d-note');
  if (!notice || (!importing && notice.textContent !== 'Lokalna analitička kopija')) return;

  const details = document.createElement('details');
  details.className = 'sc-storage';
  details.innerHTML = '<summary class="d-note"><span></span> <u>Više</u></summary>';
  details.querySelector('span').textContent = importing
    ? 'Uvezi tablicu bez osobnih podataka. Privatno na poslužitelju.'
    : 'Privatna analitička kopija';
  notice.textContent = importing
    ? 'Računaš na lokalnoj kopiji. Tablica se sprema u privatne bilješke uz ovaj rad na poslužitelju (Podaci i dokazi).'
    : 'Tablica je privatna i čuva se na poslužitelju. Nakon potvrde uklanjaju se tablica i sve njezine veze. Tekst rada ostaje isti.';
  notice.replaceWith(details);
  details.append(notice);

  const style = document.createElement('style');
  style.textContent = `
    .d30 :where(h2 + .sc-storage, .sc-storage + div) { margin-top: 7px }
    .d30 .sc-storage summary { display: block; cursor: help }
    @media (max-width: 480px) {
      .d30 .d-card:has(#sc-name) > .sc-storage summary u { display: block }
    }
  `;
  document.head.append(style);
  if (importing) return;

  const remove = card.querySelector('[data-do="sc-remove"]');
  if (remove) remove.innerHTML = remove.innerHTML.replace('Ukloni lokalnu tablicu', 'Ukloni privatnu tablicu');
  const cell = card.querySelector('.sc-hi');
  const address = String.fromCharCode(64 + cell.cellIndex) + (cell.parentElement.rowIndex + 1);
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.title = 'Uredi ćeliju';
  edit.setAttribute('aria-label', `Uredi ćeliju ${address} · ${cell.textContent}`);
  edit.textContent = cell.textContent;
  edit.style.cssText = 'display:block;width:calc(100% + 18px);margin:-9px;padding:9px;background:transparent;color:inherit;font:inherit;text-align:inherit;border:0;cursor:pointer;overflow-wrap:anywhere';
  cell.replaceChildren(edit);
}
