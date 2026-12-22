// @vitest-environment jsdom
// NF-N-OCJENA-WEB: the working grade card over a stand-in client. Invented work only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WorkGrade } from "./WorkGrade";
import { workGradeHr as t } from "./messages.hr";
import type { Call } from "./work-grade-port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const E = (over: object) => ({ id: "e1", grade: "3", previousGrade: null, reason: null, published: false, justificationId: null, authorId: "u1", recordedAt: "2026-12-01T10:00:00Z", ...over });
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const fail = (status: number) => ({ ok: false, status, code: "x" });
const state = (current: object | null, history: object[] = current ? [current] : []) => ({ official: false, current, shown: current, history });

describe("WorkGrade", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (call: Call) => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(WorkGrade, { documentId: "d1", call })));
    await settle();
    return host;
  };
  const client = (table: Record<string, (input: { body?: unknown }) => unknown>) =>
    vi.fn(async (id: string, input: { body?: unknown }) => table[id]!(input)) as unknown as Call & ReturnType<typeof vi.fn>;
  const click = async (el: Element) => { act(() => { (el as HTMLElement).click(); }); await settle(); };
  const radio = (host: HTMLElement, label: string) => [...host.querySelectorAll("label")].find((l) => l.textContent === label)!.querySelector("input")!;

  it("says the grade is working, not final, and that the official one is in ISVU; nothing is entered yet", async () => {
    const host = await mount(client({ "teacher.work-grade.get": () => ok(state(null)) }));
    expect(host.textContent).toContain("Ovo je radna ocjena, nije konačna. Službena ocjena je u ISVU-u.");
    expect(host.textContent).toContain(t.none);
    expect(host.textContent).toContain(t.historyEmpty);
  });

  it("changes state only after the server confirmed, and sends the body to the contract route", async () => {
    const saved = E({ id: "e2", grade: "4", published: true });
    const call = client({ "teacher.work-grade.get": () => ok(state(null)), "teacher.work-grade.put": () => ok(state(saved)) });
    const host = await mount(call);
    await click(radio(host, t.gradeNames["4"]!));
    await click(radio(host, t.gradeNames["4"]!).closest("div")!.parentElement!.querySelector("input[type=checkbox]")!);
    await click([...host.querySelectorAll("button")].find((b) => b.textContent === t.save)!);
    expect(call).toHaveBeenCalledWith("teacher.work-grade.put", { params: { documentId: "d1" }, query: undefined, body: { grade: "4", reason: null, publish: true } });
    expect(host.textContent).toContain(t.saved);
    expect(host.textContent).toContain("objavljeno studentu");
  });

  it("a failed save keeps the earlier state and says so", async () => {
    const call = client({ "teacher.work-grade.get": () => ok(state(E({}))), "teacher.work-grade.put": () => fail(503) });
    const host = await mount(call);
    await click(radio(host, t.gradeNames["3"]!));
    await click([...host.querySelectorAll("button")].find((b) => b.textContent === t.save)!);
    expect(host.textContent).toContain(t.failed);
    expect(host.querySelector("[role=status]")!.textContent).toContain("3 (dobar)");
  });

  it("a refused save (409) says it is not saved and what to check, without guessing one cause", async () => {
    const call = client({ "teacher.work-grade.get": () => ok(state(null)), "teacher.work-grade.put": () => fail(409) });
    const host = await mount(call);
    await click(radio(host, t.gradeNames["3"]!));
    await click([...host.querySelectorAll("button")].find((b) => b.textContent === t.save)!);
    expect(host.textContent).toContain("Ocjena nije spremljena na poslužitelju. Osvježite rad i provjerite je li predan");
    expect(host.textContent).not.toContain("u međuvremenu izmijenjena");
    expect(host.textContent).not.toContain(t.saved);
  });

  it("a changed grade without a reason is not sent", async () => {
    const call = client({ "teacher.work-grade.get": () => ok(state(E({}))), "teacher.work-grade.put": () => ok(state(E({}))) });
    const host = await mount(call);
    await click(radio(host, t.gradeNames["5"]!));
    await click([...host.querySelectorAll("button")].find((b) => b.textContent === t.save)!);
    expect(host.textContent).toContain(t.errors.reasonNeeded);
    expect(call).not.toHaveBeenCalledWith("teacher.work-grade.put", expect.anything());
  });

  it("an unknown or foreign work reads as not found, a read error as unavailable with a retry", async () => {
    const gone = await mount(client({ "teacher.work-grade.get": () => fail(404) }));
    expect(gone.textContent).toContain(t.notFound);
    act(() => root?.unmount());
    const down = await mount(client({ "teacher.work-grade.get": () => fail(503) }));
    expect(down.textContent).toContain(t.unavailable);
    expect(down.textContent).toContain(t.retry);
  });

  it("the history lists earlier entries newest first with the reason, in no order of grade", async () => {
    const a = E({ id: "a", grade: "5", recordedAt: "2026-12-01T10:00:00Z" });
    const b = E({ id: "b", grade: "2", previousGrade: "5", reason: "Dorada teksta.", recordedAt: "2026-12-05T10:00:00Z" });
    const host = await mount(client({ "teacher.work-grade.get": () => ok(state(b, [a, b])) }));
    const items = [...host.querySelectorAll("ul li")].map((l) => l.textContent ?? "");
    expect(items[0]).toContain("2026-12-05");
    expect(items[0]).toContain("Razlog: Dorada teksta.");
    expect(items[1]).toContain("2026-12-01");
  });
});
