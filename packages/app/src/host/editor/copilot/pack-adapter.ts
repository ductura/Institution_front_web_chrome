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

// Adapter paketa Faze 3 (ductura/.github docs/plan/copilot-v1/paketi) na
// jezgru Faze 2. Paketi imaju id, area, keywords i predikate oblika
// {op: all, rules: [contains_any_stem, not]}; jezgra cita packId,
// discipline, methodologyKeywords i predikate {all}/{any}/{not}/{term}.
// Bez adaptera klasifikacija je 3 od 30 (10 posto): nijedan paket nema
// discipline, pa je svaki rad uncertain, a metodologija je uvijek unknown
// (mjerenje 2026-12-29, workspace/ductura/funkcije/copilot-faza3/MJERENJE.md).
//
// Kljucne rijeci paketa su prvih 12 abecedno poredanih okidaca pravila,
// tezina 3 za sve, s opcim pojmovima (istrazivanj, podac, grad iz gradiva)
// koji boduju svaki rad i bez jezgrenih pojmova (bilanc, zakon, uzorak,
// stoljec). Zato adapter za 6 pilot-disciplina koristi kurirane jezgrene
// pojmove: tezina 3 nedvosmislen pojam discipline, 2 jezgreni pojam koji
// se javlja i drugdje, 1 opci istrazivacki pojam. Opci pojmovi koji stoje
// u svakom radu (istrazivanje, podaci, gradivo, rezultat, zakljucak) namjerno
// nisu kljucne rijeci nijedne discipline. Za pakete podrucja zadrzavaju se
// kljucne rijeci paketa bez opcih pojmova, tezina najvise 2.
//
// Ogranicenje: opseg poglavlja (scope: chapter) u predikatima Faze 3 ne
// prenosi se; jezgra provjerava pojam na razini cijelog dokumenta. Pravilo
// se zato nece aktivirati ako trazeni pojam postoji u drugom poglavlju.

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

// Opci pojmovi koji se javljaju u svakom akademskom radu i ne smiju
// bodovati disciplinu ni podrucje.
const GENERIC_STEMS = new Set([
  "analiz", "autor", "citat", "dio", "djelo", "grad", "graf", "instrument",
  "istrazivanj", "izdanj", "izvor", "koncept", "kratic", "materijal",
  "mjerenj", "model", "naslov", "navod", "nikad", "odlomak", "opis",
  "pad", "poglavlj", "pojam", "podac", "podatak", "podrucj", "postupak",
  "pregled", "prijevod", "proces", "projekt", "proizvodnja", "razdoblj",
  "rezultat", "rjesenj", "spoj", "studij", "sudioni", "sustav", "tekst",
  "termin", "tumacenj", "uzorak", "varijabl", "vrijednost", "zakljucak",
]);

const kw = (pairs: [string, number][]): Keyword[] =>
  pairs.map(([stem, weight]) => ({ stem, weight }));

