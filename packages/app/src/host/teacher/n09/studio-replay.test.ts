import { describe, it, expect } from "vitest";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { annotationLabel } from "@/components/replay/replay-view";
import { groupChanges, changeTexts } from "./panel-model";
import { railMarksOf, marksOf, sessionPieces, type Histories } from "./video";
import { sessionWords } from "./session-words";
import { changedParagraphs } from "./whole-word";
import { sessionRow } from "./session-track";

describe("Studio replay in both viewers", () => {
  it("uses a single origin label through node assignments, distinct from typing and pastes", () => {
    const changes: ReplayPlayerChange[] = [1, 2, 3].map(index => ({
      index, kind: index === 1 ? "insert" : "structure", source: "unattributed", blockIds: ["a"],
      segment: 0, evidenceKind: "observed", studio: index === 1 ? "insert" : "continuation",
    }));
    changes.push({ index: 4, kind: "insert", source: "editor", blockIds: ["a"], segment: 0, evidenceKind: "observed" });
    const inserted = ["", "Iz Studija", " Jadran", " X"];
    const textAfter = (count: number) => inserted.slice(0, count).join("");
    const histories: Histories = new Map([["a", changes.map((item, index) => ({
      ...item, entry: "change" as const, inserted: inserted[index]!, removed: "", before: textAfter(index), after: textAfter(index + 1),
    }))]]);
    expect(marksOf(histories)).toEqual([]);
    expect(railMarksOf(histories, changes).map(x => [x.index, x.kind, annotationLabel(x)])).toEqual([[1, "studio", "Iz Studija"]]);
    const groups = groupChanges(changes, changeTexts(histories), []);
    expect(groups.map(x => [x.first, x.last, x.kind])).toEqual([[1, 3, "studio"], [4, 4, "type"]]);
    const pieces = sessionPieces(histories, [], 1, 4);
    expect(sessionWords(1, 1, 4, changes, changedParagraphs(histories)).rows.flat().map(x => x.kind)).toEqual(["studio", "studio", "studio", "text"]);
    const span = { first: 1, last: 4, number: 1 } as Parameters<typeof sessionRow>[0];
    expect(sessionRow(span, pieces, new Set()).clips[0]?.label).toBe("Iz Studija");
  });
});
