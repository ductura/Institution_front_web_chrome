const when = (iso: string) => new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" }).format(new Date(iso));

export const aiTransferMessages = {
  title: "Prijenosi iz AI pomoćnika",
  change: (n: number) => `Promjena ${n}`,
  recorded: (iso: string) => `Zabilježeno ${when(iso)}`,
  level: (name: string | null) => name === null ? "razina AI-ja tada nije poznata" : `razina AI-ja tada: ${name}`,
  missing: "Vrijeme i razina AI-ja za ovaj prijenos nisu dostupni.",
  loading: "Učitavam podatke o prijenosima…",
  unavailable: "Vrijeme i razina AI-ja trenutačno nisu dostupni.",
};
