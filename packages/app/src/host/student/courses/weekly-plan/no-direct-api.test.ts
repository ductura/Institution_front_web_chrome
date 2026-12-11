import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// NF-KOL-TJEDNI-WEB: the weekly plan reaches the server only through the shared client (src/client).
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|<form\b[^>]*\baction\s*=/;
const sources = readdirSync(import.meta.dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));

describe("no direct API in the weekly plan", () => {
  it("source files hold no network primitive and no API URL", () => {
    expect(sources).toEqual(expect.arrayContaining(["WeeklyPlan.tsx", "port.ts", "model.ts"]));
    for (const f of sources) expect({ f, hit: FORBIDDEN.test(readFileSync(join(import.meta.dirname, f), "utf8")) }).toEqual({ f, hit: false });
  });
  it("the port calls the client's operations by their contract names", () => {
    const port = readFileSync(join(import.meta.dirname, "port.ts"), "utf8");
    for (const id of ["student.course-weekly-plan.get", "teacher.course-weekly-plan.get", "teacher.course-week.put", "teacher.course-week-materials.post", "teacher.course-week-materials.delete"]) expect(port).toContain(id);
  });
});
