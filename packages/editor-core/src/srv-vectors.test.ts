// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// ARH-R4: srv-vectors.json is a byte-for-byte copy of Institution_server
// server/domain/shared-vectors/web-copies.json. SRV owns the contract: each
// entry names a golden vector WEB keeps as a copy and the SHA-256 of the SRV
// source. A WEB copy that differs fails here. Line endings are read as LF.

type SharedVector = {
  readonly srv: string;
  readonly web: string;
  readonly sha256: string;
};
type SharedVectorManifest = {
  readonly owner: string;
  readonly vectors: readonly SharedVector[];
};

const MANIFEST_URL = new URL("./srv-vectors.json", import.meta.url);
// The manifest itself, as SRV published it (web-copies.json, ARH-R4).
const MANIFEST_SHA256 =
  "3032b505304c5e31d6e545fab31d2f8931667e50bb44cfaba2b0eb6226bd48b4";
const repoRoot = new URL("../../../", import.meta.url);

// Divergence found by ARH-R4 and reported, not aligned: SRV moved the rejected
// "not a version" vector from schemaVersion 4 to 6 when document v5 landed
// there (#1774); the WEB copy still has 4. Aligning it is the owner's call and
// also moves the pin in document/golden-pin-v1-v4.test.ts. Until then the WEB
// copy is held to its own hash, and this entry must go once it matches SRV.
const DIVERGENT: Record<string, string> = {
  "packages/editor-core/src/document/document/golden-vectors-v3.json":
    "a4087b9b6bc5c7ced66b5178d05aa0b024848955c734658d522fc1139b1a491f",
};

function fingerprint(text: string): string {
  return createHash("sha256")
    .update(text.replace(/\r\n/g, "\n"), "utf8")
    .digest("hex");
}

const manifestText = readFileSync(MANIFEST_URL, "utf8");
const manifest = JSON.parse(manifestText) as SharedVectorManifest;

describe("golden vectors shared with Institution_server (ARH-R4)", () => {
  it("keeps the SRV manifest byte for byte", () => {
    expect(fingerprint(manifestText)).toBe(MANIFEST_SHA256);
    expect(manifest.owner).toBe("ductura/Institution_server");
  });

  it("lists every divergence as a manifest entry", () => {
    const webPaths = new Set(manifest.vectors.map((v) => v.web));
    for (const path of Object.keys(DIVERGENT))
      expect(webPaths.has(path), path).toBe(true);
  });

  for (const { web, sha256 } of manifest.vectors) {
    it(web, () => {
      const actual = fingerprint(readFileSync(new URL(web, repoRoot), "utf8"));
      const divergent = DIVERGENT[web];
      if (divergent === undefined) {
        expect(actual).toBe(sha256);
      } else {
        expect(actual).toBe(divergent);
        expect(
          actual,
          "copy now matches SRV: remove it from DIVERGENT",
        ).not.toBe(sha256);
      }
    });
  }
});
