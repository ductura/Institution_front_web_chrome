export const reviewListMessages = {
  title: "Promjene i izvori za provjeru nakon verzije s dostupnim komentarom",
  show: "Prikaži popise nakon verzije s dostupnim komentarom",
  hide: "Sakrij popise nakon verzije s dostupnim komentarom",
  start: (index: number) => `Promjena ${index} završava najnoviju verziju povezanu s dostupnim komentarom. Popisi počinju nakon te promjene.`,
  student: "U obzir ulaze samo dostupni početni komentari s poznatom verzijom.",
  teacher: "U obzir ulaze samo dostupni komentari i odgovori s položajem u zapisu.",
  limit: "Nedostupni razgovori nisu obuhvaćeni. Položaj komentara je približan. Popisi ne potvrđuju vrijeme zadnjeg komentara ni razlog promjena.",
  range: "Uključene su sve sljedeće promjene u prikazu, neovisno o filtrima.",
  changes: "Promjene prema vrsti u prikazu",
  span: (first: number, last: number, label: string) =>
    first === last ? `Promjena ${first}, ${label}` : `Promjene od ${first} do ${last}, ${label}`,
  sources: "Izvori za provjeru",
  reference: "Brojevi izvora odgovaraju pregledu „Izvori i navodi kroz vrijeme”. Popis ne govori o pouzdanosti izvora.",
  empty: "U tom dijelu zapisa nema prikazanih promjena.",
  noSources: "U tom dijelu zapisa nema zabilježenih dodavanja i uklanjanja izvora ni promjena broja navoda.",
};
