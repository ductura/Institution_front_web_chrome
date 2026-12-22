// @vitest-environment jsdom
// WEB-OP-SESIJE-UZIVO as it runs in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LIVE_SESSIONS, PAGES, SECURITY_KEY, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { answer, INSTITUTION_A, INSTITUTION_B, session } from "./fixtures";
import LiveSessionsPage from "./LiveSessionsPage";
import { liveSessionsMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

/** Answers in turn (the last one repeats); records every URL asked. */
function stub(...bodies: (() => Response)[]) {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    urls.push(String(input instanceof Request ? input.url : input));
    return (bodies[Math.min(urls.length - 1, bodies.length - 1)] ?? (() => new Response("{}", { status: 404 })))();
  });
  return urls;
}

async function mount(role: "admin" | null) {
  const page = PAGES.find((p) => p.path === LIVE_SESSIONS) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role, institution: null } }, createElement(LiveSessionsPage)));
  });
  await settle();
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
});

const text = () => host!.textContent ?? "";
const status = () => host!.querySelector('[role="status"][aria-live="polite"]')!;
const selects = () => [...host!.querySelectorAll("select")];
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent?.includes(label))!;
const rows = () => host!.querySelectorAll("tbody tr").length;
const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
};

const operatorData = [session(1, "student"), session(2, "teacher"), session(3, "student", INSTITUTION_B)];

describe("Aktivne sesije: operater", () => {
  it("čita /ops, pokazuje brojke po ulozi i tablicu bez osobnih podataka; filtri sužavaju bez novog zahtjeva", async () => {
    const urls = stub(() => Response.json(answer(operatorData)));
    await mount(null);
    expect(urls.map((u) => new URL(u).pathname)).toEqual(["/api/v1/ops/sessions/live"]);
    expect(text()).toContain(t.total);
    expect(text()).toContain(t.roles.student);
    expect(rows()).toBe(3);
    expect(host!.querySelector("table")!.textContent).not.toMatch(/@/);
    // Tiles carry the per-role numbers; the bars list every role with its number in text.
    expect(text()).toContain(t.tiles.student);
    const bars = [...host!.querySelectorAll("li")].map((li) => li.textContent);
    expect(bars).toEqual(expect.arrayContaining([`${t.barLabels.student}2`, `${t.barLabels.teacher}1`, `${t.barLabels.mentor}0`]));
    // The role capsule offers all plus only the roles with a session; the press is announced by aria-pressed.
    const capsule = [...host!.querySelectorAll("button[aria-pressed]")].map((b) => b.textContent);
    expect(capsule).toEqual([t.allRoles, t.barLabels.teacher, t.barLabels.student]);
    const [institution] = selects();
    expect(institution!.disabled).toBe(false);
    const student = [...host!.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")].find((b) => b.textContent === t.barLabels.student)!;
    await act(async () => { student.click(); });
    expect(student.getAttribute("aria-pressed")).toBe("true");
    expect(rows()).toBe(2);
    await act(async () => { institution!.value = INSTITUTION_B; institution!.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(rows()).toBe(1);
    expect(urls).toHaveLength(1);
    await audit();
  });

  it("gumb Osvježi čita ponovno; promjena ukupnog broja javlja se jednom, isti broj ne", async () => {
    stub(() => Response.json(answer(operatorData)), () => Response.json(answer(operatorData)), () => Response.json(answer(operatorData.slice(0, 1))));
    await mount(null);
    expect(status().textContent).toBe("");
    await act(async () => { button(t.refresh).click(); });
    await settle();
    expect(status().textContent).toBe("");
    await act(async () => { button(t.refresh).click(); });
    await settle();
    expect(status().textContent).toBe("Uživo: 1");
  });

  it("odbijanje i nedostupnost pokazuju poruku, bez tablice", async () => {
    stub(() => Response.json({ error: "forbidden" }, { status: 403 }));
    await mount(null);
    expect(text()).toContain(t.denied);
    const key = [...host!.querySelectorAll("a")].find((a) => a.textContent?.includes(t.keyLink));
    expect(key?.getAttribute("href")).toBe(`/aplikacija${SECURITY_KEY}`);
    expect(text()).toContain(t.autoRefreshStopped);
    expect(text()).not.toContain(t.autoRefresh);
    expect(rows()).toBe(0);
    act(() => root?.unmount()); host?.remove(); vi.unstubAllGlobals();
    stub(() => new Response("{}", { status: 503 }));
    await mount(null);
    expect(text()).toContain(t.unavailable);
    expect(text()).toContain(t.autoRefresh);
    expect(host!.querySelectorAll("button")).toHaveLength(1);
    await audit();
  });
});

describe("Aktivne sesije: odrezan popis i stupci", () => {
  it("ustanova izvan učitanih redaka daje poruku o odrezanom popisu; stupac početka sesije", async () => {
    const loaded = [session(1, "student")];
    stub(() => Response.json(answer(loaded, {
      total: 101,
      byRole: [{ role: "institution_admin", sessions: 0 }, { role: "network_engineer", sessions: 0 }, { role: "mentor", sessions: 0 }, { role: "teacher", sessions: 0 }, { role: "student", sessions: 101 }, { role: "none", sessions: 0 }],
      byInstitution: [{ institutionId: INSTITUTION_A, sessions: 100 }, { institutionId: INSTITUTION_B, sessions: 1 }],
      next: { afterIssuedAt: loaded[0]!.issuedAt, afterSessionId: loaded[0]!.sessionId },
    })));
    await mount(null);
    expect([...host!.querySelectorAll("thead th")].map((th) => th.textContent)).toContain(t.issuedAt);
    expect(t.issuedAt).toBe("Početak sesije");
    const institution = selects()[0]!;
    await act(async () => { institution.value = INSTITUTION_B; institution.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(host!.querySelectorAll("tbody th")).toHaveLength(0);
    expect(text()).toContain(t.noMatchTruncated);
    expect(text()).not.toContain(t.noMatch);
    await audit();
  });
});

describe("Aktivne sesije: administrator ustanove", () => {
  it("čita samo /institution, nikad /ops, i ne nudi izbor ustanove", async () => {
    const urls = stub(() => Response.json(answer([session(1, "student"), session(2, "mentor")])));
    await mount("admin");
    await act(async () => { button(t.refresh).click(); });
    await settle();
    const paths = urls.map((u) => new URL(u).pathname);
    expect(paths.every((p) => p === "/api/v1/institution/sessions/live")).toBe(true);
    expect(paths.some((p) => p.includes("/ops/"))).toBe(false);
    // The administrator sees only their own institution, so there is nothing to choose: no institution
    // select at all, and the lead says whose sessions these are.
    expect(selects()).toHaveLength(0);
    expect(text()).toContain(t.leadInstitution);
    expect(text()).not.toContain(t.institutions.replace("{count}", ""));
    expect(rows()).toBe(2);
    await audit();
  });

  it("odbijanje traži pristup administratora ustanove, bez sigurnosnog ključa", async () => {
    stub(() => Response.json({ error: "forbidden" }, { status: 403 }));
    await mount("admin");
    expect(text()).toContain(t.deniedInstitution);
    expect(text()).not.toContain(t.denied);
    expect(host!.querySelectorAll("a")).toHaveLength(0);
    await audit();
  });

  it("odgovor ustanove s tuđom ustanovom ne prikazuje se", async () => {
    stub(() => Response.json(answer([session(1, "student", INSTITUTION_A), session(2, "student", INSTITUTION_B)])));
    await mount("admin");
    expect(text()).toContain(t.unavailable);
    expect(rows()).toBe(0);
  });
});
