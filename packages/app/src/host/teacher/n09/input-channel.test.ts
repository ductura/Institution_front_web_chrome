// R-145 under D-343: text that entered without a key (dictation, assistive technology, a screen keyboard) reads in the
// replay like any other added text: the same word, the same colour, no warning, and no word saying it was dictated.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { evidenceKindOf } from "@/client/replay-record/replay-timeline";

import { eventLogMessages } from "../review/event-log/messages.hr";
import { kindClass, lookKindOf } from "./kinds";
import { stepExplanationHr } from "./step-explanation.messages.hr";
import { groupTitle } from "./PanelChanges";
import { groupChanges } from "./panel-model";

const change = (source: ReplayPlayerChange["source"]) => ({ index: 1, at: 0, segment: 0, source, blockIds: ["a"], kind: "text", evidenceKind: "observed" }) as unknown as ReplayPlayerChange & Parameters<typeof groupChanges>[0][number];
const TEXT = { removed: "", inserted: "Izmišljena rečenica." };

/** Everything the list shows of one added phrase. */
function shown(source: ReplayPlayerChange["source"]) {
  const [group] = groupChanges([change(source)], new Map([[1, TEXT]]), []);
  const look = lookKindOf(change(source), TEXT);
  return { title: groupTitle(group!), kind: group!.kind, colour: kindClass(look) };
}

describe("input without a key in the replay (R-145, D-343)", () => {
  it("reads like composed or system-replaced text, with no mark of its own", () => {
    expect(shown("keyless-input")).toEqual({ title: "Dodavanje teksta", kind: "type", colour: "k-dod" });
    for (const source of ["composition", "system-replacement"] as const) expect(shown(source)).toEqual(shown("keyless-input"));
  });

  it("is observed evidence like typing", () => {
    expect(evidenceKindOf("keyless-input")).toBe(evidenceKindOf("editor"));
  });

  it("no replay wording says the text was dictated", () => {
    // The one exception is an answer the student may choose to give about their own change; the app never picks it.
    expect(stepExplanationHr.context.dictated).toBe("Diktiranje");
    const folder = import.meta.dirname;
    const named = readdirSync(folder)
      .filter((file) => file.includes("messages") && !file.includes(".test."))
      .flatMap((file) => readFileSync(join(folder, file), "utf8").split("\n").filter((line) => /["'`][^"'`]*diktir/iu.test(line)).map(() => file));
    expect(named).toEqual(["step-explanation.messages.hr.ts"]);
    expect(eventLogMessages.sources["keyless-input"]).not.toMatch(/diktir|upozor|sumnj/iu);
  });
});
