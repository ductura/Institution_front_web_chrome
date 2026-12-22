import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

it("NF-O-USTANOVE-WEB: the page reaches the server only through the shared client, in read.ts (the wizard's own form is the one form here)", () => {
  const files = readdirSync(import.meta.dirname).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
  expect(files).toContain("read.ts");
  for (const file of files) {
    const source = readFileSync(join(import.meta.dirname, file), "utf8");
    expect(source, file).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|axios)\b|\/api\/v\d/);
    if (file !== "read.ts") expect(source, file).not.toMatch(/\bcreateApi\b/);
    expect(source, file).not.toMatch(/as unknown as/);
  }
});
