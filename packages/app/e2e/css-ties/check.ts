import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { type Page, expect } from "@playwright/test";
import { KNOWN } from "./known";
import { type Tie, cssTies } from "./scan";

const ROOT = path.resolve(import.meta.dirname, "../../../..");
const SOURCES = ["packages/app/app", "packages/app/src", "packages/ui/src", "src"];

/** The CSS modules that hold every class of the selector, so the message can name them. */
function modulesWith(selector: string): string {
  const classes = [...selector.matchAll(/\.([_A-Za-z][\w-]*)/g)].map((m) => new RegExp(`\\.${m[1]}(?![\\w-])`));
  const found = SOURCES.flatMap((dir) => readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".module.css"))
    .map((file) => path.join(dir, file)))
    .filter((file) => { const css = readFileSync(path.join(ROOT, file), "utf8"); return classes.every((c) => c.test(css)); });
  return found.slice(0, 4).join(", ") || "?";
}

const key = (tie: Tie) => `${tie.property}: ${tie.wins} > ${tie.loses}`;
const isKnown = (tie: Tie) => KNOWN.some((k) => k.wins === tie.wins && k.loses === tie.loses);

/** Fails on a CSS tie between two modules that is not in known.ts; a known tie whose winner changed fails too. */
export async function noNewTies(page: Page, where: string): Promise<void> {
  const fresh = (await page.evaluate(cssTies)).filter((tie) => !isKnown(tie));
  const report = fresh.map((tie) => `${key(tie)}\n    ${modulesWith(tie.wins)}\n    ${modulesWith(tie.loses)}`);
  expect(report, `${where}: two CSS modules set the same property with equal weight, so the order of the built files ` +
    "decides the look. Double the class of the rule that must win (.a.a), do not add to known.ts.").toEqual([]);
}
