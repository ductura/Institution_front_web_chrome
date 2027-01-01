// VIZ scenario "prototip": the work of the VIZ student looks like the work in the editor prototype
// (docs/prototip/editor/, the initial state S of app.js): title, chapters, paragraphs, sources and
// citations, the mentor's two comments, the word range, the citation style and the deadline. The
// editor at /aplikacija/student/radni-prostor/<id> then shows the same content as the prototype, so the two are compared
// on one text. The work is T1 (document DOKUMENT_T1), as in "puno".
// The document is a text work v4 (contract v4): the server's confirmation is its revisionZeroHash,
// the proof is the sha256 of the exact JCS bytes. Pure, no network. Invented people and texts only.
//
// What the contract cannot carry is listed in NIJE_PRENOSIVO, and the test keeps that list.
import { snapshotHash } from "../../editor-core/src/document/collaboration/snapshot-hash";
import { MENTORSTVO_T1 } from "./viz-mentorstvo";
import { DOKUMENT_T1 } from "./viz-predaja";

type Vector = { route: string; name: string; response?: { status: number; body?: unknown } };
export type Odgovor = { readonly status: number; readonly body: unknown };

export const NASLOV = "Čitanje naglas i razvoj rječnika u prvim razredima";
export const FAKULTET = "Fakultet političkih znanosti";
export const MENTOR = { givenName: "Nastavnik", familyName: "A" } as const;
export const ROK = "2026-11-30T23:59:00+01:00";
export const ROK_DORADE = "2026-11-24T23:59:00+01:00";
export const RASPON_RIJECI = { min: 2000, max: 2500 } as const;

/** The v4 revision zero of contract v4 §10: the server's confirmation that a work is v4. */
const REVISION_ZERO_V4 = "52da86d9b1344b46cf3028d3cf891bbc78a70a860b4c4e481c792a77b66557d5";

/** What the prototype shows and the contract has no field for; the editor does not show it either. */
export const NIJE_PRENOSIVO = [
  "naslovnica: Sveučilište u Zagrebu, fakultet i vrstu rada sastavlja sučelje iz svojih pravila (Fakultet društvenih znanosti Primjer, Rad)",
  "naslovnica: ime studenta i mentora su polja samog editora, poslužitelj ih ne šalje (ostaje Ime i prezime studenta)",
  "vrsta rada Seminarski rad na ugovoru mentorstva (workType nosi samo završne radove)",
  "profil FPZG / opći akademski rad i njegova oznaka u Zahtjevima rada (nema polja u ugovoru)",
  "fusnote: prototip ih u početnom stanju nema, pa ih ni ovdje nema",
  "popis kontrolnih točaka (Prvo poglavlje, Cijeli nacrt, Predajna verzija) i rokovi po poglavljima",
  "ocjena Preporuka/Nacrt, nit rada, bilješke uz izvore, rječnik, odloženi tekst, zadaci, poruke",
  "oznaka 1 sat prije predaje (računa je sučelje iz roka, a ne poslužitelj)",
] as const;

