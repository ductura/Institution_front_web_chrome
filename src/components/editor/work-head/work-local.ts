// ED-OGL-RAD: the logic of the sample's "Moj plan", "Zapisnici konzultacija", "Predlošci komentara" and "Izmjene i podrijetlo" windows
// (public/ogledni-rad: tools.js `planner`, app.js `storePlanner`, review.js `consultation`, model.js `presetTemplates` and `record`).
// Pure and kept on this device only, as the sample keeps it: the server has no field for any of it yet.

export type PlanTodo = { readonly name: string; readonly done: boolean };

/** `work.thesis`, `work.hypotheses`, `work.goal`, `work.personalDue`, `work.targets`, `work.milestones` and `work.todos` of the sample. */
export type LocalPlan = {
  readonly thesis: string;
  readonly hypotheses: string;
  /** Words a day; null until the student sets one. */
  readonly goal: number | null;
  readonly due: string;
  readonly targets: Readonly<Record<string, number>>;
  readonly milestones: Readonly<Record<string, string>>;
  readonly todos: readonly PlanTodo[];
};

export const EMPTY_PLAN: LocalPlan = { thesis: "", hypotheses: "", goal: null, due: "", targets: {}, milestones: {}, todos: [] };

export const MAX_DAILY_GOAL = 100_000;
const MAX_TEXT = 4000;
const MAX_TODOS = 200;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/u;

const text = (raw: unknown): string => (typeof raw === "string" ? raw.slice(0, MAX_TEXT) : "");

/** Reads a stored plan; anything unreadable falls back to an empty field, never to an error. */
export function parsePlan(raw: unknown): LocalPlan {
  if (typeof raw !== "object" || raw === null) return EMPTY_PLAN;
  const r = raw as Record<string, unknown>;
  const goal = typeof r.goal === "number" && Number.isInteger(r.goal) && r.goal >= 1 && r.goal <= MAX_DAILY_GOAL ? r.goal : null;
  const targets: Record<string, number> = {};
  if (typeof r.targets === "object" && r.targets !== null) {
    for (const [id, v] of Object.entries(r.targets)) if (typeof v === "number" && Number.isFinite(v) && v > 0) targets[id] = Math.round(v);
  }
  const milestones: Record<string, string> = {};
  if (typeof r.milestones === "object" && r.milestones !== null) {
    for (const [id, v] of Object.entries(r.milestones)) if (typeof v === "string" && ISO_DAY.test(v)) milestones[id] = v;
  }
  const todos = Array.isArray(r.todos)
    ? r.todos.flatMap((t): PlanTodo[] => {
      if (typeof t !== "object" || t === null) return [];
      const { name, done } = t as Record<string, unknown>;
      return typeof name === "string" && name.trim() ? [{ name: name.trim().slice(0, 300), done: done === true }] : [];
    }).slice(0, MAX_TODOS)
    : [];
  const due = typeof r.due === "string" && ISO_DAY.test(r.due) ? r.due : "";
  return { thesis: text(r.thesis), hypotheses: text(r.hypotheses), goal, due, targets, milestones, todos };
}

/** The sample's `newTodo` field: one task per line, trimmed, empty lines dropped. */
export function splitTodos(raw: string): PlanTodo[] {
  return raw.split("\n").map((n) => n.trim()).filter(Boolean).map((name) => ({ name: name.slice(0, 300), done: false }));
}

/** The sample's check of the daily goal: a whole number from 1 to 100 000. Returns the number, or null when it is not valid. */
export function validDailyGoal(raw: string): number | null {
  const n = Number(raw);
  return raw.trim() !== "" && Number.isInteger(n) && n >= 1 && n <= MAX_DAILY_GOAL ? n : null;
}

export type PlanForm = {
  readonly thesis: string;
  readonly hypotheses: string;
  readonly goal: string;
  readonly due: string;
  /** Per chapter id: the words wanted and the date, as typed. */
  readonly chapters: Readonly<Record<string, { readonly goal: string; readonly date: string }>>;
  /** The ticked state of the tasks already in the plan, in order. */
  readonly done: readonly boolean[];
  readonly newTodo: string;
};

