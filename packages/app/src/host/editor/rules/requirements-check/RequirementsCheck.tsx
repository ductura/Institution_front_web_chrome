"use client";

// WEB-LEKTA-JEZGRA: "Provjera prema pravilima fakulteta", shown with the faculty's rules in "Zahtjevi rada".
// Lekta's checks over the live document (lekta-core). Informative: nothing here blocks, writes or sends anything.
import { useCallback, useEffect, useState } from "react";

import { useLocalEditorIfAny } from "../../../../../../../src/components/editor/LocalDocument.tsx";
import { OglButton } from "../../../../../../../src/components/editor/ogl-modal/OglModal";
import type { RulesRead } from "../../format-check/format-rules-port";
import type { CoreReport } from "../../lekta-core/types";
import { Muted, Rows, ValueRow } from "../RuleRows";
import { coreRulesOf, groupsOf, snapshotReport } from "./model";
import { requirementsHr as t } from "./messages.hr";

export function RequirementsCheck({ format }: { format: RulesRead | null }) {
  const editor = useLocalEditorIfAny();
  const rules = coreRulesOf(format);
  const [report, setReport] = useState<CoreReport | null>(null);
  const run = useCallback(() => {
    const own = coreRulesOf(format);
    if (!editor || editor.isDestroyed || !own) return;
    setReport(snapshotReport(editor.state.doc, own));
  }, [editor, format]);
  useEffect(run, [run]);

  if (!editor) return null;
  return (
    <section aria-label={t.title} data-requirements-check="">
      <h3>{t.title}</h3>
      <Muted>{t.intro}</Muted>
      {format === null ? <p role="status">{t.waiting}</p> : !rules ? <p data-requirements-check-state="unavailable">{t.noRules}</p> : report === null ? null : (
        <>
          <p role="status">{report.deviations === 0 ? t.summary.none : t.summary.some(report.deviations)}</p>
          {groupsOf(report).map((g) => (
            <section key={g.area} aria-label={g.title} data-area={g.area}>
              <h3>{g.title}</h3>
              <Rows>{g.lines.map((l) => <ValueRow key={l.key} label={l.text} value={t.state[l.state]} data-line-state={l.state} />)}</Rows>
            </section>
          ))}
          <OglButton kind="soft" onClick={run}>{t.run}</OglButton>
        </>
      )}
    </section>
  );
}
