// WEB-1609 (M5.14a-c, D-234): the Draft panel as data. The chapters come from
// the one projection (editor-core/outline, by block id); the panel numbers
// nothing itself. A move reorders whole chapters through the editor, so no
// block id changes. A chapter note lives beside the work, keyed by the heading's
// block id, and is never written into the document or the export.
import type { EditorTocEntry, MoveDirection } from "../../../../../editor-core/src/outline/index.ts";

/** Cuts to `max` code points (never inside a surrogate pair) and drops lone surrogates, which the server refuses. */
export function cutCodePoints(text: string, max: number): string {
  const whole = text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/gu, "");
  const points = Array.from(whole);
  return points.length <= max ? whole : points.slice(0, max).join("");
}

export const MAX_NOTE_LENGTH = 300;
export const MAX_QUESTION_LENGTH = 300;
export const MAX_TERM_LENGTH = 80;
export const MAX_DEFINITION_LENGTH = 500;
export const MAX_PLAN_ITEMS = 200;

export type DraftRow = {
  readonly key: string;
  readonly number: string;
  readonly title: string;
  readonly level: number;
  readonly hasNote: boolean;
};

export function draftRows(entries: readonly EditorTocEntry[], notes: ChapterNotes): DraftRow[] {
  return entries.map((e) => ({ key: e.key, number: e.number, title: e.title, level: e.level, hasNote: (notes[e.key] ?? "") !== "" }));
}

/** Keys of the chapters that share a parent and a level with `key`, in document order. */
export function siblingKeys(entries: readonly { readonly key: string; readonly level: number }[], key: string): string[] {
  const at = entries.findIndex((e) => e.key === key);
  if (at < 0) return [];
  const level = entries[at]!.level;
  let from = at;
  while (from > 0 && entries[from - 1]!.level >= level) from -= 1;
  let to = at;
  while (to + 1 < entries.length && entries[to + 1]!.level >= level) to += 1;
  return entries.slice(from, to + 1).filter((e) => e.level === level).map((e) => e.key);
}

/**
 * The swaps that carry chapter `from` to the place of chapter `to`: only
 * between siblings (same level, same parent). Empty when the drop is not allowed.
 */
export function dragSteps(
  entries: readonly { readonly key: string; readonly level: number }[],
  from: string,
  to: string,
): { direction: MoveDirection; times: number } | null {
  if (from === to) return null;
  const sibs = siblingKeys(entries, from);
  const a = sibs.indexOf(from);
  const b = sibs.indexOf(to);
  if (a < 0 || b < 0) return null;
  return { direction: b < a ? "up" : "down", times: Math.abs(b - a) };
}

export type ChapterNotes = Readonly<Record<string, string>>;

/** A note as stored: trimmed of control characters and cut to the limit. */
export function cleanNote(text: string): string {
  // eslint-disable-next-line no-control-regex
  return cutCodePoints(text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/gu, ""), MAX_NOTE_LENGTH);
}

export function withNote(notes: ChapterNotes, key: string, text: string): ChapterNotes {
  const next = { ...notes };
  const clean = cleanNote(text);
  if (clean.trim() === "") delete next[key];
  else next[key] = clean;
  return next;
}

/** The notes of chapters that still exist; a note of a deleted heading is dropped. */
export function pruneNotes(notes: ChapterNotes, liveKeys: readonly string[]): ChapterNotes {
  const live = new Set(liveKeys);
  return Object.fromEntries(Object.entries(notes).filter(([k]) => live.has(k)));
}

export type NoteStorage = Pick<Storage, "getItem" | "setItem">;

export function noteStorageKey(workId: string): string {
  return `ductura.draft-notes.${workId}`;
}

/** Reads the notes of a work; anything malformed or unreadable is an empty set. */
export function loadNotes(storage: NoteStorage | null, workId: string): ChapterNotes {
  try {
    const raw = storage?.getItem(noteStorageKey(workId));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) if (typeof v === "string" && v !== "") out[k] = cleanNote(v);
    return out;
  } catch {
    return {};
  }
}

