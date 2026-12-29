export const conversationLinks = {
  title: "Koraci za razgovor",
  limit: "Zapis prikazuje promjene u tekstu. Iz njih se ne može zaključiti tko je tekst osmislio ni zašto je promijenjen.",
  step: (n: number, source: "paste" | "editor") =>
    `Korak ${n} u zapisu, ${source === "paste" ? "lijepljenje teksta" : "umetanje teksta u uređivaču"}`,
  count: (n: number) => `Broj umetnutih znakova iznosi ${n}.`,
  grouping: "Reprodukcija ponekad prikazuje više koraka zajedno pa se broj prikazane promjene može razlikovati od broja koraka u zapisu.",
  unit: "Znakovi se broje prema kodnim točkama Unicodea. Jedan vidljivi znak može sadržavati više kodnih točaka.",
  editor: "Umetnuti tekst može biti nova misao, dopuna ili preoblikovanje ranijeg teksta.",
  question: "Kako se ovaj dio teksta razvijao?",
  withdrawn: "Prikaz koraka za razgovor povučen je.",
  paused: "Prikaz koraka za razgovor privremeno je zaustavljen.",
} as const;
