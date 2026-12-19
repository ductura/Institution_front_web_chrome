import type { ApiResult, Input } from "@/client/api";

type GetOk = Extract<ApiResult<"teacher.course-passing-rules.get">, { ok: true }>;
export type PassingRules = NonNullable<GetOk["body"]["passingRules"]>;
export type RulesBody = Input<"teacher.course-passing-rules.put">["body"];
export type Unit = "points" | "percent";
export type Grade = "5" | "4" | "3" | "2" | "1" | "pass" | "fail";

export const MAX_ELEMENTS = 50;
export const MAX_BANDS = 7;
export const MAX_NAME = 200;
export const MAX_TEXT = 2000;
export const MAX_AMOUNT = 9999.99;
export const GRADES: readonly Grade[] = ["5", "4", "3", "2", "1", "pass", "fail"];

export const courseRulesPath = (courseId: string) => "/nastavnik/moji-kolegiji/" + encodeURIComponent(courseId) + "/kako-se-polaze";

export type ElementDraft = {
  readonly key: number; name: string; points: string; share: string; threshold: string;
  unit: "" | Unit; week: string; date: string;
};
export type BandDraft = { readonly key: number; grade: "" | Grade; minPoints: string };
export type RulesDraft = {
  elements: ElementDraft[]; passThreshold: string; passUnit: "" | Unit;
  signature: string; exam: string; validity: string; scale: BandDraft[];
};

export type ErrorCode =
  | "number" | "range" | "percentRange" | "decimals" | "week" | "date" | "nameLong" | "textLong" | "unitMissing"
  | "thresholdAbovePoints" | "shareSum" | "passAbovePoints" | "gradeMissing" | "gradeDuplicate" | "gradeKinds"
  | "scaleNotRising" | "passNotAboveFail" | "elementsMax" | "scaleMax";
/** Keys: `elements.<i>.<field>`, `elements`, `passThreshold`, `passUnit`, `signature`, `exam`, `validity`, `scale.<i>.<field>`, `scale`. */
export type Errors = Record<string, ErrorCode>;

let counter = 0;
const nextKey = () => ++counter;

export const emptyElement = (): ElementDraft => ({ key: nextKey(), name: "", points: "", share: "", threshold: "", unit: "", week: "", date: "" });
export const emptyBand = (): BandDraft => ({ key: nextKey(), grade: "", minPoints: "" });
export const emptyDraft = (): RulesDraft => ({
  elements: [], passThreshold: "", passUnit: "", signature: "", exam: "", validity: "", scale: [],
});

const text = (value: string | null) => value ?? "";
const amount = (value: number | null) => (value === null ? "" : String(value).replace(".", ","));

export function draftOf(rules: PassingRules | null): RulesDraft {
  if (rules === null) return emptyDraft();
  return {
    elements: rules.elements.map((e) => ({
      key: nextKey(), name: text(e.name), points: amount(e.points), share: amount(e.sharePercent),
      threshold: amount(e.threshold?.value ?? null), unit: e.threshold?.unit ?? "", week: e.week === null ? "" : String(e.week), date: text(e.date),
    })),
    passThreshold: amount(rules.passThreshold?.value ?? null), passUnit: rules.passThreshold?.unit ?? "",
    signature: text(rules.signatureCondition), exam: text(rules.examCondition), validity: text(rules.partialValidity),
    scale: rules.gradeScale.map((b) => ({ key: nextKey(), grade: b.grade, minPoints: amount(b.minPoints) })),
  };
}

type Parsed = { ok: true; value: number | null } | { ok: false; code: ErrorCode };

/** A decimal with a comma or a dot, at most two decimals; empty is "not stated". */
export function parseAmount(raw: string, max = MAX_AMOUNT): Parsed {
  const value = raw.trim();
  if (value === "") return { ok: true, value: null };
  if (!/^\d+(?:[.,]\d*)?$/.test(value)) return { ok: false, code: "number" };
  if (/[.,]\d{3,}/.test(value)) return { ok: false, code: "decimals" };
  const n = Number(value.replace(",", "."));
  if (!Number.isFinite(n) || n > max) return { ok: false, code: max === 100 ? "percentRange" : "range" };
  return { ok: true, value: n };
}

function parseWeek(raw: string): Parsed {
  const value = raw.trim();
  if (value === "") return { ok: true, value: null };
  const n = Number(value);
  return /^\d{1,2}$/.test(value) && n >= 1 && n <= 60 ? { ok: true, value: n } : { ok: false, code: "week" };
}

export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return y >= 2000 && y <= 2999 && date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const length = (value: string) => [...value.trim()].length;
const units = (value: string) => value.trim().length; // UTF-16 code units, as the contract counts them

