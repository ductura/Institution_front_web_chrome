/**
 * STU-PLAN-WEB: "Moj plan" kept on the server (student.assignment-plan.get/put, SRV-STU-PLAN) instead of this
 * browser's localStorage, shared by every card and the week of one page. Each change is an edit of the plan as the
 * server keeps it: the whole list goes up with the version it was made on, and a 409 (another tab or device wrote
 * first) reads the plan again and makes the same edit once more on that copy. A plan that cannot be saved stays on
 * the page as "unsaved" and the next change tries again. Steps saved in this browser before the move go up once,
 * into an empty plan, and leave the browser. The plan never moves a deadline and says nothing of the submission.
 */
import { pagePerson, subscribePagePerson } from "../../../../../../src/client/page-person.ts";
import { createApi } from "../../../../../../src/client/api.ts";
import { addStep, isPlanDay, loadSteps, MAX_STEP_LENGTH, MAX_STEPS, planKey, setDay, type Step } from "./plan";

type Api = ReturnType<typeof createApi>;
type Plan = { readonly steps: readonly Step[]; readonly version: string };

/** ready: as the server keeps it; unsaved: the page holds changes the server did not take; unavailable: not read. */
export type PlanStatus = "loading" | "ready" | "unsaved" | "unavailable";
export type PlanSnapshot = { readonly steps: readonly Step[]; readonly status: PlanStatus };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Only an assignment has a plan on the server; any other id keeps the steps on this page alone. */
export const isPlanTask = (taskId: string): boolean => UUID.test(taskId);

/** The server's own step id rule. */
const STEP_ID = /^[A-Za-z0-9_-]{1,32}$/;
// Control and bidirectional characters, which the server refuses in a step's text.
const REFUSED = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/** A step as the server takes it: plain text, a valid id, a real day; null when nothing of it is left. */
function wireStep(step: Step): Step | null {
  const text = step.text.replace(REFUSED, " ").trim().slice(0, MAX_STEP_LENGTH).trim();
  if (text === "" || !STEP_ID.test(step.id)) return null;
  return isPlanDay(step.day) ? { id: step.id, text, done: step.done, day: step.day } : { id: step.id, text, done: step.done };
}

/** The list as sent: refused steps dropped, a repeated id kept once, at most MAX_STEPS. */
export function wireSteps(steps: readonly Step[]): Step[] {
  const seen = new Set<string>();
  const out: Step[] = [];
  for (const step of steps) {
    const clean = wireStep(step);
    if (clean === null || seen.has(clean.id)) continue;
    seen.add(clean.id);
    out.push(clean);
    if (out.length >= MAX_STEPS) break;
  }
  return out;
}

let client: Api | null = null;
let owner = pagePerson;
const api = (): Api => (client ??= createApi());

type Entry = {
  readonly person: string | null;
  snap: PlanSnapshot;
  server: Plan | null;
  /** The page's changes failed to save: keep the original base for a three-way merge. */
  dirty: boolean;
  base: readonly Step[] | null;
  /** A failed response may still mean the server accepted the last list. */
  uncertain?: { sent: readonly Step[]; local: readonly Step[] };
  reading: Promise<void> | null;
  queue: Promise<void>;
  pending: number;
  readonly listeners: Set<() => void>;
};

const EMPTY: PlanSnapshot = { steps: [], status: "loading" };
const entries = new Map<string, Entry>();

function entry(taskId: string): Entry {
  let found = entries.get(taskId);
  const person = owner();
  if (!found || found.person !== person) {
    found = { person, snap: isPlanTask(taskId) ? EMPTY : { steps: [], status: "unavailable" }, server: null, dirty: false, base: null, reading: null, queue: Promise.resolve(), pending: 0, listeners: new Set() };
    entries.set(taskId, found);
  }
  return found;
}

function show(e: Entry, snap: PlanSnapshot): void {
  e.snap = snap;
  for (const listener of [...e.listeners]) listener();
}

