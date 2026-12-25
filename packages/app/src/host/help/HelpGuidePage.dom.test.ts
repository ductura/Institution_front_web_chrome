// @vitest-environment jsdom
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { SessionRole } from "../../../../../src/client/api.ts";
import { PAGES, type Page } from "../../routes";
import { adminGuideHr } from "../institution/guide/messages.hr";
import { HostContext } from "../context";
import { teacherGuideHr } from "../teacher/guide/messages.hr";
import { ADMIN_GUIDE, guideLinks, TEACHER_GUIDE, type Guide } from "./guide";
import HelpGuidePage from "./HelpGuidePage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

async function mount(guide: Guide, path: string, role: "teacher" | "admin", accounts: readonly SessionRole[]) {
  const page = PAGES.find((p) => p.path === path) as Page;
  host = document.createElement("div");
  host.lang = "hr";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role, institution: null, accounts } },
      createElement("main", null, createElement(HelpGuidePage, { guide, testId: `${role}-guide` }))));
  });
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
});

const CASES = [
  { name: "nastavnik", guide: teacherGuideHr, path: TEACHER_GUIDE, role: "teacher" as const, accounts: ["teacher"] as const },
  { name: "administrator", guide: adminGuideHr, path: ADMIN_GUIDE, role: "admin" as const, accounts: ["institution_admin"] as const },
];

describe.each(CASES)("Upute: $name", ({ guide, path, role, accounts }) => {
  it("prikazuje naslov, svaku skupinu kao h2 i svaki odjeljak s koracima", async () => {
    await mount(guide, path, role, accounts);
    expect(host!.querySelector("h1")?.textContent).toBe(guide.title);
    expect([...host!.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(guide.groups.map((g) => g.title));
    for (const section of guide.groups.flatMap((g) => g.sections)) {
      expect(host!.textContent).toContain(section.title);
      for (const step of section.steps) expect(host!.textContent).toContain(step);
    }
    for (const region of host!.querySelectorAll("section[aria-labelledby]")) {
      expect(document.getElementById(region.getAttribute("aria-labelledby")!)).not.toBeNull();
    }
  });

  it("vodi poveznice pod osnovom aplikacije, s nazivom stranice", async () => {
    await mount(guide, path, role, accounts);
    const links = [...host!.querySelectorAll("a")].map((a) => ({ href: a.getAttribute("href")!, label: a.textContent }));
    const index = links.filter((a) => a.href.startsWith("#"));
    expect(index.map((a) => a.label)).toEqual(guide.groups.map((g) => g.title));
    for (const a of index) expect(document.getElementById(a.href.slice(1))?.querySelector("h2")?.textContent).toBe(a.label);
    const anchors = links.filter((a) => !a.href.startsWith("#"));
    expect(anchors).toEqual(guideLinks(guide).map((l) => ({ href: `/aplikacija${l.href}`, label: l.label })));
  });

  it("axe bez nalaza (WCAG 2.2 AA)", async () => {
    await mount(guide, path, role, accounts);
    const r = await axe.run(host!, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      rules: { "color-contrast": { enabled: false } },
    });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});