export function saveNotes(storage: NoteStorage | null, workId: string, notes: ChapterNotes): boolean {
  try {
    storage?.setItem(noteStorageKey(workId), JSON.stringify(notes));
    return storage != null;
  } catch {
    return false;
  }
}

// F4-PM2-R15 (M5.14b/c): the plan of the Draft panel now lives on the server
// (work.plan.get/put, kept by the owner of the work). A chapter note is the
// chapter's "purpose" there, keyed by the heading's block id.
export type TermKind = "term" | "abbreviation";
/** `aliases`: other names of the same term the work does not use (ED-D-POJMOVNIK); absent when there are none. */
export type PlanTerm = { readonly term: string; readonly definition: string; readonly kind: TermKind; readonly aliases?: readonly string[] };
/** The server's limit of other names per term (each as long as a term at most). */
export const MAX_ALIASES = 10;

/** A term as the body of `work.plan.state.put` takes it: the generated types ask for a mutable list of other names. */
type TermBody = { term: string; definition: string; kind: TermKind; aliases?: string[] };
export type DraftPlan = {
  readonly question: string | null;
  readonly purposes: ChapterNotes;
  readonly terms: readonly PlanTerm[];
};
export const EMPTY_PLAN: DraftPlan = { question: null, purposes: {}, terms: [] };

/** The student's own deadlines of chapters (ED-CIJELI B103): block id to a calendar day "YYYY-MM-DD" (a Zagreb day, never converted). */
export type ChapterDues = Readonly<Record<string, string>>;
export const DUE_DAY_MIN = "2000-01-01";
export const DUE_DAY_MAX = "2099-12-31";

/** Whether `day` is a real calendar day "YYYY-MM-DD" from 2000-01-01 to 2099-12-31 (pure arithmetic, no time zone involved). */
export function validDueDay(day: unknown): day is string {
  if (typeof day !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?![\s\S])/u.exec(day);
  if (m === null) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2099 || mo < 1 || mo > 12 || d < 1) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1]!;
}

/** The deadlines as the server answered; a malformed entry is dropped, never guessed. */
export function duesFromServer(value: unknown): ChapterDues {
  const out: Record<string, string> = {};
  if (Array.isArray(value)) {
    for (const x of value as { nodeId?: unknown; dueOn?: unknown }[]) {
      if (typeof x?.nodeId === "string" && validDueDay(x.dueOn)) out[x.nodeId] = x.dueOn;
    }
  }
  return out;
}

/** The body's `dues`: valid block ids and days only, at most the server's 200. */
export function duesBody(dues: ChapterDues): { nodeId: string; dueOn: string }[] {
  return Object.entries(dues).filter(([k, v]) => BLOCK_ID.test(k) && validDueDay(v)).slice(0, MAX_PLAN_ITEMS).map(([nodeId, dueOn]) => ({ nodeId, dueOn }));
}

/** A day as the interface writes it: "4. 12. 2026." */
export function dueDayHr(day: string): string {
  const [y, m, d] = day.split("-");
  return `${Number(d)}. ${Number(m)}. ${y}.`;
}

const BLOCK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

/** Text as the server stores it: no control characters, no outer whitespace, cut to `max`; "" when nothing is left. */
export function cleanLine(text: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  return cutCodePoints(text.replace(/[\u0000-\u001f\u007f-\u009f]/gu, " ").normalize("NFC"), max).trim();
}

