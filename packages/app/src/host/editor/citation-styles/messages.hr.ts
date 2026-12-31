// WEB-V20-STIL-ODABIR: words for the institution's citation style (read only; the student does not choose).
export const citationStyleText = {
  label: "Stil",
  setting: "postavka ustanove",
  loading: "Učitavam stil navođenja ustanove.",
  unconfirmed: "Stil fakulteta nije potvrđen.",
  unknown: "Stil fakulteta nije poznat. Prikaz je privremen dok ne odabereš stil.",
  choose: "Stil citiranja",
  chooseNote: "Izbor vrijedi za ovaj rad, i u izvozu.",
  chooseFailed: "Izbor nije spremljen na poslužitelju. Pokušaj ponovno.",
  chooseClosed: "Stil se za ovaj rad više ne može mijenjati.",
  footnoteName: "Fusnote",
  footnoteBasis: "Bilješke se oblikuju prema pravilima FPZG.",
  unavailableStyle: "Stil nije dostupan. Prikazuje se zadani stil FPZG.",
  readFailed: "Stil navođenja ustanove trenutačno nije moguće učitati. Prikazuje se zadani stil FPZG.",
  names: {
    fpzg: "FPZG",
    apa: "APA",
    chicago: "Chicago",
    ieee: "IEEE",
    vancouver: "Vancouver",
  },
} as const;
