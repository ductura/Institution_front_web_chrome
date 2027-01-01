// WEB-V17-RUBRIC-FORM: the teacher's rubric of an assignment, as the form edits it.
// Limits mirror the contract `teacher.assignment-rubric.put` (up to 12 criteria, three levels each).
// OC-4: a criterion may carry a weight and points of its levels, kept as the teacher typed them. Nothing is summed.

export const MAX_CRITERIA = 12;
export const LEVEL_COUNT = 3;
export const MAX_TITLE = 120;
export const MAX_LABEL = 80;
export const MAX_DESCRIPTOR = 400;
const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;

export type RubricLevel = { readonly label: string; readonly descriptor: string };
export type RubricCriterion = {
  readonly id: string;
  readonly title: string;
  readonly levels: readonly [RubricLevel, RubricLevel, RubricLevel];
  /** OC-4: present while the teacher writes weights or points; "" is not filled in. */
  readonly weight?: string;
  readonly points?: readonly [string, string, string];
};
export type Rubric = readonly RubricCriterion[];

/** Where a problem sits: the criterion's index and the field ("title" or "label0".."label2"/"descriptor0".."descriptor2"), or the whole list. */
export type RubricErrors = { list?: "empty-title" | "too-many"; fields: Readonly<Record<string, "required" | "too-long" | "range">> };

export const emptyLevels = (): RubricCriterion["levels"] => [
  { label: "", descriptor: "" }, { label: "", descriptor: "" }, { label: "", descriptor: "" },
];

const noPoints = (): [string, string, string] => ["", "", ""];
export const usesWeights = (rubric: Rubric): boolean => rubric.some((c) => c.weight !== undefined);
export const usesPoints = (rubric: Rubric): boolean => rubric.some((c) => c.points !== undefined);

export function setWeightsOn(rubric: Rubric, on: boolean): Rubric {
  return rubric.map(({ weight, ...c }) => (on ? { ...c, weight: weight ?? "" } : c));
}
export function setPointsOn(rubric: Rubric, on: boolean): Rubric {
  return rubric.map(({ points, ...c }) => (on ? { ...c, points: points ?? noPoints() } : c));
}
export function setWeight(rubric: Rubric, index: number, weight: string): Rubric {
  return rubric.map((c, i) => (i === index ? { ...c, weight } : c));
}
export function setPoint(rubric: Rubric, index: number, level: number, value: string): Rubric {
  return rubric.map((c, i) => i !== index ? c : {
    ...c, points: (c.points ?? noPoints()).map((p, j) => (j === level ? value : p)) as [string, string, string],
  });
}

// The bounds of `teacher.assignment-rubric.put`: a whole weight 1 to 100, points 0 to 1000 with one decimal.
const weightOf = (text: string): number | null => (/^\d{1,3}$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= 100 ? Number(text) : null);
const pointOf = (text: string): number | null => {
  const plain = text.trim().replace(",", ".");
  return /^\d{1,4}(\.\d)?$/.test(plain) && Number(plain) <= 1000 ? Number(plain) : null;
};

export type ScaleEntry = { id: string; weight: number | null; points: number[] | null };

/** The PUT body's scale of a valid rubric: only the criteria that carry a number. */
export function toScale(rubric: Rubric): ScaleEntry[] {
  return rubric.flatMap((c) => {
    const weight = weightOf(c.weight ?? "");
    const filled = c.points?.map(pointOf) ?? [];
    const points = filled.length > 0 && filled.every((p) => p !== null) ? (filled as number[]) : null;
    return weight === null && points === null ? [] : [{ id: c.id, weight, points }];
  });
}

/** The stored scale written back into the form's criteria. */
export function withScale(rubric: Rubric, scale: readonly ScaleEntry[]): Rubric {
  const written = (n: number) => String(n).replace(".", ",");
  const weights = scale.some((e) => e.weight !== null), points = scale.some((e) => e.points !== null);
  return rubric.map((c) => {
    const entry = scale.find((e) => e.id === c.id);
    const [a, b, d] = entry?.points ?? [];
    return {
      ...c,
      ...(weights ? { weight: entry?.weight == null ? "" : written(entry.weight) } : {}),
      ...(points ? { points: (a === undefined || b === undefined || d === undefined ? noPoints() : [written(a), written(b), written(d)]) as [string, string, string] } : {}),
    };
  });
}

/** A new blank criterion with an id that no other criterion of the list uses. */
export function addCriterion(rubric: Rubric): Rubric {
  if (rubric.length >= MAX_CRITERIA) return rubric;
  const used = new Set(rubric.map((c) => c.id));
  let n = rubric.length + 1;
  while (used.has(`k${n}`)) n += 1;
  return [...rubric, {
    id: `k${n}`, title: "", levels: emptyLevels(),
    ...(usesWeights(rubric) ? { weight: "" } : {}), ...(usesPoints(rubric) ? { points: noPoints() } : {}),
  }];
}

export function removeCriterion(rubric: Rubric, index: number): Rubric {
  return rubric.filter((_, i) => i !== index);
}

export function setTitle(rubric: Rubric, index: number, title: string): Rubric {
  return rubric.map((c, i) => (i === index ? { ...c, title } : c));
}

export function setLevel(rubric: Rubric, index: number, level: number, patch: Partial<RubricLevel>): Rubric {
  return rubric.map((c, i) => i !== index ? c : {
    ...c,
    levels: c.levels.map((l, j) => (j === level ? { ...l, ...patch } : l)) as unknown as RubricCriterion["levels"],
  });
}

/** An empty rubric is valid: it means "no rubric", and students then see the default criteria. */
export function checkRubric(rubric: Rubric): RubricErrors {
  const fields: Record<string, "required" | "too-long" | "range"> = {};
  rubric.forEach((c, i) => {
    const title = c.title.trim();
    if (title === "") fields[`${i}.title`] = "required";
    else if (title.length > MAX_TITLE) fields[`${i}.title`] = "too-long";
    c.levels.forEach((l, j) => {
      const label = l.label.trim();
      if (label === "") fields[`${i}.label${j}`] = "required";
      else if (label.length > MAX_LABEL) fields[`${i}.label${j}`] = "too-long";
      if (l.descriptor.trim().length > MAX_DESCRIPTOR) fields[`${i}.descriptor${j}`] = "too-long";
    });
    if ((c.weight ?? "").trim() !== "" && weightOf(c.weight!) === null) fields[`${i}.weight`] = "range";
    // Points of a criterion are written for all three levels or for none.
    if (c.points?.some((p) => p.trim() !== "")) {
      c.points.forEach((p, j) => {
        if (p.trim() === "") fields[`${i}.point${j}`] = "required";
        else if (pointOf(p) === null) fields[`${i}.point${j}`] = "range";
      });
    }
  });
  return { ...(rubric.length > MAX_CRITERIA ? { list: "too-many" as const } : {}), fields };
}

export const rubricIsValid = (rubric: Rubric): boolean => {
  const e = checkRubric(rubric);
  return e.list === undefined && Object.keys(e.fields).length === 0 && rubric.every((c) => ID_PATTERN.test(c.id));
};

/** The PUT body's criteria: trimmed text, null when there is nothing to save (no rubric, or an invalid one). */
export function toCriteria(rubric: Rubric): { id: string; title: string; levels: { label: string; descriptor: string }[] }[] | null {
  if (rubric.length === 0 || !rubricIsValid(rubric)) return null;
  return rubric.map((c) => ({
    id: c.id, title: c.title.trim(),
    levels: c.levels.map((l) => ({ label: l.label.trim(), descriptor: l.descriptor.trim() })),
  }));
}
