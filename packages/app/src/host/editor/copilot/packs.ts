// COP-4.4 (#3688): Phase 3 rule packs, slimmed (examples and sources stay in
// ductura/.github), loaded lazily so the editor bundle does not carry them
// until the student panel asks. Slim size measured 2026-12-29: 226796 bytes
// raw JSON for 19 packs, about 41 KB gzip in total.
import { adaptPhase3Packs, type Phase3Pack } from "./pack-adapter";
import type { DisciplinePack } from "./types";
const LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  general: () => import("./packs/general.json"),
  prirodne: () => import("./packs/prirodne.json"),
  tehnicke: () => import("./packs/tehnicke.json"),
  biomedicina: () => import("./packs/biomedicina.json"),
  biotehnicke: () => import("./packs/biotehnicke.json"),
  drustvene: () => import("./packs/drustvene.json"),
  humanisticke: () => import("./packs/humanisticke.json"),
  umjetnicko: () => import("./packs/umjetnicko.json"),
  interdisciplinarno: () => import("./packs/interdisciplinarno.json"),
  economics: () => import("./packs/economics.json"),
  law: () => import("./packs/law.json"),
  psychology: () => import("./packs/psychology.json"),
  mechanical: () => import("./packs/mechanical.json"),
  history: () => import("./packs/history.json"),
  computing: () => import("./packs/computing.json"),
  literature_review: () => import("./packs/literature_review.json"),
  survey_quantitative: () => import("./packs/survey_quantitative.json"),
  qualitative_interview: () => import("./packs/qualitative_interview.json"),
  engineering_design: () => import("./packs/engineering_design.json"),
};
let cache: Promise<DisciplinePack[]> | null = null;
export function loadCopilotPacks(): Promise<DisciplinePack[]> {
  cache ??= Promise.all(Object.values(LOADERS).map((load) => load()))
    .then((mods) => adaptPhase3Packs(mods.map((m) => m.default as Phase3Pack)));
  return cache;
}