/** The server's rules (is_course_passing_rules), checked before sending so each message stands by its field. */
export function validate(draft: RulesDraft): Errors {
  const errors: Errors = {};
  if (draft.elements.length > MAX_ELEMENTS) errors.elements = "elementsMax";
  let shareSum = 0, allShares = draft.elements.length > 0;
  let pointsSum = 0, allPoints = draft.elements.length > 0;
  draft.elements.forEach((e, i) => {
    const at = (field: string, code: ErrorCode) => { errors["elements." + i + "." + field] = code; };
    if (length(e.name) > MAX_NAME || units(e.name) > MAX_NAME) at("name", "nameLong");
    const points = parseAmount(e.points), share = parseAmount(e.share, 100), threshold = parseAmount(e.threshold), week = parseWeek(e.week);
    if (!points.ok) at("points", points.code);
    if (!share.ok) at("share", share.code);
    if (!threshold.ok) at("threshold", threshold.code);
    if (!week.ok) at("week", week.code);
    if (e.date !== "" && !validDate(e.date)) at("date", "date");
    if (threshold.ok && threshold.value !== null && e.unit === "") at("unit", "unitMissing");
    if (threshold.ok && threshold.value !== null && e.unit === "percent" && threshold.value > 100) at("threshold", "percentRange");
    if (e.unit === "points" && threshold.ok && threshold.value !== null && points.ok && points.value !== null && threshold.value > points.value) {
      at("threshold", "thresholdAbovePoints");
    }
    if (share.ok && share.value !== null) shareSum += share.value; else allShares = false;
    if (points.ok && points.value !== null) pointsSum += points.value; else allPoints = false;
  });
  if (allShares && Math.round(shareSum * 100) > 10000 && errors.elements === undefined) errors.elements = "shareSum";
  const pass = parseAmount(draft.passThreshold);
  if (!pass.ok) errors.passThreshold = pass.code;
  else if (pass.value !== null) {
    if (draft.passUnit === "") errors.passUnit = "unitMissing";
    else if (draft.passUnit === "percent" && pass.value > 100) errors.passThreshold = "percentRange";
    else if (draft.passUnit === "points" && allPoints && Math.round(pass.value * 100) > Math.round(pointsSum * 100)) errors.passThreshold = "passAbovePoints";
  }
  for (const [field, value] of [["signature", draft.signature], ["exam", draft.exam], ["validity", draft.validity]] as const) {
    if (length(value) > MAX_TEXT || units(value) > MAX_TEXT) errors[field] = "textLong";
  }
  if (draft.scale.length > MAX_BANDS) errors.scale = "scaleMax";
  const seen = new Set<string>();
  const numeric: { grade: number; points: number; index: number }[] = [];
  let kinds = 0, passPoints: number | null = null, failPoints: number | null = null;
  const kindSet = new Set<string>();
  draft.scale.forEach((b, i) => {
    const at = (field: string, code: ErrorCode) => { errors["scale." + i + "." + field] = code; };
    if (b.grade === "") at("grade", "gradeMissing");
    else {
      if (seen.has(b.grade)) at("grade", "gradeDuplicate");
      seen.add(b.grade);
      kindSet.add(b.grade === "pass" || b.grade === "fail" ? "pf" : "num");
    }
    const min = parseAmount(b.minPoints);
    if (!min.ok) { at("minPoints", min.code); return; }
    if (min.value === null) return;
    if (b.grade === "pass") passPoints = min.value;
    else if (b.grade === "fail") failPoints = min.value;
    else if (b.grade !== "") numeric.push({ grade: Number(b.grade), points: min.value, index: i });
  });
  kinds = kindSet.size;
  if (kinds > 1 && errors.scale === undefined) errors.scale = "gradeKinds";
  numeric.sort((a, b) => a.grade - b.grade);
  for (let i = 1; i < numeric.length; i++) {
    const better = numeric[i]!, worse = numeric[i - 1]!;
    if (better.points <= worse.points) errors["scale." + better.index + ".minPoints"] ??= "scaleNotRising";
  }
  if (passPoints !== null && failPoints !== null && passPoints <= failPoints) {
    const index = draft.scale.findIndex((b) => b.grade === "pass");
    errors["scale." + index + ".minPoints"] ??= "passNotAboveFail";
  }
  return errors;
}

const orNull = (value: string) => (value.trim() === "" ? null : value.trim());

/** The body of the PUT for a draft that passed `validate`; nothing entered gives the empty body, which removes the rules. */
export function bodyOf(draft: RulesDraft): RulesBody {
  const number = (raw: string) => {
    const parsed = parseAmount(raw);
    return parsed.ok ? parsed.value : null;
  };
  const threshold = number(draft.passThreshold);
  return {
    elements: draft.elements.map((e) => {
      const value = number(e.threshold);
      return {
        name: orNull(e.name), points: number(e.points), sharePercent: parseAmount(e.share, 100).ok ? number(e.share) : null,
        threshold: value, thresholdUnit: value === null ? null : e.unit === "" ? null : e.unit,
        week: e.week.trim() === "" ? null : Number(e.week), date: e.date === "" ? null : e.date,
      };
    }),
    passThreshold: threshold, passThresholdUnit: threshold === null || draft.passUnit === "" ? null : draft.passUnit,
    signatureCondition: orNull(draft.signature), examCondition: orNull(draft.exam), partialValidity: orNull(draft.validity),
    gradeScale: draft.scale.flatMap((b) => (b.grade === "" ? [] : [{ grade: b.grade, minPoints: number(b.minPoints) }])),
  };
}

export const isEmptyBody = (body: RulesBody) =>
  body.elements.length === 0 && body.passThreshold === null && body.signatureCondition === null
  && body.examCondition === null && body.partialValidity === null && body.gradeScale.length === 0;
