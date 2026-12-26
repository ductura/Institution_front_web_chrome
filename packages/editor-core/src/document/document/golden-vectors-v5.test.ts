// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "../../editor/interop-v4";
import { canonicalizeJcs, type JcsJsonValue } from "../forensics/jcs";
import { validateDocumentV4, validateDocumentV5 } from "./validate-v4";

// The server's golden vectors for document v5, a byte for byte copy of
// Institution_server server/domain/document/golden-vectors-v5.json. What the
// server takes, the editor takes and gives back with the same hash; what the
// server refuses, the editor refuses for the same reason.
const bytes = readFileSync(new URL("./golden-vectors-v5.json", import.meta.url));
type Vector = { name: string; value: JcsJsonValue };
const vectors = JSON.parse(bytes.toString("utf8")) as {
  documentsV5: (Vector & { sha256: string })[];
  rejectedDocumentsV5: (Vector & { errors: [string, string][] })[];
  rejectedAsV4: (Vector & { errors: [string, string][] })[];
};
const sha256 = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");
const reasons = (outcome: ReturnType<typeof validateDocumentV4> | ReturnType<typeof validateDocumentV5>) =>
  outcome.ok ? [] : outcome.errors.map(({ path, code }) => [path, code]);
/** Fields the editor does not know yet are refused whole: a footnote's `content`, and any `level` in v4. */
const OTHER_REASON: Record<string, [string, string][]> = {
  "v5-strike-in-footnote-content": [["$.nodes[0].children[1].content", "UNKNOWN_FIELD"]],
  "v4-with-list-level-3": [["$.nodes[0].level", "UNKNOWN_FIELD"]],
};

describe("golden vectors of document v5", () => {
  it("is the server's file", () => {
    expect(sha256(bytes)).toBe("8a4efb3eb6bb7704526e074c6f3b21e3454627eafb2db60b70ecf9d4a1ad458e");
    expect([vectors.documentsV5.length, vectors.rejectedDocumentsV5.length, vectors.rejectedAsV4.length]).toEqual([11, 41, 9]);
  });

  it.each(vectors.documentsV5)("takes $name, and the editor gives it back unchanged", ({ value, sha256: expected }) => {
    const read = validateDocumentV5(value);
    expect(read).toEqual({ ok: true, doc: value });
    if (!read.ok) return;
    const back = tiptapToCanonicalV5(canonicalToTiptapV5(read.doc));
    expect(back.ok && sha256(canonicalizeJcs(back.doc as unknown as JcsJsonValue))).toBe(expected);
  });

  it.each(vectors.rejectedDocumentsV5)("refuses $name", ({ name, value, errors }) => {
    expect(reasons(validateDocumentV5(value))).toEqual(OTHER_REASON[name] ?? errors);
  });

  it.each(vectors.rejectedAsV4)("refuses $name", ({ name, value, errors }) => {
    expect(reasons(validateDocumentV4(value))).toEqual(OTHER_REASON[name] ?? errors);
  });
});
