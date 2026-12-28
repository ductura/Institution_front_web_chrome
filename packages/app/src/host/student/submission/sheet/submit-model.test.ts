import { createHash } from "node:crypto";
import { expect, it } from "vitest";

import vectors from "@/client/migration-contract-vectors.generated.json" with { type: "json" };
import { forTarget, readTarget, unchanged } from "./submit-model";

const assignmentId = "00000000-0000-4000-8000-0000000000a1";
const documentId = "ogledni-rad";
const zero = vectors.find((v) => v.route === "evidence.open.post" && v.name === "opened-spreadsheet-work-kind")?.response?.body as { document: string };
const text = atob(zero.document).replace('"cells":{}', '"cells":{"A1":{"value":8},"B1":{"formula":"=A1*2","value":null}}');
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const opened = {
  ...zero, documentId, currentRevision: 3, lastSequenceTo: 4, headSegmentHash: "e".repeat(64),
  sheetSchemaVersion: 1, document: btoa(text), documentHash: hash(text),
};
const work = { assignmentId, workId: documentId, revision: 3, state: "in_progress", dueAt: "2099-12-15T22:59:00.000Z" };
const read = (change = {}, row = {}) => readTarget(assignmentId, (async (op: string) => ({
  ok: true, status: 200, body: op === "evidence.open.post" ? { ...opened, ...change } : { works: [{ ...work, ...row }] },
})) as never);

it("verifies the exact canonical snapshot and the student's assignment, document and revision", async () => {
  const target = await read();
  expect(target).toMatchObject({ kind: "ready", revision: 3, summary: { sheets: 1, filledCells: 2, formulas: 1 } });
  for (const change of [{ documentHash: hash("other") }, { document: btoa(text + " "), documentHash: hash(text + " ") },
    { workKind: "text" }, { headSegmentHash: null }, { lastSequenceTo: 0 }, { documentId: "other" }]) {
    expect(await read(change)).toEqual({ kind: "unavailable" });
  }
  for (const row of [{ assignmentId: "other" }, { workId: "other" }, { revision: 4 }, { noticeChangedSinceSeen: true }]) {
    expect(await read({}, row)).toEqual({ kind: "unavailable" });
  }
  expect(await read({ submitted: true })).toEqual({ kind: "submitted" });
  expect(await read({ ...zero, documentId }, { revision: 0 })).toEqual({ kind: "empty" });
});

it("never silently switches versions, or treats a different receipt as this sheet's confirmation", async () => {
  const target = await read();
  if (target.kind !== "ready") throw new Error(target.kind);
  expect(unchanged(target, await read())).toBe(true);
  for (const change of [{ revision: 4 }, { hash: "x" }, { head: "x" }, { sequence: 5 }, { documentId: "x" }, { assignmentId: "x" }]) {
    expect(unchanged(target, { ...target, ...change })).toBe(false);
  }
  const payload = { assignmentId, documentId, revision: 3, artifactSha256: target.hash, evidenceHeadSegmentHash: target.head };
  for (const kind of ["predano", "potvrdeno"]) {
    for (const change of [{ revision: 4 }, { documentId: "other" }, { artifactSha256: "x" }, { evidenceHeadSegmentHash: "x" }]) {
      expect(forTarget(target, { kind, receipt: { payload: { ...payload, ...change } } } as never)).toEqual({ kind: "nepoznato" });
    }
  }
});
