"use client";

import styles from "./overview.module.css";
import { n17Messages as text } from "./messages.hr";
import { statusExportPath, type ExportScope } from "./export";

/**
 * NF-N-IZVOZ-WEB: "Preuzmi CSV" and "Preuzmi Excel" for one assignment or one course, with the note that the file
 * holds personal data and is kept by the faculty's rules. The buttons are links the browser downloads; nothing on
 * the screen changes until then, so no state is shown before the server has answered. `label` names the target
 * (the task or the course) for the group and for each link's accessible name, which starts with the visible text.
 */
export default function ExportActions({ scope, id, label, noteId }: { scope: ExportScope; id: string; label: string; noteId: string }) {
  const csv = statusExportPath(scope, id, "csv");
  const xlsx = statusExportPath(scope, id, "xlsx");
  if (csv === null || xlsx === null) return null;
  const group = scope === "course" ? text.export.courseGroup(label) : text.export.taskGroup(label);
  return (
    <div className={styles.exportRow} data-testid="n17-export">
      {scope === "course" && <h3>{label}</h3>}
      <div className="acts" role="group" aria-label={group}>
        <a className="btn secondary small" href={csv} download aria-label={text.export.csvFor(label)} aria-describedby={noteId}>{text.export.csv}</a>
        <a className="btn secondary small" href={xlsx} download aria-label={text.export.excelFor(label)} aria-describedby={noteId}>{text.export.excel}</a>
      </div>
      <p className="note" id={noteId}>{text.export.notice}</p>
    </div>
  );
}
