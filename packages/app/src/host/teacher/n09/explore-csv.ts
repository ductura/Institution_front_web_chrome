// PL-3R24: the list of Explore as a file, row for row as the filters leave it. Built on the device from what is shown.
import { csvCell } from "../questionnaire-export/model";
import type { ChangeGroup } from "./panel-model";
import { groupTitle } from "./PanelChanges";
import { panelMessages as pm } from "./panel.messages.hr";

/** UTF-8 marker so a spreadsheet reads the diacritics; rows end with CRLF (RFC 4180). */
export function exploreCsv(rows: readonly ChangeGroup[]): string {
  const cells = rows.map(g => [g.first, g.last, g.session ?? "", groupTitle(g), g.removed, g.inserted]);
  return "\uFEFF" + [pm.csvHead, ...cells].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
