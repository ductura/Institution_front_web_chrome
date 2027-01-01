// F4-PM1-R12A (PM1-93): the page format the student's "Oblik stranice" shows, derived from the same rule
// profile "Kostur rada" uses. The app's profile carries its checks as objects and its faculty as a unit id;
// derivePageFormat reads texts and a unit name, so only that is handed over. Read only: nothing is saved.
import { pagesMessages } from "@/components/editor/pages/messages.hr";
import { derivePageFormat, type Margins, type PageFormat } from "@/components/editor/pages/page-format";

import type { FacultyRule, RulesRead } from "../format-check/format-rules-port";
import { captionPlacesOf } from "./caption-places";
import { unitById, type RuleProfile } from "../rules/profiles";

export function pageFormatOf(profile: RuleProfile | null): PageFormat {
  if (!profile) return derivePageFormat();
  return derivePageFormat({
    label: profile.label,
    unit: unitById(profile.unitId)?.name,
    font: profile.font,
    size: profile.size,
    spacing: profile.spacing,
    manualChecks: profile.manualChecks.map((check) => check.text),
  });
}

const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const margin = (v: unknown): v is number => typeof v === "number" && v >= 1 && v <= 5;

function marginsOf(value: unknown): Margins | null {
  if (!record(value)) return null;
  const { top: upper, right, bottom, left } = value;
  return margin(upper) && margin(right) && margin(bottom) && margin(left) ? { top: upper, right, bottom, left } : null;
}

/** The verified `--margins` rule; without one, the verified `--margins-pravilnik-*` rules of the rulebook,
 * when they all state the same sides. The same reading as the server's export (faculty-page.ts). */
function facultyMargins(profileId: string, rules: readonly FacultyRule[]): Margins | null {
  const id = `${profileId}--margins`;
  const verified = rules.filter((r) => r.status === "verified");
  const own = verified.find((r) => r.ruleId === id);
  if (own) return marginsOf(own.value);
  const stated = verified.filter((r) => r.ruleId.startsWith(`${id}-pravilnik-`)).map((r) => marginsOf(r.value));
  const [first = null] = stated;
  return stated.every((sides) => JSON.stringify(sides) === JSON.stringify(first)) ? first : null;
}

/** A confirmed assignment package takes precedence over the local example profile.
 * The page-numbers flag alone says nothing about the first numbered page. */
export function facultyPageFormat(read: RulesRead): PageFormat | null {
  if (read.kind !== "ready" || !read.faculty) return null;
  const { profileId, rules } = read.faculty;
  const rule = (name: string) => rules.find((r) => r.status === "verified" && r.ruleId === `${profileId}--${name}`);
  const pages = rule("page-numbers");
  const start = rule("page-number-start-at-intro");
  const section = rule("section-surgery-rules");
  const value = section?.value;
  const main = record(value) ? value.mainMatter : null;
  const front = record(value) ? value.frontMatter : null;
  const restart = record(main) && main.numbering === "decimal" && main.startAt === 1;
  const margins = facultyMargins(profileId, rules);
  const { font, size, spacing } = read.rules;
  const format = derivePageFormat({
    label: profileId, unit: pagesMessages.unitPlaceholder,
    font: font ?? undefined, size: size ?? undefined, spacing: spacing ?? undefined,
    facts: pages?.value === true ? [pages.label] : typeof pages?.value === "string" ? [pages.label, pages.value] : [],
  });
  const intro = restart || start?.value === true;
  const source = restart ? section : intro ? start : undefined;
  return {
    ...format,
    captions: captionPlacesOf(read.faculty),
    margins: margins ?? format.margins,
    numberStart: intro ? "intro" : format.numberStart,
    romanFront: restart ? record(front) && front.numbering === "roman" : format.romanFront,
    known: { ...format.known, margins: !!margins, numbering: intro || format.known.numbering },
    sources: source ? [...new Set([...format.sources, source.label])] : format.sources,
  };
}
