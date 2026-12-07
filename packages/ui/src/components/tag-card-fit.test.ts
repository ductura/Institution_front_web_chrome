import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// DIZ-POPR-TABLICE (d07, d08): the badge never lays over text and the card keeps a wide table inside it.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("tag and card contract (DIZ-POPR-TABLICE)", () => {
  it("gives the tag its own line height and no absolute position", () => {
    const tag = read("./Forms.module.css").match(/\n\.tag \{([^}]*)\}/)?.[1] ?? "";
    expect(tag).toMatch(/line-height:\s*1\.4/);
    expect(tag).not.toMatch(/position:\s*absolute/);
  });

  it("lets the card's only column shrink below a table's content, so the table scrolls inside it", () => {
    const card = read("./Card.module.css").match(/\n\.card \{([^}]*)\}/)?.[1] ?? "";
    expect(card).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    expect(read("../table/table.module.css")).toMatch(/\.scroll \{[^}]*overflow-x:\s*auto/);
  });
});
