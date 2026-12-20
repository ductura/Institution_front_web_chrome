// RUBRIKA-STATISTIKA-LOGIKA: pure rules for the teacher's per-criterion statistics and the record of rubric changes.
// The server counts (teacher.assignment-rubric-stats.get); this joins the counts with the current rubric's titles
// and turns the change record (teacher.assignment-rubric-changes.get) into plain rows. Levels have no points:
// nothing is averaged or graded, only criteria are ordered, never students, no AI share and no detector. No network call.
import type { Rubric } from "../rubric/rubric-model";

export type StatsBody = {
  readonly version: number;
  readonly criteria: readonly { readonly criterionId: string; readonly levelLow: number; readonly levelMiddle: number; readonly levelHigh: number; readonly works: number }[];
};
export type ChangeBody = {
  readonly id: string;
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly changedAt: string;
  readonly added: readonly string[];
  readonly removed: readonly string[];
  readonly reworded: readonly string[];
  readonly carriedMarks: number;
  readonly droppedMarks: number;
};

export type CriterionStat = {
  readonly criterionId: string;
  readonly title: string;
  /** Works per level in the rubric's order: first (lowest), middle, last. */
  readonly levels: readonly [number, number, number];
  readonly marked: number;
  readonly notMarked: number;
};
export type StatsView = {
  readonly version: number;
  readonly criteria: readonly CriterionStat[];
  /** Criteria with the most works at the first level; empty when none is there, more than one on a tie. */
  readonly weakest: readonly CriterionStat[];
  /** The statistics were counted against another rubric version than the one the teacher reads: show it, do not mix. */
  readonly staleVersion: boolean;
};

const n = (v: number): number => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Counts follow the current rubric's order. A criterion the server does not count shows zeros; a counted id the rubric does not have is left out. */
export function statsView(rubric: Rubric, rubricVersion: number, stats: StatsBody): StatsView {
  const byId = new Map(stats.criteria.map((c) => [c.criterionId, c]));
  const criteria = rubric.map((c): CriterionStat => {
    const s = byId.get(c.id);
    const levels: [number, number, number] = s ? [n(s.levelLow), n(s.levelMiddle), n(s.levelHigh)] : [0, 0, 0];
    const marked = levels[0] + levels[1] + levels[2];
    return { criterionId: c.id, title: c.title, levels, marked, notMarked: s ? Math.max(0, n(s.works) - marked) : 0 };
  });
  const most = Math.max(0, ...criteria.map((c) => c.levels[0]));
  return { version: stats.version, criteria, weakest: most === 0 ? [] : criteria.filter((c) => c.levels[0] === most), staleVersion: stats.version !== rubricVersion };
}

export type ChangeRow = {
  readonly id: string;
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly changedAt: string;
  readonly added: readonly string[];
  readonly removed: readonly string[];
  readonly reworded: readonly string[];
  readonly carriedMarks: number;
  readonly droppedMarks: number;
  /** Nothing in the record changes a criterion: only the marks moved. */
  readonly onlyMarks: boolean;
};

/** Newest change first (by version, then time). A criterion id is named by its current title; a removed or unknown one by `unknownTitle`. */
export function changeFlow(rubric: Rubric, changes: readonly ChangeBody[], unknownTitle: string): readonly ChangeRow[] {
  const titles = new Map(rubric.map((c) => [c.id, c.title]));
  const name = (ids: readonly string[]) => ids.map((id) => (titles.get(id) ?? "").trim() || unknownTitle);
  return [...changes]
    .sort((a, b) => b.toVersion - a.toVersion || b.changedAt.localeCompare(a.changedAt))
    .map((c) => ({
      id: c.id, fromVersion: c.fromVersion, toVersion: c.toVersion, changedAt: c.changedAt,
      added: name(c.added), removed: c.removed.map(() => unknownTitle), reworded: name(c.reworded),
      carriedMarks: n(c.carriedMarks), droppedMarks: n(c.droppedMarks),
      onlyMarks: c.added.length + c.removed.length + c.reworded.length === 0,
    }));
}

/** Marks a change dropped in total: what the teacher should know before saving another change. */
export function droppedTotal(changes: readonly ChangeBody[]): number {
  return changes.reduce((sum, c) => sum + n(c.droppedMarks), 0);
}
