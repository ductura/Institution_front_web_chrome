import { expect, it } from "vitest";

import { unknownPrint } from "./print-versions";

it("knows versions 1, 2, 3 and a submission that names none", () => {
  const ready = (printVersion?: number) => ({ kind: "ready" as const, citationStyle: "apa", ...(printVersion === undefined ? {} : { printVersion }) });
  for (const version of [undefined, 1, 2, 3]) expect(unknownPrint(ready(version))).toBe(false);
  expect(unknownPrint(ready(4))).toBe(true);
  expect(unknownPrint({ kind: "failed" })).toBe(false);
  expect(unknownPrint({ kind: "signedOut" })).toBe(false);
});
