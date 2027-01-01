// ED-PREDAJA: what the first step of the editor's submission dialog lists ("Provjera"). It blocks only on
// what keeps sending closed on step 4 as well (no network, a deadline that takes no submission, a work the
// server does not hold); the declaration is the next step. Places in the text and the review's advice
// are warnings and never hold the submission (PRODUCT §5 rule 11).
import type { Node } from "@tiptap/pm/model";

import { chartsWithTable } from "../../../editor/table/chart-described";
import { rowsOf } from "../../../../../../../src/components/editor/review/view";
import { readRehearsal } from "../../../../../../../src/components/editor/submission-rehearsal/rehearsal-model";
import { lengthPlaces, type LengthNotice } from "../../../../../../../src/components/editor/submission-rehearsal/word-range";
import { fill } from "../submit/model";
import { submitText as st } from "../submit/messages.hr";
import { lateLine, type Timing } from "../submit/timing";
import type { WorkRead } from "../work-read";
import { imageSourceText } from "./image-source.hr";
import { editorSubmitText as t } from "./messages.hr";

/** Where a row leads: a position in the text, the work's facts at the top, or reading the work again. */
export type CheckGo = { readonly kind: "pos"; readonly pos: number } | { readonly kind: "facts" } | { readonly kind: "reload" };
export type CheckRow = { readonly id: string; readonly severity: "block" | "warn" | "ok" | "info"; readonly title: string; readonly detail: string; readonly go: CheckGo };
/** What the text in the editor says before the submission: places left for later and the review's advice. */
export type EditorChecks = {
  readonly missingImageSource?: { count: number; pos: number };
  readonly missingAlt?: { count: number; pos: number };
  /** OC-343: pictures with a source and no stated right of use. */
  readonly missingImageRight?: { count: number; pos: number };
  /** Read from the pictures after the dialog opens (gray-check). */
  readonly grayImages?: { count: number; pos: number };
  readonly places: readonly string[];
  /** Where each place is in the text (same order as `places`); absent in older callers. */
  readonly placePos?: readonly number[];
  readonly advice: readonly { readonly id: string; readonly title: string; readonly detail: string; readonly pos?: number }[];
  /** Where the length can be mended: too few words, too many words; absent in older callers. */
  readonly lengthPos?: { readonly low: number; readonly high: number };
};

/** The editor's own checks, read from its document when the dialog opens. */
export function editorChecksOf(
  doc: Node,
  enabledChecks: readonly string[] | null = null,
  describedCharts: ReadonlySet<number> = chartsWithTable(doc),
): EditorChecks {
  const model = readRehearsal(doc, enabledChecks);
  // IDE-P7: only works whose images can hold a separate description. A caption does not replace it.
  let missingImageSource: EditorChecks["missingImageSource"];
  let missingAlt: EditorChecks["missingAlt"];
  let missingImageRight: EditorChecks["missingImageRight"];
  doc.descendants((node, pos) => {
    if (node.type.name === "image" && "source" in node.attrs &&
        (typeof node.attrs.source !== "string" || !node.attrs.source.trim())) {
      if (missingImageSource) missingImageSource.count++;
      else missingImageSource = { count: 1, pos };
    }
    if (node.type.name === "image" && "usageRight" in node.attrs && !node.attrs.usageRight && node.attrs.source?.trim()) {
      if (missingImageRight) missingImageRight.count++;
      else missingImageRight = { count: 1, pos };
    }
    if (node.type.name === "image" && "alt" in node.attrs && !node.attrs.alt?.trim() && !describedCharts.has(pos)) {
      if (missingAlt) missingAlt.count++;
      else missingAlt = { count: 1, pos };
    }
  });
  const firstAdvice = model.advice.filter((finding) => finding.note !== "imageRight").slice(0, 8);
  const posOf = new Map(firstAdvice.map((finding) => [finding.id, finding.pos]));
  return {
    ...(missingImageSource ? { missingImageSource } : {}),
    ...(missingAlt ? { missingAlt } : {}),
    ...(missingImageRight ? { missingImageRight } : {}),
    places: model.places.map((place) => place.context),
    placePos: model.places.map((place) => place.from),
    advice: rowsOf(firstAdvice).map(({ id, title, detail }) => ({ id, title, detail: detail ?? "", pos: posOf.get(id) })),
    lengthPos: lengthPlaces(doc),
  };
}

/** Whether the work can be submitted as far as this step goes: one sentence at the top says so. */
export function verdictOf(blocks: readonly CheckRow[], warns: readonly CheckRow[], loading: boolean): "loading" | "blocked" | "warnings" | "clear" {
  if (blocks.length > 0) return "blocked";
  if (loading) return "loading";
  return warns.length > 0 ? "warnings" : "clear";
}

