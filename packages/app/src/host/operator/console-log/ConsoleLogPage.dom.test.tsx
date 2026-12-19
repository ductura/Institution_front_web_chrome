// @vitest-environment jsdom
// Dnevnik radnji konzole (KONZ-PRIKAZ-WEB): states loading / empty / error / denied, filters, period and older entries. Entries are invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { entry } from "./fixtures";
import { consoleLogMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("../../context", () => ({ useHost: () => ({ role: "network_engineer" }) }));
const urls: string[] = [];
let answer: (url: URL) => Promise<Response> = async () => Response.json({});
vi.mock("./read", async (original) => {
  const real = await original<typeof import("./read")>();
  return { ...real, readConsoleLog: (o: Parameters<typeof real.readConsoleLog>[0]) => real.readConsoleLog({ ...o, baseUrl: "https://ductura.example.invalid", fetchImpl: (u) => { const url = new URL(String(u)); urls.push(url.search); return answer(url); } }) };
});

import ConsoleLogPage from "./ConsoleLogPage";

let root: Root | null = null;
let host: HTMLElement | null = null;
async function show(next: (url: URL) => Promise<Response>) {
  urls.length = 0;
  answer = next;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => { root!.render(h(ConsoleLogPage)); });
  await act(async () => {});
}
const text = () => host!.textContent ?? "";
const rowsCount = () => host!.querySelectorAll("tbody tr").length;
const click = async (label: string) => { await act(async () => { [...host!.querySelectorAll("button")].find((b) => b.textContent === label)!.click(); }); };
const set = async (el: HTMLInputElement | HTMLSelectElement, value: string) => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })); });
};
const field = (label: string) => host!.querySelector<HTMLInputElement & HTMLSelectElement>(`#${CSS.escape([...host!.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label))!.htmlFor)}`)!;
const rows = [
  entry(1, { action: "login_succeeded", subjectKind: "account" }),
  entry(2, { actorName: { givenName: "Božo", familyName: "Čorić" }, action: "network_tool_run", subjectKind: "network_tool_run" }),
  entry(3, { actorName: { givenName: "Ana", familyName: "Šimić" }, action: "logout", subjectKind: "session" }),
];

afterEach(() => { act(() => root?.unmount()); host?.remove(); document.body.innerHTML = ""; root = null; host = null; });

describe("ConsoleLogPage", () => {
  it("učitavanje: kartica je zauzeta, bez tablice", async () => {
    await show(() => new Promise<Response>(() => {}));
    expect(host!.querySelector("table")).toBeNull();
    expect(host!.querySelector("[aria-busy='true']")).not.toBeNull();
  });

  it("prazno: kaže da nema radnji i ne nudi filtre redaka", async () => {
    await show(async () => Response.json({ entries: [], next: null }));
    expect(text()).toContain(t.emptyTitle);
    expect(host!.querySelector("[role=search]")).toBeNull();
  });

  it("nema ovlasti (403): poruka, nijedan redak, a razlikuje se od greške", async () => {
    await show(async () => Response.json({ error: "forbidden" }, { status: 403 }));
    expect(text()).toContain(t.denied);
    expect(text()).not.toContain(t.unavailable);
    expect(host!.querySelector("table")).toBeNull();
  });

  it("greška: poruka, a ponovni pokušaj čita opet", async () => {
    let calls = 0;
    await show(async () => { calls += 1; return calls === 1 ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json({ entries: rows, next: null }); });
    expect(text()).toContain(t.unavailable);
    expect(text()).not.toContain(t.emptyTitle);
    await click(t.retry);
    await act(async () => {});
    expect(rowsCount()).toBe(3);
  });

  it("redovi: najnovije prvo, ime i uloga, bez brojača po osobi", async () => {
    await show(async () => Response.json({ entries: rows, next: null }));
    const first = host!.querySelector("tbody tr")!.textContent!;
    expect(first).toContain("Ana Šimić (operater)");
    expect(rowsCount()).toBe(3);
    expect(text()).not.toMatch(/\d+\s*(radnji|radnje|zapisa)/);
    expect(host!.querySelector("table")!.textContent).not.toMatch(/0000/);
  });

  it("filteri po osobi, vrsti i predmetu sužavaju prikaz bez novog čitanja; Očisti ih vraća sve", async () => {
    await show(async () => Response.json({ entries: rows, next: null }));
    const reads = urls.length;
    await set(field(t.filterPerson), "bozo");
    expect(rowsCount()).toBe(1);
    await set(field(t.filterAction), "logout");
    expect(host!.querySelector("table")).toBeNull();
    expect(text()).toContain(t.noMatchTitle);
    await click(t.filterReset);
    expect(rowsCount()).toBe(3);
    await set(field(t.filterSubject), "session");
    expect(rowsCount()).toBe(1);
    expect(urls.length).toBe(reads);
  });

  it("razdoblje se šalje poslužitelju; obrnuto razdoblje ne šalje ništa i ne dopušta primjenu", async () => {
    await show(async () => Response.json({ entries: rows, next: null }));
    expect(urls).toHaveLength(1);
    expect(urls[0]).toMatch(/from=.*&to=/);
    await set(field(t.filterFrom), "2026-12-10");
    await set(field(t.filterTo), "2026-12-01");
    expect(text()).toContain(t.periodInvalid);
    expect([...host!.querySelectorAll("button")].find((b) => b.textContent === t.apply)!.disabled).toBe(true);
    await set(field(t.filterTo), "2026-12-12");
    await click(t.apply);
    await act(async () => {});
    expect(urls).toHaveLength(2);
    expect(decodeURIComponent(urls[1]!)).toContain("from=");
  });

  it("starije radnje: gumb učitava iza kursora i dodaje retke; pad pri tome zadržava učitano", async () => {
    let fail = true;
    await show(async (url) => url.searchParams.has("after")
      ? (fail ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json({ entries: [entry(0, { actorName: { givenName: "Iva", familyName: "Horvat" } })], next: null }))
      : Response.json({ entries: rows, next: 1 }));
    expect(text()).toContain(t.partNote);
    await click(t.more);
    expect(text()).toContain(t.moreFailed);
    expect(rowsCount()).toBe(3);
    fail = false;
    await click(t.more);
    expect(rowsCount()).toBe(4);
    expect(text()).not.toContain(t.more);
    expect(urls.at(-1)).toContain("after=1");
  });
});
