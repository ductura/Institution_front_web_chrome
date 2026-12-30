// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CopilotPanel } from "./CopilotPanel";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("./use-copilot", () => ({
  useCopilot: () => ({
    status: "ready",
    output: {
      packVersions: { economics: "1.0.0" }, rulesetHash: "abcdef123456", activeArea: "drustvene",
      activeDisciplines: ["economics"], detectionStatus: "confident", detectionScores: [],
      methodology: "survey_quantitative", phase: "pisanje", hiddenCount: 1, configVersion: "1",
      suggestions: [1, 2, 3].map((n) => ({
        ruleId: `r${n}`, ruleVersion: "1.0.0", packId: "economics", packVersion: "1.0.0", chapterId: "c1",
        anchor: null, titleHr: `Smjernica ${n}`, messageHr: "Tekst smjernice.", whyHr: "Jer poglavlje nema izvor.",
        severity: "hint", action: "open_checklist", specificity: 2,
      })),
      allSuggestions: [1, 2, 3, 4].map((n) => ({
        ruleId: `r${n}`, ruleVersion: "1.0.0", packId: "economics", packVersion: "1.0.0", chapterId: "c1",
        anchor: null, titleHr: `Smjernica ${n}`, messageHr: "Tekst smjernice.", whyHr: "Jer poglavlje nema izvor.",
        severity: "hint", action: "open_checklist", specificity: 2,
      })),
    },
  }),
}));

const chapters = [{ id: "c1", level: 2, number: "1", title: "Uvod", text: "Bilanca.", words: 1, cites: 0, parentId: null, empty: false }] as const;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

describe("CopilotPanel", () => {
  it("shows area, max 3 cards, show all, why with versions and hash", async () => {
    const host = document.createElement("div"); document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(createElement(CopilotPanel, { workId: "w-dom", title: "Likvidnost", chapters, chapterId: "c1", onJump: () => undefined }));
    });
    await act(async () => { await Promise.resolve(); });
    expect(host.textContent).toContain("Smjernice za temu");
    expect(host.textContent).toContain("Društvene znanosti, Ekonomija");
    expect(host.querySelectorAll("li").length).toBe(3);
    const buttons = [...host.querySelectorAll("button")];
    const showAll = buttons.find((b) => b.textContent?.includes("Prikaži sve (4)"));
    expect(showAll?.getAttribute("aria-expanded")).toBe("false");
    await act(async () => { showAll?.click(); });
    expect(host.querySelectorAll("li").length).toBe(4);
    const why = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("Zašto ovo vidim"));
    await act(async () => { why?.click(); });
    expect(host.textContent).toContain("Jer poglavlje nema izvor.");
    expect(host.textContent).toContain("r1 1.0.0, economics 1.0.0, abcdef12");
    expect(host.textContent).toContain("Upute fakulteta i mentora vrijede iznad njih.");
  });
});
