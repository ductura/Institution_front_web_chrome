import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// The model, port and texts both roles use live in shared/; they are held to the same rule.
const SHARED = join(import.meta.dirname, "../../shared/direct-edit-setting");

it("PIL-K-IZRAVNE-IZMJENE nema mrežnih poziva izvan zajedničkog klijenta", () => {
  const files = [import.meta.dirname, SHARED].flatMap((dir) =>
    readdirSync(dir).filter((file) => /\.(tsx?|css)$/.test(file) && !file.endsWith(".test.ts")).map((file) => join(dir, file)));
  expect(files).toContain(join(import.meta.dirname, "DirectEditSetting.tsx"));
  expect(files).toContain(join(SHARED, "port.ts"));
  for (const file of files) {
    expect(readFileSync(file, "utf8"), file).not.toMatch(
      /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|axios)\b|\/api\/v\d|<form\b/,
    );
  }
  expect(readFileSync(join(SHARED, "port.ts"), "utf8")).toMatch(/from "@\/client\/api"/);
});
