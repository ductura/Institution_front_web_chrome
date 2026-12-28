// NF5-Q4-RITAM-PREGLED (C13; Daniel 29. 11. 2026.): interface text of the raw rhythm of typing in "Pregled rada".
// Only what the record holds is named: when a burst was recorded, how many gaps it has and the gaps in
// milliseconds. No verdict, no measure derived from the gaps, nothing about the student (PRODUCT §5 rules 4 and 13).
export const rhythmMessages = {
  title: "Ritam unosa",
  lead: "Razmaci pri tipkanju, zapis bez ocjene.",
  intro:
    "Sirovi zapis: kada je zabilježen svaki niz unosa, koliko razmaka ima i koliko je milisekundi trajao svaki razmak. To je zapis, ne ocjena.",
  notProof: "Ritam je zapis o unosu, ne o autorstvu. To nije dokaz autorstva.",
  /** R-124: beside every pause, rhythm and speed, for the student and the teacher alike; not there while the rhythm is off. */
  usual: "Pauze i promjene ritma uobičajene su pri pisanju. Ovise o načinu rada, jeziku i pristupačnosti. Iz njih se ništa ne zaključuje, ni o autorstvu ni o korištenju AI-ja.",
  kept: "Bilježe se razmaci u milisekundama, ne tipke, i samo u polju za pisanje u Ducturi. Ritam se čuva uz rad i briše zajedno s njim.",
  part:
    "Dio teksta uz pojedini niz poslužitelj zasad ne daje, pa su nizovi poredani po vremenu. Što je u tom razdoblju upisano, vidi se u reprodukciji.",
  loading: "Učitavanje ritma unosa…",
  unavailable: "Ritam unosa trenutačno nije dostupan.",
  retry: "Pokušaj ponovno",
  signedOut: "Prijava je istekla. Prijavite se ponovno.",
  empty:
    "Nema zabilježenog ritma. Ritam se ne bilježi dok je isključen; to je uobičajeno stanje, ne greška.",
  caption: (shown: number, total: number) =>
    shown === total ? `Nizovi unosa (${total})` : `Nizovi unosa: prikazano ${shown} od ${total}`,
  colAt: "Zabilježeno",
  colCount: "Broj razmaka",
  colGaps: "Razmaci",
  gapsSummary: (count: number) => `Prikaži razmake (${count})`,
  gapsLabel: "Razmaci u milisekundama, redom",
  more: "Prikaži još",
} as const;
