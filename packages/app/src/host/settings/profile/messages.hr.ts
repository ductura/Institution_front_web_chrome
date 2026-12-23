/**
 * WEB-POSTAVKE-PROFIL: the state ("Na mreži", "Zauzet(a)", "Odsutan(na)") and the picture of the profile, shown in the
 * profile settings and in the avatar of the shell (SideShellPerson: status, photo). Croatian only, like the sibling
 * host modules; the shell reads the same words for the status line of the avatar.
 */
export const profileFaceMessages = {
  status: {
    heading: "Stanje",
    hint: "Stanje se vidi uz Vaš avatar u izborniku. Ne mijenja ni prava ni obavijesti.",
    label: "Moje stanje",
    options: { none: "Bez oznake", online: "Na mreži", busy: "Zauzet(a)", away: "Odsutan(na)" },
    save: "Spremi stanje",
    saving: "Spremam stanje…",
    saved: "Stanje je spremljeno na poslužitelju.",
    failed: "Stanje nije spremljeno na poslužitelju. Pokušajte ponovno.",
    unconfirmed: "Nije potvrđeno je li stanje spremljeno na poslužitelju. Osvježite stranicu i provjerite.",
    signedOut: "Prijava je istekla. Prijavite se ponovno preko AAI@EduHr pa spremite stanje.",
    loading: "Učitavam stanje…",
    unavailable: "Stanje trenutačno nije moguće pročitati.",
    retry: "Pokušaj ponovno",
  },
  photo: {
    heading: "Slika profila",
    hint: "PNG ili JPEG, najviše 2 MB. Slika se vidi samo uz Vaš avatar u izborniku.",
    label: "Nova slika",
    choose: "Odaberite sliku",
    none: "Slika nije odabrana",
    current: "Vaša slika profila",
    empty: "Nemate sliku profila. Avatar prikazuje Vaše inicijale.",
    upload: "Spremi sliku",
    uploading: "Spremam sliku…",
    uploaded: "Slika profila je spremljena na poslužitelju.",
    remove: "Ukloni sliku",
    removing: "Uklanjam sliku…",
    removed: "Slika profila je uklonjena.",
    removeFailed: "Slika nije uklonjena na poslužitelju. Pokušajte ponovno.",
    removeUnconfirmed: "Nije potvrđeno je li slika uklonjena na poslužitelju. Osvježite stranicu i provjerite.",
    failed: "Slika nije spremljena na poslužitelju. Pokušajte ponovno.",
    unconfirmed: "Nije potvrđeno je li slika spremljena na poslužitelju. Osvježite stranicu i provjerite.",
    notAnImage: "Odaberite PNG ili JPEG sliku.",
    tooLarge: "Slika je veća od 2 MB.",
    refused: "Poslužitelj nije prihvatio tu sliku. Odaberite drugu PNG ili JPEG sliku.",
    signedOut: "Prijava je istekla. Prijavite se ponovno preko AAI@EduHr pa spremite sliku.",
    loading: "Učitavam sliku profila…",
    unavailable: "Sliku profila trenutačno nije moguće pročitati.",
    retry: "Pokušaj ponovno",
  },
} as const;
