import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { computed, contrast, over, parseCss, REDUCED_TRANSPARENCY, rgb, type Rule } from "./css-test-helpers";

// Ink on the glass of the student cards, both themes of globals.css (WEB#1575, #1571, #1572). The glass is
// the sheet of the card (a white sheen over --raised at the mix of the background) over --ground; the opaque
// --card of reduced transparency is checked too. If a pair really falls below 4.5:1 the colours are not changed
// here: it is a BLOK for Design Studio / Daniel.
const GLOBALS = parseCss(readFileSync(new URL("../../../../ui/src/tokens/globals.css", import.meta.url), "utf8"));
const css = (path: string) => parseCss(readFileSync(new URL(path, import.meta.url), "utf8"));

const THEMES = [
  { name: "dark", selector: ":root" },
  { name: "light", selector: ':root[data-theme="light"]:not(:has(#prijava-kartica, #pocetna-naslov))' },
];
const INKS = ["--ink", "--ink-2", "--ink-3"];
const NEEDED = ["--ground", "--raised", "--card", ...INKS];

const TARGETS: { name: string; rules: Rule[]; selector: string }[] = [
  ...[".card", ".course", ".continue"].map((selector) => ({ name: `Home ${selector}`, rules: css("./home/Home.module.css"), selector })),
  ...[".card", ".course"].map((selector) => ({ name: `courses ${selector}`, rules: css("./courses/courses.module.css"), selector })),
  { name: "Enrol .card", rules: css("./enrol/Enrol.module.css"), selector: ".card" },
  { name: "EnrolledCourse .card", rules: css("./enrol/EnrolledCourse.module.css"), selector: ".card" },
  { name: "Notice .card", rules: css("./notice/Notice.module.css"), selector: ".card" },
];

/** The token of a theme; a missing or non-hex token fails, it is never skipped. */
function token(theme: { name: string; selector: string }, name: string): number[] {
  const value = computed(GLOBALS, theme.selector)[name];
  if (value === undefined) throw new Error(`${theme.name} theme has no ${name}`);
  return rgb(value);
}

/** The sheet of a glass background: `linear-gradient(180deg, rgb(255 255 255 / A), transparent 40%), color-mix(in oklch, var(--T) P%, transparent)`. */
function sheet(background: string): { sheen: number; token: string; percent: number } {
  const m = background.match(/^linear-gradient\(180deg, rgb\(255 255 255 \/ ([\d.]+)\), transparent 40%\), color-mix\(in oklch, var\((--[a-z-]+)\) (\d+)%, transparent\)$/);
  if (!m) throw new Error(`not the glass sheet: ${background}`);
  return { sheen: Number(m[1]), token: m[2]!, percent: Number(m[3]) / 100 };
}

describe("the themes of globals.css define every token the check needs", () => {
  it.each(THEMES)("$name theme", (theme) => {
    for (const name of NEEDED) expect(() => token(theme, name), name).not.toThrow();
  });
});

describe.each(TARGETS)("ink on the glass of $name", ({ rules, selector }) => {
  it.each(THEMES)("is at least 4.5:1 in the $name theme", (theme) => {
    const { sheen, token: base, percent } = sheet(computed(rules, selector).background!);
    const mixed = over(token(theme, base), percent, token(theme, "--ground"));
    // The sheen lightens the top of the card; the plain mix is the other end of it. Both must hold.
    const surfaces = [over([255, 255, 255], sheen, mixed), mixed];
    expect(computed(rules, selector, REDUCED_TRANSPARENCY).background).toBe("var(--card)");
    surfaces.push(token(theme, "--card"));
    for (const ink of INKS) {
      for (const surface of surfaces) {
        expect(contrast(token(theme, ink), surface), `${ink} on ${theme.name}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
