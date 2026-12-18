// ED-OGL-3b: the doors of the sample's overviews in "Svi alati" (palette.ts `sampleActions`). Each door is open only while a
// host on the page can answer it (dialog-request.ts), so an entry never appears to work when it does not.
import type { Command } from "@ductura/ui";

import { dialogOffered, requestDialog } from "./dialog-request";
import { requestOglView, type OglView } from "./ogl-view-request";

type Door = Pick<Command & { run?: () => void }, "run" | "hint" | "disabled">;
type Later = (fn?: () => void) => (() => void) | undefined;

const VIEWS: Readonly<Record<string, OglView>> = { outline: "outline", seams: "seams", terms: "terms", holes: "holes" };

/** The doors of this step's entries, by the sample's entry id. */
export function sampleDoorsB(later: Later): Record<string, Door | undefined> {
  const doors: Record<string, Door | undefined> = {};
  if (dialogOffered("oglViews")) {
    for (const [id, view] of Object.entries(VIEWS)) doors[id] = { run: later(() => { requestOglView(view); }) };
  }
  // "Duljina rečenica" lives in the sample-tools step (ed/ogl-alati); its dialog answers to "shape".
  if (dialogOffered("shape")) doors.shape = { run: later(() => { requestDialog("shape"); }) };
  return doors;
}