/** The plan as the server answered; anything malformed is dropped, never guessed. */
export function planFromServer(body: unknown): DraftPlan {
  if (typeof body !== "object" || body === null) return EMPTY_PLAN;
  const b = body as { question?: unknown; purposes?: unknown; terms?: unknown };
  const purposes: Record<string, string> = {};
  if (Array.isArray(b.purposes)) {
    for (const p of b.purposes as { nodeId?: unknown; purpose?: unknown }[]) {
      if (typeof p?.nodeId === "string" && typeof p.purpose === "string" && p.purpose !== "") purposes[p.nodeId] = p.purpose;
    }
  }
  const terms: PlanTerm[] = [];
  if (Array.isArray(b.terms)) {
    for (const x of b.terms as { term?: unknown; definition?: unknown; kind?: unknown; aliases?: unknown }[]) {
      if (typeof x?.term !== "string" || typeof x.definition !== "string" || (x.kind !== "term" && x.kind !== "abbreviation")) continue;
      const aliases = Array.isArray(x.aliases) ? x.aliases.filter((a): a is string => typeof a === "string" && a !== "") : [];
      terms.push({ term: x.term, definition: x.definition, kind: x.kind, ...(aliases.length > 0 ? { aliases } : {}) });
    }
  }
  return { question: typeof b.question === "string" && b.question !== "" ? b.question : null, purposes, terms };
}

/**
 * The body of work.plan.put: valid ids only, every text cleaned to the server's limits. A purpose is never dropped
 * because its chapter is missing from the list the editor gives right now (it may be loading); only beyond the
 * server's 200 are the purposes of chapters that no longer exist the first to go.
 */
export function planBody(plan: DraftPlan, liveKeys?: readonly string[]): { question: string | null; purposes: { nodeId: string; purpose: string }[]; terms: TermBody[] } {
  const live = liveKeys && liveKeys.length > 0 ? new Set(liveKeys) : null;
  const items = planItems(plan);
  let purposes = items.purposes;
  if (purposes.length > MAX_PLAN_ITEMS && live) purposes = [...purposes.filter((p) => live.has(p.nodeId)), ...purposes.filter((p) => !live.has(p.nodeId))];
  return { question: plan.question === null ? null : cleanLine(plan.question, MAX_QUESTION_LENGTH) || null, purposes: purposes.slice(0, MAX_PLAN_ITEMS), terms: items.terms.slice(0, MAX_PLAN_ITEMS) };
}

/** The purposes and terms as the server would keep them, before any limit. */
function planItems(plan: DraftPlan): { purposes: { nodeId: string; purpose: string }[]; terms: TermBody[] } {
  const purposes = Object.entries(plan.purposes)
    .filter(([k]) => BLOCK_ID.test(k))
    .map(([nodeId, purpose]) => ({ nodeId, purpose: cleanLine(purpose, MAX_NOTE_LENGTH) }))
    .filter((p) => p.purpose !== "");
  const seen = new Set<string>();
  const kept: PlanTerm[] = [];
  for (const t of plan.terms) {
    const term = cleanLine(t.term, MAX_TERM_LENGTH);
    const definition = cleanLine(t.definition, MAX_DEFINITION_LENGTH);
    const id = nameId(term);
    if (term === "" || definition === "" || seen.has(id)) continue;
    seen.add(id);
    kept.push({ term, definition, kind: t.kind, aliases: t.aliases });
  }
  // Every term and other name appears once in the whole glossary (the server refuses the plan otherwise): an other
  // name equal to any term, or to an earlier other name, is left out.
  const terms = kept.map(({ aliases: raw, ...t }): TermBody => {
    const aliases: string[] = [];
    for (const a of raw ?? []) {
      const alias = cleanLine(a, MAX_TERM_LENGTH);
      if (alias === "" || seen.has(nameId(alias)) || aliases.length >= MAX_ALIASES) continue;
      seen.add(nameId(alias));
      aliases.push(alias);
    }
    return aliases.length > 0 ? { ...t, aliases } : t;
  });
  return { purposes, terms };
}

/**
 * Which list is beyond the server's 200 as the server would keep it (null when the plan fits). A plan merged with
 * changes saved elsewhere can grow past the limit although each view stayed within it: such a plan is never sent,
 * because `planBody` would have to cut it.
 */
