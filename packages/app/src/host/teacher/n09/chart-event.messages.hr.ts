export const chartEventMessages = {
  added: "Dodan grafikon",
  changed: "Promijenjen grafikon",
  linked: "Zapis slike upućuje na tablicu.",
  unavailable: "Povezana tablica nije dostupna u ovom stanju rada.",
  spoken: (title: string) => `${title} s vezom na tablicu.`,
};

/** R-11: what a changed cell does to the charts drawn from its table. */
export const cellChartMessages = {
  title: "Grafikon iz podataka ove tablice",
  note: "Grafikon je ovdje nacrtan iz zabilježenih podataka tablice. Slika grafikona u radu mijenja se tek kad je student ponovno izradi.",
  loading: "Crtam grafikon…",
  none: "Grafikon se ne može nacrtati u ovom pregledniku.",
};
