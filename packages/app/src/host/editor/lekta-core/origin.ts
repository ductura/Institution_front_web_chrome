// TEH-50: the student declares where a table or a picture comes from, in its "Izvor" field or in an "Izvor:" line
// under it. Without that there is a reminder: "info" only, so it is in no count and holds no submission.
import type { CoreDoc, CoreFinding } from "./types";

export function checkOrigin(doc: CoreDoc): CoreFinding[] {
  return (doc.unsourced ?? []).map((e) => ({
    area: "elements", id: "origin-missing", status: "info", block: e.block, values: { kind: e.kind, n: e.number },
  }));
}
