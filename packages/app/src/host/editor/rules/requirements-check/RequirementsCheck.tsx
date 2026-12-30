"use client";

// WEB-LEKTA-JEZGRA: "Provjera prema pravilima fakulteta", shown with the faculty's rules in "Zahtjevi rada".
// Lekta's checks over the live document (lekta-core). Informative: nothing here blocks, writes or sends anything.
import { useCallback, useEffect, useRef, useState } from "react";

import type { Editor } from "@tiptap/core";
import { useLocalEditorIfAny, useLocalSignedOutIfAny } from "../../../../../../../src/components/editor/LocalDocument.tsx";
import { OglButton } from "../../../../../../../src/components/editor/ogl-modal/OglModal";
import type { RulesRead } from "../../format-check/format-rules-port";
import type { CoreReport } from "../../lekta-core/types";
import { Muted, Rows, ValueRow } from "../RuleRows";
import { compareDeviations, coreRulesOf, deviationSnapshot, groupsOf, snapshotReport } from "./model";
import { requirementsHr as t } from "./messages.hr";

// The student can close and reopen this dialog. No history survives the editor.
const previous = new WeakMap<Editor, { key: string; snapshot: ReturnType<typeof deviationSnapshot> }>();
type Check = { editor: Editor; key: string; report: CoreReport; progress: string | null };

export function RequirementsCheck({ format }: { format: RulesRead | null }) {
  const editor = useLocalEditorIfAny();
  const signedOut = useLocalSignedOutIfAny();
  const rules = coreRulesOf(format);
  const faculty = format?.kind === "ready" ? format.faculty : null;
  const key = JSON.stringify([faculty?.profileId, faculty?.packageVersion, rules]);
  const [check, setCheck] = useState<Check | null>(null);
  const opened = useRef<{ editor: Editor; key: string } | null>(null);
  const run = useCallback(() => {
    const own = coreRulesOf(format);
    if (!editor || editor.isDestroyed || signedOut || !own) return;
    const doc = editor.state.doc;
    const report = snapshotReport(doc, own);
    const snapshot = deviationSnapshot(doc, report);
    const last = previous.get(editor);
    let progress = null;
    if (last?.key === key) {
      const diff = compareDeviations(last.snapshot, snapshot);
      progress = diff ? t.progress(diff.resolved, diff.remaining, diff.added) : t.uncertain;
    }
    previous.set(editor, { key, snapshot });
    setCheck({ editor, key, report, progress });
  }, [editor, format, key, signedOut]);

  useEffect(() => {
    if (editor && signedOut) previous.delete(editor);
    if (!editor || signedOut || !coreRulesOf(format)) {
      opened.current = null;
      setCheck(null);
      return;
    }
    // An equivalent rules response or a repeated effect is not a second check.
    if (opened.current?.editor === editor && opened.current.key === key) return;
    opened.current = { editor, key };
    run();
  }, [editor, format, key, run, signedOut]);

  if (!editor || editor.isDestroyed || signedOut) return null;
  const report = check?.editor === editor && check.key === key ? check.report : null;
  return (
    <section aria-label={t.title} data-requirements-check="">
      <h3>{t.title}</h3>
      <Muted>{t.intro}</Muted>
      {format === null ? <p role="status">{t.waiting}</p> : !rules ? <p data-requirements-check-state="unavailable">{t.noRules}</p> : report === null ? null : (
        <>
          <div role="status">
            <p>{report.deviations === 0 ? t.summary.none : t.summary.some(report.deviations)}</p>
            {check?.progress && <p data-check-progress="">{check.progress}</p>}
          </div>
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
