// WEB-V20-NAGLAS-UREDNIK: interface text of reading aloud in the editor (Croatian). The text never leaves the browser.
export const readAloudHr = {
  menu: "Čitaj naglas",
  paragraph: "Čitaj odlomak",
  selection: "Čitaj odabir",
  work: "Čitaj rad",
  pause: "Pauza",
  resume: "Nastavi",
  stop: "Zaustavi čitanje",
  voice: {
    menu: "Glas čitanja",
    label: "Glas",
    standard: "Zadani glas preglednika",
    noVoices: "Ovaj preglednik ne nudi glasove za čitanje. Možeš koristiti i čitač zaslona svojeg uređaja.",
    note: "Hrvatski glasovi navedeni su prvi kad ih uređaj ima. Novi glas vrijedi od sljedećeg čitanja.",
    done: "Gotovo",
  },
  status: {
    reading: "Čitanje u tijeku",
    paused: "Čitanje je na pauzi",
    stopped: "Čitanje je zaustavljeno",
    finished: "Čitanje je završeno",
    failed: "Čitanje nije uspjelo. Pokušajte ponovno.",
    noText: "Nema teksta za čitanje.",
    noSelection: "Najprije označite tekst koji želite čuti.",
    unsupported: "Ovaj preglednik ne podržava čitanje naglas.",
    voiceFallback: "Hrvatski glas nije dostupan, koristi se zadani glas preglednika.",
  },
} as const;
