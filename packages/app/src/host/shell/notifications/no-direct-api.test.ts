// NF-N-OBAV-WEB: the bell's folder calls no API itself; every call goes through src/client
// (src/client/no-direct-api.test.ts scans the whole repo, this guards the folder). inbox.ts is the one file that
// names the generated client, and only through createApi.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const NETWORK = /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|["'`]\/api\/|\/api\/v1/u;

describe("no direct API in shell/notifications/", () => {
  const files = readdirSync(import.meta.dirname).filter((f) => /\.tsx?$/u.test(f) && !/\.test\.tsx?$/u.test(f));
  it("has no network primitive or API path in its source", () => {
    expect(files.length).toBeGreaterThan(5);
    expect(files.filter((file) => NETWORK.test(readFileSync(join(import.meta.dirname, file), "utf8")))).toEqual([]);
  });
  it("reaches the teacher's inbox only by operation id", () => {
    expect(readFileSync(join(import.meta.dirname, "inbox.ts"), "utf8")).toContain('"notifications.work-events.list.get"');
  });
});
