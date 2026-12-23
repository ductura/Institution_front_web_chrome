// Komentari, <script> i <style> u HTML datoteci prototipa, onako kako ih omeđuje preglednik:
// oznaka završava i s razmakom ili znakom / („</script >”), „>” u navodnicima ne zatvara oznaku, a nezatvoren blok ide do kraja.
const POCETAK = /<!--|<(script|style)(?=[\s/>])/gi;

function krajOznake(html, od) {
  let navodnik = null;
  for (let i = od; i < html.length; i += 1) {
    const z = html[i];
    if (navodnik !== null) { if (z === navodnik) navodnik = null; }
    else if (z === '"' || z === "'") navodnik = z;
    else if (z === ">") return i + 1;
  }
  return html.length;
}

/**
 * @param {string} html
 * @returns {{ vrsta: "komentar" | "script" | "style", od: number, kraj: number, sve: string, glava: string, atributi: string, tijelo: string }[]}
 */
export function blokovi(html) {
  const nadjeni = [];
  const izraz = new RegExp(POCETAK);
  for (let m = izraz.exec(html); m !== null; m = izraz.exec(html)) {
    const od = m.index, vrsta = m[1]?.toLowerCase() ?? "komentar";
    let glavaDo = od + m[0].length, tijeloDo, kraj;
    if (vrsta === "komentar") {
      const zavrsetak = /--!?>/g;
      zavrsetak.lastIndex = glavaDo;
      const z = zavrsetak.exec(html);
      tijeloDo = z?.index ?? html.length;
      kraj = z === null ? html.length : zavrsetak.lastIndex;
    } else {
      glavaDo = krajOznake(html, glavaDo);
      const zatvara = new RegExp(`</${vrsta}(?=[\\s/>])`, "gi");
      zatvara.lastIndex = glavaDo;
      const z = zatvara.exec(html);
      tijeloDo = z?.index ?? html.length;
      kraj = z === null ? html.length : krajOznake(html, zatvara.lastIndex);
    }
    const glava = html.slice(od, glavaDo);
    nadjeni.push({ vrsta, od, kraj, sve: html.slice(od, kraj), glava, atributi: vrsta === "komentar" ? "" : glava.slice(1 + vrsta.length, glava.endsWith(">") ? -1 : undefined), tijelo: html.slice(glavaDo, tijeloDo) });
    izraz.lastIndex = Math.max(kraj, od + 1);
  }
  return nadjeni;
}

/** Zamijeni blokove; `f` vraća novi tekst, a undefined ostavlja blok kakav jest. */
export function zamijeniBlokove(html, f) {
  let izlaz = "", od = 0;
  for (const b of blokovi(html)) {
    izlaz += html.slice(od, b.od) + (f(b) ?? b.sve);
    od = b.kraj;
  }
  return izlaz + html.slice(od);
}
