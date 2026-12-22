/**
 * Interface text of "Upute" (MI-UPUTE): the network engineer's handbook, text only. It says what each
 * page of the operator shows, what to do at the typical faults and whom to escalate to. No data is read.
 */
export type GuideSection = {
  readonly id: string;
  readonly title: string;
  readonly intro: string;
  readonly steps: readonly string[];
};

export const guideMessages = {
  title: "Upute",
  lead: "Priručnik za mrežnog inženjera: što pokazuje koja stranica, što učiniti kod tipičnih kvarova i kome eskalirati. Stranica ne čita nikakve podatke.",
  pagesTitle: "Što pokazuje koja stranica",
  faultsTitle: "Postupci kod tipičnih kvarova",
  escalationTitle: "Kome eskalirati",
  privacyTitle: "Što vidite, a što ne",
  privacy: "Mrežni inženjer vidi samo identifikatore i tehničke podatke. Imena, e-pošta i podaci iz AAI@EduHr nikad se ne prikazuju; ni vi ih ne tražite od nikoga u prijavi kvara.",
  pages: [
    { id: "mjerila-pilota", title: "Mjerila pilota", intro: "Zbirni brojevi pilota po ustanovi. Stranicu otvara operater.", steps: ["Za prvi pogled pitajte operatera raste li ili pada uporaba.", "Brojke su zbirne i ne vode ni do jedne osobe."] },
    { id: "stanje-sustava", title: "Stanje sustava", intro: "Odgovara li poslužitelj i radi li svaka njegova usluga.", steps: ["Poslužitelj: je li živ i je li spreman primati zahtjeve.", "Spremnost usluga: baza podataka, spremanje, potpisivanje i red poslova, svaka sa stanjem u redu, smanjeno, nedostupno ili nije podešeno.", "Razlog neuspjeha ne prikazuje se ovdje, nego je zapisan na poslužitelju."] },
    { id: "dogadaji", title: "Događaji", intro: "Događaji sustava u vremenskom redoslijedu. Stranicu otvara operater.", steps: ["Zatražite od operatera što se dogodilo prije kvara.", "Navedite vrijeme prijave kvara da ga operater poveže s događajima."] },
    { id: "aktivne-sesije", title: "Aktivne sesije", intro: "Sesije koje su sada uživo, po ulozi i ustanovi. Stranicu otvaraju operater i administrator ustanove, koji vidi samo svoju ustanovu.", steps: ["Redak ima samo ulogu i vremena, bez imena.", "Nagli pad broja sesija uz zdravo stanje sustava često znači problem prijave kod AAI@EduHr."] },
    { id: "sigurnosni-kljuc", title: "Sigurnosni ključ", intro: "Potvrda radnji sigurnosnim ključem.", steps: ["Ključ potvrđuje radnje koje mijenjaju sustav.", "Izgubljen ili neispravan ključ prijavite vlasniku sustava prije svake daljnje radnje."] },
  ],
  faults: [
    { id: "poslužitelj-ne-odgovara", title: "Poslužitelj ne odgovara", intro: "Stanje sustava ne učitava ili javlja da poslužitelj nije spreman.", steps: ["Pokušajte ponovno nakon minute; privremeni prekid se često sam riješi.", "Provjerite je li poslužitelj u gašenju: tada ne prima nove zahtjeve i treba pričekati.", "Ako ne prolazi ni nakon nekoliko pokušaja, eskalirajte razvojnom timu s točnim vremenom."] },
    { id: "usluga-nedostupna", title: "Usluga je nedostupna ili smanjena", intro: "Jedna od usluga (baza, spremanje, potpisivanje, red poslova) nije u redu.", steps: ["Zabilježite koja usluga i od kada.", "Zatražite od operatera događaje oko tog vremena.", "Nedostupno potpisivanje ili spremanje utječe na predaje radova: eskalirajte odmah."] },
    { id: "sesije-nestaju", title: "Prijava ne prolazi", intro: "Broj aktivnih sesija naglo pada, a sustav je zdrav.", steps: ["Zatražite od operatera ili administratora ustanove usporedbu broja sesija s uobičajenim za to doba dana.", "Ako je prijava jedino pogođena, uzrok je najčešće na strani AAI@EduHr: obavijestite službu za AAI@EduHr ustanove.", "Nikome ne nudite drugi način prijave; student se prijavljuje isključivo kroz AAI@EduHr."] },
    { id: "sigurnosni-kljuc-ne-radi", title: "Sigurnosni ključ ne potvrđuje", intro: "Radnja traži potvrdu, a ključ je ne daje.", steps: ["Provjerite je li to isti ključ kojim je potvrda postavljena.", "Ne ponavljajte potvrdu više puta zaredom.", "Eskalirajte vlasniku sustava; ključ se ne zaobilazi."] },
  ],
  escalations: [
    { id: "razvojni-tim", title: "Razvojni tim", intro: "Kvar poslužitelja, baze, spremanja ili potpisivanja.", steps: ["Javite točno vrijeme, stranicu i stanje koje vidite, bez osobnih podataka."] },
    { id: "aai", title: "Služba za AAI@EduHr ustanove", intro: "Prijava ne prolazi, a sustav je zdrav.", steps: ["Javite od kada i u kojoj mjeri pada broj sesija."] },
    { id: "vlasnik", title: "Vlasnik sustava", intro: "Sigurnosni ključ, neovlašteni pristup ili odluka o prekidu rada.", steps: ["Javite odmah i ne poduzimajte daljnje radnje do odgovora."] },
  ],
} as const;