export const DISCIPLINE_KEYWORDS: Record<PilotDisciplineId, Keyword[]> = {
  economics: kw([
    ["bilanc", 3], ["prihod", 3], ["rashod", 3], ["dobit", 3],
    ["inflac", 3], ["likvidn", 3], ["porez", 3], ["kamat", 3],
    ["potraznj", 3], ["nezaposlen", 3], ["dionic", 3], ["solventnost", 3],
    ["rentabilnost", 3], ["trzist", 2], ["financij", 2], ["poslovanj", 2],
    ["poduzec", 2], ["bank", 2], ["investicij", 2], ["cijen", 2],
    ["ponud", 2], ["kredit", 2], ["ekonom", 2], ["gospodarstv", 2],
  ]),
  law: kw([
    ["zakon", 3], ["ustav", 3], ["presud", 3], ["ugovor", 3], ["tuzb", 3],
    ["kaznen", 3], ["gradansk", 3], ["ovrh", 3], ["odvjetnik", 3],
    ["parnic", 3], ["prekrsaj", 3], ["pravosud", 3], ["clanak", 2],
    ["sudsk", 2], ["propis", 2], ["pravn", 2], ["upravn", 2],
    ["nasljed", 2],
  ]),
  psychology: kw([
    ["psiholog", 3], ["kognitiv", 3], ["licnost", 3], ["anksiozn", 3],
    ["pamcenj", 3], ["ponasanj", 2], ["emocij", 2], ["stres", 2],
    ["depres", 2], ["terapij", 2], ["paznj", 2], ["motivacij", 2],
    ["stavov", 2], ["upitnik", 2], ["skal", 2], ["anket", 2],
    ["uzorak", 2], ["ispitanic", 2], ["hipotez", 1], ["varijabl", 1],
    ["korelaci", 1], ["ucenj", 1], ["razvojn", 1],
  ]),
  mechanical: kw([
    ["proracun", 3], ["opterecenj", 3], ["naprezanj", 3], ["toleranc", 3],
    ["mehanik", 3], ["termodinamik", 3], ["fluid", 3], ["vibracij", 3],
    ["lezaj", 3], ["zupcanik", 3], ["zavarivanj", 3], ["dosjed", 3],
    ["materijal", 2], ["konstrukc", 2], ["stroj", 2], ["obrad", 2],
    ["pogon", 2], ["motor", 2], ["zamor", 2], ["validac", 1],
  ]),
  history: kw([
    ["stoljec", 3], ["povelj", 3], ["povijest", 3], ["povijesn", 3],
    ["srednjovjekovn", 3], ["carstv", 3], ["dinastij", 3], ["ustanak", 3],
    ["plemstv", 3], ["razdoblj", 2], ["arhiv", 2], ["kralj", 2],
    ["antick", 2], ["ratov", 2], ["kronolog", 1], ["svjedoc", 1],
    ["izvor", 1],
  ]),
  computing: kw([
    ["algoritam", 3], ["softver", 3], ["programiranj", 3], ["racunal", 3],
    ["posluzitelj", 3], ["kriptografij", 3], ["strojno ucenje", 3],
    ["umjetna inteligencija", 3], ["arhitektur", 2], ["baza", 2],
    ["api", 2], ["performans", 2], ["protokol", 2], ["mrez", 2],
    ["sucelj", 2], ["server", 2], ["podatkovn", 2], ["testiranj", 1],
    ["aplikacij", 1],
  ]),
};

// Metodoloski pojmovi: paket metodologije nosi svoje, a pravna analiza i
// softverski artefakt nemaju paket Faze 3 pa ih nose law i computing.
// Studija slucaja nosi general. Tezina 2 znaci da jedan pojam u tijelu
// rada (2 boda po tezini u detectMethodology) doseze prag 4.
export const METHODOLOGY_KEYWORDS: Partial<Record<MethodologyId, Keyword[]>> = {
  literature_review: kw([
    ["pregled literature", 2], ["sustavni pregled", 2], ["meta-analiz", 2],
    ["pretrazivanj baz", 2], ["kriterij ukljucivanj", 2],
  ]),
  survey_quantitative: kw([
    ["anket", 2], ["upitnik", 2], ["ispitanic", 2], ["uzorak", 1],
    ["likert", 2],
  ]),
  qualitative_interview: kw([
    ["intervju", 2], ["fokus grup", 2], ["tematska analiz", 2],
    ["kodiranj", 2], ["polustrukturiran", 2],
  ]),
  engineering_design: kw([
    ["projektiranj", 2], ["proracun", 1], ["prototip", 2],
    ["tehnicki zahtjev", 2], ["validacij", 1],
  ]),
  legal_analysis: kw([
    ["sudsk praks", 2], ["pravna analiz", 2], ["tumacenje norme", 2],
  ]),
  software_artifact: kw([
    ["arhitektur", 1], ["testiranj", 1], ["api", 1], ["implementacij", 2],
  ]),
  case_study: kw([
    ["studija slucaja", 2], ["analiza slucaja", 2],
  ]),
};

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
  // general i metodoloski paketi ne boduju disciplinu ni podrucje.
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
      // Pravila metodoloskog paketa vrijede samo za tu metodologiju, i
      // kad paket to nije upisao na svako pravilo.
      methodologies: rule.methodologies ?? (methodology ? [methodology] : undefined),
      workTypes: rule.workTypes,
      predicate: adaptPredicate(rule.predicate),
    })),
  };
}

export function adaptPhase3Packs(packs: Phase3Pack[]): DisciplinePack[] {
  return packs.map(adaptPhase3Pack);
}

// Mjerenje poslije adaptera: klasifikacija 30 od 30 na testnom skupu Faze 2.
