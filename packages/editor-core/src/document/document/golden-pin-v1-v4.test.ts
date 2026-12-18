// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// ED-OGL-POPISI: document v5 must leave every v1 to v4 golden vector byte for
// byte as it was. These hashes were taken on origin/main before v5; a change
// to any of the files fails here. Line endings are read as LF, so a checkout
// with CRLF gives the same hash.

const PINNED: Record<string, string> = {
  "./edit-step.vectors.json": "4a1ceaca3932414fe3b8fa5c4d88a04553faae4c2bbc00b83447a05deb984f88",
  "./golden-v4-fixture.jcs.txt": "f4d64d8833a10293221d1d1707e93cfde7b9f497f8491a7f5d2f8ee06e28e351",
  "./golden-vectors-v3.json": "a4087b9b6bc5c7ced66b5178d05aa0b024848955c734658d522fc1139b1a491f",
  "../forensics/golden-vectors/evidence-v2.json": "dd3d95b4d2d3dc9625fab03ae5c58d7a8073a2a61df89a888fcf312f7102fcc5",
  "../forensics/golden-vectors/format-reservation.json": "f2b7f61d2a70d0d02d92348a9c0a5e4cea86799e65be1479fd8fe672134b2597",
};

describe("golden vectors v1 to v4 stay byte-identical (document v5)", () => {
  for (const [path, sha256] of Object.entries(PINNED)) {
    it(path, () => {
      const text = readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
      expect(createHash("sha256").update(text).digest("hex")).toBe(sha256);
    });
  }
});
