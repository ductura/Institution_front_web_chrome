// @vitest-environment node
// srv#2330: the server may answer a web source record with the address of its kept copy. The web takes it before
// the server sends it, since an unknown field in an answer is a contract break (api.ts).
import { describe, expect, it } from "vitest";

import migrationContracts from "./migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "./schema-check";

const answers = (record: Record<string, unknown>) => matchesSchema(
  migrationContracts["student.work-source-records.get"].responses["200"].content["application/json"].schema as Schema,
  { sources: [{ id: "00000000-0000-4000-8000-0000000000b1", record, missing: [], requirement: null, createdAt: "2026-01-02T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z" }] },
);
const record = { id: "00000000-0000-4000-8000-0000000000b1", type: "web", title: "Ogledna stranica", url: "https://primjer.invalid/a" };

describe("the archive address of a source record", () => {
  it("is taken on a web source, and only in its one spelling", () => {
    expect(answers(record)).toBe(true);
    expect(answers({ ...record, archiveUrl: "https://arhiva.invalid/web/a" })).toBe(true);
    expect(answers({ ...record, archiveUrl: "http://arhiva.invalid/a" })).toBe(false);
    const book = { id: record.id, type: "book", title: "Ogledna knjiga" };
    expect(answers(book)).toBe(true);
    expect(answers({ ...book, archiveUrl: "https://arhiva.invalid/a" })).toBe(false);
  });
});