export type CheckInput = {
  readonly online: boolean;
  readonly work: WorkRead;
  readonly timing: Timing;
  readonly stageUnavailable: boolean;
  readonly editor: EditorChecks | null;
  /** IDE-F3-WEB-PREDAJA-BLOK: too few or too many words of the revision that would be sent; a warning, never a stop. */
  readonly length?: LengthNotice | null;
  /** The word count of the revision that would be sent and whether the assignment sets a range; absent while either is unknown. */
  readonly words?: { readonly count: number; readonly ranged: boolean } | null;
};

/** The rows of the submission window: what blocks first, then warnings, then what is in order (the sample lists those too). */
export function checkRows({ online, work, timing, stageUnavailable, editor, length = null, words = null }: CheckInput):
  { readonly blocks: readonly CheckRow[]; readonly warns: readonly CheckRow[]; readonly rest: readonly CheckRow[] } {
  const rest: CheckRow[] = [];
  const blocks: CheckRow[] = [];
  const warns: CheckRow[] = [];
  const late = lateLine(timing);
  const facts: CheckGo = { kind: "facts" };
  const reload: CheckGo = { kind: "reload" };
  if (!online) blocks.push({ id: "offline", severity: "block", title: st.offlineTag, detail: st.offline, go: reload });
  if (timing.kind === "forbidden") blocks.push({ id: "deadline", severity: "block", title: late ?? st.late.forbiddenMeta, detail: st.late.forbiddenMeta, go: facts });
  if (work.kind === "unavailable") blocks.push({ id: "work", severity: "block", title: st.panelTitle, detail: st.loadError, go: reload });
  if (work.kind === "empty") blocks.push({ id: "work", severity: "block", title: st.panelTitle, detail: st.empty, go: reload });
  if (late !== null && timing.kind !== "forbidden") warns.push({ id: "late", severity: "warn", title: late, detail: st.timeNote, go: facts });
  if (stageUnavailable) warns.push({ id: "stage", severity: "warn", title: st.due, detail: st.stageUnavailable, go: facts });
  if (length !== null) {
    const pos = editor?.lengthPos?.[length.kind];
    warns.push({ id: "words", severity: "warn", title: length.title, detail: length.text, go: pos === undefined ? facts : { kind: "pos", pos } });
  }
  if (length === null && words !== null) {
    rest.push({
      id: "words", severity: words.ranged ? "ok" : "info", title: t.extent,
      detail: fill(words.ranged ? t.extentInRange : t.extentOnly, { words: words.count }), go: facts,
    });
  }
  if (editor !== null) {
    if (editor.places.length === 0) rest.push({ id: "places", severity: "ok", title: t.placesTitle, detail: t.placesNone, go: facts });
    if (editor.places.length > 0) {
      const first = editor.placePos?.[0];
      warns.push({
        id: "places", severity: "warn", title: fill(t.places, { count: editor.places.length }),
        detail: editor.places[0] ? fill(t.placesDetail, { first: editor.places[0] }) : t.placesDetailNone,
        go: first === undefined ? facts : { kind: "pos", pos: first },
      });
    }
    if (editor.missingImageSource) {
      warns.push({ id: "image-source", severity: "warn", title: imageSourceText.title,
        detail: fill(imageSourceText.detail, { count: editor.missingImageSource.count }), go: { kind: "pos", pos: editor.missingImageSource.pos } });
    }
    if (editor.missingImageRight) {
      warns.push({ id: "image-right", severity: "warn", title: imageSourceText.rightTitle,
        detail: fill(imageSourceText.rightDetail, { count: editor.missingImageRight.count }), go: { kind: "pos", pos: editor.missingImageRight.pos } });
    }
    if (editor.grayImages) {
      warns.push({ id: "image-gray", severity: "warn", title: imageSourceText.grayTitle,
        detail: fill(imageSourceText.grayDetail, { count: editor.grayImages.count }), go: { kind: "pos", pos: editor.grayImages.pos } });
    }
    if (editor.missingAlt) {
      warns.push({ id: "image-alt", severity: "warn", title: t.missingAlt,
        detail: fill(t.missingAltDetail, { count: editor.missingAlt.count }), go: { kind: "pos", pos: editor.missingAlt.pos } });
    }
    for (const row of editor.advice) {
      warns.push({ id: `advice-${row.id}`, severity: "warn", title: row.title, detail: row.detail, go: row.pos === undefined ? facts : { kind: "pos", pos: row.pos } });
    }
  }
  return { blocks, warns, rest };
}
