const kindNames = { current: "Odabrana promjena", session: "Sesija", paste: "Lijepljenje", submission: "Predaja" };

export const practiceMessages = {
  open: "Vježbaj od ovog trenutka",
  title: (step: number) => `Vježba obrane, promjena ${step}`,
  note: "Vježbate na kopiji teksta, a predani rad i zapis ostaju nepromijenjeni. Izmjene i oznake ne spremaju se i ne šalju, a zatvaranjem prozora odbacujete ih.",
  omits: "Što vježba ne prikazuje",
  omitted: "Kopija je jedan dugi list, bez prijeloma stranica i oznaka promjena.",
  moments: "Primjeri za vježbu",
  unavailable: "Tekst iz tog trenutka nije dostupan. Ostajete na prethodnom primjeru.",
  moment: (step: number, kind: keyof typeof kindNames, done: boolean) => `${step}. ${kindNames[kind]}${done ? " (uvježbano)" : ""}`,
  restore: "Odbaci izmjene primjera",
  done: (step: number) => `Uvježbana promjena ${step}`,
  label: "Tekst za vježbu",
  close: "Odbaci izmjene i zatvori",
};
