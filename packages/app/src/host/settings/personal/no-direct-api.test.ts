import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

it("POST-WEB-OSOBNO-PORT nema mrežnih poziva izvan zajedničkog klijenta", () => {
  const files = readdirSync(import.meta.dirname).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
  expect(files).toEqual(expect.arrayContaining(["store.ts", "use-personal-setting.ts"]));
  const port = join(import.meta.dirname, "../../../../../../src/client/personal-settings.ts");
  for (const path of [...files.map((file) => join(import.meta.dirname, file)), port]) {
    const source = readFileSync(path, "utf8");
    expect(source, path).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|axios)\b|\/api\/v\d/);
    expect(source, path).not.toMatch(/as unknown as/);
  }
});
