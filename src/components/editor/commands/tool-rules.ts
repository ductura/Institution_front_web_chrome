/**
 * SVI-ALATI: the faculty's rule beside a tool, in one sentence. Only from the confirmed rules of this very work (the same
 * answer "Zahtjevi fakulteta i nastavnika" shows); a rule that is missing, unconfirmed or contradicts itself says nothing.
 */
import type { Editor } from "@tiptap/react";
import type { FacultyRules } from "../../../../packages/app/src/host/editor/format-check/format-rules-port";
import { fontOf } from "../../../../packages/app/src/host/editor/paged/paged";
import { checkIdOf, valueText, type CheckId } from "../../../../packages/app/src/host/editor/rules/rule-values";
import { toolKey } from "./tool-key";

const offered = new WeakMap<Editor, FacultyRules>();

/** The toolbar's side: the rules of the open work, once they are read. */
export function offerToolRules(editor: Editor, rules: FacultyRules | null): () => void {
  if (rules) offered.set(editor, rules);
  return () => { if (rules && offered.get(editor) === rules) offered.delete(editor); };
}
export const toolRulesOf = (editor: Editor | null): FacultyRules | null => (editor ? offered.get(editor) ?? null : null);

type Bag = Readonly<Record<string, unknown>>;
const bag = (value: unknown): Bag => (typeof value === "object" && value !== null ? value as Bag : {});
const lower = (text: string) => text.charAt(0).toLocaleLowerCase("hr") + text.slice(1);

/** The one confirmed value of a check, or none when there are none or they disagree. */
function valueOf(rules: FacultyRules, check: CheckId): { value: unknown; text: string } | null {
  const found = rules.rules.filter((rule) => rule.status === "verified" && checkIdOf(rule.ruleId) === check);
  const texts = new Set(found.map((rule) => valueText(rule.value, rule.ruleId)));
  const text = [...texts][0];
  return found.length > 0 && texts.size === 1 && text ? { value: found[0]!.value, text } : null;
}

/**
 * The type of the work on paper: what its pages are set in; where the text has no pages (a phone reflows it in the reading
 * type), the one the faculty asks for. None leaves the drawing in its own, Times New Roman.
 */
export function paperFont(editor: Editor | null, rules: FacultyRules | null): string | undefined {
  if (!editor || editor.isDestroyed) return undefined;
  const text = editor.view.dom;
  if (text.closest("[data-paged]")) return getComputedStyle(text.querySelector("p") ?? text).fontFamily;
  const asked = rules ? valueOf(rules, "font")?.value : undefined;
  return typeof asked === "string" ? fontOf(asked).stack : undefined;
}

const PLACE: Readonly<Record<string, string>> = { above: "iznad", below: "ispod" };
function caption(rules: FacultyRules, what: "table" | "figure", name: string): string | null {
  const value = bag(valueOf(rules, "element-caption-rules")?.value);
  const place = PLACE[String(bag(value.captionPosition)[what])];
  const source = value.sourceRequired === true;
  if (!place) return source ? "naveden izvor" : null;
  return `naslov ${place} ${name}${source ? " i naveden izvor" : ""}`;
}

const say = (check: CheckId, words: (text: string) => string) => (rules: FacultyRules) => {
  const one = valueOf(rules, check);
  return one ? words(one.text) : null;
};
const footnote = say("footnote-size", (text) => `bilješke u veličini ${lower(text)}`);
const style = say("citation-style", (text) => `ovaj stil navođenja: ${text}`);
const headings = (level: number) => (rules: FacultyRules): string | null => {
  const levels = bag(bag(valueOf(rules, "heading-rules")?.value).levels);
  const one = bag(levels[String(level)]);
  const parts = [typeof one.size === "number" ? `veličinu ${String(one.size).replace(".", ",")} pt` : "", one.bold === true ? "podebljana slova" : "", one.uppercase === true ? "velika slova" : ""].filter(Boolean);
  return parts.length > 0 ? `za ovaj naslov ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} i ${parts.at(-1)}` : parts[0]}` : null;
};
const letters = (rules: FacultyRules): string | null => {
  const font = valueOf(rules, "font")?.text, size = valueOf(rules, "font-size")?.text, line = valueOf(rules, "line-spacing")?.text;
  const parts = [font ? `slova ${font}` : "", size ? `veličinu ${lower(size)}` : "", line ? `prored ${line}` : ""].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
};

const RULE: Readonly<Record<string, (rules: FacultyRules) => string | null>> = {
  table: (rules) => caption(rules, "table", "tablice"), toTable: (rules) => caption(rules, "table", "tablice"),
  image: (rules) => caption(rules, "figure", "slike"),
  footnote, toFootnote: footnote,
  cite: style, "sample:citationStyle": style, "sample:bibliography": style,
  newSource: say("reference-count", (text) => `${lower(text)} u popisu literature`),
  chapter: headings(1), heading2: headings(1), heading3: headings(2),
  "sample:style": letters, paragraph: letters,
  "sample:page": say("margins", (text) => `ove margine: ${lower(text)}`),
  sheetToc: (rules) => (valueOf(rules, "toc")?.value === true ? "sadržaj na početku rada" : null),
  stats: (rules) => {
    const amount = valueOf(rules, "word-count") ?? valueOf(rules, "page-count");
    return amount ? `ovaj opseg: ${lower(amount.text)}` : null;
  },
};

export function toolRule(id: string, rules: FacultyRules | null): string | undefined {
  const text = rules && RULE[toolKey(id)]?.(rules);
  return text ? `Vaš fakultet traži ${text}.` : undefined;
}
