export const hiddenMessages = {
  count: (shown: number, total: number, hidden: number) => `Promjene: prikazano ${shown} od ${total}, nije prikazano ${hidden}.`,
  reason: (reason: string, count: number) => `${reason}: ${count}`,
  session: "Izvan odabrane sesije",
  kind: "Druga vrsta promjene",
  query: "Bez traženog teksta",
  marked: "Bez oznake",
  overlap: "Ista promjena može biti ubrojena u više razloga.",
};
