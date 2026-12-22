import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { resolve } from "../../routes";
import { conversationPath, MESSAGES_PATH } from "./path";

// PORUKE-WEB: the page is reachable for every signed-in role (the server decides who may read and write), the Next
// pages of both paths mount it, and the page reaches the server only through src/client (no network primitive of its own,
// no cast past the generated types).
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|<form\b[^>]*\baction\s*=|as unknown as/i;

describe("the conversations page is mounted", () => {
  it("the route table opens both paths for every role", () => {
    const one = conversationPath("00000000-0000-4000-8000-0000003510c1");
    for (const role of ["student", "teacher", "admin"] as const) {
      expect(resolve(MESSAGES_PATH, role)).toMatchObject({ kind: "page", page: { label: "Poruke" } });
      expect(resolve(one, role)).toMatchObject({ kind: "page", page: { label: "Razgovor" } });
    }
  });
  it("the Next pages render MessagesPage", () => {
    const app = join(import.meta.dirname, "../../../app/(host)/poruke");
    expect(readFileSync(join(app, "page.tsx"), "utf8")).toContain("<MessagesPage />");
    expect(readFileSync(join(app, "[conversationId]/page.tsx"), "utf8")).toContain("<MessagesPage conversationId=");
  });
  it("the bell links to the page", () => {
    const bell = readFileSync(join(import.meta.dirname, "../shell/notifications/ShellNotifications.tsx"), "utf8");
    expect(bell).toContain("MESSAGES_PATH");
  });
  it("source files hold no network primitive, no API URL and no cast past the contract types", () => {
    const dir = import.meta.dirname;
    const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)).map((f) => join(dir, f));
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const file of files) expect({ file, hit: FORBIDDEN.test(readFileSync(file, "utf8")) }).toEqual({ file, hit: false });
  });
});
