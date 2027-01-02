// TEH-18: a standard asks for its designation, is cited by it, and the place in it is named.
import { describe, expect, it } from "vitest";

import { missingSourceFields } from "../../../../../editor-core/src/document/document/validate-sources.ts";
import type { DocumentSourceV5, InlineNodeV4 } from "../../../../../editor-core/src/document/document/schema.ts";
import { basicReferencesV5 } from "./basic-references-v5";

const standard = { id: "11111111-1111-4111-8111-111111111111", type: "standard", title: "Ogledna norma", standardNumber: "HRN EN 1234:2020", year: 2020 } as unknown as DocumentSourceV5;

const cited = (source: DocumentSourceV5, attrs: object) => {
  const atom = { type: "citation", sourceId: source.id, locator: "4.2", ...attrs } as InlineNodeV4;
  return basicReferencesV5([atom], [source], new Map(), false)!.citations.get(atom);
};

describe("TEH-18 a standard as a source", () => {
  it("is incomplete without its designation and complete with it", () => {
    const { standardNumber, ...bare } = standard;
    expect(missingSourceFields(bare)).toEqual(["standardNumber"]);
    expect(missingSourceFields(standard)).toEqual([]);
  });

  it("is cited by its designation, with the point or the article of it", () => {
    expect(cited(standard, { locatorKind: "point" })).toBe("[1] HRN EN 1234:2020 t. 4.2");
    expect(cited(standard, { locatorKind: "article" })).toBe("[1] HRN EN 1234:2020 čl. 4.2");
  });

  it("keeps the year of a standard whose designation does not carry it", () => {
    expect(cited({ ...standard, standardNumber: "HRN EN 1234" } as DocumentSourceV5, { locatorKind: "point" })).toBe("[1] HRN EN 1234 2020 t. 4.2");
  });

  it("keeps the title of a standard recorded without a designation", () => {
    const { standardNumber, ...bare } = standard;
    expect(cited(bare, { locatorKind: "point" })).toBe("[1] Ogledna norma 2020 t. 4.2");
  });
});
