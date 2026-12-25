/**
 * R-32 (with R-2, R-40, EF-2, EF-9, EF-247): what the record of a work does not see and does not show, the same words for the
 * student and the teacher. It must stay true to what is recorded (Ductus docs/PRODUCT.md §9): a new kind of record changes it first.
 */
export const recordLimitsMessages = {
  title: "Što zapis ne vidi i ne pokazuje",
  notSeen: "U zapis ne ulazi",
  notSeenItems: [
    "koja je tipka pritisnuta ni koliko je držana",
    "druge kartice, aplikacije i zaslon",
    "međuspremnik, osim onoga što student zalijepi",
    "IP adresa i podaci o uređaju",
    "razgovori s AI pomoćnikom dok ih student ne priloži izjavi",
    "kamera ni mikrofon, osim diktiranja koje student sam uključi",
  ],
  notShown: "Zapis ne pokazuje",
  notShownItems: [
    "tko je sjedio za uređajem",
    "zašto je nešto promijenjeno ni koliko je truda uloženo",
    "što znači stanka, brzina pisanja ili velik umetak",
  ],
  person: "Zaključak donosi nastavnik, nakon razgovora sa studentom.",
};
