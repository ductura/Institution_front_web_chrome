// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonicalToTiptapV4, canonicalToTiptapV5, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "../../editor/interop-v4";
import { canonicalizeJcs, type JcsJsonValue } from "../forensics/jcs";
import { validateDocumentV4, validateDocumentV5 } from "./validate-v4";

const v5 = readFileSync(new URL("./v5-release-document.json", import.meta.url), "utf8");
const v4 = readFileSync(new URL("./v4-release-document.json", import.meta.url), "utf8");
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

describe("shared server/export v5 release fixture", () => {
  it("roundtrips every mixed v5 attribute and text with the original JCS hash", () => {
    const read = validateDocumentV5(JSON.parse(v5));
    if (!read.ok) throw new Error(JSON.stringify(read.errors));
    const written = tiptapToCanonicalV5(canonicalToTiptapV5(read.doc));
    if (!written.ok) throw new Error("v5 roundtrip refused");
    const roundtrip = canonicalizeJcs(written.doc as unknown as JcsJsonValue);
    expect(roundtrip).toBe(v5);
    expect(hash(roundtrip)).toBe(hash(v5));
  });
  it("reopens the unchanged v4 revision and refuses to relabel v5 as v4", () => {
    const legacy = validateDocumentV4(JSON.parse(v4));
    if (!legacy.ok) throw new Error("legacy fixture refused");
    const reopened = tiptapToCanonicalV4(canonicalToTiptapV4(legacy.doc));
    if (!reopened.ok) throw new Error("legacy roundtrip refused");
    expect(canonicalizeJcs(reopened.doc as unknown as JcsJsonValue)).toBe(v4);
    expect(validateDocumentV4({ ...JSON.parse(v5), schemaVersion: 4 }).ok).toBe(false);
  });
});
