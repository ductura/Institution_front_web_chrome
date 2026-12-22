// WEB-ROK-V2: the administrator's entry of an exam period with an end and a kind (spec Ductus#2063 c.7396688421, 5.1).
// Reads and writes only through the v2 contract operations; a period is withdrawn, never edited (a correction is a
// withdrawal and a new entry). The checks mirror the contract so a bad day or an inverted range never leaves the page;
// the server still answers 422 for any it would refuse, and that is shown as a refusal, not as a saved period.
import type { Lang } from "../../editor/left/faculty-exam-terms";
import type { ListRead } from "../../shared/actions/action-list";
import { settleWrite, type WriteOutcome } from "../../shared/actions/write-outcome";
import type { ApiCall } from "../../shared/api-call";

export type Kind = "regular" | "preterm" | "extraordinary";
export const KINDS: readonly Kind[] = ["regular", "preterm", "extraordinary"];
export type TermDraft = { name: string; startsOn: string; endsOn: string; kind: Kind | ""; sourceUrl: string; scopeNote: string };
export const EMPTY_DRAFT: TermDraft = { name: "", startsOn: "", endsOn: "", kind: "", sourceUrl: "", scopeNote: "" };
export type TermBody = { name: string; startsOn: string; endsOn: string; kind: Kind; sourceUrl: string; granularity: "period"; scopeNote?: string };
export type Problem = "name" | "startsOn" | "endsOn" | "order" | "kind" | "sourceUrl" | "scopeNote";

const URL_PATTERN = /^https:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?([/?#][!-~]*)?$/;

/** A real calendar day of 2000–2099 written YYYY-MM-DD; 2027-02-29 is not one. */
export function isDay(text: string): boolean {
  const m = /^(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(text);
  if (m === null) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1]!;
}

export function validateDraft(draft: TermDraft): { ok: true; body: TermBody } | { ok: false; problems: Problem[] } {
  const name = draft.name.trim(), scope = draft.scopeNote.trim(), url = draft.sourceUrl.trim();
  const problems: Problem[] = [];
  if (name.length < 1 || name.length > 120) problems.push("name");
  if (!isDay(draft.startsOn)) problems.push("startsOn");
  if (!isDay(draft.endsOn)) problems.push("endsOn");
  if (isDay(draft.startsOn) && isDay(draft.endsOn) && draft.startsOn > draft.endsOn) problems.push("order");
  if (!KINDS.includes(draft.kind as Kind)) problems.push("kind");
  if (url.length < 9 || url.length > 2048 || !URL_PATTERN.test(url)) problems.push("sourceUrl");
  if (scope.length > 500) problems.push("scopeNote");
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, body: { name, startsOn: draft.startsOn, endsOn: draft.endsOn, kind: draft.kind as Kind, sourceUrl: url, granularity: "period", ...(scope === "" ? {} : { scopeNote: scope }) } };
}

export type TermsCall = ApiCall<
  | "institution.faculty-exam-terms.second.get" | "institution.faculty-exam-terms.second.post" | "institution.faculty-exam-terms.delete"
  | "institution.faculty-exam-term-proposals.get" | "institution.faculty-exam-term-proposals.confirm.post" | "institution.faculty-exam-term-proposals.reject.post"
>;

export type AdminTerm = { termId: string; parentTermId: string | null; name: string; startsOn: string; endsOn: string | null; kind: Kind | null; granularity: "period" | "written_window"; sourceUrl: string; scopeNote: string | null };

export async function readAdminTerms(call: TermsCall): Promise<ListRead<AdminTerm[]>> {
  try {
    const r = await call("institution.faculty-exam-terms.second.get", { params: undefined, query: {}, body: undefined });
    if (!r.ok) return { kind: r.status === 401 ? "signedOut" : r.status === 403 ? "denied" : "unavailable" };
    const terms = (r.body as { terms?: unknown }).terms;
    return r.status === 200 && Array.isArray(terms) ? { kind: "ok", value: terms as AdminTerm[] } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

type Answer = { ok: true; status: number; body?: unknown } | { ok: false; status: number; code: string; reason?: string };

/** Only the contract's own success counts as done; after any other success answer nobody knows what was written. */
export const settleExact = (send: () => Promise<Answer>, status: number, valid: (body: unknown) => boolean = () => true): Promise<WriteOutcome> =>
  settleWrite(async () => {
    const r = await send();
    if (r.ok && !(r.status === status && valid(r.body))) throw new Error("unexpected answer");
    return r;
  });

/** 201 is saved, also when the same period was already there. */
export const saveTerm = (call: TermsCall, body: TermBody) =>
  settleExact(() => call("institution.faculty-exam-terms.second.post", { params: undefined, query: undefined, body }), 201);

/** Only 204 is a withdrawal. */
export const withdrawTerm = (call: TermsCall, termId: string) =>
  settleExact(() => call("institution.faculty-exam-terms.delete", { params: { termId }, query: undefined, body: undefined }), 204);

export const KIND_LABEL: Record<Lang, Record<Kind, string>> = {
  hr: { regular: "Redovni rok", preterm: "Predrok", extraordinary: "Izvanredni rok" },
  en: { regular: "Regular period", preterm: "Early period", extraordinary: "Extraordinary period" },
};

export const MESSAGES_HR = {
  title: "Ispitni rokovi",
  lead: "Ispitno razdoblje fakulteta s krajem i vrstom. Nije rok predaje rada. Zapis se ne mijenja: ispravak je povlačenje i novi unos.",
  name: "Naziv", startsOn: "Početak", endsOn: "Završetak (uključen)", kind: "Vrsta", kindPlaceholder: "Odaberite vrstu…",
  sourceUrl: "Izvor (https)", scopeNote: "Napomena o primjeni (nije automatsko pravo na ispit)",
  add: "Dodaj ispitni rok", withdraw: "Povuci", empty: "Nema upisanih ispitnih rokova.",
  unknownEnd: "završetak nije evidentiran",
  problems: {
    name: "Upišite naziv do 120 znakova.", startsOn: "Upišite postojeći datum početka.", endsOn: "Upišite postojeći datum završetka.",
    order: "Završetak ne smije biti prije početka.", kind: "Odaberite vrstu.", sourceUrl: "Upišite https poveznicu na izvor.",
    scopeNote: "Napomena smije imati najviše 500 znakova.",
  } as Record<Problem, string>,
  saved: "Ispitni rok je upisan.", conflict: "Isti rok već postoji s drugim krajem, vrstom ili izvorom. Povucite ga pa upišite ispravljeni.",
  rejected: "Poslužitelj je odbio unos. Provjerite datume i izvor.", forbidden: "Ispitne rokove upisuje samo administrator ustanove.",
  signedOut: "Prijava je istekla. Prijavite se ponovno.",
  listUnavailable: "Upisani rokovi trenutačno se ne mogu učitati.", retry: "Pokušaj ponovno",
  withdrawTitle: "Povući ispitni rok?", withdrawBody: (name: string) => `Rok „${name}” više neće vrijediti za cijeli fakultet.`,
  withdrawConfirm: "Povuci za fakultet",
  withdrawn: (name: string) => `Rok „${name}” je povučen.`, withdrawGone: "Rok više ne postoji ili je već povučen.",
};
