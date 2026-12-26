const kindNames = { current: "Odabrana promjena", session: "Sesija", paste: "Lijepljenje", submission: "Predaja" };

export const practiceMessages = {
  open: "Vježbaj od ovog trenutka",
  title: (step: number) => `Vježba obrane (${step})`,
  note: "Vježbate na kopiji teksta bez oblikovanja. Predaja se ne mijenja. Izmjene i oznake ostaju samo u ovom prozoru dok ga ne zatvorite.",
  moments: "Primjeri za vježbu",
  unavailable: "Tekst iz tog trenutka nije dostupan. Ostajete na prethodnom primjeru.",
  moment: (step: number, kind: keyof typeof kindNames, done: boolean) => `${step}. ${kindNames[kind]}${done ? " (uvježbano)" : ""}`,
  restore: "Odbaci izmjene za odabir drugog primjera",
  done: (step: number) => `Uvježbano objašnjenje promjene ${step}`,
  label: "Tekst za vježbu",
  close: "Odbaci izmjene i zatvori",
};
