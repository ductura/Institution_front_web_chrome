import { useState } from "react";
import { Glyph, type GlyphName } from "./glyph";
import { ToolDialog } from "./ToolDialog";
import { alatiMessages as t } from "./messages.hr";
import css from "./alati.module.css";

export type DownloadKind = "work" | "receipt" | "remark" | "print";

export type DownloadsProps = {
  /** The locked version, for the line under "Predani rad". */
  readonly version: number;
  /**
   * What the caller can supply today. A kind that is missing is not shown. The existing export (ExportPanel:
   * `work.export-pdf.get`) supplies "work" and "print"; "receipt" and "remark" need the SRV routes listed in the
   * report of this part. Each handler returns when the file is saved (or the print is open).
   */
  readonly handlers: Partial<Record<DownloadKind, () => Promise<void> | void>>;
  /** A closing line, only when it is true where the shell is (for example that private notes stay on the device). */
  readonly note?: string;
  readonly onClose: () => void;
};

/** "Preuzmi ili ispiši": the files of the submitted work, and the print of the submitted version. */
export function Downloads({ version, handlers, note, onClose }: DownloadsProps) {
  const [busy, setBusy] = useState<DownloadKind | null>(null);
  const [failed, setFailed] = useState(false);
  const rows: readonly { kind: DownloadKind; icon: GlyphName; label: string; sub: string }[] = [
    { kind: "work", icon: "BookOpen", label: t.downloads.work, sub: t.downloads.workSub(version) },
    { kind: "receipt", icon: "FileCheck2", label: t.downloads.receipt, sub: t.downloads.receiptSub },
    { kind: "remark", icon: "Feather", label: t.downloads.remark, sub: t.downloads.remarkSub },
    { kind: "print", icon: "Printer", label: t.downloads.print, sub: t.downloads.printSub },
  ];

  const run = async (kind: DownloadKind) => {
    const handler = handlers[kind];
    if (handler === undefined || busy !== null) return;
    setFailed(false);
    setBusy(kind);
    try {
      await handler();
      if (kind === "print") onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <ToolDialog title={t.downloads.title} onClose={onClose}>
      <div className={`${css.stack} ${css.list}`}>
        {rows.filter((row) => handlers[row.kind] !== undefined).map((row) => (
          <button key={row.kind} type="button" className={css.navRow} disabled={busy !== null} aria-busy={busy === row.kind} onClick={() => void run(row.kind)}>
            <Glyph name={row.icon} size={21} />
            <span><b>{row.label}</b><small>{row.sub}</small></span>
          </button>
        ))}
        {busy !== null ? <div className={css.fine} role="status">{t.downloads.busy}</div> : null}
        {failed ? <div className={css.fine} role="alert">{t.downloads.failed}</div> : null}
        {note === undefined ? null : <p className={css.fine}>{note}</p>}
      </div>
    </ToolDialog>
  );
}
