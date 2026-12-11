import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

it("WEB-POSTAVKE-PROFIL nema mrežnih poziva izvan zajedničkog klijenta", () => {
  const files = readdirSync(import.meta.dirname).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
  expect(files).toEqual(expect.arrayContaining(["presence.ts", "photo.ts", "own-face.ts", "ProfileFaceSettings.tsx"]));
  for (const file of files) {
    const source = readFileSync(join(import.meta.dirname, file), "utf8");
    expect(source, file).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|axios)\b|\/api\/v\d(?!\/me\/profile-photo)/);
    expect(source, file).not.toMatch(/as unknown as/);
  }
});
