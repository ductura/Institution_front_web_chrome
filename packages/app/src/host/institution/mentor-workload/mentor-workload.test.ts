import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PAGES, resolve } from "../../../routes";
import { mentorWorkloadMessages } from "./messages.hr";
import { nameText, parseWorkload } from "./model";

const mentor = (over: Record<string, unknown> = {}) => ({
  mentorId: "11111111-1111-4111-8111-111111111111", name: { givenName: "Ana", familyName: "Primjer" }, mentees: 3, awaitingReview: 1, ...over,
});
const body = (mentors: unknown[] = [mentor()]) => ({ asOf: "2026-12-12T10:00:00.000Z", mentors });

describe("model opterećenja mentora", () => {
  it("prihvaća ispravan odgovor i čuva redoslijed poslužitelja", () => {
    const w = parseWorkload(body([mentor({ mentorId: "b" }), mentor({ mentorId: "a", name: null, mentees: 0, awaitingReview: 0 })]))!;
    expect(w.mentors.map((m) => m.mentorId)).toEqual(["b", "a"]);
    expect(nameText(w.mentors[1]!.name, "x")).toBe("x");
    expect(nameText(w.mentors[0]!.name, "x")).toBe("Ana Primjer");
  });
  it("loš oblik je null, a ne prazan popis", () => {
    for (const bad of [null, [], "x", {}, { asOf: "nije datum", mentors: [] }, { asOf: "2026-12-12T10:00:00.000Z" }, body([mentor({ mentees: -1 })]), body([mentor({ mentees: 1.5 })]), body([mentor({ awaitingReview: "2" })]), body([mentor({ mentorId: 5 })]), body([mentor({ name: { givenName: "A" } })]), body([null])]) {
      expect(parseWorkload(bad)).toBeNull();
    }
  });
  it("prazan popis je ispravan odgovor", () => {
    expect(parseWorkload(body([]))!.mentors).toEqual([]);
  });
  it("nema stupca ocjene ni ranga", () => {
    const keys = Object.keys(mentorWorkloadMessages).filter((k) => k.startsWith("col"));
    expect(keys.join(" ")).not.toMatch(/grade|ocjen|rank/i);
  });
});

describe("ruta /ustanova/opterecenje-mentora", () => {
  it("vidi je samo administrator; ostali odlaze na svoj početak", () => {
    expect(PAGES.some((p) => p.path === "/ustanova/opterecenje-mentora")).toBe(true);
    expect(resolve("/ustanova/opterecenje-mentora", "admin").kind).toBe("page");
    expect(resolve("/ustanova/opterecenje-mentora", "teacher")).toEqual({ kind: "redirect", to: "/nastavnik/moji-kolegiji" });
    expect(resolve("/ustanova/opterecenje-mentora", "student")).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
    expect(resolve("/ustanova/opterecenje-mentora", null)).toEqual({ kind: "redirect", to: "/" });
  });
  it("stranica je montirana u app/(host)", () => {
    const page = readFileSync(join(import.meta.dirname, "../../../../app/(host)/ustanova/opterecenje-mentora/page.tsx"), "utf8");
    expect(page).toContain("institution/mentor-workload/routes");
  });
});

it("nema mrežnih poziva izvan zajedničkog klijenta", () => {
  const files = readdirSync(import.meta.dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f));
  expect(files).toContain("MentorWorkloadPage.tsx");
  for (const file of files) {
    expect(readFileSync(join(import.meta.dirname, file), "utf8"), file).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|axios)\b|\/api\/v\d|<form\b/);
  }
});
