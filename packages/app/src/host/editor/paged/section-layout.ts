import { pageLabel } from "@/components/editor/pages/page-label";

/** In-memory projection for any renderer. A section follows its heading's stable
 * nodeId, never its title, outline index or previously measured page number. */
export type SectionRule = Readonly<{
  headingId: string;
  /** Omit to inherit from the preceding section in document order. An empty string clears the text. */
  header?: string;
  footer?: string;
  numbering?: "decimal" | "roman" | "hidden";
  /** Restart at one. Otherwise even a page with a hidden number advances the counter. */
  restart?: boolean;
}>;

type Issue = Readonly<{
  reason: "missing-heading" | "duplicate-heading" | "duplicate-rule" | "shared-page";
  headingId: string;
}>;

type SectionPage = Readonly<{
  headingId: string | null;
  header: string;
  footer: string;
  label: string | number | null;
}>;

/** Pass every measured page, including empty ones, with the heading nodeIds it
 * contains. The caller must paginate explicit section starts onto distinct pages.
 * Ambiguous rules are reported and skipped, so a deleted or duplicated heading
 * cannot silently redirect a section. No changes are written back to the rules. */
export function sectionLayout(
  headingsByPage: readonly (readonly (string | null)[])[],
  rules: readonly SectionRule[],
  defaults: Omit<SectionRule, "headingId" | "restart"> = {},
) {
  const locations = new Map<string, number | null>();
  headingsByPage.forEach((headings, page) => {
    for (const id of headings) {
      if (id?.trim()) locations.set(id, locations.has(id) ? null : page);
    }
  });

  const issues: Issue[] = [];
  const unique = new Map<string, SectionRule | null>();
  for (const rule of rules) unique.set(rule.headingId, unique.has(rule.headingId) ? null : rule);
  const starts = new Map<number, SectionRule[]>();
  for (const [headingId, rule] of unique) {
    const page = locations.get(headingId);
    if (!rule) issues.push({ headingId, reason: "duplicate-rule" });
    else if (page === undefined) issues.push({ headingId, reason: "missing-heading" });
    else if (page === null) issues.push({ headingId, reason: "duplicate-heading" });
    else {
      const row = starts.get(page) ?? [];
      row.push(rule);
      starts.set(page, row);
    }
  }

  let { header = "", footer = "", numbering = "decimal" } = defaults;
  let headingId: string | null = null;
  let counter = 0;
  const pages = headingsByPage.map((_, page): SectionPage => {
    const row = starts.get(page);
    if (row && row.length > 1) {
      for (const rule of row) issues.push({ headingId: rule.headingId, reason: "shared-page" });
    } else if (row?.[0]) {
      const rule = row[0];
      headingId = rule.headingId;
      header = rule.header ?? header;
      footer = rule.footer ?? footer;
      numbering = rule.numbering ?? numbering;
      if (rule.restart) counter = 0;
    }
    counter++;
    const label = numbering === "hidden" ? null : numbering === "roman" ? pageLabel(counter, Infinity, true) : counter;
    return { headingId, header, footer, label };
  });
  return { pages, issues };
}
