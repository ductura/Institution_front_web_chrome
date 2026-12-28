// WEB-V13-DNEVNIK-SINKRONIZACIJA: the words of the slides session. Interface
// text is Croatian; the save states themselves are worded by @ductura/ui
// ("Spremljeno na uređaju", "Spremljeno na poslužitelju"), never here.
export const slidesSyncText = {
  retry: "Pokušaj ponovno",
  blockedTitle: "Dokument je otvoren u drugoj kartici",
  blockedBody: "Ova kartica ništa ne sprema dok je druga otvorena.",
  unavailableTitle: "Spremanje na ovom uređaju nije moguće",
  unavailableBody: "Slajdovi se ne mogu otvoriti uz spremanje. Rad nije promijenjen.",
  signedOutTitle: "Prijava je završena",
  signedOutBody: "Prijavite se ponovno kako biste nastavili s radom.",
  stoppedNote: "Zapis promjena je prekinut. Slajdovi se i dalje spremaju na ovom uređaju, ali poslužitelj ih više ne preuzima.",
  refusedNote: "Poslužitelj nije preuzeo zadnju promjenu. Ponovno učitajte stranicu da se pošalje ponovno.",
  undelivered: {
    introTitle: "Vaši slajdovi su na ovom uređaju",
    intro: "Odaberite s kojom prezentacijom nastavljate rad. Ništa se ne briše bez vašeg izbora.",
    keepMine: "Zadrži moje slajdove",
    keepMineHelp: "Prezentacija se šalje kao nova verzija. U zapisu ostaje napomena da dio koraka nije zaprimljen. Vidi je i nastavnik.",
    takeServerHelp: "Rad se nastavlja od zadnje zaprimljene verzije. Vaši slajdovi ostaju kao kopija na uređaju.",
    unavailable: "Verzija s poslužitelja trenutačno nije dostupna. Slajdovi ostaju na uređaju.",
    refused: "Odluka nije primijenjena. Slajdovi ostaju na uređaju. Provjerite obje verzije pa pokušajte ponovno.",
    blockType: { heading: "Naslov", paragraph: "Odlomak", list: "Popis", image: "Slika" },
    imageChanged: "Slika je promijenjena.",
    equal: "Slajdovi su jednaki u obje verzije.",
  },
  recoveryTitle: "Potrebna je odluka o verziji na poslužitelju",
  recoveryBody: "Verzija na ovom uređaju i verzija na poslužitelju se razlikuju. Prikazana je verzija s ovog uređaja i ne mijenja se.",
  adopt: "Preuzmi verziju s poslužitelja",
  adoptNote: "Verzija s ovog uređaja ostaje sačuvana na uređaju kao kopija.",
  adoptConfirm: "Potvrđujem preuzimanje",
  adoptDone: "Preuzeta je verzija s poslužitelja. Ponovno učitajte stranicu.",
  adoptFailed: "Preuzimanje nije uspjelo. Rad nije promijenjen.",
} as const;
