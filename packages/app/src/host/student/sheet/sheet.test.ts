import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

import { computed, contrast, parseCss, rgb } from "../css-test-helpers";

// The notice and the other texts of one task stand on the look's paper, not on the glass card. The paper is the same in
// both themes, so its inks are checked once: each at least 4.5:1 on it.
const css = (path: string) => parseCss(readFileSync(new URL(path, import.meta.url), "utf8"));
const paper = computed(css("../look/look.module.css"), ".root");
const sheet = computed(css("./sheet.module.css"), ".sheet");
const colour = (value: string | undefined): string => {
  const name = value?.match(/^var\((--[\w-]+)\)$/)?.[1];
  const found = name === undefined ? value : paper[name];
  if (found === undefined) throw new Error(`no colour for ${value}`);
  return found;
};

it.each(["color", "--ink", "--ink-2", "--ink-3"])("the paper's %s is readable on the paper", (name) => {
  expect(sheet.background).toBe("var(--paper)");
  expect(contrast(rgb(colour(sheet[name])), rgb(colour(sheet.background)))).toBeGreaterThanOrEqual(4.5);
});
