"use client";

// NF-3 PR-5 (PD-10, R-56, odluka 2165, odgovor 7): the declaration as a dialog from steps 3 and 4, so
// the student does not lose their place in the submission. Step 2 stays the declaration's page; this
// dialog reads and confirms the same declaration-v1 through the same step ports (one session for both
// halves), and closing it (Zatvori, Escape) leaves the student on the step that opened it, with the
// focus back on what opened it (the shared Dialog). Only the server's answer checks the box, and only a
// confirmation the server holds for the current revision of the text counts as held: that is the gate's
// word (student.declaration-second.get read per revision), not the step's, which also counts a stale one.
import { Button, Dialog, StepCheck, StepKv, StepLoading } from "@ductura/ui";
import { useId, useRef } from "react";

import StudentStatement from "../../statement/StudentStatement";
import { serverGate, type GateRead } from "../summary/declaration-gate";
import { declarationStepText as t } from "./messages.hr";
import type { StepPorts } from "./step-ports";
import { useDeclarationConfirm } from "./use-declaration-confirm";

export type DeclarationDialogProps = {
  readonly assignmentId: string;
  readonly open: boolean;
  /** The declaration's gate, read again after every confirmation; the server's by default. */
  readonly declarationGate?: GateRead;
  /** Called on every close; the step reads its gate again, since the dialog may have confirmed. */
  readonly onClose: () => void;
  readonly onSignIn: () => void;
  /** The step's ports; one createStepPorts for the dialog's life by default. */
  readonly ports?: StepPorts;
};

export default function DeclarationDialog({ open, ...props }: DeclarationDialogProps) {
  // Each opening reads the declaration afresh: the step's gate may be older than the server.
  return open ? <Opened {...props} /> : null;
}

function Opened({ assignmentId, declarationGate = serverGate, onClose, onSignIn, ports: given }: Omit<DeclarationDialogProps, "open">) {
  const { ports, step, confirm, reload, view, ready, line, again, send, signIn } =
    useDeclarationConfirm(assignmentId, declarationGate, onSignIn, given);
  const closeButton = useRef<HTMLButtonElement>(null);
  const why = useId();

  return (
    <Dialog open title={t.title} onClose={onClose} dismissible={confirm !== "sending"}
      initialFocus={ready === null ? closeButton : undefined}
      actions={<Button ref={closeButton} tone="secondary" aria-disabled={confirm === "sending" || undefined}
        onClick={() => { if (confirm !== "sending") onClose(); }}>{t.dialogClose}</Button>}>
      <p className="meta">{t.dialogMeta}</p>
      {again && <p className="note" role="status">{t.staleNotice}</p>}
      {view === "loading" && <StepLoading message={t.dialogLoading} />}
      {view === "error" && (
        <>
          <p className="note" role="alert">{t.error}</p>
          <Button tone="secondary" onClick={reload}>{t.retry}</Button>
        </>
      )}
      {ready !== null && (
        <>
          {ready.declared === null ? <p className="note">{t.emptyDeclared}</p> : (
            <>
              <StepKv label={t.tools}>{ready.declared.tools}</StepKv>
              <StepKv label={t.purpose}>{ready.declared.purpose}</StepKv>
              <StepKv label={t.phase}>{ready.declared.phase}</StepKv>
              <StepKv label={t.humanHelp}>{ready.declared.humanHelp.text}</StepKv>
            </>
          )}
          {step?.kind === "read" && (
            <StudentStatement port={ports.statement} assignmentId={assignmentId} read={step.statement} onReload={reload} onSignIn={() => signIn.current()} />
          )}
          {/* Off only while there is no declaration to confirm (as step 2): a box that turns disabled while
              saving or once saved drops the focus on the page body (WCAG 2.4.3). send() guards the rest. */}
          <StepCheck id="sb-dialog-confirm" checked={confirm === "saved"} disabled={ready.declared === null}
            describedBy={ready.declared === null ? why : undefined} onChange={(next) => void send(next)}>{again ? t.confirmAgain : t.confirm}</StepCheck>
          {ready.declared === null && <p className="meta" id={why}>{t.fillFirst}</p>}
          {line !== null && <p className="note" role={line.role}>{line.text}</p>}
        </>
      )}
    </Dialog>
  );
}
