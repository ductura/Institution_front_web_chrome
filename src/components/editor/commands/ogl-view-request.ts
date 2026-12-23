// ED-OGL-3b: the sample's overviews share one dialog name ("oglViews", dialog-request.ts); which overview a request wants
// is kept here, so the shared list of dialog names grows by one entry only.
import { requestDialog } from "./dialog-request.ts";

export type OglView = "outline" | "seams" | "terms" | "holes" | "helpWriting" | "defense";

let wanted: OglView = "outline";

/** Asks the page to open one overview; false when no host took it. */
export function requestOglView(view: OglView): boolean {
  wanted = view;
  return requestDialog("oglViews");
}

/** The overview the last request asked for. */
export const wantedOglView = (): OglView => wanted;
