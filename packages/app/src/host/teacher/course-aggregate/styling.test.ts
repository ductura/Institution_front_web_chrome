import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// DIZ-POPR-TABLICE (d09): the aggregate is styled by its module on tokens, with no inline styles.
describe("CourseAggregate styling (DIZ-POPR-TABLICE)", () => {
  const source = readFileSync(new URL("./CourseAggregate.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("./course-aggregate.module.css", import.meta.url), "utf8");

  // Daniel 18. 12.: the measures are tight rows on hairlines in one list (no task cards), figures right-aligned.
  it("uses a Card, one list of rows and the module classes, not style props", () => {
    expect(source).toContain("<Card level={2}");
    expect(source).toContain("<ul aria-label");
    expect(source).not.toContain("<TaskCard");
    expect(source).not.toContain("<DataTable");
    expect(source).not.toMatch(/style=\{\{/);
    for (const name of ["share", "track", "value", "row"]) expect(css).toContain(`.${name} `);
    expect(css).toContain("tabular-nums");
  });

  it("draws the bar on theme tokens, never on a fixed colour", () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).toContain("var(--accent)");
  });
});
