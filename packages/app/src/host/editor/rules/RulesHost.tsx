"use client";

// WEB-2135 (paritet E), FAK-3: "Zahtjevi rada" of the student's work. The window shows only what the server says: which
// rules the work follows and why, their values and the student's choice. Until it answers it says so, and when it
// does not answer it offers to ask again; no sample stands in for the rules.
import { lazy, Suspense, useEffect, useState } from "react";

import { useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { OglModal } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { rulesHr as t } from "./messages.hr";
import { readRealRules, type RealRules } from "../rules-real/assignment-rules-read";
import { readFormatRules, type RulesRead } from "../format-check/format-rules-port";
import { readStudentProfileTools } from "../../../../../../src/client/profile-tools.ts";
import type { ToolKey } from "./profiles";
import { workRulesHr } from "./work-rules/messages.hr";
import { readWorkRules, saveWorkRules, type RulesMode, type WorkRulesRead } from "./work-rules/port";
import { rulesChanged, useRulesVersion } from "./work-rules/rules-changed";
import { lazyPart } from "../../lazy-part";

// IDE-B6: the rules window is not part of opening a work; the checks behind it load when it is opened.
const RulesView = lazyPart(() => import("./RulesView").then((m) => m.RulesView), <p role="status">{workRulesHr.loading}</p>);
const WorkRulesSection = lazy(() => import("./work-rules/WorkRulesSection").then((m) => ({ default: m.WorkRulesSection })));
const OtherFaculty = lazy(() => import("./work-rules/WorkRulesSection").then((m) => ({ default: m.OtherFaculty })));

type View = "rules" | "other";

export const TOAST_MS = 3200;

type Props = {
  assignmentId: string;
  /** Submitted or read-only works cannot be changed. */
  readOnly?: boolean;
  /** Test seams for the reads: the assignment's word range and checks, the faculty rules, the tools, the rules the work follows. */
  readReal?: typeof readRealRules;
  readFormat?: typeof readFormatRules;
  readTools?: typeof readStudentProfileTools;
  readWork?: typeof readWorkRules;
  saveWork?: typeof saveWorkRules;
};

export function RulesHost({ assignmentId, readOnly = false, readReal = readRealRules, readFormat = readFormatRules, readTools = readStudentProfileTools, readWork = readWorkRules, saveWork = saveWorkRules }: Props) {
  const [real, setReal] = useState<RealRules | null>(null);
  const [format, setFormat] = useState<RulesRead | null>(null);
  const [realTools, setRealTools] = useState<readonly ToolKey[] | null>(null);
  const [work, setWork] = useState<WorkRulesRead | null>(null);
  const [saving, setSaving] = useState(false);
  const version = useRulesVersion();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("rules");
  /** Grows when the student asks again after a read that failed. */
  const [asked, setAsked] = useState(0);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!open) return;
    let live = true;
    void readReal(assignmentId).then((rules) => { if (live) setReal(rules); });
    return () => { live = false; };
  }, [open, assignmentId, readReal, asked]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    void readFormat(assignmentId).then((read) => { if (live) setFormat(read); });
    return () => { live = false; };
  }, [open, assignmentId, readFormat, version, asked]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    void readWork(assignmentId).then((read) => { if (live) setWork(read); });
    return () => { live = false; };
  }, [open, assignmentId, readWork, version, asked]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    void readTools(assignmentId).then((res) => { if (live) setRealTools(res.ok ? res.tools : null); }, () => { if (live) setRealTools(null); });
    return () => { live = false; };
  }, [open, assignmentId, readTools, asked]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const close = () => { setOpen(false); setView("rules"); };
  const again = () => { setReal(null); setFormat(null); setWork(null); setAsked((n) => n + 1); };

  const workRules = work?.kind === "ready" ? work.rules : null;
  const inForce = workRules?.inForce ?? null;
  const choose = (mode: RulesMode, id: string | null) => {
    if (saving) return;
    setSaving(true);
    void saveWork(assignmentId, mode, id).then((outcome) => {
      setSaving(false);
      setToast(outcome === "saved" ? workRulesHr.saved : workRulesHr.failed[outcome]);
      if (outcome !== "saved") return;
      setView("rules");
      rulesChanged();
    });
  };

  // ED-60: opened from the view menu (dialog-request), as in the prototype; nothing is drawn under the shell.
  useDialogRequest("rules", () => setOpen(true));

  if (!open) return null;
  // Each view is a window of its own, as in the sample: the key moves the focus to the new one.
  return (
    <OglModal key={view} wide onClose={close} title={view === "rules" ? t.card.title : workRulesHr.other}>
      <Suspense fallback={<p role="status">{workRulesHr.loading}</p>}>
        {view === "rules" ? (
          <RulesView real={real} format={format} work={work} tools={realTools} onAgain={again} onLeave={close}
            head={workRules && inForce ? (notice, recorded) => <WorkRulesSection notice={notice} recorded={recorded} rules={workRules} inForce={inForce} locked={readOnly} busy={saving} onChoose={choose} onOther={() => setView("other")} /> : null} />
        ) : (
          <OtherFaculty chosen={inForce?.profileId ?? null} busy={saving} onChoose={choose} onBack={() => setView("rules")} />
        )}
      </Suspense>
      <p role="status">{toast}</p>
    </OglModal>
  );
}
