import { describe, expect, it } from "vitest";
import { runCopilot } from "./engine";
import { FIXTURES } from "./fixtures";
import {
  adaptPhase3Pack,
  adaptPhase3Packs,
  DISCIPLINE_KEYWORDS,
  type Phase3Pack,
} from "./pack-adapter";

// Paketi u obliku Faze 3 (id, area, keywords, predikat {op: ...}), kako
// izgledaju u ductura/.github docs/plan/copilot-v1/paketi. Kljucne rijeci
// ovdje namjerno nose stare opce pojmove; adapter ih za pilot-discipline
// zamjenjuje kuriranim jezgrenim pojmovima.
const AREAS: Record<string, Phase3Pack["area"]> = {
  economics: "drustvene",
  law: "drustvene",
  psychology: "drustvene",
  mechanical: "tehnicke",
  history: "humanisticke",
  computing: "tehnicke",
};

function phase3Pack(id: string, rules: Phase3Pack["rules"] = []): Phase3Pack {
  return {
    schemaVersion: "1.0",
    id,
    area: AREAS[id] ?? "general",
    version: "1.0.0",
    keywords: [
      { stem: "istrazivanj", weight: 3, kind: "topic" },
      { stem: "podac", weight: 3, kind: "topic" },
      { stem: "grad", weight: 3, kind: "topic" },
    ],
    rules,
  };
}

const SURVEY_RULE: Phase3Pack["rules"][number] = {
  id: "survey.sample_described",
  version: "1.0.0",
  kind: "method_checklist",
  severity: "recommended",
  titleHr: "Opisite uzorak",
  messageHr: "Navodite velicinu i odabir uzorka.",
  whyHr: "Anketa je spomenuta, a opis uzorka nije pronaden.",
  action: "show_structure_guide",
  phases: ["pisanje", "dorada", "pred_predaju"],
  predicate: {
    op: "all",
    rules: [
      { op: "contains_any_stem", scope: "chapter", stems: ["anket"] },
      {
        op: "not",
        rule: {
          op: "contains_any_stem",
          scope: "chapter",
          stems: ["velicina uzorka", "odabir uzorka"],
        },
      },
    ],
  },
};

const PACKS = adaptPhase3Packs([
  phase3Pack("general"),
  ...Object.keys(AREAS).map((id) => phase3Pack(id)),
  phase3Pack("survey_quantitative", [SURVEY_RULE]),
]);

describe("copilot pack adapter", () => {
  it("maps packId, discipline and methodologyKeywords", () => {
    const law = adaptPhase3Pack(phase3Pack("law"));
    expect(law.packId).toBe("law");
    expect(law.discipline).toBe("law");
    expect(law.methodologyKeywords?.legal_analysis?.length).toBeGreaterThan(0);
    const survey = adaptPhase3Pack(phase3Pack("survey_quantitative", [SURVEY_RULE]));
    expect(survey.discipline).toBeUndefined();
    expect(survey.methodologyKeywords?.survey_quantitative?.length).toBeGreaterThan(0);
    expect(survey.rules[0]?.methodologies).toEqual(["survey_quantitative"]);
  });

  it("keeps generic stems out of discipline keywords", () => {
    for (const keywords of Object.values(DISCIPLINE_KEYWORDS)) {
      const stems = keywords.map((k) => k.stem);
      expect(stems).not.toContain("istrazivanj");
      expect(stems).not.toContain("podac");
      expect(stems).not.toContain("grad");
    }
  });

  // Mjerenje 2026-12-29: bez adaptera 3 od 30 (10 posto), s minimalnim
  // adapterom i starim kljucnim rijecima 21 od 30 (70 posto). Testni radovi
  // su izmisljeni kosturi s kljucnim pojmovima, ne stvarni studentski
  // radovi, pa prolaz ovdje nije dokaz tocnosti na pravim radovima.
  it("classifies at least 90 percent of the 30 fixtures", () => {
    let ok = 0;
    for (const f of FIXTURES) {
      const o = runCopilot(f.input, PACKS);
      const disciplinesOk =
        f.status === "confident"
          ? o.activeDisciplines[0] === f.expect
          : f.status === "interdisciplinary"
            ? [...o.activeDisciplines].sort().join("+") ===
              f.expect.split("+").sort().join("+")
            : true;
      if (o.detectionStatus === f.status && disciplinesOk) ok++;
    }
    expect(FIXTURES.length).toBe(30);
    expect(ok / FIXTURES.length).toBeGreaterThanOrEqual(0.9);
  });

  it("detects survey methodology and fires the adapted predicate", () => {
    const o = runCopilot(
      {
        title: "Anket upitnik ispitanic",
        workType: "seminarski",
        preSubmissionCheck: true,
        blocks: [
          { id: "h1", kind: "heading", text: "Uvod", chapterId: "uvod" },
          {
            id: "p1",
            kind: "paragraph",
            text: "Anketa i upitnik provedeni su medu ispitanicima psihologije.",
            chapterId: "uvod",
          },
        ],
      },
      PACKS,
    );
    expect(o.methodology).toBe("survey_quantitative");
    expect(o.suggestions.some((s) => s.ruleId === "survey.sample_described")).toBe(true);
  });

  it("does not leak methodology rules when methodology is unknown", () => {
    const o = runCopilot(
      {
        title: "Bilanca i prihod poduzeca",
        workType: "seminarski",
        preSubmissionCheck: true,
        blocks: [
          {
            id: "p1",
            kind: "paragraph",
            text: "Bilanca, prihod i dobit poduzeca u financijskom izvjestaju.",
            chapterId: "uvod",
          },
        ],
      },
      PACKS,
    );
    expect(o.methodology).toBe("unknown");
    expect(o.suggestions.some((s) => s.ruleId === "survey.sample_described")).toBe(false);
  });
});
