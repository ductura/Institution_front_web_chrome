// @vitest-environment node
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V5, parseEditSteps } from "../document/document/edit-step";
import type { CanonicalDocumentV5 } from "../document/document/schema";
import { validateDocumentV5 } from "../document/document/validate-v4";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { removedRangeCanonical } from "../document/forensics/replay/edit-steps-v1-rules";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";

// R-190: what a source is cited for (the server's docs/contracts/document-schema-v5.md, §2.13). Invented data only.

const P = "33333333-3333-4333-8333-333333333333";
const S = "22222222-2222-4222-8222-000000000001";
const cite = (extra: Record<string, unknown> = {}) => ({ type: "citation", sourceId: S, ...extra });
const work = (...children: Record<string, unknown>[]) =>
  ({ schemaVersion: 5, sources: [], nodes: [{ type: "paragraph", id: P, children }] }) as unknown as CanonicalDocumentV5;
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
type Range = { content: { type: string; attrs: Record<string, unknown> }[] };

/** The citations a removal of the whole paragraph content signs. */
const signed = async (document: CanonicalDocumentV5) => {
  const replayer = createBrowserAcademicReplayer(5);
  const before = await replayer.load(document as unknown as JcsJsonValue);
  const to = before.content.size - 1;
  const range = JSON.parse(removedRangeCanonical(before, 1, to)) as Range;
  const remove = async (from: unknown) => replayer.toCanonical(await replayer.apply(before, {
    steps: [{ stepType: "replace", from: 1, to, removedSha256: sha(canonicalizeJcs(from as JcsJsonValue)) }],
  } as never));
  return { range, remove, citations: range.content };
};

describe("the purpose of a citation (R-190)", () => {
  it("is a closed word of a document and of an edit step", () => {
    expect(validateDocumentV5(work(cite({ purpose: "data", also: [{ sourceId: S, purpose: "dispute" }] }))).ok).toBe(true);
    const wrong = validateDocumentV5(work(cite({ purpose: "metoda" })));
    expect(wrong.ok ? [] : wrong.errors.map((error) => error.code)).toEqual(["CITATION_PURPOSE_INVALID"]);
    const step = (purpose: unknown) => parseEditSteps(EDIT_STEP_FORMAT_V5, [
      { stepType: "replace", from: 1, to: 1, slice: { content: [cite({ purpose })] } },
    ]);
    expect(step("method")).toMatchObject({ ok: true });
    expect(step("metoda")).toMatchObject({ ok: false, code: "invalid_value" });
  });

  it("is left out of the signed range when no citation has one, as an older server computes it", async () => {
    const { range, citations, remove } = await signed(work(cite({ prefix: "usp." }), cite()));
    expect(citations.map((node) => "purpose" in node.attrs)).toEqual([false, false]);
    expect(await remove(range)).toEqual(work());
  });

  it("is signed on every citation once one has it", async () => {
    const { range, citations, remove } = await signed(work(cite({ purpose: "method" }), cite()));
    expect(citations.map((node) => node.attrs.purpose)).toEqual(["method", null]);
    expect(await remove(range)).toEqual(work());
    delete citations[0]!.attrs.purpose;
    await expect(remove(range)).rejects.toThrow();
  });

  it("does not stop a removal signed before any of the added fields", async () => {
    const { range, citations, remove } = await signed(work(cite(), cite()));
    for (const node of citations) for (const field of ["also", "locatorKind", "prefix", "suffix", "suppressAuthor"]) delete node.attrs[field];
    expect(await remove(range)).toEqual(work());
  });
});
