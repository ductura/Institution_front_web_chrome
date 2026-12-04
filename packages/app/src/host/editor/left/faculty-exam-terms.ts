// WEB-ROK-V2: the faculty's exam periods in „Rokovi” of the left panel (spec Ductus#2063 c.7396688421, 5.2).
// One contract read the server already answers: institution.faculty-exam-terms.second.student.get gives the
// primary period (the active one before an upcoming one), the other active periods and, under each, the written
// windows. A period is NOT the work's submission deadline and is never shown as one. Dates are calendar days
// (Europe/Zagreb) written out of their YYYY-MM-DD text, never through a Date, so no zone can move a day. A legacy
// period without an end says so ("završetak nije evidentiran"); no end is made up. A failed read is "unavailable".
import migrationContracts from "../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "../../../../../../src/client/schema-check";

export type Lang = "hr" | "en";
export type TermKind = "regular" | "preterm" | "extraordinary" | null;
export type TermState = "current" | "upcoming";

export type WrittenWindow = { name: string; startsOn: string; endsOn: string; state: TermState; sourceUrl: string; scopeNote: string | null };
export type ExamTerm = {
  name: string; startsOn: string; endsOn: string | null; kind: TermKind; state: TermState; sourceUrl: string; scopeNote: string | null;
  writtenWindows: WrittenWindow[];
};
export type ExamTerms =
  | { readonly kind: "loading" }
  | { readonly kind: "none" }
  | { readonly kind: "ready"; readonly primary: ExamTerm; readonly alsoCurrent: readonly ExamTerm[] }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
type None = { readonly params: undefined; readonly query: undefined; readonly body: undefined };
/** The read, as createApi() gives it; tests pass a fake. */
export type ExamTermsCall = (id: "institution.faculty-exam-terms.second.student.get", input: None) => Promise<Answer>;

const SCHEMA = migrationContracts["institution.faculty-exam-terms.second.student.get"].responses["200"].content["application/json"].schema as Schema;
const NONE: None = { params: undefined, query: undefined, body: undefined };

/** The student's exam periods; an answer outside the contract is "unavailable", never an empty list. */
export async function readExamTerms(call: ExamTermsCall): Promise<ExamTerms> {
  try {
    const result = await call("institution.faculty-exam-terms.second.student.get", NONE);
    if (!result.ok) return result.status === 401 ? { kind: "signedOut" } : { kind: "unavailable" };
    if (result.status !== 200 || !matchesSchema(SCHEMA, result.body)) return { kind: "unavailable" };
    const { primary, alsoCurrent } = result.body as { primary: ExamTerm | null; alsoCurrent: ExamTerm[] };
    return primary === null ? { kind: "none" } : { kind: "ready", primary, alsoCurrent };
  } catch {
    return { kind: "unavailable" };
  }
}

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
type Day = { y: number; m: number; d: number };
const dayOf = (iso: string): Day => ({ y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)), d: Number(iso.slice(8, 10)) });
const same = (a: Day, b: Day) => a.y === b.y && a.m === b.m && a.d === b.d;

/** One day: "17. 4. 2027." (hr) or "17 Apr 2027" (en). */
export function dayText(iso: string, lang: Lang): string {
  const { y, m, d } = dayOf(iso);
  return lang === "hr" ? `${d}. ${m}. ${y}.` : `${d} ${MONTHS_EN[m - 1]} ${y}`;
}

/** A range, both ends included: "18.–22. 1. 2027.", "28. 1.–3. 2. 2027.", "28. 12. 2026.–5. 1. 2027."; one day when the ends are equal. */
export function rangeText(startsOn: string, endsOn: string, lang: Lang): string {
  const a = dayOf(startsOn), b = dayOf(endsOn);
  if (same(a, b)) return dayText(startsOn, lang);
  if (lang === "hr") {
    if (a.y !== b.y) return `${dayText(startsOn, lang)}–${dayText(endsOn, lang)}`;
    if (a.m !== b.m) return `${a.d}. ${a.m}.–${b.d}. ${b.m}. ${b.y}.`;
    return `${a.d}.–${b.d}. ${b.m}. ${b.y}.`;
  }
  if (a.y !== b.y) return `${dayText(startsOn, lang)} – ${dayText(endsOn, lang)}`;
  if (a.m !== b.m) return `${a.d} ${MONTHS_EN[a.m - 1]} – ${b.d} ${MONTHS_EN[b.m - 1]} ${b.y}`;
  return `${a.d}–${b.d} ${MONTHS_EN[b.m - 1]} ${b.y}`;
}

export const MESSAGES = {
  hr: {
    heading: "Ispitni rok fakulteta",
    notSubmission: "Ispitni rok nije rok predaje rada.",
    loading: "Učitavam ispitne rokove.",
    none: "Nema ispitnog roka u tijeku ni najavljenog.",
    signedOut: "Prijavite se ponovo da vidite ispitne rokove.",
    unavailable: "Ispitni rokovi nisu dostupni.",
    current: "U tijeku",
    upcoming: "Uskoro",
    kind: { regular: "Redovni rok", preterm: "Predrok", extraordinary: "Izvanredni rok" },
    unknownEnd: "završetak nije evidentiran",
    from: "od",
    source: "Izvor",
    sourceOf: (name: string) => `Izvor: ${name}`,
    written: "Pisani termini",
    alsoCurrent: "Ostala razdoblja u tijeku",
  },
  en: {
    heading: "Faculty exam period",
    notSubmission: "An exam period is not the submission deadline of a work.",
    loading: "Loading exam periods.",
    none: "There is no exam period under way or announced.",
    signedOut: "Sign in again to see the exam periods.",
    unavailable: "Exam periods are not available.",
    current: "Under way",
    upcoming: "Coming up",
    kind: { regular: "Regular period", preterm: "Early period", extraordinary: "Extraordinary period" },
    unknownEnd: "end not recorded",
    from: "from",
    source: "Source",
    sourceOf: (name: string) => `Source: ${name}`,
    written: "Written sittings",
    alsoCurrent: "Other periods under way",
  },
} as const;

/** "Zimski ispitni predrok · 18.–22. 1. 2027.", or "… · od 18. 1. 2027.; završetak nije evidentiran" for a legacy period without an end. */
export function termLine(term: { name: string; startsOn: string; endsOn: string | null }, lang: Lang): string {
  const t = MESSAGES[lang];
  return term.endsOn === null
    ? `${term.name} · ${t.from} ${dayText(term.startsOn, lang)}; ${t.unknownEnd}`
    : `${term.name} · ${rangeText(term.startsOn, term.endsOn, lang)}`;
}
