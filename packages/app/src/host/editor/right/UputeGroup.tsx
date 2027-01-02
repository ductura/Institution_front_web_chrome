"use client";

// ED-CIJELI B24/B42 (prototype app.js `panelUpute`, features.js `X.panels.upute`): the group "Upute" of the right
// panel. "Zadatak" (the teacher's instructions and the rubric), "Provjere u tekstu" (how many findings block the
// submission, with a way to the Pregled checks) and "Pravila". Its tab count is the number of blocking findings.
import { Button } from "@ductura/ui";
import { useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { useLocalEditor } from "@/components/editor/LocalDocument";
import { useSettledDoc } from "@/components/editor/use-editor-read";

import { fetchTextCheckConfig } from "../../../../../../src/client/text-check-config.ts";
import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request";
import { helpLevelLine } from "../../../../../../src/components/editor/help/EditorHelp";
import { HELP_CHANGED, readOpenWorkHelp, type HelpSettings } from "../../../../../../src/components/editor/help/preferences";
import { requestHelpView } from "../../../../../../src/components/editor/help/help-request";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel";
import { useReportGroupCount } from "../../../../../../src/components/editor/layout-prefs/panel-counts";
import { readIgnored, splitIgnored } from "../../../../../../src/components/editor/review/ignored";
import { useChecks } from "../../../../../../src/components/editor/review/use-checks";
import { useAbstractMax } from "./use-abstract-max";
import { CheckCountAnnouncement } from "./CheckCountAnnouncement";
import { requestPregledView } from "./pregled-view";
import { HIDDEN_VIEW_DELAY_MS, useSettledValue, ViewShownContext } from "./use-settled-value";
import { summaryLine, uputeHr as t, uputeSummary } from "./upute-model";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

const storage = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };

export function UputeGroup({ editor, assignmentId, documentId, task, wordRange = null }: {
  editor: Editor | null | undefined;
  assignmentId: string;
  documentId: string;
  /** ED-CIJELI B41: the task's word range, so the count here matches the Pregled list. */
  wordRange?: { readonly min: number | null; readonly max: number | null } | null;
  /** The task card: the instructions and the rubric. */
  task: ReactNode;
}) {
  const [ids, setIds] = useState<readonly string[] | null>(null);
  const [profile, setProfile] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void fetchTextCheckConfig(assignmentId).then((outcome) => {
      if (live) { setIds(outcome.kind === "ok" ? outcome.config.enabledCheckIds : null); setProfile(outcome.kind === "ok" ? outcome.config.lektaProfileId : null); }
    }).catch(() => { if (live) setIds(null); });
    return () => { live = false; };
  }, [assignmentId]);
  // The checks run over the whole work: read again once typing pauses (Daniel 7. 12.: letters lagged).
  // While the card is folded away only its tab count is shown: the work is read again after a long rest, not per pause (PERF-4).
  const shown = useContext(ViewShownContext);
  const doc = useSettledValue(useSettledDoc(editor), shown ? 0 : HIDDEN_VIEW_DELAY_MS);
  // PERF-12: the checks run in a worker; `undefined` until its first answer.
  const findings = useChecks(doc, ids, wordRange, "upute", useAbstractMax(profile));
  const summary = useMemo(() => {
    if (!findings) return null;
    const { open } = splitIgnored(findings, readIgnored(storage(), documentId));
    return uputeSummary(open);
  }, [findings, documentId]);
  // The level in words, kept in step with the dialog that changes it.
  const [help, setHelp] = useState<HelpSettings>(() => readOpenWorkHelp((key) => storage()?.getItem(key) ?? null));
  useEffect(() => {
    const heard = (event: Event) => setHelp((event as CustomEvent<HelpSettings>).detail);
    window.addEventListener(HELP_CHANGED, heard);
    return () => window.removeEventListener(HELP_CHANGED, heard);
  }, []);
  useReportGroupCount("review", summary?.places ?? 0);

  return <div data-upute="">
    <CheckCountAnnouncement key={documentId} editor={editor} doc={doc}
      summary={ids === null ? null : summary} />
    <h3>{t.task}</h3>
    <div>{task}</div>
    <h3>{t.checks}</h3>
    {findings === undefined ? <p role="status" aria-busy="true">{t.checking}</p>
      : summary === null ? <p role="status">{t.unavailable}</p> : <p>{summaryLine(summary)}</p>}
    <Button tone="quiet" onClick={() => { requestPanel("review"); requestPregledView("provjere"); }}>{t.openChecks}</Button>
    <h3>{t.underline}</h3>
    <p>{helpLevelLine(help.level)}</p>
    <Button tone="quiet" onClick={() => requestHelpView("writing")}>{t.changeHelp}</Button>
    <h3>{t.rules}</h3>
    <p>{t.rulesNote}</p>
    <Button tone="quiet" onClick={() => requestDialog("rules")}>{t.openRules}</Button>
  </div>;
}
