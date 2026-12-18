"use client";

// ED-OGL-3C: the sample's "Velika i mala slova" (tools.js case 'transform'): a dialog "Promijeni odabir" with three
// entries, each one the selection bubble's own case action (case-transform.ts) on the selected text.
import { Dialog } from "@ductura/ui";

import { editorCommandsHr } from "./messages.hr";
import { CHEVRON_GLYPH, commandGlyph } from "./command-glyphs";
import styles from "./AllTools.module.css";

export const CASE_ENTRIES = ["caseUp", "caseLow", "caseFirst"] as const;
export type CaseEntry = (typeof CASE_ENTRIES)[number];

const t = editorCommandsHr.sample;
const Glyph = ({ markup, size = 18 }: { markup: string; size?: number }) => (
  <svg className={styles.icon} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: markup }} />
);

export function CaseDialog({ onPick, onClose }: { onPick: (entry: CaseEntry) => void; onClose: () => void }) {
  return (
    <Dialog open sheet title={t.caseTitle} onClose={onClose}>
      <div className={styles.commands}>
        {CASE_ENTRIES.map((entry) => (
          <button key={entry} type="button" data-bare="" data-case={entry} className={styles.entry} onClick={() => onPick(entry)}>
            <Glyph markup={commandGlyph("paragraph")} />
            <span><b>{t[entry]}</b></span>
            <Glyph markup={CHEVRON_GLYPH} size={15} />
          </button>
        ))}
      </div>
    </Dialog>
  );
}
