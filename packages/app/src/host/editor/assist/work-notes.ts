// WEB-2128: what the student keeps beside the work for the writing help: the
// question of the work, chosen roles, own chapter goals, plans, tasks, the
// place where they stopped and a message to themselves. It is the student's
// alone: it never enters the document, the export or a submission. Keyed by
// work id and heading block id, in the browser, like the notes of the Draft
// panel. No server route exists for it (open item in the PR).
import { isRole, type Roles } from "./advice";
import type { RoleKey } from "./messages.hr";

export type NoteStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const LIMITS = { thesis: 600, line: 160, plan: 12, todos: 30, note: 400 } as const;

export type Todo = { readonly id: string; readonly text: string; readonly done: boolean };

export type WorkNotes = {
  readonly thesis: string;
  readonly roles: Roles;
  readonly targets: Readonly<Record<string, number>>;
  readonly plans: Readonly<Record<string, readonly string[]>>;
  readonly todos: Readonly<Record<string, readonly Todo[]>>;
  /** Questions for the next consultation, collected beside a chapter while writing ("Priprema za konzultacije" lists them). */
  readonly questions: Readonly<Record<string, readonly Todo[]>>;
  /** "Kako pisati": the points of the chapter's guidance the student has ticked, by point id. */
  readonly covered: Readonly<Record<string, readonly string[]>>;
  readonly lastChapterId: string | null;
  readonly selfNote: string;
};

export const EMPTY_NOTES: WorkNotes = { thesis: "", roles: {}, targets: {}, plans: {}, todos: {}, questions: {}, covered: {}, lastChapterId: null, selfNote: "" };

export const notesKey = (workId: string) => `ductura.writing-help.${workId}`;

/** The cards' own fields (stopping place, message to self, goals) live under this key, apart from `notesKey` (see LeftSectionsHost). */
export const cardsKey = (workId: string) => `${notesKey(workId)}.cards`;

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/gu;
export const clean = (text: string, max: number) => text.replace(CONTROL, "").slice(0, max);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function itemsOf(value: unknown): Record<string, Todo[]> {
  const items: Record<string, Todo[]> = {};
  if (!isRecord(value)) return items;
  for (const [k, v] of Object.entries(value)) {
    if (!Array.isArray(v)) continue;
    items[k] = v.flatMap((x) => (isRecord(x) && typeof x.id === "string" && typeof x.text === "string" && x.text.trim() !== "" ? [{ id: x.id.slice(0, 40), text: clean(x.text, LIMITS.line), done: x.done === true }] : [])).slice(0, LIMITS.todos);
  }
  return items;
}

/** Anything malformed is dropped field by field; a broken store never breaks the editor. */
export function parseNotes(raw: string | null | undefined): WorkNotes {
  if (!raw) return EMPTY_NOTES;
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return EMPTY_NOTES; }
  if (!isRecord(value)) return EMPTY_NOTES;
  const roles: Record<string, RoleKey> = {};
  if (isRecord(value.roles)) for (const [k, v] of Object.entries(value.roles)) if (isRole(v)) roles[k] = v;
  const targets: Record<string, number> = {};
  if (isRecord(value.targets)) for (const [k, v] of Object.entries(value.targets)) if (typeof v === "number" && Number.isSafeInteger(v) && v >= 0) targets[k] = v;
  const plans: Record<string, string[]> = {};
  if (isRecord(value.plans)) for (const [k, v] of Object.entries(value.plans)) if (Array.isArray(v)) plans[k] = v.filter((x): x is string => typeof x === "string").map((x) => clean(x, LIMITS.line)).filter((x) => x.trim() !== "").slice(0, LIMITS.plan);
  const todos = itemsOf(value.todos);
  const questions = itemsOf(value.questions);
  const covered: Record<string, string[]> = {};
  if (isRecord(value.covered)) for (const [k, v] of Object.entries(value.covered)) if (Array.isArray(v)) covered[k] = v.filter((x): x is string => typeof x === "string").map((x) => clean(x, 40)).slice(0, LIMITS.plan);
  return {
    thesis: typeof value.thesis === "string" ? clean(value.thesis, LIMITS.thesis) : "",
    roles, targets, plans, todos, questions, covered,
    lastChapterId: typeof value.lastChapterId === "string" ? value.lastChapterId : null,
    selfNote: typeof value.selfNote === "string" ? clean(value.selfNote, LIMITS.note) : "",
  };
}

export function loadNotes(storage: NoteStorage | null, workId: string): WorkNotes {
  try { return parseNotes(storage?.getItem(notesKey(workId))); } catch { return EMPTY_NOTES; }
}

export function saveNotes(storage: NoteStorage | null, workId: string, notes: WorkNotes): boolean {
  try {
    storage?.setItem(notesKey(workId), JSON.stringify(notes));
    return storage != null;
  } catch { return false; }
}

