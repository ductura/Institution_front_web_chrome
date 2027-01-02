// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "../../editor/interop-v4";
import { canonicalizeJcs, type JcsJsonValue } from "../forensics/jcs";
import { validateDocumentV4, validateDocumentV5 } from "./validate-v4";

// The server's golden vectors for document v5, each copied byte for byte from
// Institution_server server/domain/document/golden-vectors-v5.json: the file as
// the editor had it, plus the vectors of the eleven added source types (§2.12.1)
// and of the citations in cells of a table (§2.38). The server's file has more; they arrive with the web support for them. What
// the server takes, the editor takes and gives back with the same hash; what the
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
describe("golden vectors of document v5", () => {
  it("holds the pinned vectors", () => {
    expect(sha256(bytes)).toBe("aad40a580fe2a74d53bd157847b224e63bcad46f79d3027a4541838a62d06cc0");
    expect([vectors.documentsV5.length, vectors.rejectedDocumentsV5.length, vectors.rejectedAsV4.length]).toEqual([18, 56, 12]);
  });

  it.each(vectors.documentsV5)("takes $name, and the editor gives it back unchanged", ({ value, sha256: expected }) => {
    const read = validateDocumentV5(value);
    expect(read).toEqual({ ok: true, doc: value });
    if (!read.ok) return;
    const back = tiptapToCanonicalV5(canonicalToTiptapV5(read.doc));
    expect(back.ok && sha256(canonicalizeJcs(back.doc as unknown as JcsJsonValue))).toBe(expected);
  });

  it.each(vectors.rejectedDocumentsV5)("refuses $name", ({ value, errors }) => {
    expect(reasons(validateDocumentV5(value))).toEqual(errors);
  });

  it.each(vectors.rejectedAsV4)("refuses $name", ({ value, errors }) => {
    expect(reasons(validateDocumentV4(value))).toEqual(errors);
  });
});
