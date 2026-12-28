// In-memory stand-in for the version routes (WEB-1504): invented versions and one invented comparison.
import type { TimeMachinePort, Version } from "./model";

export const FAKE_VERSIONS: readonly Version[] = [
  { kind: "checkpoint", revision: 3, savedMinute: "2026-11-20T09:15:00.000Z" },
  { kind: "submission", revision: 2, savedMinute: "2026-11-19T10:00:00.000Z" },
  { kind: "checkpoint", revision: 1, savedMinute: "2026-11-18T08:30:00.000Z" },
];

/** A block of a saved document: a heading when it has a level. The same number is the same block in every version. */
export const fakeBlock = (n: number, text: string, level?: number) => ({
  type: level === undefined ? "paragraph" : "heading", id: `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, "0")}`,
  ...(level === undefined ? {} : { level }), children: text === "" ? [] : [{ type: "text", text, marks: [] }],
});
export const fakeDocument = (nodes: readonly object[]): string => JSON.stringify({ schemaVersion: 1, nodes });

export function fakeTimeMachinePort(list: readonly Version[] = FAKE_VERSIONS): TimeMachinePort & { readonly compares: readonly [number, number][] } {
  const compares: [number, number][] = [];
  return {
    compares,
    async versions() { return { kind: "ready", versions: list }; },
    async compare(_id, from, to) {
      compares.push([from, to]);
      return {
        kind: "ready",
        blocks: [{ op: "changed", words: [
          { op: "same", text: "Ogledni" }, { op: "removed", text: "stari" }, { op: "added", text: "novi" }, { op: "same", text: "odlomak." },
        ] }],
      };
    },
    async version(_id, revision) {
      if (!list.some((v) => v.revision === revision)) return { kind: "notFound" };
      return { kind: "ready", revision, document: fakeDocument([fakeBlock(1, "Uvod", 1), fakeBlock(2, `Ogledni odlomak verzije ${revision}.`)]) };
    },
  };
}
