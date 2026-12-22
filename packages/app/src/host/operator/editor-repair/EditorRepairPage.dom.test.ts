// @vitest-environment jsdom
// LM-POPRAVI-ADMIN-WEB-LOGIKA in the browser: react-dom/client over an invented source.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { EDITOR_REPAIR, PAGES } from "../../../routes";
import { HostContext } from "../../context";
import EditorRepairPage from "./EditorRepairPage";
import { editorRepairMessages as t } from "./messages.hr";
import type { Faculty, RepairAnswer, RepairRead, RepairSource } from "./read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const A: Faculty = { slug: "fakultet-a", displayName: "Fakultet A", enabled: false, changedAt: null };
const B: Faculty = { slug: "fakultet-b", displayName: "Fakultet B", enabled: false, changedAt: null };

function source(reads: RepairRead[], answers: RepairAnswer[] = []): RepairSource & { sent: [string, boolean][] } {
  const sent: [string, boolean][] = [];
  let r = 0;
  return { sent, read: async () => reads[Math.min(r++, reads.length - 1)]!, set: async (slug, enabled) => { sent.push([slug, enabled]); return answers.shift() ?? { kind: "unconfirmed" }; } };
}
async function mount(s: RepairSource) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const value = { role: null, base: "/aplikacija", page: { label: t.title } } as never;
  await act(async () => { root!.render(createElement(HostContext.Provider, { value }, createElement(EditorRepairPage, { source: s }))); });
  await settle();
}
const state = (slug: string) => host!.querySelectorAll("[data-e2=editor-repair-state]")[slug === "fakultet-a" ? 0 : 1]!.getAttribute("data-enabled");
const button = (name: string) => [...host!.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === name)!;

afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

describe("LM-POPRAVI-ADMIN-WEB-LOGIKA", () => {
  it("is the application administrator's page only, not the faculty's", () => {
    const page = PAGES.find((p) => p.path === EDITOR_REPAIR)!;
    expect(page.roles).toEqual([]);
    expect(page.accounts).toEqual(["app_admin"]);
  });
  it("shows every faculty off by default and switches one on only after the server's confirmation", async () => {
    const after: RepairRead = { kind: "ready", faculties: [{ ...A, enabled: true, changedAt: "2026-12-19T10:00:00.000Z" }, B] };
    const s = source([{ kind: "ready", faculties: [A, B] }, after], [{ kind: "confirmed" }]);
    await mount(s);
    expect(state("fakultet-a")).toBe("false");
    expect(state("fakultet-b")).toBe("false");
    await act(async () => { button("Uključi: Fakultet A").click(); });
    await settle();
    expect(s.sent).toEqual([["fakultet-a", true]]);
    expect(state("fakultet-a")).toBe("true");
    expect(state("fakultet-b")).toBe("false");
    expect(host!.textContent).toContain("Lektin popravak je uključen: Fakultet A.");
  });
  it("an unconfirmed or refused change leaves the state as read and says so", async () => {
    const s = source([{ kind: "ready", faculties: [A, B] }], [{ kind: "unconfirmed" }, { kind: "refused", reason: "forbidden" }]);
    await mount(s);
    await act(async () => { button("Uključi: Fakultet B").click(); });
    await settle();
    expect(state("fakultet-b")).toBe("false");
    expect(host!.querySelector('[role="alert"]')?.textContent).toBe(t.unconfirmed);
    expect(host!.querySelector('[role="status"]')?.textContent).toBe("");
    await act(async () => { button("Uključi: Fakultet B").click(); });
    await settle();
    expect(host!.querySelector('[role="alert"]')?.textContent).toBe(t.refused.forbidden);
    expect(state("fakultet-b")).toBe("false");
  });
  it("shows refused and unavailable reads as such", async () => {
    await mount(source([{ kind: "forbidden" }]));
    expect(host!.textContent).toContain(t.forbidden);
    expect(host!.querySelector("table")).toBeNull();
  });
});