const id = (prefix: string, n: number) => `${prefix}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const nodeId = (n: number) => id("b0b0b0b0", n);
const sourceId = (n: number) => id("c0c0c0c0", n);

const SRC = { A: sourceId(1), B: sourceId(2), C: sourceId(3), E: sourceId(4), D: sourceId(5) } as const;

const person = (family: string, given: string) => ({ kind: "person" as const, family, given });

const SOURCES = [
  { id: SRC.A, type: "book", authors: [person("Autor A", "Ana")], year: 2019, title: "Naslov knjige", place: "Zagreb", publisher: "Nakladnik" },
  { id: SRC.B, type: "article", authors: [person("Autor B", "Boris")], year: 2021, title: "Naslov članka", journal: "Naziv časopisa", volume: "12", issue: "3", pages: "45-60" },
  { id: SRC.C, type: "book", authors: [person("Autor C", "Cvita")], year: 2017, title: "Jezični razvoj u školi", place: "Zagreb", publisher: "Nakladnik" },
  { id: SRC.E, type: "article", authors: [person("Autor A", "Ana")], year: 2019, title: "Čitanje naglas u razrednoj nastavi", journal: "Školski vjesnik", volume: "68", issue: "1" },
  { id: SRC.D, type: "book", authors: [{ kind: "organization" as const, name: "Ministarstvo znanosti i obrazovanja", acronym: "MZO" }], year: 2023,
    title: "Kurikulum nastavnoga predmeta Hrvatski jezik", place: "Zagreb", publisher: "MZO" },
];

const text = (value: string) => ({ type: "text", text: value, marks: [] });
const heading = (n: number, level: 1 | 2 | 3, value: string) => ({ type: "heading", id: nodeId(n), level, children: [text(value)] });
const paragraph = (n: number, children: unknown[]) => ({ type: "paragraph", id: nodeId(n), children });
const cite = (source: string, locator?: string) => ({ type: "citation", sourceId: source, ...(locator === undefined ? {} : { locator }) });

const P_UVOD_1 = "Čitanje naglas u razredu često se opisuje kao jednostavna i jeftina praksa koja djeci otvara svijet knjige. "
  + "Ovaj rad pita koliko je ta praksa povezana s razvojem rječnika u prva dva razreda osnovne škole i zašto se izvori u tome razlikuju.";
const P_UVOD_2A = "Rječnik se ovdje shvaća kao broj riječi koje dijete razumije i aktivno koristi ";
const P_UVOD_2B = ". Rad se oslanja na tri skupine izvora, a podatke o broju sati čitanja u nastavi treba još provjeriti [provjeri].";
const P_TEORIJA_1A = "Više autora tvrdi da redovito zajedničko čitanje proširuje rječnik djeteta ";
const P_TEORIJA_1B = ". Brojna istraživanja pokazuju da je učinak najjasniji kod djece koja kod kuće rjeđe čitaju. "
  + "Pritom se navodi da je „učinak najjasniji kod mlađe djece, osobito u prvom polugodištu” (Autor B, 2021).";
const P_TEORIJA_2A = "Kurikulum predviđa čitanje naglas kao redovitu aktivnost u razrednoj nastavi ";
const P_ZAKLJUCAK = "Zaključno, pregledani izvori slažu se da čitanje naglas pomaže, ali se razlikuju u procjeni koliko [izvor].";

const N_UVOD_1 = 3;
const N_TEORIJA_1 = 7;

/** The document of the prototype's state S: Uvod, Teorijski okvir with a subchapter, Analiza, Zaključak. */
export function prototipDokument() {
  return {
    schemaVersion: 4,
    cover: { place: "Zagreb", date: "prosinac 2026." },
    sources: SOURCES,
    nodes: [
      // No level 1 heading: the title is the work's name (the assignment's title), and the chapters are
      // level 2, so they are numbered 1., 2., 2.1. as in the prototype (EDF-3).
      heading(2, 2, "Uvod"),
      paragraph(N_UVOD_1, [text(P_UVOD_1)]),
      paragraph(4, [text(P_UVOD_2A), cite(SRC.C, "7"), text(P_UVOD_2B)]),
      heading(5, 2, "Teorijski okvir"),
      heading(6, 3, "Rječnik i fonološka svjesnost"),
      paragraph(N_TEORIJA_1, [text(P_TEORIJA_1A), cite(SRC.A), text(P_TEORIJA_1B)]),
      paragraph(8, [text(P_TEORIJA_2A), cite(SRC.D), text(".")]),
      heading(9, 2, "Analiza"),
      paragraph(10, []),
      heading(11, 2, "Zaključak"),
      paragraph(12, [text(P_ZAKLJUCAK)]),
    ],
  };
}

/** RFC 8785 for what a document holds: objects by sorted key, arrays in order, strings and integers. */
export function jcs(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(jcs).join(",")}]`;
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${jcs(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

// SHA-256 of the UTF-8 bytes, pure (no node:crypto in app code, src/client/no-direct-api.test.ts).
const sha256 = snapshotHash;

/** The snapshot as evidence.open.post carries it: base64 of the JCS bytes and their sha256. */
export function prototipSnapshot() {
  const canonical = jcs(prototipDokument());
  return { document: Buffer.from(canonical, "utf8").toString("base64"), documentHash: sha256(canonical) };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function vektor(vectors: readonly Vector[], route: string, name: string): Record<string, unknown> {
  const body = vectors.find((v) => v.route === route && v.name === name)?.response?.body;
  if (!isObject(body)) throw new Error(`VIZ: vektor ${route}/${name} ne postoji`);
  return structuredClone(body);
}

/** The anchor of a quote inside one paragraph's own text, as the comment routes carry it. */
function sidro(node: number, paragraphText: string, quote: string) {
  const start = paragraphText.indexOf(quote);
  if (start < 0) throw new Error(`VIZ: navod "${quote}" nije u odlomku`);
  const end = start + quote.length;
  return { nodeId: nodeId(node), quote, prefix: paragraphText.slice(Math.max(0, start - 20), start), suffix: paragraphText.slice(end, end + 20), startHint: start, endHint: end };
}

const SIDRO_KOMENTAR_1 = sidro(N_TEORIJA_1, P_TEORIJA_1A, "redovito zajedničko čitanje proširuje rječnik djeteta");
const SIDRO_KOMENTAR_2 = sidro(N_UVOD_1, P_UVOD_1, "često se opisuje kao");

const KOMENTARI = [
  { threadId: id("d0d0d0d0", 1), commentId: id("d1d1d1d1", 1), position: 1, authorRole: "teacher", isOwn: false,
    body: "Dodajte uz ovu tvrdnju stranicu u navodu i razradite je jednom rečenicom.", anchor: SIDRO_KOMENTAR_1, state: "open",
    createdWindow: "2026-11-16T17:20:00.000Z", deletedWindow: null, kind: "must", revision: 1 },
  { threadId: id("d0d0d0d0", 2), commentId: id("d1d1d1d1", 2), position: 1, authorRole: "teacher", isOwn: false,
    body: "Kraće i izravnije.", anchor: SIDRO_KOMENTAR_2, state: "open",
    createdWindow: "2026-11-16T17:20:00.000Z", deletedWindow: null, kind: "sugg", revision: 1 },
];

const PRIJEDLOZI = [
  { suggestionId: id("e0e0e0e0", 1), anchor: SIDRO_KOMENTAR_2, text: "opisuje se kao", state: "pending", isOwn: false,
    baseHash: sha256(P_UVOD_1), createdWindow: "2026-11-16T17:20:00.000Z", decidedWindow: null },
];

/**
 * Overrides by contract operation: what the prototype's task, requirements, deadline and mentor are made of.
 * `base` are the answers of "puno" (the lists of the student's assignments and works), patched for T1.
 */
export function prototipPodaci(base: Record<string, unknown>, t1: string): Record<string, unknown> {
  const rok = new Date(ROK).toISOString();
  const assignments = base["student.assignments.get"] as { courses: { assignments: { id: string }[] }[] };
  const works = base["student-work.works.get"] as { works: { assignmentId: string }[] };
  return {
    ...base,
    "student.assignments.get": { courses: assignments.courses.map((c) => ({ ...c,
      assignments: c.assignments.map((a) => (a.id === t1 ? { ...a, title: NASLOV, dueAt: rok } : a)) })) },
    "student-work.works.get": { works: works.works.map((w) => (w.assignmentId === t1 ? { ...w, assignmentTitle: NASLOV, dueAt: rok, revision: 1 } : w)) },
    "student.assignment-requirements.get": { wordRange: RASPON_RIJECI },
    "student.text-check-config.get": { enabledCheckIds: ["paste", "claim", "term", "abbr", "long"], lektaProfileId: null, citationStyle: "fpzg" },
    "work.revision-due.get": { returned: { round: 1, revisionDueAt: new Date(ROK_DORADE).toISOString(), returnedAt: "2026-11-16T17:20:00.000Z" } },
    "mentorship.student-mentorships.get": { mentorships: [{ mentorshipId: MENTORSTVO_T1, assignmentId: t1, workType: "bachelor_thesis", topic: NASLOV,
      mentorId: "00000000-0000-4000-8000-00000000a704", mentorName: MENTOR, startedAt: "2026-11-05T09:00:00.000Z", openedBy: "teacher" }] },
  };
}

/** The answers the prototype work needs from the server, or undefined for any other operation. */
export function prototip(vectors: readonly Vector[], t1: string) {
  const opened = vektor(vectors, "evidence.open.post", "opened-after-commit");
  return function answer(operation: string, ids: Readonly<Record<string, string>>, body: unknown): Odgovor | undefined {
    const sent = isObject(body) ? body : {};
    switch (operation) {
      case "evidence.open.post": {
        if (sent.assignmentId !== t1) return undefined;
        const { schemaVersion: _schemaVersion, ...rest } = opened;
        return { status: 200, body: { ...rest, workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4, workKind: "text", submitted: false, ...prototipSnapshot() } };
      }
      case "collaboration.comments.post":
        return ids["action"] === "list" && sent.documentId === DOKUMENT_T1 ? { status: 200, body: { comments: KOMENTARI } } : undefined;
      // E27: the web reads the list with reasons first; the same proposals answer both routes.
      case "collaboration.suggestions-list-reasons.post":
      case "collaboration.suggestions-list.post":
        return sent.documentId === DOKUMENT_T1 ? { status: 200, body: { suggestions: PRIJEDLOZI } } : undefined;
      // The mentor's request for a revision (the prototype's review.req): its text and its date.
      case "notifications.returned-for-revision.list.get":
        return { status: 200, body: { notifications: [{ id: "00000000-0000-4000-8000-000000001711", targetId: "a5000000-0000-4000-8000-000000000001",
          documentId: DOKUMENT_T1, revisionDueAt: new Date(ROK_DORADE).toISOString(), createdAt: "2026-11-16T17:20:00.000Z", readAt: null,
          comment: "Uvod je dobro postavljen. Teorijski okvir i Analiza još nemaju dovoljno navoda; dopunite ih izvorima i riješite označene komentare." }], nextBefore: null } };
      case "mentorship.key-dates.get":
        return ids.id === MENTORSTVO_T1 ? { status: 200, body: { dates: [{ kind: "deadline", id: "00000000-0000-4000-8000-0000000017a8", at: new Date(ROK).toISOString() }] } } : undefined;
      // D-268: the prototype shows no assistant match (the faculty flag is off until after the pilot), so no findings.
      case "work.assistant-match.get":
        return { status: 200, body: { findings: [] } };
      default: return undefined;
    }
  };
}
