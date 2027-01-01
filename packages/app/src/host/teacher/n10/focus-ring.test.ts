// The keyboard focus ring stands on the link or button itself. A ring drawn only on a child of it is what the
// e2e scan (e2e/a11y/check.ts) reports as hidden focus; this finds the same thing without building the app.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const SRC = fileURLToPath(new URL("../../../", import.meta.url));
const RING = /(?:outline|box-shadow)\s*:\s*(?!0\b|none)/;

function ringsOnChildOnly(css: string): string[] {
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .flatMap(([, selectors, body]) => selectors!.split(",").map((s) => ({ selector: s.trim(), ring: RING.test(body!) })));
  const own = new Set(rules.filter((r) => r.ring).map((r) => r.selector));
  return rules.filter((r) => {
    const control = /^(.*\b(?:a|button)\b[^ ]*:focus-visible)\s+\S/.exec(r.selector)?.[1];
    return r.ring && control !== undefined && !own.has(control);
  }).map((r) => r.selector);
}

it("finds a ring drawn only on a child of a link, and not one that also stands on the link", () => {
  expect(ringsOnChildOnly(".a a { outline: 0; } .a a:focus-visible .sign { outline: 2px solid red; }")).toEqual([".a a:focus-visible .sign"]);
  expect(ringsOnChildOnly("a:focus-visible { outline: 2px solid red; } a:focus-visible b { box-shadow: 0 0 0 2px red; }")).toEqual([]);
});

it("no style sheet of the app draws the focus ring only on a child of a link or button", () => {
  const found = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".css"))
    .flatMap((f) => ringsOnChildOnly(readFileSync(join(SRC, f), "utf8")).map((s) => `${relative(".", f)}: ${s}`));
  expect(found).toEqual([]);
});
