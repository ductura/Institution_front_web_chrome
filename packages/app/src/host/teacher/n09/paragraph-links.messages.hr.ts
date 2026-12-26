export const linkMessages = {
  title: "Upućivanja u prikazanom stanju",
  scope: "Prikazane su izravne poveznice iz teksta, bez sadržaja ćelija tablica. Iz njih se ne može zaključiti ovisnost tvrdnji.",
  incoming: "Odakle se upućuje ovamo",
  outgoing: "Kamo se upućuje odavde",
  position: (n: number) => `Redni broj bloka u radu: ${n}`,
  sameBlock: "Ovaj dio rada upućuje na sebe.",
  unavailable: "Upućivanja se u ovom stanju ne mogu provjeriti.",
  none: "Nema zabilježenih izravnih upućivanja u pregledanom tekstu.",
  broken: (n: number) => `Prekinute poveznice u prikazanom stanju: ${n}. Odredište nedostaje ili nije valjano.`,
  unknown: (n: number) => `Poveznice kojima se ne može potvrditi odredište: ${n}. Zapis nije potpun.`,
};