export function planOverflow(plan: DraftPlan): "purposes" | "terms" | null {
  const items = planItems(plan);
  if (items.terms.length > MAX_PLAN_ITEMS) return "terms";
  return items.purposes.length > MAX_PLAN_ITEMS ? "purposes" : null;
}

export function withQuestion(plan: DraftPlan, text: string): DraftPlan {
  return { ...plan, question: text.trim() === "" ? null : cutCodePoints(text, MAX_QUESTION_LENGTH) };
}
/**
 * Sets the purpose of a chapter. A purpose for a chapter that has none, beyond the server's 200, is refused: the same
 * plan comes back (never cut silently on the way to the server). Purposes of chapters that no longer exist (`liveKeys`)
 * are given up first, so a full plan of deleted headings does not block a new one.
 */
export function withPurpose(plan: DraftPlan, key: string, text: string, liveKeys?: readonly string[]): DraftPlan {
  const adds = !(key in plan.purposes) && cleanNote(text).trim() !== "";
  if (adds && Object.keys(plan.purposes).length >= MAX_PLAN_ITEMS) {
    const live = liveKeys && liveKeys.length > 0 ? pruneNotes(plan.purposes, liveKeys) : plan.purposes;
    if (Object.keys(live).length >= MAX_PLAN_ITEMS) return plan;
    return { ...plan, purposes: withNote(live, key, text) };
  }
  return { ...plan, purposes: withNote(plan.purposes, key, text) };
}
/** Adds a term, or updates its entry by case-insensitive spelling. Blank term or definition: unchanged. */
export function withTerm(plan: DraftPlan, entry: PlanTerm): DraftPlan {
  const term = cleanLine(entry.term, MAX_TERM_LENGTH);
  const definition = cleanLine(entry.definition, MAX_DEFINITION_LENGTH);
  if (term === "" || definition === "") return plan;
  const same = (t: PlanTerm) => termId(t) === nameId(term);
  const aliases = (entry.aliases ?? []).map((a) => cleanLine(a, MAX_TERM_LENGTH)).filter((a) => a !== "");
  const next: PlanTerm = { term, definition, kind: entry.kind, ...(aliases.length > 0 ? { aliases } : {}) };
  return { ...plan, terms: plan.terms.some(same) ? plan.terms.map((t) => (same(t) ? next : t)) : [...plan.terms, next] };
}
export function withoutTerm(plan: DraftPlan, kind: TermKind, term: string): DraftPlan {
  return { ...plan, terms: plan.terms.filter((t) => !(t.kind === kind && t.term === term)) };
}

/** The Nit: the question, then each chapter that has a purpose, in document order. */
export function threadRows(entries: readonly EditorTocEntry[], plan: DraftPlan): { key: string; number: string; title: string; purpose: string }[] {
  return entries.filter((e) => (plan.purposes[e.key] ?? "") !== "").map((e) => ({ key: e.key, number: e.number, title: e.title, purpose: plan.purposes[e.key]! }));
}

/** The document id inside the toolbar's work-parts key (`ductura.editor.work-parts:[scope, documentId]`); null for any other. */
export function documentIdOfWorkPartsKey(workPartsKey: string): string | null {
  const prefix = "ductura.editor.work-parts:";
  if (!workPartsKey.startsWith(prefix)) return null;
  try {
    const parsed: unknown = JSON.parse(workPartsKey.slice(prefix.length));
    const id = Array.isArray(parsed) ? parsed[1] : null;
    return typeof id === "string" && id !== "" ? id : null;
  } catch {
    return null;
  }
}

/** How many old browser notes are longer than the plan keeps (they are cut on the move; the browser copy stays). */
export function countCutNotes(storage: NoteStorage | null, workId: string): number {
  try {
    const raw = storage?.getItem(noteStorageKey(workId));
    if (!raw) return 0;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return 0;
    return Object.values(parsed).filter((v) => typeof v === "string" && Array.from(v).length > MAX_NOTE_LENGTH).length;
  } catch {
    return 0;
  }
}

