import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * DAN-313: a page that answers some callers with notFound() must not export a
 * static `metadata` title. The browser applies that title after the 404 is
 * drawn, so the tab would name a page that "does not exist".
 */
const ROOT = fileURLToPath(new URL("../app/(host)", import.meta.url));

const pages = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  return entry.isDirectory() ? pages(path) : entry.name === "page.tsx" ? [path] : [];
});
const hiding = pages(ROOT)
  .map((file) => ({ name: relative(ROOT, file).replaceAll("\\", "/"), source: readFileSync(file, "utf8") }))
  .filter(({ source }) => /\bnotFound\(\)/.test(source));

describe("a page that hides itself behind notFound() keeps the 404 title", () => {
  it("finds the teacher's and the student's pages among them", () => {
    const names = hiding.map(({ name }) => name);
    expect(names).toContain("nastavnik/zadatak/[assignmentId]/merlin/page.tsx");
    expect(names).toContain("student/upis-u-kolegij/[courseId]/page.tsx");
    expect(names).toContain("poruke/[conversationId]/page.tsx");
  });

  it.each(hiding.map(({ name, source }) => [name, source]))("%s has no static metadata", (_name, source) => {
    expect(source).not.toMatch(/export\s+const\s+metadata\b/);
  });
});
