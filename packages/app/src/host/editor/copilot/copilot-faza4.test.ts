import { describe, expect, it } from "vitest";
import { copilotInputFromEditor } from "./from-editor";
import { parseCopilotState, EMPTY_COPILOT_STATE, loadCopilotState, saveCopilotState, resetCopilotState } from "./copilot-store";
import { copyTextOf, verifySourceUrl } from "./actions";
import { copilotHr } from "./messages.hr";
import { runCopilot } from "./engine";
import { TEST_PACKS, FIXTURES } from "./fixtures";
import { FORBIDDEN } from "./evaluate";

const chapters = [
  { id: "c1", level: 2, number: "1", title: "Uvod", text: "Bilanca i prihod poduzeća, likvidnost i dobit.", words: 7, cites: 0, parentId: null, empty: false },
  { id: "c2", level: 2, number: "2", title: "Metode", text: "Anketa i upitnik, uzorak ispitanika.", words: 5, cites: 1, parentId: null, empty: false },
] as const;

describe("copilot faza 4", () => {
  it("adapter builds input without mutating chapters", () => {
    const frozen = Object.freeze(chapters.map((c) => Object.freeze({ ...c })));
    const input = copilotInputFromEditor({ title: "Likvidnost poduzeća", chapters: frozen, currentChapterId: "c1" });
    expect(input.blocks.length).toBe(4);
    expect(input.currentChapterId).toBe("c1");
    expect(frozen[0]?.title).toBe("Uvod");
  });
  it("adapter handles empty work", () => {
    const input = copilotInputFromEditor({ title: "", chapters: [] });
    expect(input.blocks).toEqual([]);
  });
  it("store parses, rejects bad version, round-trips in memory fallback", async () => {
    expect(parseCopilotState(null)).toEqual(EMPTY_COPILOT_STATE);
    expect(parseCopilotState({ version: 9 })).toEqual(EMPTY_COPILOT_STATE);
    await saveCopilotState("w1", { version: 1, override: { area: "drustvene", discipline: "economics", lockedByStudent: true }, mutedRuleIds: ["r1"], enabled: true });
    const loaded = await loadCopilotState("w1");
    expect(loaded.override.discipline).toBe("economics");
    expect(loaded.mutedRuleIds).toEqual(["r1"]);
    await resetCopilotState("w1");
    expect(await loadCopilotState("w1")).toEqual(EMPTY_COPILOT_STATE);
  });
  it("actions do not change text and verify opens Hrčak search", () => {
    expect(verifySourceUrl("Likvidnost poduzeća")).toContain("hrcak.srce.hr");
    expect(copyTextOf([{ titleHr: "A", messageHr: "B" } as never])).toBe("A\nB");
  });
  it("UI text has no forbidden terms", () => {
    const text = JSON.stringify(copilotHr).toLowerCase();
    for (const w of FORBIDDEN) expect(text).not.toContain(w);
  });
  it("engine exposes all suggestions for Prikaži sve, max 3 active", () => {
    for (const f of FIXTURES) {
      const o = runCopilot(f.input, TEST_PACKS);
      expect(o.suggestions.length).toBeLessThanOrEqual(3);
      expect((o.allSuggestions ?? []).length).toBeGreaterThanOrEqual(o.suggestions.length);
    }
  });
});
