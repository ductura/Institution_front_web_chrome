// FAK-3: the editor ships no faculty's own values. A work's rules come from the server; without them it is the
// general profile below. Invented faculties for tests are in example-profiles.fixture.ts.
export type AreaKey = "pri" | "teh" | "bm" | "bt" | "dru" | "hum" | "umj";
export type ToolKey = "formula" | "code" | "chem";
export type StyleKey = "fpzg" | "apa" | "chicago" | "ieee" | "vancouver" | "notes";
export type WorkKind = "graduate" | "final" | "doctoral" | "specialist" | "seminar" | "project" | "article";
export type ProfileStatus = "verified" | "partial" | "research" | "generic";

export type RuleProfile = {
  id: string;
  unitId: string;
  /** The faculty the profile belongs to; the general profile has none. */
  unit?: Unit;
  label: string;
  status: ProfileStatus;
  workType: WorkKind;
  verifiedAt?: string;
  /** Style named by the rule itself; absent = the area's usual one. */
  style?: StyleKey | "own";
  wordMin?: number;
  wordMax?: number;
  minRefs?: number;
  minBooks?: number;
  font?: string;
  size?: number;
  spacing?: number;
  sections: readonly string[];
  manualChecks: readonly { text: string; kind: "manual" | "export" | "info" }[];
  sources: readonly { t: string; u: string }[];
};

export type Unit = {
  id: string;
  name: string;
  area: AreaKey;
  /** Extra tools the unit prescribes beyond its area's. */
  tools?: readonly ToolKey[];
};

/** Order of the areas in the dialog. */
export const AREA_ORDER: readonly AreaKey[] = ["pri", "teh", "bm", "bt", "dru", "hum", "umj"];

/** Area defaults: tools, usual style and the abbreviation list (prototype faks.js AREAS). */
export const AREAS: Record<AreaKey, { tools: readonly ToolKey[]; style: StyleKey; abbr: boolean }> = {
  pri: { tools: ["formula", "code", "chem"], style: "apa", abbr: true },
  teh: { tools: ["formula", "code"], style: "ieee", abbr: true },
  bm: { tools: ["chem"], style: "vancouver", abbr: true },
  bt: { tools: ["formula", "chem"], style: "apa", abbr: true },
  dru: { tools: [], style: "apa", abbr: false },
  hum: { tools: [], style: "notes", abbr: false },
  umj: { tools: [], style: "chicago", abbr: false },
};

/** Per-study exceptions by the profile label (prototype PX): the first matching one wins. */
export const STUDY_RULES: readonly { match: RegExp; tools?: readonly ToolKey[]; style?: StyleKey }[] = [
  { match: /psiholog/, tools: ["formula"], style: "apa" },
  { match: /informat|racunar|računar/, tools: ["code"] },
  { match: /matemat|fizik|statist/, tools: ["formula"] },
  { match: /kemij|biokem/, tools: ["chem"] },
];

/** What a work has until the server names its rules (prototype: the general academic work). */
export const GENERAL_PROFILE: RuleProfile = {
  id: "general", unitId: "", label: "Opći akademski rad", workType: "seminar", status: "generic", sections: [], manualChecks: [], sources: [],
};

/** The general profile with the values of the assignment's own rules, where they name them. */
export function serverProfile(rules: { requiredSections: readonly string[]; font: string | null; size: number | null; spacing: number | null }): RuleProfile {
  return {
    ...GENERAL_PROFILE, sections: rules.requiredSections,
    font: rules.font ?? undefined, size: rules.size ?? undefined, spacing: rules.spacing ?? undefined,
  };
}