/**
 * The sample's `storePlanner`: the plan the form makes, or null when the daily goal is not valid (the window then warns).
 * Chapter goals above zero and dates that are real days are kept, as in the sample; the rest is dropped.
 */
export function planFromForm(form: PlanForm, before: LocalPlan): LocalPlan | null {
  const goal = validDailyGoal(form.goal);
  if (goal === null) return null;
  const targets: Record<string, number> = {};
  const milestones: Record<string, string> = {};
  for (const [id, c] of Object.entries(form.chapters)) {
    const n = Number(c.goal);
    if (c.goal.trim() !== "" && Number.isFinite(n) && n > 0) targets[id] = Math.round(n);
    if (ISO_DAY.test(c.date)) milestones[id] = c.date;
  }
  const todos = [...before.todos.map((t, i) => ({ name: t.name, done: form.done[i] ?? t.done })), ...splitTodos(form.newTodo)].slice(0, MAX_TODOS);
  return { thesis: form.thesis.slice(0, MAX_TEXT), hypotheses: form.hypotheses.slice(0, MAX_TEXT), goal, due: ISO_DAY.test(form.due) ? form.due : "", targets, milestones, todos };
}

/** "Rok 3. 1. 2027." style date of an ISO day; the text itself when it is not one. */
export function dayLabel(iso: string): string {
  if (!ISO_DAY.test(iso)) return iso;
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("hr-HR");
}

// "Izmjene i podrijetlo": the sample's `work.diary` (model.js `record`): newest first, at most 100 lines.
export type DiaryLine = { readonly at: string; readonly text: string };
export const MAX_DIARY = 100;

export function parseDiary(raw: unknown): readonly DiaryLine[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((l): DiaryLine[] => {
    if (typeof l !== "object" || l === null) return [];
    const { at, text: t } = l as Record<string, unknown>;
    return typeof at === "string" && typeof t === "string" && t ? [{ at, text: t.slice(0, 300) }] : [];
  }).slice(0, MAX_DIARY);
}

/** Puts a line in front of the diary, keeping the newest `MAX_DIARY`. */
export function recordDiary(diary: readonly DiaryLine[], text: string, at: Date = new Date()): readonly DiaryLine[] {
  return [{ at: at.toISOString(), text }, ...diary].slice(0, MAX_DIARY);
}

/** "3. 1. 2027. 14:05" for a diary line's moment; the text itself when it is not a moment. */
export function stampLabel(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("hr-HR", { dateStyle: "short", timeStyle: "short" });
}

// "Zapisnici konzultacija": the notes of an agreement the mentor wrote (sample `work.minutes`). Read only for the student.
export type MinutesNote = { readonly date: string; readonly body: string; readonly due: string };

export function parseMinutes(raw: unknown): readonly MinutesNote[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((n): MinutesNote[] => {
    if (typeof n !== "object" || n === null) return [];
    const { date, body, due } = n as Record<string, unknown>;
    return typeof date === "string" && typeof body === "string" && body
      ? [{ date, body: body.slice(0, MAX_TEXT), due: typeof due === "string" ? due : "" }] : [];
  });
}

/** The sample's `presetTemplates` (model.js), word for word: examples of questions a mentor can put beside a paragraph. */
export const PRESET_TEMPLATES: readonly (readonly [string, string])[] = [
  ["Pojasni pojam", "Kako definiraš ovaj pojam i kako ga mjeriš u istraživanju?"],
  ["Navedi izvor", "Navedi izvor za ovu tvrdnju i označi stranicu."],
  ["Metoda", "Objasni zašto si odabrala ovu metodu."],
  ["Usporedba", "Navedi na koju se skupinu odnosi ovaj podatak."],
  ["Pohvala", "Primjer dobro povezuje teoriju s nalazom."],
];
