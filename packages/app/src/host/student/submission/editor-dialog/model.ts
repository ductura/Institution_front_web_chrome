// ED-PREDAJA: what the first step of the editor's submission dialog lists ("Provjera"). It blocks only on
// what keeps sending closed on step 4 as well (no network, a deadline that takes no submission, a work the
// server does not hold); the declaration is the next step. Places in the text and the review's advice
// are warnings and never hold the submission (PRODUCT §5 rule 11).
import type { Node } from "@tiptap/pm/model";

import { rowsOf } from "../../../../../../../src/components/editor/review/view";
import { readRehearsal } from "../../../../../../../src/components/editor/submission-rehearsal/rehearsal-model";
import { fill } from "../submit/model";
import { submitText as st } from "../submit/messages.hr";
import { lateLine, type Timing } from "../submit/timing";
import type { WorkRead } from "../work-read";
import { editorSubmitText as t } from "./messages.hr";

export type CheckRow = { readonly id: string; readonly severity: "block" | "warn"; readonly title: string; readonly detail: string };
/** What the text in the editor says before the submission: places left for later and the review's advice. */
export type EditorChecks = { readonly places: readonly string[]; readonly advice: readonly { readonly id: string; readonly title: string; readonly detail: string }[] };

/** The editor's own checks, read from its document when the dialog opens. */
export function editorChecksOf(doc: Node, enabledChecks: readonly string[] | null = null): EditorChecks {
  const model = readRehearsal(doc, enabledChecks);
  return {
    places: model.places.map((place) => place.context),
    advice: rowsOf(model.advice.slice(0, 8)).map(({ id, title, detail }) => ({ id, title, detail: detail ?? "" })),
  };
}

export type CheckInput = {
  readonly online: boolean;
  readonly work: WorkRead;
  readonly timing: Timing;
  readonly stageUnavailable: boolean;
  readonly editor: EditorChecks | null;
};

/** The rows of "Prije predaje": blocking ones first, as the prototype lists them. */
export function checkRows({ online, work, timing, stageUnavailable, editor }: CheckInput): { readonly blocks: readonly CheckRow[]; readonly warns: readonly CheckRow[] } {
  const blocks: CheckRow[] = [];
  const warns: CheckRow[] = [];
  const late = lateLine(timing);
  if (!online) blocks.push({ id: "offline", severity: "block", title: st.offlineTag, detail: st.offline });
  if (timing.kind === "forbidden") blocks.push({ id: "deadline", severity: "block", title: late ?? st.late.forbiddenMeta, detail: st.late.forbiddenMeta });
  if (work.kind === "unavailable") blocks.push({ id: "work", severity: "block", title: st.panelTitle, detail: st.loadError });
  if (work.kind === "empty") blocks.push({ id: "work", severity: "block", title: st.panelTitle, detail: st.empty });
  if (late !== null && timing.kind !== "forbidden") warns.push({ id: "late", severity: "warn", title: late, detail: st.timeNote });
  if (stageUnavailable) warns.push({ id: "stage", severity: "warn", title: st.due, detail: st.stageUnavailable });
  if (editor !== null) {
    if (editor.places.length > 0) {
      warns.push({
        id: "places", severity: "warn", title: fill(t.places, { count: editor.places.length }),
        detail: editor.places[0] ? fill(t.placesDetail, { first: editor.places[0] }) : t.placesDetailNone,
      });
    }
    for (const row of editor.advice) warns.push({ id: `advice-${row.id}`, severity: "warn", title: row.title, detail: row.detail });
  }
  return { blocks, warns };
}
