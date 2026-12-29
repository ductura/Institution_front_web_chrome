import type {
  CopilotRule,
  DisciplinePack,
  Keyword,
  MethodologyId,
  PilotDisciplineId,
  RulePredicate,
  ScientificAreaId,
  WritingPhase,
} from "./types";


export type Phase3Predicate =
  | { op: "all" | "any"; rules: Phase3Predicate[] }
  | { op: "not"; rule: Phase3Predicate }
  | { op: "contains_any_stem"; scope?: string; stems: string[] };

export interface Phase3Rule {
  id: string;
  version: string;
  kind: string;
  severity: CopilotRule["severity"];
  titleHr: string;
  messageHr: string;
  whyHr: string;
  action: string;
  phases?: WritingPhase[];
  methodologies?: MethodologyId[];
  workTypes?: string[];
  predicate: Phase3Predicate;
}

export interface Phase3Pack {
  schemaVersion?: string;
  id: string;
  area: ScientificAreaId;
  version: string;
  extends?: string;
  keywords?: { stem: string; weight: number; kind?: string }[];
  rules: Phase3Rule[];
}

const PILOT_DISCIPLINES: PilotDisciplineId[] = [
  "economics",
  "law",
  "psychology",
  "mechanical",
  "history",
  "computing",
];

const METHODOLOGY_PACKS: Record<string, MethodologyId> = {
  literature_review: "literature_review",
  survey_quantitative: "survey_quantitative",
  qualitative_interview: "qualitative_interview",
  engineering_design: "engineering_design",
};

const GENERIC_STEMS = new Set<string>();

const kw = (pairs: [string, number][]): Keyword[] =>
  pairs.map(([stem, weight]) => ({ stem, weight }));

export const DISCIPLINE_KEYWORDS: Record<PilotDisciplineId, Keyword[]> = { economics: [], law: [], psychology: [], mechanical: [], history: [], computing: [] };

export const METHODOLOGY_KEYWORDS: Partial<Record<MethodologyId, Keyword[]>> = {};

const METHODOLOGY_CARRIERS: Record<string, MethodologyId[]> = {
  general: ["case_study"],
  law: ["legal_analysis"],
  computing: ["software_artifact"],
};

export function adaptPredicate(p: Phase3Predicate): RulePredicate {
  switch (p.op) {
    case "all":
      return { all: p.rules.map(adaptPredicate) };
    case "any":
      return { any: p.rules.map(adaptPredicate) };
    case "not":
      return { not: adaptPredicate(p.rule) };
    case "contains_any_stem": {
      const terms = p.stems.map((stem) => ({ term: stem }));
      return terms.length === 1 ? terms[0]! : { any: terms };
    }
  }
}

function adaptKeywords(pack: Phase3Pack): Keyword[] {
  if ((PILOT_DISCIPLINES as string[]).includes(pack.id)) {
    return DISCIPLINE_KEYWORDS[pack.id as PilotDisciplineId];
  }
  if (pack.area === "general" || METHODOLOGY_PACKS[pack.id]) return [];
  return (pack.keywords ?? [])
    .filter((k) => !GENERIC_STEMS.has(k.stem))
    .map((k) => ({ stem: k.stem, weight: Math.min(k.weight, 2) }));
}

function adaptMethodologyKeywords(
  pack: Phase3Pack,
): DisciplinePack["methodologyKeywords"] {
  const carried = METHODOLOGY_PACKS[pack.id]
    ? [METHODOLOGY_PACKS[pack.id]!]
    : (METHODOLOGY_CARRIERS[pack.id] ?? []);
  if (carried.length === 0) return undefined;
  const out: Partial<Record<MethodologyId, Keyword[]>> = {};
  for (const m of carried) out[m] = METHODOLOGY_KEYWORDS[m];
  return out;
}

export function adaptPhase3Pack(pack: Phase3Pack): DisciplinePack {
  const methodology = METHODOLOGY_PACKS[pack.id];
  const discipline = (PILOT_DISCIPLINES as string[]).includes(pack.id)
    ? (pack.id as PilotDisciplineId)
    : undefined;
  return {
    packId: pack.id,
    version: pack.version,
    area: pack.area,
    discipline,
    extends: pack.extends,
    keywords: adaptKeywords(pack),
    methodologyKeywords: adaptMethodologyKeywords(pack),
    rules: pack.rules.map((rule) => ({
      id: rule.id,
      version: rule.version,
      kind: rule.kind,
      severity: rule.severity,
      titleHr: rule.titleHr,
      messageHr: rule.messageHr,
      whyHr: rule.whyHr,
      action: rule.action,
      phases: rule.phases,
      methodologies: rule.methodologies ?? (methodology ? [methodology] : undefined),
      workTypes: rule.workTypes,
      predicate: adaptPredicate(rule.predicate),
    })),
  };
}

export function adaptPhase3Packs(packs: Phase3Pack[]): DisciplinePack[] {
  return packs.map(adaptPhase3Pack);
}

