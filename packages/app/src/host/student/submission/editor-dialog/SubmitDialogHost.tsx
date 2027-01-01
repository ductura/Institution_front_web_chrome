"use client";

// ED-PREDAJA: holds the editor's submission dialog. "Predaja rada" asks through SUBMIT_DIALOG_EVENT; this
// host takes the request (the link to /rad/<id>/predaja then does not go on), reads where the deadline
// stands the way the steps' page does (timingForWork) and the editor's own checks from its text.
// Without this host (another page, a submitted work) the entry stays the plain link.
import { useEffect, useRef, useState } from "react";

import { Button, Dialog } from "@ductura/ui";

import { requestSubmitDialog, SUBMIT_DIALOG_EVENT } from "../../../../../../../src/components/editor/commands/submit-dialog-event";
import { exportText, useLocalEditorIfAny, useLocalKeepTextIfAny, useLocalSubmittedIfAny, useLocalUndeliveredIfAny } from "../../../../../../../src/components/editor/LocalDocument";
import { takeSubmitAsk } from "../submit/ask-in-work";
import { submitStageOf } from "../submit/model";
import type { Timing } from "../submit/timing";
import { timingForWork } from "../submit/timing-for";
import type { EditorChecks } from "./model";
import type SubmitDialog from "./SubmitDialog";

export const submitNotLoaded = "Predaja se nije učitala. Pokušajte ponovno.";

export type SubmitDialogHostProps = {
  readonly assignmentId: string;
  readonly title: string;
  readonly workState: string;
  readonly dueAt: string;
  readonly extendedDueAt: string | null;
};

type Shown = { readonly open: false } | { readonly open: true; readonly timing: Timing | null; readonly checks: EditorChecks | null };

export function SubmitDialogHost({ assignmentId, title, workState, dueAt, extendedDueAt }: SubmitDialogHostProps) {
  const editor = useLocalEditorIfAny();
  const submitted = useLocalSubmittedIfAny();
  const undelivered = useLocalUndeliveredIfAny();
  const keepText = useLocalKeepTextIfAny();
  const offer = useRef(undelivered);
  offer.current = undelivered;
  const [shown, setShown] = useState<Shown>({ open: false });
  const latest = useRef({ editor, submitted, assignmentId, workState, dueAt, extendedDueAt });
  latest.current = { editor, submitted, assignmentId, workState, dueAt, extendedDueAt };
  const opening = useRef(0);
  // The dialog and its steps are loaded on the first ask, not with the editor (IDE-B6).
  const [Loaded, setLoaded] = useState<{ readonly Dialog: typeof SubmitDialog } | null>(null);

  const [lost, setLost] = useState(false);

  useEffect(() => {
    const take = (event: Event) => {
      const now = latest.current;
      if (now.submitted === true) return;
      event.preventDefault();
      const mine = ++opening.current;
      setLost(false);
      setShown({ open: true, timing: null, checks: null });
      // The dialog and the checks of the text are loaded on the ask (IDE-B6).
      void Promise.all([import("./SubmitDialog"), import("./model"), import("./gray-check"), import("../../../editor/table/chart-described")]).then(
        ([dialog, { editorChecksOf }, { grayImagesOf }, { describedCharts }]) => {
          if (mine !== opening.current) return;
          let checks: EditorChecks | null = null;
          try {
            checks = now.editor === null ? null : editorChecksOf(now.editor.state.doc);
            const grayImages = now.editor === null ? null : grayImagesOf(now.editor);
            if (checks && grayImages) checks = { ...checks, grayImages };
          } catch {
            checks = null;
          }
          setShown((was) => (was.open ? { ...was, checks } : was));
          setLoaded({ Dialog: dialog.default });
          const doc = checks === null ? null : now.editor!.state.doc;
          // A chart whose table has changed since it was drawn has no description any more.
          if (doc) void describedCharts(doc).then((described) => {
            if (mine !== opening.current) return;
            const checked = editorChecksOf(doc, null, described);
            setShown((was) => (was.open ? { ...was, checks: checked } : was));
          });
        },
        // Without its code the ask says so; the next ask loads it again.
        () => {
          if (mine !== opening.current) return;
          setShown({ open: false });
          setLost(true);
        },
      );
      void timingForWork(now.assignmentId, now.workState, now.dueAt, now.extendedDueAt).then(
        (timing) => { if (mine === opening.current) setShown((was) => (was.open ? { ...was, timing } : was)); },
        () => { if (mine === opening.current) setShown((was) => (was.open ? { ...was, timing: { kind: "unavailable" } } : was)); },
      );
    };
    document.addEventListener(SUBMIT_DIALOG_EVENT, take);
    return () => document.removeEventListener(SUBMIT_DIALOG_EVENT, take);
  }, []);

  // OPORAVAK-SLANJA: step 4 sent the student here to keep the text of this device; the dialog opens over the open work.
  const ready = editor !== null;
  useEffect(() => { if (ready && takeSubmitAsk(assignmentId)) requestSubmitDialog(); }, [ready, assignmentId]);

  const close = () => { opening.current += 1; setShown({ open: false }); };
  const stage = submitStageOf(workState, dueAt, extendedDueAt, Date.now());
  if (lost) {
    const dismiss = () => setLost(false);
    return <Dialog open title={submitNotLoaded} onClose={dismiss} actions={<Button tone="secondary" onClick={dismiss}>Zatvori</Button>}>{null}</Dialog>;
  }
  if (!Loaded) return null;
  return (
    <Loaded.Dialog assignmentId={assignmentId} title={title} stage={stage} dueAt={dueAt} open={shown.open}
      timing={shown.open ? shown.timing : null} checks={shown.open ? shown.checks : null} onClose={close}
      takeText={async (revision) => offer.current?.resolve("mine", revision) ?? "refused"}
      keepText={keepText ?? undefined}
      exportText={() => { if (editor !== null && !editor.isDestroyed) exportText(editor); }}
      refreshTiming={() => timingForWork(assignmentId, workState, dueAt, extendedDueAt)}
      onGoToPos={(pos) => {
        if (editor === null || editor.isDestroyed) return;
        const at = Math.min(Math.max(pos, 0), editor.state.doc.content.size);
        editor.chain().setTextSelection(at).scrollIntoView().run();
        editor.view.focus();
      }} />
  );
}
