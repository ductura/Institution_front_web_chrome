const kindNames = { current: "Odabrana promjena", session: "Sesija", paste: "Lijepljenje", submission: "Predaja" };

export const practiceMessages = {
  open: "Vježbaj od ovog trenutka",
  title: (step: number) => `Vježba obrane (${step})`,
  note: "Vježbate na kopiji bez oblikovanja. Predaja ostaje ista. Zatvaranjem brišete izmjene i oznake.",
  moments: "Primjeri za vježbu",
  unavailable: "Tekst iz tog trenutka nije dostupan. Ostajete na prethodnom primjeru.",
  moment: (step: number, kind: keyof typeof kindNames, done: boolean) => `${step}. ${kindNames[kind]}${done ? " (uvježbano)" : ""}`,
  restore: "Odbaci izmjene primjera",
  done: (step: number) => `Uvježbana promjena ${step}`,
  label: "Tekst za vježbu",
  close: "Odbaci izmjene i zatvori",
};
