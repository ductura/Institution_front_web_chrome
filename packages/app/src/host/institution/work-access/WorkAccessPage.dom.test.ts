// @vitest-environment jsdom
// NF-A-TRAG-PRISTUPA-WEB: the page as it runs in the browser, over an in-memory server. Invented people and works only.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import type { TrailCall } from "./contract";
import { demoEntries, fakeTrailServer, PERSON, WORK } from "./fake-port";
import { workAccessMessages as t } from "./messages.hr";
import WorkAccessPage from "./WorkAccessPage";

// The date formatters read the person's region from the personal settings; no answer from the server here, so the
// defaults hold and the stubbed fetch below only sees the calls of the page itself.
vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const page = PAGES.find((p) => p.path === "/ustanova/trag-pristupa") as Page;
let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

async function show(role: "admin" | "teacher" | "student" | null, call: TrailCall) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role, institution: null } },
      createElement(WorkAccessPage, { call: () => call })));
  });
  await settle();
}
const close = () => { act(() => root?.unmount()); host?.remove(); root = null; host = null; };
afterEach(close);

const text = () => host!.textContent ?? "";
const button = (name: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === name);
const click = async (element: HTMLElement | undefined) => {
  expect(element).toBeDefined();
  await act(async () => { element!.click(); });
  await settle();
};
const field = (label: string) => {
  const own = [...host!.querySelectorAll("label")].find((l) => l.textContent === label)!;
  return host!.querySelector<HTMLInputElement>(`[id="${own.htmlFor}"]`)!;
};
const type = async (label: string, value: string) => {
  const input = field(label);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const violations = async () => (await axe.run(host!, { runOnly: { type: "tag", values: TAGS } })).violations.map((v) => v.id);

describe("NF-A-TRAG-PRISTUPA-WEB page", () => {
  it("shows anyone but the administrator a calm refusal and reads nothing", async () => {
    for (const role of ["teacher", "student", null] as const) {
      const srv = fakeTrailServer();
      await show(role, srv.call);
      expect(text()).toContain(t.denied);
      expect(srv.queries).toEqual([]);
      expect(host!.querySelectorAll("button, input, table")).toHaveLength(0);
      close();
    }
  });

  it("shows the loading state until the server answers", async () => {
    let answer: (() => void) | null = null;
    const srv = fakeTrailServer();
    const slow: TrailCall = (id, input) => new Promise((done) => { answer = () => done(srv.call(id, input)); });
    await show("admin", slow);
    expect(host!.querySelector("[aria-busy='true']")).not.toBeNull();
    expect(host!.querySelector("table")).toBeNull();
    expect(text()).not.toContain(t.emptyTitle);
    await act(async () => { answer!(); });
    await settle();
    expect(host!.querySelector("table")).not.toBeNull();
  });

  it("shows who, role, work and when, an anonymous peer reviewer, and no text of a work, total or count", async () => {
    const srv = fakeTrailServer();
    await show("admin", srv.call);
    expect(srv.queries).toEqual([{}]);
    const headers = [...host!.querySelectorAll("th[scope='col']")].map((th) => th.textContent);
    expect(headers).toEqual([t.when, t.who, t.role, t.work, t.surface]);
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(50);
    for (const part of ["Ana Ogledna", "Ivo Primjerić", t.reviewer, t.unnamed, t.untitled, t.roles.teacher, t.roles.mentor, t.roles.peer_reviewer, "Student: Marta Testić", "Ogledni kolegij iz metodologije, 2026./2027.", t.workId(WORK.esej), t.privacy]) {
      expect(text(), part).toContain(part);
    }
    // The anonymous reviewer's row offers no filter by person: there is no person to show.
    const reviewerRow = [...host!.querySelectorAll("tbody tr")].find((row) => row.textContent?.includes(t.reviewer))!;
    expect([...reviewerRow.querySelectorAll("button")].map((b) => b.textContent)).toEqual([t.onlyThisWork]);
    expect(text()).not.toMatch(/\d\s?%|ukupno|broj otvaranja:|posjet|trajanj[ea] \d|rizik|sumnj|rang/i);
    expect(await violations()).toEqual([]);
  });

  it("pages forward and back by the server's nextPage, with no total of rows", async () => {
    const srv = fakeTrailServer();
    await show("admin", srv.call);
    expect(button(t.previous)!.disabled).toBe(true);
    expect(text()).toContain(t.pageLabel(1));
    await click(button(t.next));
    expect(srv.queries.at(-1)).toEqual({ page: "2" });
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(10);
    expect(button(t.next)!.disabled).toBe(true);
    expect(text()).toContain(t.pageLabel(2));
    await click(button(t.previous));
    expect(srv.queries.at(-1)).toEqual({});
  });

  it("filters by person and by work from a row, and by period from the fields, each from the first page", async () => {
    const srv = fakeTrailServer();
    await show("admin", srv.call);
    await click(button(t.next));
    await click([...host!.querySelectorAll("tbody tr")].find((row) => row.textContent?.includes("Ana Ogledna"))!.querySelector("button")!);
    expect(srv.queries.at(-1)).toEqual({ personId: PERSON.ana });
    expect(field(t.filterPerson).value).toBe(PERSON.ana);
    expect([...host!.querySelectorAll("tbody tr")].every((row) => row.textContent?.includes("Ana Ogledna"))).toBe(true);
    await click(button(t.onlyThisWork));
    expect(srv.queries.at(-1)).toEqual({ personId: PERSON.ana, documentId: expect.any(String) });
    await type(t.filterFrom, "10. 12. 2026.");
    await type(t.filterTo, "10. 12. 2026.");
    await click(button(t.apply));
    expect(srv.queries.at(-1)).toMatchObject({ since: "2026-12-09T23:00:00.000Z", until: "2026-12-10T23:00:00.000Z" });
    await click(button(t.reset));
    expect(srv.queries.at(-1)).toEqual({});
    expect(field(t.filterPerson).value).toBe("");
  });

  it("a wrong filter says what is wrong next to its field and reads nothing", async () => {
    const srv = fakeTrailServer();
    await show("admin", srv.call);
    await type(t.filterPerson, "ana");
    await click(button(t.apply));
    expect(text()).toContain(t.problems.person);
    await type(t.filterPerson, "");
    await type(t.filterFrom, "12. 12. 2026.");
    await type(t.filterTo, "1. 12. 2026.");
    await click(button(t.apply));
    expect(text()).toContain(t.problems.period);
    // A day that does not exist, typed into the real day field, blocks the read instead of dropping the limit.
    await type(t.filterTo, "");
    await type(t.filterFrom, "30. 2. 2026.");
    await click(button(t.apply));
    expect(text()).toContain(t.problems.from);
    // A valid day changed into text that is not a day keeps blocking, too.
    await type(t.filterFrom, "1. 12. 2026.");
    await type(t.filterFrom, "1. 12. 2026.x");
    await click(button(t.apply));
    expect(text()).toContain(t.problems.from);
    expect(srv.queries).toEqual([{}]);
    expect(await violations()).toEqual([]);
  });

  it("a work of another institution reads as not found, and the filters can be reset", async () => {
    const srv = fakeTrailServer();
    await show("admin", srv.call);
    await type(t.filterWork, "rad-druge-ustanove");
    await click(button(t.apply));
    expect(srv.queries.at(-1)).toEqual({ documentId: "rad-druge-ustanove" });
    expect(text()).toContain(t.readErrors.notFound);
    expect(text()).not.toContain(t.noMatchTitle);
    expect(host!.querySelector("table")).toBeNull();
    expect([...host!.querySelectorAll("button")].filter((b) => b.textContent === t.reset)).toHaveLength(1);
    await click(button(t.reset));
    expect(srv.queries.at(-1)).toEqual({});
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(50);
  });

  it("an empty trail says so; an empty filtered trail and a page past the last say so differently", async () => {
    await show("admin", fakeTrailServer({ entries: [] }).call);
    expect(text()).toContain(t.emptyTitle);
    expect(host!.querySelector("table")).toBeNull();
    expect(await violations()).toEqual([]);
    close();
    const srv = fakeTrailServer({ entries: demoEntries(4) });
    await show("admin", srv.call);
    await type(t.filterFrom, "1. 1. 2026.");
    await type(t.filterTo, "2. 1. 2026.");
    await click(button(t.apply));
    expect(text()).toContain(t.noMatchTitle);
    expect(text()).not.toContain(t.emptyTitle);
  });

  it("401, 403, 503, an unreadable answer and a dropped connection show their own text; 403 offers no new read, the others read again", async () => {
    for (const [opts, message] of [[{ status: 401 }, t.readErrors.signedOut], [{ status: 403 }, t.readErrors.denied], [{ status: 503 }, t.readErrors.unavailable], [{ status: 0, code: "unexpected" }, t.readErrors.unavailable], [{ throws: true }, t.readErrors.unavailable]] as const) {
      const srv = fakeTrailServer(opts);
      await show("admin", srv.call);
      expect(text()).toContain(message);
      expect(text()).not.toContain(t.emptyTitle);
      expect(host!.querySelector("table")).toBeNull();
      if ("status" in opts && opts.status === 403) expect(button(t.retry)).toBeUndefined();
      else {
        expect(await violations()).toEqual([]);
        await click(button(t.retry));
        expect(srv.queries).toHaveLength(2);
      }
      close();
    }
  });
});
