import type { DisciplinePack, PilotDisciplineId, ScientificAreaId } from "./types";

export interface Phase3Pack {
  id: string;
  area: ScientificAreaId;
  version: string;
  rules: DisciplinePack["rules"];
}

const PILOT: PilotDisciplineId[] = ["economics", "law", "psychology", "mechanical", "history", "computing"];

export function adaptPhase3Pack(pack: Phase3Pack): DisciplinePack {
  return {
    packId: pack.id,
    version: pack.version,
    area: pack.area,
    discipline: (PILOT as string[]).includes(pack.id) ? (pack.id as PilotDisciplineId) : undefined,
    rules: pack.rules,
  };
}
