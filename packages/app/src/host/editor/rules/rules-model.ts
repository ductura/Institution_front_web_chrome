// WEB-2135: the set-up of a sample rule profile (area, faculty, study), which "Kostur rada" still asks, and the names of
// the assignment's tools. "Zahtjevi rada" shows only what the server says (FAK-3).
import { rulesHr as t } from "./messages.hr";
import { AREAS, STUDY_RULES, UNIT_TOOLS, unitById, type AreaKey, type RuleProfile, type StyleKey, type ToolKey } from "./profiles";

export type StyleSource = "rule" | "own" | "area" | "study";
export type FacultySetup = { area: AreaKey; tools: readonly ToolKey[]; style: StyleKey; source: StyleSource; abbr: boolean };

const normal = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

/** The three layers: area → tools, faculty → style and format, study → exception (prototype `setup`). */
export function setupOf(profile: RuleProfile): FacultySetup {
  const unit = unitById(profile.unitId);
  const area: AreaKey = unit?.area ?? "dru";
  const base = AREAS[area];
  const study = STUDY_RULES.find((r) => r.match.test(normal(profile.label)));
  const tools = new Set<ToolKey>([...base.tools, ...(UNIT_TOOLS[profile.unitId] ?? []), ...(study?.tools ?? [])]);
  const named = profile.style && profile.style !== "own" ? profile.style : null;
  const style = named ?? study?.style ?? base.style;
  const source: StyleSource = named ? "rule" : profile.style === "own" ? "own" : study?.style ? "study" : "area";
  return { area, tools: [...tools], style, source, abbr: base.abbr };
}

export const toolsText = (tools: readonly ToolKey[]) => (tools.length === 0 ? t.lines.noTools : tools.map((k) => t.tools[k]).join(", "));
