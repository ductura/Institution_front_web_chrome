// Source fields from the SRV 1f88be3f synthetic V5 vectors, before document acceptance.
// Only the four sample titles and one organization name use local wording.
// The two affected canonical SHA-256 expectations reflect exactly those labels.
import { expect, it } from "vitest";
import examples from "./sources-v5.vectors.json" with { type: "json" };
import type { ValidationError } from "./validate";
import { validateSources } from "./validate-sources";

it.each(examples.documentsV5)("keeps the source fields of $name only under explicit V5 rules", ({ value }) => {
  const errors: ValidationError[] = [];
  expect(validateSources(value.sources, errors, 5)).toEqual(value.sources);
  expect(errors).toEqual([]);
  if (value.sources.length) {
    validateSources(value.sources, errors);
    expect(errors.length).toBeGreaterThan(0);
  }
});

it.each([...examples.rejectedDocumentsV5, ...examples.rejectedAsV4].filter(
  sample => sample.errors.every(([path]) => path?.startsWith("$.sources[")),
))("rejects $name at the specified field", ({ value, errors }) => {
  const found: ValidationError[] = [];
  validateSources(value.sources, found, value.schemaVersion === 4 ? 4 : 5);
  expect(found.map(error => [error.path, error.code])).toEqual(errors);
});
