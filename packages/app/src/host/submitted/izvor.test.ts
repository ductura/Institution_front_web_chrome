// The submitted work's look is the accepted prototype's, copied and never rewritten (docs/uzori/predani-rad/README.md).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const SOURCES = {
  "style.css": "4000aaec2b101fc21657723fd90f805708a3ba2ef521144a0020eb586ebbf9a9",
  "reader.js": "cad69184ec9924bb5ee9db45f88de4f52fca86f1ab086dadc6e693f19fba5c86",
  "reader.css": "2cc994ea034a7deb507c01bd28f92aff045f6e1774db0a902f43ee8eabac63e1",
  "student.css": "0d3a20ef6fdbb549de69f7deca36b484e4c1b17beb39b524e7188e070d087162",
} as const;

describe("source styles of the submitted work", () => {
  it.each(Object.entries(SOURCES))("%s is byte for byte the prototype's", (file, sum) => {
    const bytes = readFileSync(new URL("../../../../../docs/uzori/predani-rad/" + file, import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(sum);
  });
});
