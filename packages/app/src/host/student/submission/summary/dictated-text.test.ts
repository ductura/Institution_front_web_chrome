import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import type { createApi } from "@/client/api";
import { originReader } from "../../work/origin/read";
import { readProvenance } from "./extras";
import { teacherCompositionReader } from "../../../shared/provenance/composition-read";
import type { OriginRead } from "../../../shared/provenance/origin";
import { markedTextReader } from "../../../shared/provenance/text-read";

// Plan Ductus#2095, conditions 4 and 5 (D-343): where every figure about a dictated phrase comes from. A percent is
// work.origin-composition-second.get, which counts recorded changes and no ranges; a marked range is
// work.origin-segments.get; the label of one input is the signed record's. Invented answers and text.
const ORIGIN = "https://ductura.example.invalid";
const WORK = "izmisljeni-rad-1";
const BLOCK = "00000000-0000-4000-8000-0000000000b1";
const TEXT = "Otipkano. Izgovoreno.";
const KINDS = ["typed", "assistant_inserted", "assistant_match", "imported_file", "pasted_known", "pasted_unknown", "unknown_input"] as const;

type Range = { readonly start: number; readonly end: number; readonly kind: string; readonly unknownInput?: true };
/** A revision stored before D-343, and one stored after it, of the same text. */
const BEFORE: readonly Range[] = [{ start: 0, end: 10, kind: "typed" }, { start: 10, end: 21, kind: "pasted_unknown", unknownInput: true }];
const AFTER: readonly Range[] = [{ start: 0, end: 21, kind: "typed" }];

/** Shares that agree with neither set of ranges, so a figure taken from the ranges would show. */
const SHARES = { typed: 70, pasted_known: 30 } as const;

/** The server's answers for one stored revision. */
function server(ranges: readonly Range[]) {
  const parts = KINDS.map((kind) => {
    const percent = kind in SHARES ? SHARES[kind as keyof typeof SHARES] : 0;
    return { kind, percent, characters: percent * 2, changes: percent === 0 ? 0 : 1 };
  });
  const document = { schemaVersion: 3, nodes: [{ type: "paragraph", id: BLOCK, children: [{ type: "text", text: TEXT, marks: [] }] }] };
  const composition = { parts, basis: { characters: 200, changes: 2 } };
  const segments = { revision: 4, segments: ranges.map((r) => ({ ...r, blockId: BLOCK, segmentRef: null })) };
  const asked: string[] = [];
  const fetchImpl = (async (url: RequestInfo | URL) => {
    const path = new URL(String(url)).pathname;
    asked.push(path.split("/").slice(5).join("/"));
    if (path.includes("/origin-composition/")) return Response.json(composition);
    if (path.includes("/origin-segments")) return Response.json(segments);
    return Response.json({ revision: 4, document: JSON.stringify(document) });
  }) as typeof fetch;
  const call = (async (id: string) => ({ ok: true, status: 200, body: id === "work.origin-segments.get" ? segments : composition })) as unknown as ReturnType<typeof createApi>;
  return { asked, options: { baseUrl: ORIGIN, fetchImpl }, call };
}

const shares = (read: OriginRead) =>
  read.kind === "ready" ? read.composition.shares.filter((s) => s.percent > 0).map((s) => [s.kind, s.percent]) : read.kind;

/** What the student and the teacher read of one revision, each through their own reader. */
async function figures(ranges: readonly Range[]) {
  const { asked, options, call } = server(ranges);
  const student = shares(await originReader(options)(WORK));
  const teacher = shares(await teacherCompositionReader(options)(WORK));
  expect(asked).toEqual(["origin-composition/v2", "origin-composition/v2"]);
  const text = await markedTextReader(options)(WORK);
  const summary = await readProvenance(WORK, call);
  return {
    student, teacher,
    marks: text.kind === "text" ? text.text.marks.map((m) => m.kind) : text.kind,
    summaryMarks: summary.kind === "ready" ? summary.value.marks : summary.kind,
  };
}

describe("a dictated phrase in the figures (D-343)", () => {
  const TYPED = "Upisano u Ducturi: 1";
  const shown = [["typed", 70], ["pasted_known", 30]];

  it("a work submitted before the change shows the ranges it was stored with, and the server's shares", async () => {
    expect(await figures(BEFORE)).toEqual({ student: shown, teacher: shown, marks: ["unknown_input"], summaryMarks: [TYPED, "Uneseno bez tipkanja: 1"] });
  });

  it("after it the phrase is a typed range, and the shares are the same numbers for both", async () => {
    expect(await figures(AFTER)).toEqual({ student: shown, teacher: shown, marks: [], summaryMarks: [TYPED] });
  });

  it("only the label of one input reads the record's input without a key: no screen sets it beside a typed range", () => {
    // Tests and their data are no screen; every other file counts.
    const app = join(import.meta.dirname, "../../../../../../..");
    const roots = ["packages/app/src/host", "packages/ui/src", "src/components/replay", "src/client"];
    const named = roots.flatMap((root) => readdirSync(join(app, root), { recursive: true, encoding: "utf8" })
      .map((file) => `${root}/${file.replaceAll("\\", "/")}`)
      .filter((file) => /\.tsx?$/u.test(file) && !/\.(?:test|fixture)\.tsx?$/u.test(file) && readFileSync(join(app, file), "utf8").includes("keyless-input")));
    expect(named).toEqual(["packages/app/src/host/teacher/review/event-log/messages.hr.ts"]);
  });
});
