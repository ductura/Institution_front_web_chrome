import { beforeEach, expect, it, vi } from "vitest";
import { readPeople, readRoleItems } from "./role-items";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => api }));

const ok = (body: unknown) => ({ ok: true, status: 200, body });
beforeEach(() => { api.mockReset(); });

it("offers the teacher's own tasks and submissions first, then loads each roster once on demand", async () => {
  const task = { id: "x", title: "Skica", dueAt: "2026-12-10T12:00:00Z" };
  api.mockResolvedValueOnce(ok({ courses: [
    { id: "c", name: "Dizajn", academicYear: "2026/2027", assignments: [task, { ...task, id: "y" }] },
    { id: "d", name: "Crtanje", academicYear: "2026/2027", assignments: [] },
  ] }));
  const base = await readRoleItems("teacher");
  expect(api).toHaveBeenCalledTimes(1);
  expect(base.routes.get("assignment:x")).toBe("/nastavnik/zadatak/x");
  expect(base.routes.get("submissions:y")).toBe("/nastavnik/zadatak/y/predaje");
  api.mockResolvedValueOnce(ok({ students: [{ studentId: "s", givenName: "Una", familyName: "Primjer" }] }))
    .mockResolvedValueOnce({ ok: false, status: 403 });
  const result = await readPeople("teacher", base);
  expect(api).toHaveBeenCalledTimes(3);
  expect(result.incompleteRosters).toBe(true);
  expect(result.commands.at(-1)).toMatchObject({ label: "Una Primjer", searchOnly: true });
  expect(result.routes.get("student:c:s")).toBe("/nastavnik/moji-kolegiji/c/popis-studenata");
  expect(base.routes.has("student:c:s")).toBe(false);
});

it("resolves the institution's newest academic year and unnamed accounts never expose an identifier", async () => {
  const academicYear = "2026/2027";
  api.mockResolvedValueOnce(ok({ years: [academicYear, "2025/2026"] }))
    .mockResolvedValueOnce(ok({ academicYear, courses: [{ courseId: "c", name: "Dizajn" }] }));
  const base = await readRoleItems("admin");
  expect(base.routes.get("adminCourse:c")).toBe("/ustanova/kolegiji");
  expect(api).toHaveBeenCalledTimes(2);
  api.mockResolvedValueOnce(ok({ pending: [{ name: null, personId: "p" }], confirmed: [
    { personId: "d", name: { givenName: "Nina", familyName: "Primjer" } },
  ] }));
  const result = await readPeople("admin", base);
  expect(result.routes.get("user:d")).toBe("/ustanova/korisnici");
  expect(result.routes.has("user:p")).toBe(false);
  expect(api.mock.calls.every(([id]) => id.startsWith("institution."))).toBe(true);
});

it("distinguishes an empty roster from failed reads and expired sessions", async () => {
  const base = { commands: [{ id: "course:c", label: "Dizajn", group: "Kolegiji" }], routes: new Map() };
  api.mockResolvedValueOnce(ok({ students: [] })).mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ok: false, status: 401 });
  expect((await readPeople("teacher", base)).incompleteRosters).toBe(false);
  await expect(readPeople("teacher", base)).rejects.toThrow("rostersUnavailable");
  await expect(readPeople("teacher", base)).rejects.toThrow("signedOut");
});

it("refuses an unavailable role read", async () => {
  api.mockResolvedValueOnce({ ok: false, status: 403 });
  await expect(readRoleItems("teacher")).rejects.toThrow();
});

it("stops scheduling additional roster reads once the palette closes", async () => {
  const commands = ["a", "b", "c", "d"].map(id => ({ id: "course:" + id, label: id, group: "Kolegiji" }));
  let open = true;
  api.mockImplementation(async () => { open = false; return ok({ students: [] }); });
  await readPeople("teacher", { commands, routes: new Map() }, () => open);
  expect(api).toHaveBeenCalledTimes(3);
});

it("opens a specific work or Brz put from the same authorized course and roster reads", async () => {
  const task = { id: "x", title: "Skica", dueAt: "2026-12-10T12:00:00Z" };
  api.mockResolvedValueOnce(ok({ courses: [
    { id: "c", name: "Dizajn", academicYear: "2026/2027", assignments: [task, { ...task, id: "b" }] },
    { id: "d", name: "Crtež", academicYear: "2026/2027", assignments: [{ ...task, id: "z" }] },
  ] }));
  const base = await readRoleItems("teacher");
  expect(base.routes.get("fast:x")).toBe("/nastavnik/brz-put?zadatak=x");
  const work = { assignmentId: "x", workState: "submitted", documentId: "ogledni-1" };
  const person = { studentId: "s", givenName: "Una", familyName: "Šarić" };
  api.mockResolvedValueOnce(ok({ students: [
    { ...person, assignments: [work, { ...work, assignmentId: "b", workState: "in_progress", documentId: "ogledni-2" },
      { ...work, assignmentId: "z" }] },
    { ...person, studentId: "v", assignments: [{ ...work, documentId: "../nedostupno" }] },
    { ...person, studentId: "w", assignments: [{ ...work, workState: "not_started" }] },
    { ...person, studentId: "u", givenName: null, familyName: null, assignments: [work] },
  ] })).mockResolvedValueOnce({ ok: false, status: 403 });
  const result = await readPeople("teacher", base);
  expect(api).toHaveBeenCalledTimes(3);
  expect(result.commands.filter(item => item.group === "Radovi")).toEqual([
    expect.objectContaining({ label: "Skica", hint: expect.stringMatching(/Una Šarić, Dizajn, .*Predano/), searchOnly: true }),
    expect.objectContaining({ label: "Skica", hint: expect.stringContaining("U pisanju"), searchOnly: true }),
  ]);
  expect(result.routes.get("work:c:x:s")).toBe("/nastavnik/rad/ogledni-1");
  expect(result.routes.get("work:c:b:s")).toBe("/nastavnik/rad/ogledni-2");
  expect(base.routes.has("work:c:x:s")).toBe(false);
});
