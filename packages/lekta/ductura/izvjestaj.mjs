// WEB-LEKTA-DOCX: the one door the host's full Lekta report of a .docx (packages/app/src/host/lekta/izvjestaj) uses into
// Lekta's own analysis. Everything runs in the browser: Lekta's worker (or, without one, the main thread) reads the
// chosen file; nothing is sent and nothing is kept. The host type-checks stricter than Lekta, so it sees
// izvjestaj.d.mts instead of these sources; izvjestaj.test.ts runs the real functions.
import { analyzeDocxOffThread, cancelActiveAnalysis, isAnalysisCancelled } from '../src/analysis/analyze-docx-client.ts';
import { composeAnalysisProfile } from '../src/profiles/compose-profile.ts';
import { PROFILE_STATUS, VERIFIED_PROFILE_REGISTRY } from '../src/profiles/profile-registry.ts';
import { citationMeta } from '../src/citations/citation-meta.ts';
import catalog from '../data/catalog/zagreb-catalog.json';

export { cancelActiveAnalysis, isAnalysisCancelled };

/** The unit (faculty) names of the catalogue, by id, with the family Lekta uses when a unit has no profile. */
const UNITS = new Map(
  /** @type {{ id: string; name: string; units?: { id: string; name: string; family?: string }[] }[]} */ (catalog)
    .flatMap((inst) => (inst.units ?? []).map((u) => [u.id, { name: u.name, family: u.family ?? 'mixed', university: inst.name }])),
);

/** Every profile Lekta has, from the light registry index (no heavy rules are read here). */
export function listProfiles() {
  return VERIFIED_PROFILE_REGISTRY.map((p) => ({
    id: p.id,
    unitId: p.unitId,
    unitName: UNITS.get(p.unitId)?.name ?? p.unitId,
    university: UNITS.get(p.unitId)?.university ?? '',
    programs: [...(p.programs ?? [])],
    workTypes: [...(p.workTypes ?? [])],
    status: p.status,
  }));
}

/** The heavy rules of every profile, loaded once on first use (a separate chunk of the build). */
let heavy = null;
async function heavyRules() {
  heavy ??= (await import('../data/profiles/verified-profiles-heavy.json')).default;
  return heavy;
}

/**
 * The profile object Lekta's analysis expects, composed like Lekta's own page does it (composeAnalysisProfile plus the
 * metadata of the registry entry). Throws for an id the registry does not have.
 * @param {string} profileId
 * @param {string} [workType]
 */
export async function resolveProfile(profileId, workType) {
  const entry = VERIFIED_PROFILE_REGISTRY.find((p) => p.id === profileId);
  if (!entry) throw new Error(`Unknown profile: ${profileId}`);
  const full = (await heavyRules())[profileId];
  if (!full) throw new Error(`No rules for profile: ${profileId}`);
  const type = workType && entry.workTypes?.includes(workType) ? workType : (entry.workTypes ?? [])[0] ?? 'final';
  const citationStyle = String(full.rules?.recommendedCitation ?? '');
  const base = composeAnalysisProfile({
    definition: { id: entry.id, rules: full.rules },
    unitId: entry.unitId,
    family: UNITS.get(entry.unitId)?.family,
    workType: type,
    citationStyle,
  });
  Object.assign(base, {
    name: full.profileLabel,
    statusKey: full.status,
    status: PROFILE_STATUS[full.status]?.label ?? full.status,
    verified: full.status === 'verified',
    definitionId: full.id,
    sources: full.sources ?? [],
    facts: full.facts ?? [],
    verifiedAt: full.verifiedAt ?? null,
    documentDate: full.documentDate ?? null,
    manualChecks: full.rules?.manualChecks ?? [],
    normativeScope: full.normativeScope ?? [],
    advisoryScope: full.advisoryScope ?? [],
    sourceHierarchy: full.sourceHierarchy ?? [],
    selection: { workType: type },
    citationMode: citationMeta(citationStyle).mode,
  });
  return { profile: base, workType: type, citationStyle };
}

/**
 * Lekta's whole report of one .docx by one profile: the score, the categories, every check and every finding. In a
 * worker where the browser has one, else on the main thread; rejects with the reason (name and message), and with a
 * cancellation (see isAnalysisCancelled) when the run was stopped.
 * @param {File} file
 * @param {string} profileId
 * @param {{ workType?: string; onProgress?: (percent: number, text: string) => void; current?: () => boolean }} [options]
 * `current` says whether the caller still wants this run; it is asked once the rules have loaded, so a run stopped while
 * they loaded never starts reading the file (cancelActiveAnalysis has no worker to stop yet).
 */
export async function analyzeReport(file, profileId, options = {}) {
  const { profile, workType, citationStyle } = await resolveProfile(profileId, options.workType);
  if (options.current && !options.current()) throw Object.assign(new Error('Analysis cancelled'), { name: 'AnalysisCancelledError' });
  const settings = { profileId, workType, citationStyle, language: 'hr', strictness: 'standard', methodology: 'auto', selectionIds: {} };
  return analyzeDocxOffThread(file, profile, settings, options.onProgress ?? (() => {}));
}
