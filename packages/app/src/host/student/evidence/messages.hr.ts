// EVID-KLIJENT-PROVJERA-WEB: the browser's own check of a submission receipt, on the receipt page.
export const logCheckText = {
  title: "Provjera u ovom pregledniku",
  lead: "Preglednik sam provjerava potpis potvrde javnim ključem poslužitelja i nalazi li se potvrda u potpisanom dnevnom zapisu ustanove. Odgovori poslužitelja pritom su samo podaci koje preglednik provjerava.",
  run: "Provjeri u pregledniku",
  again: "Provjeri ponovno",
  busy: "Provjeravam potvrdu.",
  busyLabel: "Provjeravam",
  verified: "Potpis potvrde odgovara javnom ključu poslužitelja, a potvrda je u potpisanom dnevnom zapisu ustanove.",
  continued: "Taj se dnevni zapis nastavlja na zapis koji je ovaj preglednik vidio pri ranijoj provjeri.",
  first: "Ovaj preglednik sprema taj dnevni zapis da bi pri sljedećoj provjeri usporedio nastavlja li se novi zapis na njega.",
  pending: "Potvrda još nije u dnevnom zapisu ustanove: zapis dana nastaje nakon što dan završi (UTC). Provjerite ponovno sutra.",
  receipt: "Potpis ili sažetak potvrde ne odgovara javnom ključu poslužitelja.",
  receiptKey: "Ključ kojim je potvrda potpisana nije među javnim ključevima koje poslužitelj sada objavljuje.",
  checkpoint: "Potpis dnevnog zapisa ustanove ne odgovara javnom ključu poslužitelja.",
  inclusion: "Dnevni zapis ustanove ne sadrži ovu potvrdu, iako bi je trebao sadržavati.",
  consistency: "Dnevni zapis ustanove ne nastavlja se na zapis koji je ovaj preglednik vidio pri ranijoj provjeri.",
  problemNext: "Sačuvajte potvrdu (PDF) i javite se podršci ustanove.",
  unsupported: "Ovaj preglednik ne podržava potpise Ed25519, pa provjera ovdje nije moguća. Potvrdu možete provjeriti u novijem pregledniku.",
  unavailable: "Provjeru trenutačno nije moguće dovršiti. Pokušajte ponovno kasnije.",
} as const;

// NF-S-EVID-IZVOZ-WEB: "Preuzmi svoju evidenciju" and the browser's check of the downloaded file (PRODUCT §5 rules 1
// and 9: the export is no submission and nije dokaz autorstva; the hash and the signatures say only that the record
// has not changed since it was received). No share, no percentage, no summary figure.
export const evidenceExportText = {
  title: "Vaša evidencija",
  lead: "Možete preuzeti zapis nastajanja ovog rada do zadnje verzije koju je poslužitelj potvrdio, i prije predaje, kad god želite.",
  eventNotes: "Ako izvoz sadrži dopune ili prigovore uz događaje, njihov je tekst u datoteci prigovori.json. Iz nje se ne vidi je li prigovor razmotren u razgovoru.",
  notSubmission: "Izvoz nije predaja i ne mijenja stanje predaje rada. Ništa se ne šalje nastavniku.",
  notProof: "Izvoz nije dokaz autorstva. Potpisi potvrda odnose se na odsječke. Dopune i prigovori provjeravaju se prema popisu datoteka u izvozu.",
  start: "Preuzmi svoju evidenciju",
  retry: "Pokušajte ponovno",
  loading: "Pripremam datoteku…",
  done: "Datoteka evidencija-rada.zip je preuzeta. Njezin otisak odgovara otisku koji je dao poslužitelj.",
  fingerprint: "Otisak preuzete datoteke (SHA-256):",
  notFound: "Rad nije pronađen ili još nema zapis potvrđen na poslužitelju.",
  forbidden: "Nemate pristup ovom radu.",
  stepUpCancelled: "Evidencija nije preuzeta jer dodatna potvrda nije dovršena.",
  enrol: "Evidencija nije preuzeta. Za preuzimanje uključite dvostruku potvrdu u postavkama računa pa pokušajte ponovno.",
  locked: "Evidencija nije preuzeta jer je dvostruka potvrda privremeno zaključana. Pokušajte ponovno za nekoliko minuta.",
  mismatch: "Primljena datoteka ne odgovara otisku koji je dao poslužitelj, pa nije preuzeta. Pokušajte ponovno.",
  unavailable: "Evidencija trenutačno nije dostupna. Pokušajte ponovno.",
} as const;

export const exportCheckText = {
  title: "Provjera preuzete evidencije",
  lead: "Odaberite preuzetu datoteku evidencija-rada.zip. Preglednik je provjerava sam, na ovom uređaju, i ništa ne šalje poslužitelju.",
  pick: "Datoteka evidencije (.zip)",
  busy: "Provjeravam datoteku.",
  verified: (segments: number) =>
    `Sve datoteke odgovaraju popisu u datoteci, odsječci se nastavljaju jedan na drugi (${segments}), a svaku potvrdu potpisao je ključ potvrda naveden u datoteci.`,
  verifiedEmpty: "Sve datoteke odgovaraju popisu u datoteci. Zapis još nema potvrđenih odsječaka.",
  scope: "Ključeve potpisa preglednik čita iz same datoteke. Korake unutar odsječaka ponovno izvodi samo alat za provjeru izvan mreže.",
  fingerprint: "Otisak odabrane datoteke (SHA-256), za usporedbu s otiskom pri preuzimanju:",
  disputes: "Datoteka s dopunama i prigovorima uz događaje ne odgovara propisanom obliku izvoza.",
  files: "Datoteke u izvozu ne odgovaraju popisu koji izvoz sam navodi.",
  submission: "Datoteka se ne označava kao izvoz koji nije predaja, pa je preglednik ne provjerava kao izvoz.",
  chain: "Popis odsječaka u izvozu ne vodi do zadnjeg odsječka koji izvoz navodi.",
  receipt: "Potpis jedne od potvrda ne odgovara ključu potvrda navedenom u izvozu.",
  binding: "Jedna od potvrda ne odgovara odsječku uz koji stoji.",
  problemNext: "Preuzmite evidenciju ponovno. Ako se isto ponovi, sačuvajte datoteku i javite se podršci ustanove.",
  notExport: "Ova datoteka nije izvoz evidencije Ducture.",
  unsupported: "Ovaj preglednik ne podržava potpise Ed25519, pa provjera ovdje nije moguća. Datoteku možete provjeriti u novijem pregledniku.",
  unreadable: "Datoteku nije moguće pročitati. Odaberite je ponovno.",
  tooLarge: "Datoteka je veća od najvećeg izvoza evidencije, pa je preglednik ne čita. Odaberite preuzetu datoteku evidencija-rada.zip.",
} as const;
