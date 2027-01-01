import { expect, it } from "vitest";

import { unknownPrint } from "./print-versions";
import { readStudentSubmissionStyle, type SubmissionStylesCall } from "./submission-styles";

it("knows versions 1, 2, 3 and a submission that names none", () => {
  const ready = (printVersion?: number | null) => ({ kind: "ready" as const, citationStyle: "apa", ...(printVersion === undefined ? {} : { printVersion }) });
  for (const version of [undefined, 1, 2, 3]) expect(unknownPrint(ready(version))).toBe(false);
  expect(unknownPrint(ready(4))).toBe(true);
  expect(unknownPrint(ready(null))).toBe(true);
  expect(unknownPrint({ kind: "failed" })).toBe(false);
  expect(unknownPrint({ kind: "signedOut" })).toBe(false);
});

it("keeps a recorded null apart from a field the server does not send", async () => {
  const read = (entry: object) => readStudentSubmissionStyle(
    (async () => ({ ok: true, status: 200, body: { submissions: [{ submissionId: "ogledna-predaja", citationStyle: "apa", ...entry }] } })) as unknown as SubmissionStylesCall,
    "ogledni-zadatak", "ogledna-predaja");
  expect(unknownPrint(await read({ printVersion: null }))).toBe(true);
  expect(unknownPrint(await read({}))).toBe(false);
});
