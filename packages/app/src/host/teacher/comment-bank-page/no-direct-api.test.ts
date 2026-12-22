import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// FUN-BANKA-WEB-STRANICA: the page reaches the server only through commentBankPort (src/client), never a network primitive of its own.
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|<form\b/;
const DIR = import.meta.dirname;

describe("no direct API in the comment bank page", () => {
  it("source files hold no network primitive and no API URL", () => {
    const files = readdirSync(DIR).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
    expect(files).toContain("BankPage.tsx");
    for (const f of files) expect({ f, hit: FORBIDDEN.test(readFileSync(join(DIR, f), "utf8")) }).toEqual({ f, hit: false });
  });
  it("the route page mounts the page over the real port", () => {
    const route = readFileSync(join(DIR, "../../../../app/(host)/nastavnik/banka-komentara/page.tsx"), "utf8");
    expect(route).toContain("BankPageRoot");
    expect(readFileSync(join(DIR, "BankPageRoot.tsx"), "utf8")).toContain("sharedCommentBankPort");
  });
});
