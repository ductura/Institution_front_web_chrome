// The student's parts are the accepted prototype's, copied from this source (docs/uzori/predani-rad/STUDENTSKI-ZASLON.md).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("student.js is byte for byte the prototype's", () => {
  const bytes = readFileSync(new URL("../../../../../../../docs/uzori/predani-rad/student.js", import.meta.url));
  expect(createHash("sha256").update(bytes).digest("hex")).toBe("b1dd6045ef365bd6bf1023a23a49e27f093f04d14a9cf567c61e8368001709ad");
});
