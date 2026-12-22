// ED-OGL-3b: the doors of the sample's overviews in "Svi alati" (palette.ts `sampleActions`). Each door is open only while a
// host on the page can answer it (dialog-request.ts), so an entry never appears to work when it does not.
import type { Command } from "@ductura/ui";

import { requestPanel } from "../layout-prefs/open-panel";
import { panelSettingsOffered, requestPanelSettings } from "../layout-prefs/panel-settings-request";
import { requestRevealSection } from "../layout-prefs/reveal-section";
import { openImportSources } from "../../../../packages/app/src/host/editor/sources-mention/new-source-request";
import { requestToolbarAction, toolbarActionOffered } from "../../../../packages/app/src/host/editor/toolbar/palette-request";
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
  // "Spremi isječak": the sample's window with the text to keep. Our own "Odloži", which takes the text out, stays beside it.
  if (dialogOffered("stash")) doors.stash = { run: later(() => { requestDialog("stash"); }) };
  // The existing panels answer these: nothing is built a second time (the plan and the consultation records live in the
  // right panel's work tab, the goal and deadlines and the stash in the left panel).
  doors.plan = { run: later(() => { requestPanel("work"); }) };
  doors.minutes = { run: later(() => { requestPanel("work"); }) };
  doors.planner = { run: later(() => { requestRevealSection("progress"); }) };
  doors.library = { run: later(() => { requestRevealSection("stash"); }) };
  // The toolbar owns these two dialogs (the one since the last submission, the citation style and Lektin profile).
  if (toolbarActionOffered("diff")) doors.changes = { run: later(() => { requestToolbarAction("diff"); }) };
  if (toolbarActionOffered("citation")) doors.citationStyle = { run: later(() => { requestToolbarAction("citation"); }) };
  // "Sadržaj i komentari": the row and subchapter choices of the left panel's settings. "Uvoz izvora": the Literatura list's
  // own BibTeX/RIS import. "Uskladi literaturu": the Literatura panel, where the list, its gaps and doubles are checked.
  if (panelSettingsOffered("left")) doors.rowParts = { run: later(() => { requestPanelSettings("left"); }) };
  doors.importBib = { run: later(() => { openImportSources(); }) };
  doors.bibliography = { run: later(() => { requestPanel("sources"); }) };
  return doors;
}
