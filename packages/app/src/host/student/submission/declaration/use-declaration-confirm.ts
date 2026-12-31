"use client";

// ED-PREDAJA (editor dialog): the read and the confirmation of the declaration that DeclarationDialog
// (PD-10) made, cut out of it unchanged, so the editor's submission dialog confirms through the same
// step ports and the same gate (PIL-K-IZJAVA-VRATA) instead of a copy. Only the server's answer
// checks the box; a confirmation for an earlier revision of the text counts as stale.
import { useEffect, useMemo, useRef, useState } from "react";

import { notifyDeclarationChanged, serverGate, useDeclarationGate, type GateRead } from "../summary/declaration-gate";
import { isStale } from "./dialog-model";
import { canConfirm, confirmLine, stepView, type ConfirmState, type DeclarationRead } from "./model";
import { createStepPorts, type StepPorts, type StepRead } from "./step-ports";

const FAILED_READ: StepRead = { kind: "read", view: { kind: "error" }, statement: { kind: "unavailable" }, confirmed: false, confirmedAt: null };

export function useDeclarationConfirm(assignmentId: string, declarationGate: GateRead = serverGate, onSignIn: () => void, given?: StepPorts) {
  const ports = useMemo(() => given ?? createStepPorts(), [given]);
  const [step, setStep] = useState<StepRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [confirm, setConfirm] = useState<ConfirmState>("none");
  const signIn = useRef(onSignIn);
  signIn.current = onSignIn;
  const { gate, reload: readGate } = useDeclarationGate(assignmentId, declarationGate);
  // Both confirmation and a subsequent StudentStatement edit can change the gate.
  const reload = () => {
    setAttempt((n) => n + 1);
    readGate();
    notifyDeclarationChanged(assignmentId);
  };
  useEffect(() => {
    let live = true;
    void ports.read(assignmentId).then((next) => {
      if (!live) return;
      if (next.kind === "signedOut") return signIn.current();
      setStep(next);
    }, () => { if (live) setStep(FAILED_READ); });
    return () => { live = false; };
  }, [ports, assignmentId, attempt]);
  // Held only as the gate says, for this revision; a held confirmation the server dropped is said so.
  useEffect(() => {
    if (gate.kind === "loading") return;
    setConfirm((current) => (gate.kind === "confirmed" ? "saved" : current === "saved" ? "reopened" : current));
  }, [gate]);

  const read: DeclarationRead = step?.kind === "read" ? step.view : { kind: "loading" };
  const view = stepView("in_progress", read);
  const ready = read.kind === "ready" ? read : null;
  const confirmable = canConfirm(view, read, confirm);
  const line = confirmLine(confirm);
  // Stale only until this dialog's confirmation is held by the server.
  const again = isStale(gate) && confirm !== "saved";

  const send = async (next: boolean) => {
    if (!next || !confirmable) return;
    setConfirm("sending");
    const outcome = await ports.confirm(assignmentId);
    if (outcome === "signedOut") return signIn.current();
    setConfirm(outcome);
    if (outcome === "saved" || outcome === "conflict" || outcome === "stale") reload();
  };

  return { ports, step, confirm, gate, reload, read, view, ready, confirmable, line, again, send, signIn };
}
