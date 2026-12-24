// LM-D7-WEB: the one door this module uses into Lekta: its verified faculty citation styles
// (data/tools/citation-specs/verified), its formatter and its reference parser. Ductura writes no rule of its own here
// ("Lekta uzvodno"). A plain module with its types in the .d.mts beside it, so the host's typecheck does not read
// Lekta's sources under its stricter settings (the same way as ../lekta-core/lekta-citations.mjs).
import profiles from "../../../../../lekta/data/profiles/verified-profiles-index.json";
import verified from "../../../../../lekta/data/tools/citation-specs/verified-index.json";
import { parseReference } from "../../../../../lekta/src/citations/parse-reference.ts";
import { buildFacultyOptions, ensureFacultySpecsLoaded, formatForFaculty } from "../../../../../lekta/src/citations/faculty-styles.ts";

export { parseReference };

/**
 * The verified styles that apply to a profile: those of its unit, without a spec limited to a department the profile
 * is not part of (the rule of Lekta's generator, `scopeProgramContains`).
 * @param {string} profileId
 */
export async function stylesOfProfile(profileId) {
  const profile = /** @type {{ id: string; unitId?: string; programs?: string[] }[]} */ (profiles).find((p) => p.id === profileId);
  if (!profile) return [];
  const unit = buildFacultyOptions().find((f) => f.id === profile.unitId);
  if (!unit) return [];
  await ensureFacultySpecsLoaded();
  const programs = profile.programs ?? [];
  return unit.styles.flatMap((style) => {
    const scope = style.spec?.scopeProgramContains;
    if (!style.spec || (scope && !(programs.length > 0 && programs.every((p) => p.includes(scope))))) return [];
    // A pin without an engine style would be formatted as some other style: it is not offered.
    if (style.pin && !style.engineStyle) return [];
    const token = verified.find((v) => v.file === style.file)?.styleToken ?? "";
    return [{ token, label: style.label, source: style.sourceLabel, format: (input) => formatForFaculty(style, input) }];
  });
}
