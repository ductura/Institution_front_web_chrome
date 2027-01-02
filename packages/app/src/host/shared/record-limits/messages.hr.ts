export const archiveScope = "Arhiva ne navodi koliko će se verzija čuvati ni koliko se dugo čuvaju podaci o vremenu pojedinih promjena.";

/** Named so that a screen which already says exactly what is taken from the clipboard can leave this line out. */
const clipboard = "međuspremnik, osim onoga što student zalijepi";

/**
 * R-32 (with R-2, R-40, EF-2, EF-9, EF-247): what the record of a work does not see and does not show, the same words for the
 * student and the teacher. It must stay true to what is recorded (Ductus docs/PRODUCT.md §9): a new kind of record changes it first.
 */
export const recordLimitsMessages = {
  clipboard,
  title: "Što zapis ne vidi i ne pokazuje",
  notSeen: "U zapis ne ulazi",
  notSeenItems: [
    "koja je tipka pritisnuta ni koliko je držana. U zapisu se može vidjeti i promjena jednog znaka",
    "druge kartice, aplikacije i zaslon, ni je li prozor preko cijelog zaslona",
    clipboard,
    "IP adresa i podaci o uređaju",
    "razgovori s AI pomoćnikom dok ih student ne priloži izjavi",
    "slika s kamere ni zvuk s mikrofona. Mikrofon radi za diktiranje koje student sam uključi, a u rad ulazi samo tekst",
  ],
  notShown: "Zapis ne pokazuje",
  notShownItems: [
    "tko je sjedio za uređajem. Ductura ne prepoznaje osobu po glasu ni rukopisu",
    "zašto je nešto promijenjeno ni koliko je truda uloženo",
    "je li tekst generirala umjetna inteligencija. Diktiranje samo po sebi to ne dokazuje",
    "što znači stanka, brzina pisanja ili velik umetak. Stanka i nalet teksta nisu znak da je nešto pogrešno",
    "je li lijepljenje, uvoz ili dio povijesti koji nedostaje išta nedopušteno. Zalijepljen ili uvezen tekst može biti studentov",
  ],
  partial: "Ako se sačuva samo dio zapisa, promjene u tom dijelu ne moraju odražavati tijek cijelog rada.",
  person: "Odluku donosi čovjek: nastavnik, nakon razgovora sa studentom.",
};
