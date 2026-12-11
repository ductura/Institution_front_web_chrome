// WEB-LEKTA-USTANOVA: the join of Lekta's catalogue of institutions with its registry of rule profiles. Pure, so it is
// tested without a browser. Nothing here reads a person: only institutions, studies and profile identifiers.

export type ProfileStatus = "verified" | "partial" | "research";
export type Coverage = ProfileStatus | "none";

export type CatalogUnit = { readonly id: string; readonly name: string; readonly programs: readonly string[] };
export type CatalogUniversity = { readonly id: string; readonly name: string; readonly units: readonly CatalogUnit[] };
export type RegistryProfile = { readonly id: string; readonly unitId: string; readonly programs: readonly string[]; readonly status: string };

export type StudyRow = { readonly name: string; readonly status: Coverage };
export type UnitRow = {
  readonly unitId: string;
  readonly name: string;
  readonly university: string;
  readonly status: Coverage;
  readonly studies: readonly StudyRow[];
  readonly coveredStudies: number;
  readonly verifiedProfiles: number;
};

export const COVERAGES: readonly Coverage[] = ["verified", "partial", "research", "none"];
// The best status wins: one verified profile makes the institution "Potvrđeno".
const RANK: Record<Coverage, number> = { verified: 3, partial: 2, research: 1, none: 0 };

const norm = (s: string) => s.trim().toLocaleLowerCase("hr");
const asStatus = (s: string): ProfileStatus | null => (s === "verified" || s === "partial" || s === "research" ? s : null);
const better = (a: Coverage, b: Coverage): Coverage => (RANK[b] > RANK[a] ? b : a);

/** Every catalogue unit once, with the best status of its profiles and, per study, the best profile that names the study. */
export function buildCoverage(catalog: readonly CatalogUniversity[], profiles: readonly RegistryProfile[]): readonly UnitRow[] {
  const byUnit = new Map<string, RegistryProfile[]>();
  for (const p of profiles) byUnit.set(p.unitId, [...(byUnit.get(p.unitId) ?? []), p]);
  const rows: UnitRow[] = [];
  const seen = new Set<string>();
  for (const university of catalog) {
    for (const unit of university.units) {
      if (seen.has(unit.id)) continue;
      seen.add(unit.id);
      const own = byUnit.get(unit.id) ?? [];
      let status: Coverage = "none";
      const studyStatus = new Map<string, Coverage>();
      for (const p of own) {
        const s = asStatus(p.status);
        if (s === null) continue;
        status = better(status, s);
        for (const program of p.programs) studyStatus.set(norm(program), better(studyStatus.get(norm(program)) ?? "none", s));
      }
      const studies = unit.programs.map((name): StudyRow => ({ name, status: studyStatus.get(norm(name)) ?? "none" }));
      rows.push({
        unitId: unit.id,
        name: unit.name,
        university: university.name,
        status,
        studies,
        coveredStudies: studies.filter((s) => s.status !== "none").length,
        verifiedProfiles: own.filter((p) => p.status === "verified").length,
      });
    }
  }
  return rows;
}

export type Summary = { readonly total: number; readonly covered: number; readonly verifiedProfiles: number };

export function summarize(rows: readonly UnitRow[]): Summary {
  return {
    total: rows.length,
    covered: rows.filter((r) => r.status !== "none").length,
    verifiedProfiles: rows.reduce((n, r) => n + r.verifiedProfiles, 0),
  };
}

export type CoverageFilter = Coverage | "";
export const asCoverageFilter = (v: string): CoverageFilter => (v === "" ? "" : (COVERAGES as readonly string[]).includes(v) ? (v as Coverage) : "");
export const filterRows = (rows: readonly UnitRow[], f: CoverageFilter) => (f === "" ? rows : rows.filter((r) => r.status === f));
