import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// IDE-2FA-WEB-LOGIKA: the second factor reaches the server only through src/client (createApi), never by its own request,
// and keeps no code or secret in the browser's storage.
it("IDE-2FA-WEB-LOGIKA nema mrežnih poziva izvan zajedničkog klijenta ni spremanja kodova u preglednik", () => {
  for (const dir of [import.meta.dirname, join(import.meta.dirname, "../auth")]) {
    const files = readdirSync(dir).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
    expect(files.length).toBeGreaterThan(2);
    for (const file of files) {
      const source = readFileSync(join(dir, file), "utf8");
      expect(source, file).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|axios|localStorage|sessionStorage|indexedDB|document\.cookie)\b|\/api\/v\d/);
      expect(source, file).not.toMatch(/as unknown as|dangerouslySetInnerHTML/);
    }
  }
});