/** Entries of chapters that no longer exist are dropped. */
export function pruneNotes(notes: WorkNotes, liveIds: readonly string[]): WorkNotes {
  const live = new Set(liveIds);
  const keep = <T>(record: Readonly<Record<string, T>>) => Object.fromEntries(Object.entries(record).filter(([k]) => live.has(k)));
  return { ...notes, roles: keep(notes.roles) as Roles, targets: keep(notes.targets), plans: keep(notes.plans), todos: keep(notes.todos), questions: keep(notes.questions), covered: keep(notes.covered), lastChapterId: notes.lastChapterId && live.has(notes.lastChapterId) ? notes.lastChapterId : null };
}

export const withThesis = (n: WorkNotes, text: string): WorkNotes => ({ ...n, thesis: clean(text, LIMITS.thesis) });
export const withRole = (n: WorkNotes, id: string, role: RoleKey): WorkNotes => ({ ...n, roles: { ...n.roles, [id]: role } });
export const withTargets = (n: WorkNotes, targets: Readonly<Record<string, number>>): WorkNotes => ({ ...n, targets });
export const withSelfNote = (n: WorkNotes, text: string): WorkNotes => ({ ...n, selfNote: clean(text, LIMITS.note) });
export const withLast = (n: WorkNotes, id: string | null): WorkNotes => (n.lastChapterId === id ? n : { ...n, lastChapterId: id });

export function withPlan(n: WorkNotes, id: string, multiline: string): WorkNotes {
  const lines = multiline.split("\n").map((l) => clean(l, LIMITS.line).trim()).filter((l) => l !== "").slice(0, LIMITS.plan);
  const plans = { ...n.plans };
  if (lines.length === 0) delete plans[id]; else plans[id] = lines;
  return { ...n, plans };
}

export function withTodoAdded(n: WorkNotes, id: string, text: string, newId: string): WorkNotes {
  const t = clean(text, LIMITS.line).trim();
  const current = n.todos[id] ?? [];
  if (t === "" || current.length >= LIMITS.todos) return n;
  return { ...n, todos: { ...n.todos, [id]: [...current, { id: newId, text: t, done: false }] } };
}

export function withTodoDone(n: WorkNotes, id: string, todoId: string, done: boolean): WorkNotes {
  return { ...n, todos: { ...n.todos, [id]: (n.todos[id] ?? []).map((x) => (x.id === todoId ? { ...x, done } : x)) } };
}

export function withTodoRemoved(n: WorkNotes, id: string, todoId: string): WorkNotes {
  return { ...n, todos: { ...n.todos, [id]: (n.todos[id] ?? []).filter((x) => x.id !== todoId) } };
}

export function withQuestionAdded(n: WorkNotes, id: string, text: string, newId: string): WorkNotes {
  const t = clean(text, LIMITS.line).trim();
  const current = n.questions[id] ?? [];
  if (t === "" || current.length >= LIMITS.todos) return n;
  return { ...n, questions: { ...n.questions, [id]: [...current, { id: newId, text: t, done: false }] } };
}

export function withQuestionRemoved(n: WorkNotes, id: string, questionId: string): WorkNotes {
  return { ...n, questions: { ...n.questions, [id]: (n.questions[id] ?? []).filter((x) => x.id !== questionId) } };
}

/** Where a question goes that belongs to the whole work and to no chapter. */
export const OWN_QUESTIONS = "rad";

/** Every collected question in one list, as the preparation for the consultation takes them. */
export const allQuestions = (n: WorkNotes): string[] => Object.values(n.questions).flatMap((list) => list.map((x) => x.text));

export function withCovered(n: WorkNotes, id: string, point: string, on: boolean): WorkNotes {
  const rest = (n.covered[id] ?? []).filter((x) => x !== point);
  return { ...n, covered: { ...n.covered, [id]: on ? [...rest, point] : rest } };
}

export const openTodos = (n: WorkNotes, id: string) => (n.todos[id] ?? []).filter((x) => !x.done);

/** A plan item counts as "in the text" when half of its stems (>= 5 letters) occur there (plus.js; only from 150 words on). */
export function planItemInText(item: string, chapterText: string, normalize: (s: string) => string): boolean {
  const stems = normalize(item).split(/[^a-z0-9]+/u).filter((w) => w.length >= 5).map((w) => w.slice(0, 5));
  if (stems.length === 0) return false;
  const text = normalize(chapterText);
  return stems.filter((s) => text.includes(s)).length >= stems.length / 2;
}

/** The message to self as the cards keep it; "" when there is none. */
export function loadSelfNote(storage: NoteStorage | null, workId: string): string {
  try { return parseNotes(storage?.getItem(cardsKey(workId))).selfNote; } catch { return ""; }
}

/** Writes the message to self into the cards' own record, leaving its other fields as they are (the same shape LeftSectionsHost writes). */
export function saveSelfNote(storage: NoteStorage | null, workId: string, text: string): boolean {
  try {
    const own = parseNotes(storage?.getItem(cardsKey(workId)));
    const next = withSelfNote(own, text);
    storage?.setItem(cardsKey(workId), JSON.stringify({ ...EMPTY_NOTES, lastChapterId: next.lastChapterId, selfNote: next.selfNote, targets: next.targets }));
    return storage != null;
  } catch { return false; }
}

/** This device's storage, or null where the browser refuses it. */
export function noteStorage(): NoteStorage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}