/** After the last write in flight: the server's list, or the page's when it could not be saved. */
function settle(e: Entry): void {
  if (e.pending > 0) return;
  if (e.dirty) show(e, { steps: e.snap.steps, status: "unsaved" });
  else if (e.server) show(e, { steps: e.server.steps, status: "ready" });
}

type Read = { kind: "ok"; plan: Plan } | { kind: "failed" };
type Write = { kind: "ok"; plan: Plan } | { kind: "conflict" } | { kind: "failed" };

async function getPlan(taskId: string): Promise<Read> {
  try {
    const result = await api()("student.assignment-plan.get", { params: { assignmentId: taskId }, query: undefined, body: undefined });
    if (!result.ok) return { kind: "failed" };
    return { kind: "ok", plan: { steps: wireSteps(result.body.steps), version: result.body.stateVersion } };
  } catch {
    return { kind: "failed" };
  }
}

function current(taskId: string, e: Entry): boolean {
  return e.person !== null && e.person === owner() && entries.get(taskId) === e;
}

// A different tab can change the session cookie while this page is offline.
async function confirmed(taskId: string, e: Entry): Promise<boolean> {
  if (!current(taskId, e)) return false;
  try {
    const me = await api()("profile.me.get", { params: undefined, query: undefined, body: undefined });
    return me.ok && me.body.journalScope === e.person && current(taskId, e);
  } catch { return false; }
}

