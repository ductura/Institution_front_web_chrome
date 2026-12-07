import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// DIZ-POPR-TABLICE (d09): the aggregate is styled by its module on tokens, with no inline styles.
describe("CourseAggregate styling (DIZ-POPR-TABLICE)", () => {
  const source = readFileSync(new URL("./CourseAggregate.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("./course-aggregate.module.css", import.meta.url), "utf8");

  it("uses a Card and the module classes, not style props", () => {
    expect(source).toContain("<Card level={2}");
    expect(source).not.toMatch(/style=\{\{/);
    for (const name of ["bar", "track", "measures"]) expect(css).toContain(`.${name} `);
  });
});
