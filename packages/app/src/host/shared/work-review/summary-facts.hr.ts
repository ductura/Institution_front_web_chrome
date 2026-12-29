// Fixed labels for student references. The key must never contain a value,
// a participant's text, or a claim that the server verified the objection.
export const summaryFacts = {
  editing: "Aktivno vrijeme uređivanja",
  period: "Razdoblje rada",
  first: "Prvi zabilježeni događaj",
  last: "Posljednji zabilježeni događaj",
  sessions: "Broj sesija",
  break: "Prag prekida između sesija",
  pastes: "Broj lijepljenja iznad praga",
  threshold: "Prag za prikaz lijepljenja",
  gaps: "Broj praznina u zapisu",
  record: "Stanje zapisa",
  versions: "Popis verzija",
  assistant: "Podaci o Asistentu",
  declaration: "Podaci iz izjave",
  shares: "Udjeli podrijetla",
  marks: "Oznake podrijetla",
} as const;

export const summaryReference = {
  scope: (label: string, revision: number): string => `${label} (verzija ${revision})`,
  topic: (label: string, revision: number): string => `${label} (tema uz verziju rada ${revision}, bez potvrde tadašnje vrijednosti)`,
  student: (label: string): string => `Student upućuje na stavku „${label}”.`,
  other: "Student upućuje na stavku sažetka. Ne može se povezati s ovom verzijom rada.",
} as const;
