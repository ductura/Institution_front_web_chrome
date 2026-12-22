import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { hslHex, MARKER_PALETTE, safeMarker } from "./marker-palette";
import { MarkerPalette } from "./MarkerPalette";
import { readAloud, speechSupport } from "./speech";

it("has 51 unique colours and accepts only palette values or hex", () => {
  expect(MARKER_PALETTE).toHaveLength(51);
  expect(new Set(MARKER_PALETTE.map((c) => c.id)).size).toBe(51);
  expect(safeMarker(MARKER_PALETTE[0]!.value)).toBe(MARKER_PALETTE[0]!.value);
  expect(safeMarker("#ffcc00")).toBe("#ffcc00");
  expect(safeMarker("red; background:url(x)")).toBeNull();
  expect(safeMarker(null)).toBeNull();
});

it("keeps every colour as lowercase hex, the only form the v4 highlight mark takes (ED-107)", () => {
  for (const color of MARKER_PALETTE) expect(color.value).toMatch(/^#[0-9a-f]{6}$/);
  expect(hslHex(0, 0, 100)).toBe("#ffffff");
  expect(hslHex(0, 100, 50)).toBe("#ff0000");
  expect(hslHex(120, 100, 25)).toBe("#008000");
  expect(safeMarker("#FFCC00")).toBe("#ffcc00");
  expect(safeMarker("hsl(54 90% 88%)")).toBeNull();
});

it("offers Druga boja… and says the marker is the student's own (ED-107)", () => {
  const html = renderToStaticMarkup(<MarkerPalette onPick={() => {}} onRemove={() => {}} current="#123456" />);
  expect(html).toContain("Druga boja…");
  expect(html).toContain('type="color"');
  expect(html).toContain('value="#123456"');
  expect(html).toContain("Marker je Vaše označavanje. Mentor ga ne vidi i ne ide u izvoz.");
  expect(renderToStaticMarkup(<MarkerPalette onPick={() => {}} onRemove={() => {}} />)).toContain('value="#ffd966"');
});

it("renders every colour with a name and the remove action", () => {
  const html = renderToStaticMarkup(<MarkerPalette onPick={() => {}} onRemove={() => {}} current={MARKER_PALETTE[1]!.value} />);
  expect(html.match(/<button/g)).toHaveLength(52);
  expect(html).toContain("Ukloni marker");
  expect(html).toContain('aria-pressed="true"');
});

it("detects reading support from the host", () => {
  expect(speechSupport({})).toEqual({ reading: false });
  expect(speechSupport({ speechSynthesis: { speak() {}, cancel() {} }, SpeechSynthesisUtterance: class {} as never })).toEqual({ reading: true });
});

it("no product code uses the browser's speech recognition or labels anything Diktiraj", () => {
  const root = fileURLToPath(new URL("../../../../", import.meta.url));
  const files = ["src", "packages/app/src"].flatMap((dir) => readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.(ts|tsx|js|mjs)$/.test(file) && !/\.(test|spec)\./.test(file) && !file.includes("node_modules"))
    .map((file) => join(root, dir, file)));
  expect(files.length).toBeGreaterThan(500);
  expect(files.filter((file) => /SpeechRecognition|processLocally|Diktiraj/.test(readFileSync(file, "utf8")))).toEqual([]);
});

it("reads aloud in Croatian and refuses empty text", () => {
  const spoken: any[] = []; const cancel = vi.fn();
  class U { lang = ""; onend = null; onerror = null; constructor(public text: string) {} }
  const host = { speechSynthesis: { speak: (u: unknown) => spoken.push(u), cancel }, SpeechSynthesisUtterance: U as never };
  expect(readAloud("  ", () => {}, host)).toBe(false);
  expect(readAloud("Ogledni odlomak.", () => {}, host)).toBe(true);
  expect(spoken[0]).toMatchObject({ text: "Ogledni odlomak.", lang: "hr-HR" });
  expect(cancel).toHaveBeenCalled();
});
