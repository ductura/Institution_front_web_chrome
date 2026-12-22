import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// ARH-D4: the course handover reaches the server only through src/client (createApi with the contract extract).
it("ARH-D4 has no network call outside the shared client", () => {
  const files = readdirSync(import.meta.dirname).filter((file) => /\.(tsx?|css)$/.test(file) && !file.endsWith(".test.ts"));
  expect(files).toEqual(expect.arrayContaining(["HandoverTool.tsx", "handover.ts", "messages.hr.ts"]));
  for (const file of files) {
    expect(readFileSync(join(import.meta.dirname, file), "utf8"), file).not.toMatch(
      /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|axios)\b|["'`]\/?api\/|<form\b/,
    );
  }
});
