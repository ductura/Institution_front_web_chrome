// NF-N-SKUPNO-WEB: interface copy of the bulk actions over a selection of students or works.
// Lists are alphabetical and plain: no order by suspicion, no colour, no figure about time or writing rhythm.
import type { SkippedReason, SkupnoOp } from "./contract";

const plural = (n: number, one: string, few: string, many: string): string =>
  n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;

/** What of the teacher's work stays after a refusal. */
const KEPT: Record<SkupnoOp, string> = {
  extend: "", return: ", a vaša je uputa ostala u obrascu", publish: ", a komentari i odabir su zadržani",
};

export const skupnoMessages = {
  barLabel: "Radnje nad odabranima",
  selectAll: "Odaberi sve prikazane",
  clear: "Poništi odabir",
  selectOne: (name: string): string => `Odaberi: ${name}`,
  selected: (n: number): string => (n === 0 ? "Nitko nije odabran." : `Odabrano: ${n} ${plural(n, "student", "studenta", "studenata")}.`),
  extend: "Produlji rok",
  return: "Vrati na doradu",
  publish: "Objavi komentare",
  assignmentLabel: "Zadatak za radnju",
  noAssignment: "Odaberite zadatak",
  dialogTitle: (op: SkupnoOp): string => ({ extend: "Produljenje roka", return: "Vraćanje na doradu", publish: "Objava komentara" })[op],
  listHeading: (n: number): string => `Odabrani (${n}):`,
  consequence: {
    extend: "Svaki odabrani student dobiva novi rok. Predaje koje već postoje ostaju kakve jesu. Razlog vide samo Vi i taj student.",
    return: "Svaki odabrani student koji je predao dobiva Vaš komentar i rok dorade te se rad vraća na doradu. Student koji nije predao preskače se.",
    publish: "Komentari u pripremi odabranih studenata postaju vidljivi tim studentima. Objavljeni komentari ne mogu se povući.",
  } satisfies Record<SkupnoOp, string>,
  notApplicable: (n: number): string => `Preskače se zbog nedostupnog rada ili zadatka: ${n}.`,
  checking: "Provjeravam odabrane predaje…",
  refreshList: "Osvježi popis predaja",
  retryTargets: "Ponovno provjeri predaje",
  unconfirmed: "Nije moguće potvrditi sve predaje. Osvježite popis prije vraćanja na doradu ili objave komentara.",
  nothingToSend: "Za odabrane studente nema što poslati.",
  dueLabel: "Novi rok",
  dueHint: "Datum i sat po zagrebačkom vremenu (Europe/Zagreb).",
  reasonLabel: "Razlog",
  reasonPlaceholder: "Odaberite razlog",
  reasons: { justified: "Opravdan razlog", technical: "Tehnička poteškoća", agreement: "Dogovor s nastavnikom" },
  commentLabel: "Komentar studentu",
  commentHint: "Isti komentar dobivaju svi odabrani studenti.",
  revisionDueLabel: "Rok dorade",
  revisionDueHint: "Datum i sat po zagrebačkom vremenu (Europe/Zagreb).",
  fieldsIncomplete: "Ispunite sva polja prije slanja.",
  send: { extend: "Produlji rok", return: "Vrati na doradu", publish: "Objavi komentare" } satisfies Record<SkupnoOp, string>,
  sending: "Šalje se…",
  cancel: "Odustani",
  close: "Zatvori",
  resultHeading: "Ishod po studentu",
  doneLine: (op: SkupnoOp, count?: number): string => ({
    extend: "rok je produljen.",
    return: "rad je vraćen na doradu.",
    publish: count === undefined ? "komentari su objavljeni." : `objavljeno komentara: ${count}.`,
  })[op],
  skippedLine: (reason: SkippedReason): string => ({
    not_later: "preskočeno, novi rok nije kasniji od roka koji sada vrijedi.",
    not_submitted: "preskočeno, rad nije predan.",
    no_drafts: "preskočeno, nema komentara u pripremi.",
  })[reason],
  resultLine: (name: string, line: string): string => `${name}: ${line}`,
  summary: (done: number, skipped: number): string =>
    `Obrađeno: ${done}, preskočeno: ${skipped}.`,
  kept: "Odabir se briše tek kad poslužitelj potvrdi ishod.",
  // Errors: nothing is said to have happened.
  unknown: "Ishod nije poznat. Radnja možda jest provedena. Odabir je zadržan; provjerite stanje ili pošaljite ponovno.",
  invalid: "Poslužitelj nije prihvatio zahtjev. Ništa nije promijenjeno. Provjerite unos.",
  notFound: "Zadatak ili neki od odabranih radova nije dostupan. Ništa nije promijenjeno.",
  conflict: "Stanje se u međuvremenu promijenilo. Osvježite popis i pokušajte ponovno.",
  conflictUnsure: "Ne znamo je li prethodna radnja provedena. Osvježite popis i provjerite stanje prije nastavka.",
  newSubmissionUnsure: (op: SkupnoOp): string => `Stigla je nova predaja. Ne znamo je li prethodna radnja provedena${KEPT[op]}. Osvježite popis i provjerite stanje prije nastavka.`,
  newSubmission: (op: SkupnoOp): string => `Stigla je nova predaja. ${op === "publish" ? "Ništa nije objavljeno" : "Ništa nije poslano"}${KEPT[op]}. Osvježite popis prije nastavka.`,
  newFor: "Nova predaja",
  openWork: (name: string): string => `${name}, otvori rad u novoj kartici`,
  tooMany: (max: number): string => `Odabrano je previše studenata. Odaberite najviše ${max}.`,
  unnamed: (order: number): string => `Student ${order}`,
} as const;
