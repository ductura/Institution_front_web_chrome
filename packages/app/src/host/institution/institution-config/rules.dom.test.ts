// @vitest-environment jsdom
// A-04 as it runs in the browser: the rule in force and its history, over a stubbed fetch with invented answers.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";
import { HostContext, type HostValue } from "../../context";
import { rulesMessages as t } from "./messages.hr";
import RulesPage from "./RulesPage";
import type { RuleRow, RuleVersion, WorkType } from "./rules";

// No personal settings from the server, so the dates are read with the defaults (Zagreb).
vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const copy = messagesHr.facultyRuleVersions;
const workTypes = messagesHr.teacher.assignment.workTypes;
const first: RuleVersion = {
  versionNo: 1, aiPolicy: "prohibited", aiPurposes: [], evidenceProfile: "basic", importAllowed: false,
  origin: "operator", publishedAt: "2026-10-01T10:00:00.000Z",
};
const second: RuleVersion = {
  versionNo: 2, aiPolicy: "partially_allowed", aiPurposes: ["translation", "formatting"], evidenceProfile: "extended", importAllowed: true,
  // Half past eleven in the evening in UTC is already the next day in Zagreb.
  origin: "administrator", publishedAt: "2026-11-03T23:30:00.000Z",
};

let root: Root | null = null;
let host: HTMLElement;

async function show(rules: RuleRow[], workType: WorkType) {
  vi.stubGlobal("fetch", async () => Response.json({ rules }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija" } as HostValue }, createElement(RulesPage)));
  });
  await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
  const label = [...host.querySelectorAll("label")].find((l) => l.textContent?.includes(t.workType))!;
  const select = document.getElementById(label.htmlFor) as HTMLSelectElement;
  await act(async () => {
    select.value = workType;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  return select;
}
const inForce = () => Object.fromEntries([...host.querySelectorAll("dl dt")].map((term) => [term.textContent, term.nextElementSibling?.textContent]));

afterEach(() => { act(() => root?.unmount()); root = null; host.remove(); vi.unstubAllGlobals(); });

describe("Pravila fakulteta (A-04)", () => {
  it("shows only the newest version as the rule in force, with its Zagreb date and every value", async () => {
    await show([{ workType: "essay", versions: [first, second] }], "essay");
    expect(inForce()).toEqual({
      [copy.aiPolicy]: copy.policies.partially_allowed,
      [copy.purposes]: `${copy.purposeLabels.formatting}, ${copy.purposeLabels.translation}`,
      [copy.profile]: copy.profiles.extended,
      [copy.importLabel]: copy.importValues.yes,
    });
    const facts = host.querySelector("dl")!.previousElementSibling!;
    expect(facts.textContent).toContain("Verzija 2");
    expect(facts.textContent).toContain("objavljena 04.11.2026.");
    expect(facts.textContent).toContain(t.readOnlyVersion);
    expect(facts.textContent).not.toContain("Verzija 1");
  });

  it("keeps every version in the history, the newest first, with who published it", async () => {
    await show([{ workType: "essay", versions: [first, second] }], "essay");
    const table = host.querySelector("table")!;
    expect(table.textContent).toContain(t.historyLabel.replace("{workType}", workTypes.essay));
    const rows = [...table.querySelectorAll("tbody tr")].map((r) => r.textContent ?? "");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain(copy.origins.administrator);
    expect(rows[0]).toContain(copy.policies.partially_allowed);
    expect(rows[1]).toContain(copy.origins.operator);
    expect(rows[1]).toContain(copy.policies.prohibited);
  });

  it("says so when a rule names no permitted use", async () => {
    await show([{ workType: "essay", versions: [first] }], "essay");
    expect(inForce()[copy.purposes]).toBe(t.diffNoPurposes);
    expect(inForce()[copy.importLabel]).toBe(copy.importValues.no);
  });

  it("offers every work type and says which one has no rule yet", async () => {
    const select = await show([{ workType: "essay", versions: [first] }], "seminar_paper");
    expect([...select.options].map((o) => o.value)).toEqual(Object.keys(workTypes));
    expect(host.textContent).toContain(t.noVersion);
    expect(host.querySelector("dl")).toBeNull();
    expect(host.querySelector("table")).toBeNull();
  });
});
