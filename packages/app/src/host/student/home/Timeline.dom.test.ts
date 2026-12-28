// @vitest-environment jsdom
// STU-OPTERECENJE-WEB on the semester line: every deadline is a button named in words, and a crowded week is said.
import { createElement as h } from "react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
import { clean, mountNode, press } from "./task-desk.test-support";
import type { TaskRow } from "./model";
import { Timeline, writtenLines } from "./Timeline";
import { forgetDetails } from "./details";
import * as notices from "../../../../../../src/client/student-notice.ts";

afterEach(() => { clean(); forgetDetails(); vi.restoreAllMocks(); });
const NOW = Date.parse("2026-12-16T10:00:00.000Z");
const row = (id: string, title: string, dueAt: string, more: Partial<TaskRow> = {}): TaskRow => ({ id, title, course: "Probni kolegij", kind: "zadatak", dueAt, extended: false, originalDueAt: dueAt, typeLabel: "Zadatak", practice: false, ...more });
const draw = async (rows: TaskRow[], onPick = vi.fn(), picked: string | null = null) => (await mountNode(h(Timeline, { rows, now: NOW, picked, onPick }))).host;

it("names every sheet, marks the chosen one and opens its task", async () => {
  const rows = [row("a", "Probni esej", "2026-12-17T10:00:00Z"), row("b", "Probni prikaz", "2026-11-20T10:00:00Z", { kind: "predano" })];
  const onPick = vi.fn();
  const host = await draw(rows, onPick, "a");
  const sheets = [...host.querySelectorAll("button")];
  expect(sheets.map((one) => [one.getAttribute("aria-label"), one.getAttribute("aria-pressed")])).toEqual([
    ["Probni prikaz, predano, rok 20. 11. 2026.", "false"], ["Probni esej, rok 17. 12. 2026.", "true"]]);
  await press(sheets[0]!);
  expect(onPick).toHaveBeenCalledExactlyOnceWith(rows[1]);
  expect(host.querySelector("section")!.getAttribute("aria-label")).toBe("Semestar");
  expect(host.textContent).toContain("Danas");
});

it("says a crowded week and a close pair, also where there is no room to draw the words", async () => {
  const host = await draw([
    row("a", "Probni esej", "2026-12-17T10:00:00Z"), row("b", "Probna zadaća", "2026-12-18T10:00:00Z"),
    row("c", "Probni seminar", "2026-12-27T20:00:00Z"), row("d", "Probni prikaz", "2026-12-29T10:00:00Z"),
  ]);
  const words = [...host.querySelectorAll("br")].map((br) => br.parentElement!.textContent);
  expect(words).toEqual(["Dva roka u istom tjednu", "Dva roka u dva dana"].map((text) => text.replace("roka ", "roka")));
});

it("says nothing of a load that is not there, and is not drawn without a deadline", async () => {
  expect((await draw([row("a", "Probni esej", "2026-12-17T10:00:00Z")])).querySelector("br")).toBeNull();
  expect((await draw([row("a", "Probni esej", "")])).innerHTML).toBe("");
});

it("says how much of a started work is written and fills its lines to that share", async () => {
  vi.spyOn(notices, "readStudentNotice").mockImplementation(async (id: string) =>
    ({ kind: "available", view: { assignmentId: id, wordMin: id === "a" ? 1500 : null, wordMax: null } }) as unknown as Awaited<ReturnType<typeof notices.readStudentNotice>>);
  const host = await draw([
    row("a", "Probni esej", "2026-12-17T10:00:00Z", { kind: "rad", words: 750 }), row("b", "Probna zadaća", "2026-12-28T10:00:00Z", { kind: "rad", words: 900 }),
    row("c", "Probni seminar", "2027-01-10T10:00:00Z")]);
  expect([...host.querySelectorAll("button")].map((one) => one.getAttribute("aria-label"))).toEqual([
    "Probni esej, rok 17. 12. 2026., napisano 750 od 1.500 riječi", "Probna zadaća, rok 28. 12. 2026.", "Probni seminar, rok 10. 1. 2027."]);
  // Only the started works are read, once each.
  expect(vi.mocked(notices.readStudentNotice).mock.calls.map(([id]) => id)).toEqual(["a", "b"]);
  const sum = (share: number) => writtenLines(share).reduce((all, w) => all + w, 0);
  expect(sum(0.5)).toBeCloseTo(sum(1) / 2, 0);
  expect([writtenLines(0), sum(3)]).toEqual([[], sum(1)]);
});
