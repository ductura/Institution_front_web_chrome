import { describe, expect, it } from "vitest";

import { REVISION_ZERO_NODE_ID, revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import type { JcsJsonValue } from "../document/forensics/jcs";
import type { EvidenceStepV2 } from "../document/forensics/evidence-segment-v2";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { matchesOrdinaryImport } from "./ordinary-import";

const first = "0bb254d3-7e99-4230-94ca-12701dd25b7c";
const second = "ddee616c-b7b9-484a-93bb-90be6bf09d8b";
const assigned = "555b9951-f7dd-4ef3-9b94-48a8bc9cc906";
const another = "9df64c8a-46a4-4207-ade9-ecd78facefc4";
const paragraph = (id: string, text: string) => ({
  type: "paragraph", id, children: [{ type: "text", text, marks: [] }],
});
const content = { schemaVersion: 2, nodes: [paragraph(first, "Žaba.")], sources: [] };

describe.each([4, 5] as const)("ordinary M8 preview and v%i event", version => {
  const before = version === 4 ? revisionZeroDocumentV4() : revisionZeroDocumentV5();
  const attrs = { nodeId: null, variantGroup: null, ...(version === 5 ? { align: null, indent: null } : {}) };
  const block = { type: "paragraph", attrs, content: [{ type: "text", text: "Žaba." }] };
  const insert = { stepType: "replace", from: 0, to: 0, slice: { content: [block] } };
  const remove = {
    stepType: "replace", from: 7, to: 9, removedSha256: version === 4
      ? "4816c30b2bd2632cb50bc18cb0661dcb951358533a0be388d250479efab2d990"
      : "02d601f6057d3d925e9be17f31b3ad5a5662d8c810e920a51f0775be2f29cce6",
  };
  const assign = { stepType: "attr", attr: "nodeId", pos: 0, value: assigned };
  const steps = [insert, remove, assign];
  const base = { ...before, nodes: [paragraph(REVISION_ZERO_NODE_ID, "📚")] };
  const preview = { ...content, nodes: [...content.nodes, paragraph(second, "Kraj.")] };
  const append = {
    stepType: "replace", from: 3, to: 3, slice: { openStart: 1, openEnd: 1, content: [
      { type: "paragraph", attrs: { ...attrs, nodeId: REVISION_ZERO_NODE_ID } },
      block, { ...block, content: [{ type: "text", text: "Kraj." }] },
    ] },
  };
  const one = { ...assign, pos: 4 };
  const two = { ...assign, pos: 11, value: another };
  const appended = [append, one, two];

  async function replay(doc: JcsJsonValue, changes: EvidenceStepV2[]) {
    const reader = createBrowserAcademicReplayer(version);
    const after = await reader.apply(reader.load(doc), {
      source: "unattributed", steps: changes, sequence: 1, beforeDocumentHash: "0".repeat(64), afterDocumentHash: "0".repeat(64),
    });
    return reader.toCanonical(after);
  }

  it("accepts replacement of revision zero with the exact removal and a new editor ID", async () => {
    expect(await replay(before, steps)).toEqual({ ...before, nodes: [paragraph(assigned, "Žaba.")] });
    expect(matchesOrdinaryImport({ before, content, steps })).toBe(true);
  });

  it("matches the complete append in reader order at UTF-16 offsets", async () => {
    expect(await replay(base, appended)).toEqual({ ...base, nodes: [...base.nodes, paragraph(assigned, "Žaba."), paragraph(another, "Kraj.")] });
    expect(matchesOrdinaryImport({ before: base, content: preview, steps: appended })).toBe(true);
    expect(matchesOrdinaryImport({ before: base, content: { ...preview, nodes: [...preview.nodes].reverse() }, steps: appended })).toBe(false);
  });

  it("replays each v2 text block with its exact editor attributes at revision zero and on append", async () => {
    for (const shape of [
      { type: "heading", level: 1 }, { type: "heading", level: 2 }, { type: "heading", level: 3 },
      { type: "quote" }, { type: "bulletItem" },
    ]) {
      const node = { ...content.nodes[0]!, ...shape };
      const part = {
        type: shape.type, content: block.content,
        attrs: { nodeId: null, ...(shape.level && { level: shape.level }),
          ...(shape.type === "bulletItem" && version === 5 && { level: null }) },
      };
      const fresh = [{ ...insert, slice: { content: [part] } }, remove, assign];
      const imported = { ...content, nodes: [node] };
      expect(matchesOrdinaryImport({ before, content: imported, steps: fresh })).toBe(true);
      expect(await replay(before, fresh)).toEqual({ ...before, nodes: [{ ...node, id: assigned }] });
      expect(matchesOrdinaryImport({ before, content: imported, steps })).toBe(false);
      expect(matchesOrdinaryImport({ before, content, steps: fresh })).toBe(false);
      const slice = { ...append.slice, content: [append.slice.content[0]!, part, append.slice.content[2]!] };
      const changes = [{ ...append, slice }, one, two];
      expect(matchesOrdinaryImport({ before: base, content: { ...preview, nodes: [node, preview.nodes[1]!] }, steps: changes })).toBe(true);
      expect(await replay(base, changes)).toEqual({ ...base, nodes: [...base.nodes, { ...node, id: assigned }, paragraph(another, "Kraj.")] });
      const wrong = { ...part, attrs: { nodeId: null, level: shape.level === 1 ? 2 : 1 } };
      expect(matchesOrdinaryImport({ before, content: imported, steps: [{ ...insert, slice: { content: [wrong] } }, remove, assign] })).toBe(false);
    }
  });

  it("matches four canonical mark combinations in one paragraph in a fresh work and an append", async () => {
    const children = [
      { type: "text", text: "📚 ", marks: [] },
      { type: "text", text: "Ža", marks: ["bold"] },
      { type: "text", text: " ", marks: ["italic"] },
      { type: "text", text: "ba.", marks: ["bold", "italic"] },
    ];
    const rich = { ...content.nodes[0]!, children };
    const richBlock: JcsJsonValue = { ...block, content: [
      { type: "text", text: "📚 " },
      { type: "text", text: "Ža", marks: [{ type: "bold" }] },
      { type: "text", text: " ", marks: [{ type: "italic" }] },
      { type: "text", text: "ba.", marks: [{ type: "bold" }, { type: "italic" }] },
    ] };
    // The rich paragraph contributes nine UTF-16 units and two block boundaries.
    const richSteps = [{ ...insert, slice: { content: [richBlock] } }, { ...remove, from: 11, to: 13 }, assign];
    expect(await replay(before, richSteps)).toEqual({ ...before, nodes: [{ ...rich, id: assigned }] });
    expect(matchesOrdinaryImport({ before, content: { ...content, nodes: [rich] }, steps: richSteps })).toBe(true);

    const richAppend = { ...append, slice: { ...append.slice, content: [append.slice.content[0]!, richBlock, append.slice.content[2]!] } };
    const richPreview = { ...preview, nodes: [rich, preview.nodes[1]!] };
    const changes = [richAppend, one, { ...two, pos: 15 }];
    expect(await replay(base, changes)).toEqual({ ...base, nodes: [...base.nodes, { ...rich, id: assigned }, paragraph(another, "Kraj.")] });
    expect(matchesOrdinaryImport({ before: base, content: richPreview, steps: changes })).toBe(true);
    expect(matchesOrdinaryImport({ before: base, content: richPreview, steps: [richAppend, one, { ...two, pos: 14 }] })).toBe(false);
    expect(matchesOrdinaryImport({ before, content: { ...content, nodes: [rich] }, steps })).toBe(false);
  });

  it("keeps a styled heading, an earlier paragraph and all marks at the UTF-16 append boundary", async () => {
    const heading = { type: "heading", level: 1, id: first, children: [{ type: "text", text: "Uvod", marks: ["bold"] }] };
    const earlier = { ...paragraph(second, "I."), ...(version === 5 && { align: "center", indent: 1 }) };
    const last = { ...base.nodes[0]!, children: [
      { type: "text", text: "📚", marks: ["italic"] }, { type: "text", text: "!", marks: ["underline"] },
    ] };
    const styled = { ...before, nodes: [heading, earlier, last] };
    // Two closed blocks (6 + 4), then the paragraph opening and three UTF-16 units.
    const add = { ...append, from: 14, to: 14 };
    const ids = [{ ...one, pos: 15 }, { ...two, pos: 22 }];
    const changes = [add, ...ids];
    expect(await replay(styled, changes)).toEqual({ ...styled, nodes: [...styled.nodes, paragraph(assigned, "Žaba."), paragraph(another, "Kraj.")] });
    expect(matchesOrdinaryImport({ before: styled, content: preview, steps: changes })).toBe(true);
    for (const invalid of [
      [{ ...add, from: 13, to: 13 }, ...ids], [add, { ...one, pos: 15, value: first }, ids[1]],
    ]) expect(matchesOrdinaryImport({ before: styled, content: preview, steps: invalid })).toBe(false);

    // Keep the same positions: a refusal must come from the base, not an offset mismatch.
    for (const nodes of [
      [heading, earlier, { ...last, type: "heading", level: 1 }],
      [{ ...paragraph(first, "Uvod"), type: "quote" }, earlier, last],
      [paragraph(first, "Uvod I"), { ...earlier, children: [] }, last],
      [heading, paragraph(second, "I.📚!"), { ...last, children: [] }],
      [heading, earlier, { ...last, indent: 1 }],
      [heading, earlier, { ...last, align: "right" }],
      [heading, earlier, { ...last, variantGroup: another }],
      [heading, { ...earlier, variantGroup: another }, last],
      [heading, { ...earlier, children: [{ type: "text", text: "I", marks: [] }, { type: "footnote", text: "Bilješka" }] }, last],
      [heading, earlier, { ...last, children: [last.children[0], { type: "footnote", text: "Bilješka" }] }],
    ]) expect(matchesOrdinaryImport({ before: { ...styled, nodes }, content: preview, steps: changes })).toBe(false);
  });

  it("rejects missing, reordered, extra and altered steps and reused IDs", () => {
    for (const invalid of [
      [insert, assign], [insert, assign, remove], [...steps, assign], [insert, { ...remove, removedSha256: "0".repeat(64) }, assign],
      [insert, { ...remove, from: 6 }, assign], [insert, remove, { ...assign, value: REVISION_ZERO_NODE_ID }],
      [{ ...insert, slice: { content: [{ ...block, content: [{ type: "text", text: "Žaba.", marks: [{ type: "bold" }] }] }] } }, remove, assign],
    ]) expect(matchesOrdinaryImport({ before, content, steps: invalid })).toBe(false);
    for (const invalid of [
      [{ ...append, from: 2 }, one, two], [append, one, { ...two, value: assigned }], [append, one, { ...two, pos: 10 }],
    ]) expect(matchesOrdinaryImport({ before: base, content: preview, steps: invalid })).toBe(false);
  });

  it("rejects filtered, normalized and malformed previews", () => {
    for (const invalid of [
      null, { ...content, nodes: [] }, { ...content, schemaVersion: 4 }, { ...content, sources: [{}] },
      { ...content, nodes: [...content.nodes, { type: "paragraph", id: second, children: [] }] },
      { ...content, nodes: [paragraph(first, "Z\u030caba.")] },
      { ...content, nodes: [paragraph(first, " Žaba.")] },
      { ...content, nodes: [paragraph("bad-id", "Žaba.")] },
      { ...content, nodes: [paragraph(first, "  ")] },
      { ...content, nodes: [{ ...content.nodes[0], children: [
        { type: "text", text: "Ža", marks: [] }, { type: "text", text: "ba.", marks: [] },
      ] }] },
      { ...content, nodes: [{ ...content.nodes[0], type: "quote" }] },
      { ...content, nodes: [{ ...content.nodes[0], children: [{ type: "text", text: "Žaba.", marks: ["bold"] }] }] },
    ]) expect(matchesOrdinaryImport({ before, content: invalid, steps })).toBe(false);
  });

  it("rejects invalid runs even when the proposed slice contains the same runs", () => {
    for (const runs of [
      [{ text: "", marks: ["bold"] }, { text: "Žaba.", marks: [] }],
      [{ text: " ", marks: ["bold"] }, { text: " ", marks: ["italic"] }],
      [{ text: "Ža", marks: ["bold"] }, { text: "ba.", marks: ["bold"] }],
      [{ text: "Žaba.", marks: ["italic", "bold"] }],
      [{ text: "Žaba.", marks: ["bold", "bold"] }],
      [{ text: "Žaba.", marks: ["underline"] }],
    ]) {
      const children = runs.map(run => ({ type: "text", ...run }));
      const proposed = runs.map(({ text, marks }) => ({ type: "text", text, ...(marks.length && { marks: marks.map(type => ({ type })) }) }));
      const end = runs.reduce((length, run) => length + run.text.length, 2);
      expect(matchesOrdinaryImport({
        before,
        content: { ...content, nodes: [{ ...content.nodes[0], children }] },
        steps: [{ ...insert, slice: { content: [{ ...block, content: proposed }] } }, { ...remove, from: end, to: end + 2 }, assign],
      })).toBe(false);
    }
  });

  it("rejects a different empty paragraph or an aligned final paragraph", () => {
    expect(matchesOrdinaryImport({ before: { ...before, nodes: [{ ...before.nodes[0], id: another }] }, content, steps })).toBe(false);
    const formatted = { ...base, nodes: [{ ...base.nodes[0], align: "center" }] };
    expect(matchesOrdinaryImport({ before: formatted, steps: appended, content: preview })).toBe(false);
  });
});
