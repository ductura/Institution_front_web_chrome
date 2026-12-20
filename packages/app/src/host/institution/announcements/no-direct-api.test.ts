import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// NF-A-OBAVIJEST-WEB: the notice screen reaches the server only through src/client (createApi with the contract
// extract), never through a network primitive, an API URL or a form of its own.
it("NF-A-OBAVIJEST-WEB has no network call outside the shared client", () => {
  const files = readdirSync(import.meta.dirname).filter((file) => /\.(tsx?|css)$/.test(file) && !/\.test\.ts$/.test(file));
  expect(files).toEqual(expect.arrayContaining(["AnnouncementsPage.tsx", "announcements.ts", "messages.hr.ts"]));
  for (const file of files) {
    expect(readFileSync(join(import.meta.dirname, file), "utf8"), file).not.toMatch(
      /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|axios)\b|["'`]\/?api\/|<form\b/,
    );
  }
});