const nameId = (name: string) => name.normalize("NFC").toLocaleLowerCase("hr");
export const termId = (t: PlanTerm) => nameId(t.term);
/** Whether two entries say the same (spelling, kind, meaning and other names, in order). */
export const sameTermEntry = (a: PlanTerm | undefined, b: PlanTerm | undefined) =>
  a?.term === b?.term && a?.definition === b?.definition && a?.kind === b?.kind && (a?.aliases ?? []).join("\n") === (b?.aliases ?? []).join("\n");
/** The other names as the student types them: separated by commas, blanks left out. */
export function aliasesFromText(text: string): string[] {
  return text.split(",").map((a) => a.trim()).filter((a) => a !== "");
}

/** Whether two plans are the same as the server keeps them (order of purposes and terms aside). */
export function samePlan(a: DraftPlan, b: DraftPlan): boolean {
  const key = (p: DraftPlan) => {
    const body = planBody(p);
    return JSON.stringify([body.question, body.purposes.map((x) => [x.nodeId, x.purpose]).sort(), body.terms.map((x) => [x.term, x.kind, x.definition, ...(x.aliases ?? [])]).sort()]);
  };
  return key(a) === key(b);
}

/**
 * Three-way merge for a plan open in two tabs or on two devices: what this view changed since `base` (the plan it
 * last read or wrote) goes over `server` (the plan there now); everything this view did not touch stays the server's,
 * so a newer question, purpose or term saved elsewhere is never written back to its older value.
 */
export function mergePlan(base: DraftPlan, local: DraftPlan, server: DraftPlan): DraftPlan {
  const question = local.question === base.question ? server.question : local.question;
  const purposes: Record<string, string> = { ...server.purposes };
  for (const k of new Set([...Object.keys(base.purposes), ...Object.keys(local.purposes)])) {
    if (local.purposes[k] === base.purposes[k]) continue;
    if (local.purposes[k] === undefined) delete purposes[k];
    else purposes[k] = local.purposes[k]!;
  }
  const before = new Map(base.terms.map((t) => [termId(t), t]));
  const now = new Map(local.terms.map((t) => [termId(t), t]));
  const terms = new Map(server.terms.map((t) => [termId(t), t]));
  for (const k of new Set([...before.keys(), ...now.keys()])) {
    const b = before.get(k);
    const l = now.get(k);
    if (sameTermEntry(b, l)) continue;
    if (l === undefined) terms.delete(k);
    else terms.set(k, l);
  }
  return { question, purposes, terms: [...terms.values()] };
}

/**
 * Old browser notes split for the move into the plan: at most the server's 200 move (chapters still in the work
 * first), the rest is `left` and is shown, never dropped silently; the browser copy of every note stays.
 */
export function splitOldNotes(notes: ChapterNotes, liveKeys: readonly string[]): { moved: ChapterNotes; left: [string, string][] } {
  const live = new Set(liveKeys);
  const all = Object.entries(notes).filter(([k]) => BLOCK_ID.test(k));
  const ordered = [...all.filter(([k]) => live.has(k)), ...all.filter(([k]) => !live.has(k))];
  return { moved: Object.fromEntries(ordered.slice(0, MAX_PLAN_ITEMS)), left: ordered.slice(MAX_PLAN_ITEMS) };
}

/** A plan read back from this browser's session copy; anything malformed is null. */
export function planFromStore(value: unknown): DraftPlan | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as { question?: unknown; purposes?: unknown; terms?: unknown };
  if (!(v.question === null || typeof v.question === "string")) return null;
  if (typeof v.purposes !== "object" || v.purposes === null || Array.isArray(v.purposes) || !Array.isArray(v.terms)) return null;
  const purposes: Record<string, string> = {};
  for (const [k, p] of Object.entries(v.purposes)) if (typeof p === "string") purposes[k] = p;
  const terms = planFromServer({ terms: v.terms }).terms;
  return { question: v.question, purposes, terms };
}
