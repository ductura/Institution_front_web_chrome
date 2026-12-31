// E08: words of the notes beside a paragraph (Croatian interface text).
export const paragraphNotesHr = {
  head: "Uz ovaj odlomak",
  note: "Bilješka uz odlomak",
  placeholder: "Što provjeriti, odakle podatak, čemu se vratiti",
  hint: "Vidite samo Vi. Ostaje na ovom uređaju i ne ulazi u tekst, izvoz ni predaju.",
  cites: "Navodi u odlomku",
  noCites: "Ovaj odlomak još nema navoda.",
  elsewhere: "Kursor postavite u odlomak ovog poglavlja.",
  noted: "Odlomci s bilješkom",
  lost: "Bilješke bez odlomka",
  lostHint: "Odlomak je obrisan ili premješten rezanjem. Tekst bilješke možete prepisati uz drugi odlomak.",
  remove: "Izbriši bilješku",
  confirmRemove: "Potvrdite brisanje",
  go: (label: string) => `Idi na odlomak: ${label}`,
  empty: "Prazan odlomak",
  notSaved: "Bilješka nije spremljena na uređaju.",
} as const;
