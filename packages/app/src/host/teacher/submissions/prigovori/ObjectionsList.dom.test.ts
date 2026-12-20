// @vitest-environment jsdom
// NF-N-PRIGOVOR-WEB: the objections of one assignment on the submissions page. Invented students and texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import ObjectionsList, { orderRows } from "./ObjectionsList";
import { objectionsListHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const S1 = "00000000-0000-4000-8000-0000000000c1";
const S2 = "00000000-0000-4000-8000-0000000000c2";
const S3 = "00000000-0000-4000-8000-0000000000c3";
const row = (id: string, studentId: string, over: Record<string, unknown> = {}) => ({
  id, publicationId: "00000000-0000-4000-8000-0000000000a1", criterionId: "tema", nodeId: null, text: `Prigovor ${id.slice(-2)}`, state: "received",
  answer: null, correctedPublicationId: null, createdAt: "2026-12-11T09:00:00.000Z", answeredAt: null,
  documentId: `d-${studentId.slice(-2)}`, studentId, answeredBy: null, ...over,
});
const B = (n: number) => `00000000-0000-4000-8000-0000000000b${n}`;
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const NAMES = { [S1]: "Marta Ogledna", [S2]: "Ana Ogledna" };

describe("ObjectionsList", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (call: unknown, over: Record<string, unknown> = {}) => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(ObjectionsList, { call: call as never, assignmentId: "a1", names: NAMES, workHref: (d: string) => `/rad/${d}`, ...over })));
    await settle();
    return host;
  };
  const client = (rows: unknown[], objections?: unknown) => vi.fn(async (id: string) => (id === "teacher.assessment-objections.get"
    ? (objections ?? ok({ objections: rows }))
    : ok({ version: 1, criteria: [{ id: "tema", title: "Tema", levels: [] }, { id: "arg", title: "Argument", levels: [] }] })));

  it("lists the objections alphabetically by student, then criterion, with the state in words and the link to the review", async () => {
    const host = await mount(client([
      row(B(1), S1), row(B(2), S2, { criterionId: "tema" }), row(B(3), S2, { criterionId: "arg", state: "answered", answer: "Ok.", answeredAt: "2026-12-12T09:00:00.000Z" }),
      row(B(4), S3, { criterionId: null }),
    ]));
    const rows = [...host.querySelectorAll("[data-testid=prigovori-red]")];
    expect(rows.map((r) => r.querySelector("strong")?.textContent)).toEqual(["Student 1", "Ana Ogledna", "Ana Ogledna", "Marta Ogledna"]);
    expect(rows.map((r) => r.querySelector("p")?.textContent)).toEqual([t.wholeAssessment, "Argument", "Tema", "Tema"]);
    expect(rows[1]!.querySelector("[data-testid=prigovori-stanje-reda]")?.textContent).toBe(`${t.stateLabel}: ${t.states.answered}.`);
    expect(rows[2]!.querySelector("a")?.textContent).toBe(t.answerLink);
    expect(rows[1]!.querySelector("a")?.textContent).toBe(t.viewLink);
    expect(rows[3]!.querySelector("a")?.getAttribute("href")).toBe("/rad/d-c1");
    expect(host.textContent).not.toContain(S1);
    expect(host.textContent).not.toMatch(/%|\bbod|zbroj|sumnj/i);
  });

  it("orderRows ignores the date of the objection and the text", () => {
    const base = row(B(1), S1) as never;
    const rows = [{ ...(base as object), studentId: S1, createdAt: "2026-12-01T00:00:00.000Z" }, { ...(base as object), studentId: S2, createdAt: "2026-11-01T00:00:00.000Z" }] as never[];
    expect(orderRows(rows, (id) => NAMES[id as keyof typeof NAMES] ?? "", () => "").map((r: { studentId: string }) => r.studentId)).toEqual([S2, S1]);
  });

  it("says when there is none; an unavailable read is an alert with a retry, 403 and 404 are told, 401 leaves the list to sign-in", async () => {
    expect((await mount(client([]))).querySelector("[data-testid=prigovori-nema]")?.textContent).toBe(t.none);
    act(() => root!.unmount()); document.body.innerHTML = "";
    const down = await mount(client([], { ok: false, status: 503, code: "unavailable" }));
    expect(down.querySelector("[data-testid=prigovori-stanje] [role=alert]")?.textContent).toBe(t.unavailable);
    act(() => root!.unmount()); document.body.innerHTML = "";
    expect((await mount(client([], { ok: false, status: 403, code: "forbidden" }))).querySelector("[data-testid=prigovori-stanje]")?.textContent).toBe(t.forbidden);
    act(() => root!.unmount()); document.body.innerHTML = "";
    expect((await mount(client([], { ok: false, status: 404, code: "not_found" }))).querySelector("[data-testid=prigovori-stanje]")?.textContent).toBe(t.notFound);
    act(() => root!.unmount()); document.body.innerHTML = "";
    const end = vi.fn();
    const out = await mount(client([], { ok: false, status: 401, code: "unauthorized" }), { onSignedOut: end });
    expect(end).toHaveBeenCalledTimes(1);
    expect(out.innerHTML).toBe("");
  });
});
