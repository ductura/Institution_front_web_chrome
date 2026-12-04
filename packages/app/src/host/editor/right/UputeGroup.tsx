"use client";

// ED-CIJELI B24/B42 (prototype app.js `panelUpute`, features.js `X.panels.upute`): the group "Upute" of the right
// panel. "Zadatak" (the teacher's instructions and the rubric), "Provjere u tekstu" (how many findings block the
// submission, with a way to the Pregled checks) and "Pravila". Its tab count is the number of blocking findings.
import { Button } from "@ductura/ui";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { useLocalEditor } from "@/components/editor/LocalDocument";

import { fetchTextCheckConfig } from "../../../../../../src/client/text-check-config.ts";
import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request";
import { helpLevelLine } from "../../../../../../src/components/editor/help/EditorHelp";
import { HELP_CHANGED, readHelp, settingsKey, type HelpSettings } from "../../../../../../src/components/editor/help/preferences";
import { requestHelpView } from "../../../../../../src/components/editor/help/help-request";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel";
import { useReportGroupCount } from "../../../../../../src/components/editor/layout-prefs/panel-counts";
import { runChecks } from "../../../../../../src/components/editor/review/checks";
import { readIgnored, splitIgnored } from "../../../../../../src/components/editor/review/ignored";
import { readReviewDoc } from "../../../../../../src/components/editor/review/model";
import { requestPregledView } from "./pregled-view";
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
  useEffect(() => {
    let live = true;
    void fetchTextCheckConfig(assignmentId).then((outcome) => {
      if (live) setIds(outcome.kind === "ok" ? outcome.config.enabledCheckIds : null);
    }).catch(() => { if (live) setIds(null); });
    return () => { live = false; };
  }, [assignmentId]);
  const [doc, setDoc] = useState(() => (editor && !editor.isDestroyed ? editor.state.doc : null));
  useEffect(() => {
    if (!editor || editor.isDestroyed) { setDoc(null); return; }
    const update = () => setDoc(editor.state.doc);
    update();
    editor.on("transaction", update);
    return () => { editor.off("transaction", update); };
  }, [editor]);
  const summary = useMemo(() => {
    if (!doc) return null;
    const { open } = splitIgnored(runChecks(readReviewDoc(doc), ids, { wordRange }), readIgnored(storage(), documentId));
    return uputeSummary(open);
  }, [doc, ids, documentId, wordRange]);
  // The level in words, kept in step with the dialog that changes it.
  const [help, setHelp] = useState<HelpSettings>(() => readHelp(() => storage()?.getItem(settingsKey) ?? null));
  useEffect(() => {
    const heard = (event: Event) => setHelp((event as CustomEvent<HelpSettings>).detail);
    window.addEventListener(HELP_CHANGED, heard);
    return () => window.removeEventListener(HELP_CHANGED, heard);
  }, []);
  useReportGroupCount("review",summary?.blocking ?? 0);

  return <div data-upute="">
    <h3>{t.task}</h3>
    <div>{task}</div>
    <h3>{t.checks}</h3>
    {summary === null ? <p role="status">{t.unavailable}</p> : <p>{summaryLine(summary)}</p>}
    <Button tone="quiet" onClick={() => { requestPanel("review"); requestPregledView("provjere"); }}>{t.openChecks}</Button>
    <h3>{t.underline}</h3>
    <p>{helpLevelLine(help.level)}</p>
    <Button tone="quiet" onClick={() => requestHelpView("writing")}>{t.changeHelp}</Button>
    <h3>{t.rules}</h3>
    <p>{t.rulesNote}</p>
    <Button tone="quiet" onClick={() => requestDialog("rules")}>{t.openRules}</Button>
  </div>;
}
