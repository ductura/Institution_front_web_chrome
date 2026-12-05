import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { institutionBrandingMessages } from "./messages.hr";

it("WEB-USTANOVA-ZNAK: the screen reaches the server only through the shared client, in read.ts", () => {
  const files = readdirSync(import.meta.dirname).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
  expect(files).toContain("read.ts");
  for (const file of files) {
    const source = readFileSync(join(import.meta.dirname, file), "utf8");
    expect(source, file).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|axios)\b|\/api\/v\d/);
    if (file !== "read.ts") expect(source, file).not.toMatch(/\bcreateApi\b/);
  }
});

it("WEB-USTANOVA-ZNAK: the interface text holds no forbidden term", () => {
  expect(findForbiddenTerms(JSON.stringify(institutionBrandingMessages), "hr")).toEqual([]);
});
