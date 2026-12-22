import openapi from "@ductura/contracts/openapi/v1.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import migrationContracts from "./migration-contracts.generated.json" with { type: "json" };

// The web build leaves out what no reader uses (packages/app/loaders/contract-data.cjs). Unit tests must import the same
// reduced data (src/components/vitest.contract-data.ts), else code that reads a left out part fails only at the user's.
describe("contract data in unit tests", () => {
  it("is the data of the build, not the whole source", () => {
    const operations = Object.values(openapi.paths).flatMap((methods) => Object.values(methods) as object[]);
    expect(operations.length).toBeGreaterThan(50);
    expect(Object.keys(openapi)).toEqual(["paths"]);
    expect(operations.filter((operation) => "summary" in operation || "description" in operation)).toEqual([]);

    const responses = Object.values(migrationContracts).flatMap((route) => Object.values(route.responses) as object[]);
    expect(responses.length).toBeGreaterThan(50);
    expect(responses.filter((response) => "description" in response)).toEqual([]);
  });
});
