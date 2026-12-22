export const addonsMessages = {
  markerTitle: "Marker",
  markerColor: (name: string) => `Marker: ${name}`,
  markerRemove: "Ukloni marker",
  // ED-107 (prototype pages.js menu-hl).
  markerOther: "Druga boja…",
  markerOtherHint: "bilo koja",
  markerNote: "Marker je Vaše označavanje. Mentor ga ne vidi i ne ide u izvoz.",
  read: "Čitaj naglas",
  readStop: "Zaustavi čitanje",
  readEmpty: "Najprije odaberite tekst koji želite čuti.",
  unsupported: "Ovaj preglednik ne podržava čitanje naglas.",
  local: "Čitanje naglas radi u pregledniku.",
} as const;
