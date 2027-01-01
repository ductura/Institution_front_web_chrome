// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { EventFacts } from "./EventFacts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("closes the prompts on a new step and removes them when the text edit is unavailable", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const show = (index: number, source: "paste" | "editor", inserted = "Tekst") =>
    act(() => root.render(h(EventFacts, {
      change: { index, source, kind: "insert", segment: 0, blockIds: ["a"] },
      histories: new Map(), edits: [{ inserted, removed: "" }], work: { nodes: [], sources: [] },
      what: "Promjena", session: null, onPick: vi.fn(),
    })));
  const prompts = () => host.querySelector<HTMLDetailsElement>("[data-open-reading]");
  try {
    show(1, "paste");
    expect(prompts()?.open).toBe(false);
    prompts()!.open = true;
    show(2, "paste");
    expect(prompts()?.open).toBe(false);
    show(3, "editor");
    expect(prompts()).toBeNull();
    expect(host.textContent).not.toContain("zalijepljen");
    show(4, "paste", "");
    expect(prompts()).toBeNull();
    show(5, "editor");
    expect(prompts()).toBeNull();
  } finally {
    act(() => root.unmount());
  }
});

it("flags a reversed pair of recorded minutes without inferring the server's late flag", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const show = (recorded?: string, received?: string, late = false) => {
    const arrival = recorded === undefined || received === undefined ? undefined : { recorded, received, late };
    act(() => root.render(h(EventFacts, {
      change: { index: 1, source: "editor", kind: "insert", segment: 0, sequence: 1, blockIds: ["a"], arrival },
      histories: new Map(), edits: [], work: { nodes: [], sources: [] },
      what: "Promjena", session: "Sesija 1", onPick: vi.fn(),
    })));
    return [...host.querySelectorAll("dt")].find(node => node.textContent === "Kada")!.nextElementSibling!.textContent!;
  };
  const end = "2026-12-28T05:58:00.000Z", receipt = "2026-12-28T05:56:00.000Z";
  const summer = "2026-10-25T00:25:00.000Z", winter = "2026-10-25T01:25:00.000Z";
  const warning = "Vrijeme je nesigurno.";
  try {
    const reversed = show(end, receipt);
    expect(reversed).toContain("06:58. Primitak na poslužitelju: 28. prosinca 2026. u 06:56.");
    expect(reversed).toContain(warning);
    expect(reversed).not.toContain("naknadno");
    expect(show(end, receipt, true)).toContain(warning);
    expect(show(end, receipt, true)).toContain("Odsječak je stigao naknadno.");
    expect(show(end, end)).not.toContain(warning);
    // The same displayed minutes can straddle the server threshold.
    for (const late of [false, true]) {
      const atBoundary = show("2026-10-12T08:02:00.000Z", "2026-10-12T08:07:00.000Z", late);
      expect(atBoundary.includes("Razlog naknadnog primitka nije poznat.")).toBe(late);
      expect(atBoundary).not.toMatch(/bez mreže|izvan mreže|čeka vezu|prekid veze/i);
    }
    expect(show(receipt, end, true)).not.toContain(warning);
    expect(show(summer, winter)).not.toContain(warning);
    expect(show(winter, summer)).toContain(warning);
    expect(show(winter, summer)).toContain("02:25 (UTC+1). Primitak na poslužitelju: 25. listopada 2026. u 02:25 (UTC+2).");
    expect(show("2026-03-29T01:01:00.000Z", "2026-03-29T00:59:00.000Z")).toContain(warning);
    expect(show()).not.toContain(warning);
    for (const invalid of ["?", "", "2026-02-29T00:00:00.000Z", "2026-12-28T05:58", "2026-12-28T05:58:07.000Z", "2026-12-28T07:58:00+02:00"]) {
      expect(show(end, invalid)).not.toContain(warning);
      expect(show(invalid, receipt)).not.toContain(warning);
    }
  } finally {
    act(() => root.unmount());
  }
});

it("keeps the recorded channel independent of addition, deletion and replacement, and preserves annotations", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const show = (kind: "insert" | "replace" | "delete", source: "editor" | "cut" | "paste" | "unattributed", studio = false) => {
    act(() => root.render(h(EventFacts, {
      change: { index: 1, source, kind, segment: 0, blockIds: ["a"], ...(studio && { studio: "insert" as const }) },
      histories: new Map(), edits: [{ inserted: kind === "delete" ? "" : "B", removed: kind === "insert" ? "" : "A" }],
      work: { nodes: [], sources: [] }, what: "Promjena", session: null, onPick: vi.fn(),
    })));
    return [...host.querySelectorAll("dt")].find(node => node.textContent === "Kako")!.nextElementSibling!.textContent;
  };
  try {
    expect(show("insert", "editor")).toBe("U uređivaču.Razina dokaza nije zabilježena.");
    expect(show("delete", "editor")).toBe("U uređivaču.Razina dokaza nije zabilježena.");
    expect(show("replace", "editor")).toBe("U uređivaču.Razina dokaza nije zabilježena.");
    expect(show("delete", "cut")).toBe("Izrezano.Razina dokaza nije zabilježena.");
    expect(show("replace", "paste")).toBe("Zalijepljeno (izvor nije opažen).Razina dokaza nije zabilježena.");
    expect(show("replace", "unattributed")).toBe("Izvor nije opažen.Razina dokaza nije zabilježena.");
    expect(show("replace", "editor", true)).toBe("Iz Studija.Razina dokaza nije zabilježena.");
  } finally { act(() => root.unmount()); }
});