async function putPlan(taskId: string, e: Entry, expected: string, steps: readonly Step[]): Promise<Write> {
  try {
    if (!current(taskId, e)) return { kind: "failed" };
    const result = await api()("student.assignment-plan.put", {
      params: { assignmentId: taskId }, query: undefined, body: { expectedStateVersion: expected, steps: wireSteps(steps) },
    });
    if (result.ok) return { kind: "ok", plan: { steps: wireSteps(result.body.steps), version: result.body.stateVersion } };
    return result.status === 409 ? { kind: "conflict" } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

/** Steps this browser kept before the move; they go up once, into a plan never written. */
function legacySteps(taskId: string): Step[] {
  try {
    if (window.localStorage.getItem(planKey(taskId)) === null) return [];
  } catch {
    return [];
  }
  return wireSteps(loadSteps(taskId));
}

function forgetLegacy(taskId: string): void {
  try {
    window.localStorage.removeItem(planKey(taskId));
  } catch {
    // A blocked store has nothing to forget.
  }
}

async function readNow(taskId: string, e: Entry): Promise<void> {
  const read = await getPlan(taskId);
  if (read.kind === "failed") {
    if (e.server === null && e.pending === 0) show(e, { steps: e.snap.steps, status: "unavailable" });
    return;
  }
  e.server = read.plan;
  const legacy = read.plan.version === "0" && read.plan.steps.length === 0 ? legacySteps(taskId) : [];
  if (legacy.length > 0) {
    const moved = await confirmed(taskId, e) ? await putPlan(taskId, e, "0", legacy) : { kind: "failed" as const };
    if (moved.kind === "ok") {
      e.server = moved.plan;
      forgetLegacy(taskId);
    } else if (moved.kind === "conflict") {
      // Another tab moved them (or wrote) first: its plan is the one kept.
      const again = await getPlan(taskId);
      if (again.kind === "ok") e.server = again.plan;
      if (again.kind === "ok" && JSON.stringify(again.plan.steps) === JSON.stringify(legacy)) forgetLegacy(taskId);
    } else if (e.pending === 0) {
      e.base = [];
      e.dirty = true;
      show(e, { steps: legacy, status: "unsaved" });
      return;
    }
  }
  settle(e);
}

/** Reads the plan once per page (again after a failed read); nothing for an id that is not an assignment. */
function ensure(taskId: string): Promise<void> {
  const e = entry(taskId);
  if (!isPlanTask(taskId)) return Promise.resolve();
  if (e.reading) return e.reading;
  if (e.dirty) return Promise.resolve();
  if (e.server && e.snap.status !== "unavailable") return Promise.resolve();
  e.reading = readNow(taskId, e).finally(() => { e.reading = null; });
  return e.reading;
}

/** Reads again what the server keeps, unless this page is still writing it (the window came back into focus). */
export function refreshPlan(taskId: string): Promise<void> {
  const e = entry(taskId);
  if (!isPlanTask(taskId) || e.pending > 0 || e.dirty || e.reading) return e.reading ?? Promise.resolve();
  e.reading = readNow(taskId, e).finally(() => { e.reading = null; });
  return e.reading;
}

export function subscribePlan(taskId: string, listener: () => void): () => void {
  let e = entry(taskId);
  e.listeners.add(listener);
  void ensure(taskId);
  const unsubscribe = subscribePagePerson(() => {
    e.listeners.delete(listener);
    e = entry(taskId);
    e.listeners.add(listener);
    listener();
    void ensure(taskId);
  });
  const reconnect = () => { void retryPlan(taskId); };
  if (typeof window !== "undefined") window.addEventListener("online", reconnect);
  return () => {
    unsubscribe();
    e.listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("online", reconnect);
  };
}

export const planSnapshot = (taskId: string): PlanSnapshot => entry(taskId).snap;
/** Before mount and on the server: no steps, so the markup of both renders agrees. */
export const serverPlanSnapshot = (): PlanSnapshot => EMPTY;

/** Preserve unrelated edits (including the other field of a step). Leave an
 * ambiguous deletion, id collision or full list unsaved instead of overwriting it. */
function reconcile(base: readonly Step[], local: readonly Step[], remote: readonly Step[]): Step[] | null {
  const result = [...remote];
  for (const old of base) {
    const next = local.find(s => s.id === old.id);
    const index = result.findIndex(s => s.id === old.id);
    const current = result[index];
    if (!next) {
      if (!current) continue;
      if (current.text !== old.text || current.done !== old.done || current.day !== old.day) return null;
      result.splice(index, 1);
      continue;
    }
    if (next.day === old.day && next.done === old.done && next.text === old.text) continue;
    if (!current || current.text !== old.text || next.text !== old.text) return null;
    if (next.day !== old.day && current.day !== old.day && current.day !== next.day) return null;
    const day = next.day === old.day ? current.day : next.day;
    const done = next.done === old.done ? current.done : next.done;
    result[index] = { id: old.id, text: old.text, done, ...(day ? { day } : {}) };
  }
  for (const step of local) {
    if (base.some(s => s.id === step.id)) continue;
    const other = result.find(s => s.id === step.id);
    if (!other) result.push(step);
    else if (other.text !== step.text || other.done !== step.done || other.day !== step.day) return null;
  }
  return result.length > MAX_STEPS ? null : result;
}

async function commit(taskId: string, e: Entry, before: readonly Step[], after: readonly Step[]): Promise<void> {
  if (!isPlanTask(taskId)) return;
  if (e.reading) await e.reading;
  const retry = e.dirty;
  e.base ??= before;
  e.dirty = true;
  if (!await confirmed(taskId, e)) return;
  if (!e.server || retry) {
    const read = await getPlan(taskId);
    if (read.kind === "failed") return;
    // A lost response followed by an undo must not silently restore the undone step.
    // Rebase on the local edit, not the merged list, to keep unrelated remote additions.
    if (e.uncertain && e.server?.version !== read.plan.version) {
      const { sent, local } = e.uncertain;
      // Only compare ids affected by this edit. Other devices can add steps
      // between an accepted write and the retry. Never undo their additions.
      const at = (steps: readonly Step[], id: string) => JSON.stringify(steps.find(step => step.id === id));
      const base = e.base;
      const ids = [...new Set([...base, ...local].map(step => step.id))];
      const touched = ids.filter(id => at(base, id) !== at(local, id));
      if (touched.every(id => at(sent, id) === at(read.plan.steps, id))) e.base = local;
      else if (touched.some(id => at(local, id) !== at(after, id) && at(base, id) !== at(read.plan.steps, id))) return;
    }
    delete e.uncertain;
    e.server = read.plan;
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const desired = reconcile(e.base, after, e.server.steps);
    if (!desired) return;
    const written = await putPlan(taskId, e, e.server.version, desired);
    if (written.kind === "ok") {
      e.server = written.plan;
      e.dirty = false;
      e.base = null;
      return;
    }
    if (written.kind === "failed") {
      e.uncertain = { sent: desired, local: after };
      return;
    }
    if (attempt > 0) return;
    const read = await getPlan(taskId);
    if (read.kind === "failed") return;
    e.server = read.plan;
  }
}

/** Reuse the same serial queue on reconnect, including when a failed PUT is still settling. */
export async function retryPlan(taskId: string): Promise<void> {
  const e = entry(taskId);
  await e.queue;
  if (e.pending || entries.get(taskId) !== e || !isPlanTask(taskId)) return;
  if (e.dirty) await changePlan(taskId, steps => steps);
  else if (e.snap.status === "unavailable") await refreshPlan(taskId);
}

/**
 * Makes one edit: shown at once on the page, then written on the plan as the server keeps it. Writes of one plan go
 * one after another, so a quick second edit never meets this page's own first one as a conflict.
 */
export function changePlan(taskId: string, edit: (steps: Step[]) => Step[]): Promise<void> {
  const e = entry(taskId);
  const before = e.snap.steps;
  const after = wireSteps(edit([...before]));
  show(e, { steps: after, status: e.snap.status });
  e.pending += 1;
  e.queue = e.queue.then(() => commit(taskId, e, before, after)).finally(() => {
    e.pending -= 1;
    if (!isPlanTask(taskId)) {
      if (e.pending === 0) show(e, { steps: e.snap.steps, status: "unsaved" });
      return;
    }
    settle(e);
  });
  return e.queue;
}

/** The automatic plan: worked backwards from the deadline (an extension when there is one) and a word goal. */
export type Suggestion =
  | { readonly kind: "planned"; readonly steps: readonly { readonly day: string; readonly words: number }[] }
  | { readonly kind: "deadline_passed" }
  | { readonly kind: "no_goal" }
  | { readonly kind: "unavailable" };

export async function readSuggestion(taskId: string, wordGoal?: number): Promise<Suggestion> {
  if (!isPlanTask(taskId)) return { kind: "unavailable" };
  const goal = wordGoal !== undefined && Number.isInteger(wordGoal) && wordGoal >= 1 && wordGoal <= 1_000_000 ? String(wordGoal) : undefined;
  try {
    const result = await api()("student.assignment-plan-suggestion.get", {
      params: { assignmentId: taskId }, query: goal === undefined ? {} : { wordGoal: goal }, body: undefined,
    });
    if (!result.ok) return { kind: "unavailable" };
    const body = result.body;
    if (body.status !== "planned") return { kind: body.status };
    return { kind: "planned", steps: body.steps.filter((step) => isPlanDay(step.day) && Number.isInteger(step.words) && step.words > 0) };
  } catch {
    return { kind: "unavailable" };
  }
}

/**
 * The suggested steps added after the student's own, each on its day: a step already in the plan with the same text
 * and day is not added twice, and the list never goes past MAX_STEPS. Nothing is replaced or removed.
 */
export function withSuggestion(steps: readonly Step[], suggested: readonly { day: string; words: number }[], text: (words: number) => string): Step[] {
  let out = [...steps];
  for (const { day, words } of suggested) {
    const label = text(words);
    if (out.some((step) => step.day === day && step.text === label)) continue;
    const added = addStep(out, label);
    if (added.length === out.length) break;
    const last = added[added.length - 1];
    out = last ? setDay(added, last.id, day) : added;
  }
  return out;
}

/** Test seam: the API the plans are read and written with (null: the real one), and every plan forgotten. */
export function setPlanClient(next: Api | null, person = pagePerson): void {
  client = next;
  owner = person;
}

export function forgetPlans(): void {
  entries.clear();
}
