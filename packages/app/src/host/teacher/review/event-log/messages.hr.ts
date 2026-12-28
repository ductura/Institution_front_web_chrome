// NF-NAS-4: interface text of "Zapisnik događaja" in "Pregled rada". Only facts of the record are named: the events
// in their order, the minutes the student's device wrote, what each event was attributed to and whether the chain
// of the record and its signature hold when recomputed here. No verdict, no measure, nothing about the student
// (PRODUCT §5 rules 4 and 13). "Provjereno" is said only when the chain and the signed receipt both hold.
export const eventLogMessages = {
  title: "Zapisnik događaja",
  intro:
    "Zabilježeni događaji rada redom kojim su nastali. Uz svaki je razdoblje koje je zapisao uređaj studenta (na minutu), čemu je događaj pripisan i broj koraka. Lanac zapisa ponovno se izračunava u ovom pregledniku.",
  notProof: "Zapisnik je zapis o nastajanju teksta, ne o autorstvu. To nije dokaz autorstva.",
  loading: "Učitavanje zapisnika događaja…",
  unavailable: "Zapisnik događaja trenutačno nije dostupan.",
  withheld: "Zapisnik događaja vidi se kad se prikažu imena studenata.", // nacrt (ARH-S8c)
  retry: "Pokušaj ponovno",
  signedOut: "Prijava je istekla. Prijavite se ponovno.",
  empty: "Još nema događaja.",
  verified: "Provjereno: lanac zapisa ponovno je izračunat i odgovara potpisanoj potvrdi predaje.",
  chainIntact: "Lanac zapisa ponovno je izračunat i cjelovit je.",
  chainBrokenAt: (event: number, segment: number) =>
    `Lanac zapisa prekinut je na događaju ${event} (dio zapisa ${segment}). Događaji od tog mjesta nisu prikazani.`,
  chainOtherDocument: "Zapis koji je poslužitelj poslao ne pripada ovom radu, pa se ne prikazuje.",
  chainHead: "Zadnji dio zapisa ne odgovara stanju lanca koje je poslužitelj zabilježio.",
  chainUnavailable: "Lanac zapisa ne može se provjeriti u ovom pregledniku.",
  noJudgement: "To je činjenica o zapisu, ne zaključak o radu ni o studentu.",
  signatureNone: "Potpisana potvrda predaje za ovaj rad još ne postoji, pa potpis nije provjeren.",
  signatureWithheld: "Potpis potvrde predaje provjerava se kad se prikažu imena studenata.", // nacrt (ARH-S8c)
  signatureUnavailable: "Potpis potvrde predaje sada se ne može provjeriti.",
  signatureFailed: "Potpis potvrde predaje nije potvrđen ključevima poslužitelja.",
  signatureOtherHead: "Potpisana potvrda predaje odnosi se na drugo stanje zapisa od ovoga.",
  signatureOtherHeadAt: (segment: number) =>
    `Potpisana potvrda predaje odnosi se na zapis do dijela ${segment}; nakon nje zapis se nastavlja.`,
  keysNote: "Ključeve za provjeru potpisa daje isti poslužitelj.",
  gap: (from: number, to: number) => (from === to ? `Događaj ${from} nije zabilježen: praznina u zapisu.` : `Događaji ${from}–${to} nisu zabilježeni: praznina u zapisu.`),
  regression: (from: number) => `Zapis se nastavlja ponovljenim rasponom od događaja ${from}.`,
  documentBreak: (event: number) => `Prije događaja ${event} tekst se ne nastavlja na prethodni dio zapisa.`,
  caption: (shown: number, total: number) =>
    shown === total ? `Događaji (${total})` : `Događaji: prikazano zadnjih ${shown} od ${total}`,
  range: (from: string, to: string) => (from === to ? from : `${from} – ${to}`),
  colEvent: "Događaj",
  colTime: "Vrijeme (uređaj studenta)",
  colKind: "Vrsta",
  colSteps: "Broj koraka",
  more: "Prikaži starije",
  sources: {
    editor: "upisano",
    paste: "zalijepljeno (izvor nije opažen)",
    cut: "izrezano",
    drop: "povučeno i ispušteno (izvor nije opažen)",
    composition: "unos sastavljanjem znakova",
    "system-replacement": "zamjena iz preglednika",
    "keyless-input": "unos bez pritiska tipke",
    unattributed: "izvor nije opažen",
    "citation-form": "umetnuto iz obrasca Literatura",
    import: "uvezeno iz datoteke",
    "ai-transfer": "umetnuto iz Asistenta",
    other: "vrsta koju ovaj pregled ne poznaje",
  },
  /** An event that opened an empty line and wrote nothing: there is no source to speak of. */
  blankLine: "novi prazan redak",
  restored: (revision: number) => `vraćena verzija ${revision}`,
  pasteOrigin: {
    "ai-response": "zalijepljeno, navedeno podrijetlo: odgovor Asistenta",
    "source-notebook": "zalijepljeno, navedeno podrijetlo: bilježnica izvora",
  },
  // PASTE-IZVOR: the editor's observation of a clipboard without the editor's own record, never an established fact.
  pasteExternal: {
    word: "zalijepljeno, editor je opazio: uređivač teksta",
    web: "zalijepljeno, editor je opazio: web",
    other: "zalijepljeno, editor je opazio: običan tekst",
  },
} as const;
