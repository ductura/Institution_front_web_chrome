"use client";

import { useRef, useState } from "react";
import { Button, Dialog } from "@ductura/ui";

import { OBJAVA_MAX, type ObjavaOutcome } from "./contract";
import { objavaMessages as text } from "./messages.hr";
import { dateOf, failureText, planOf, type Candidate, type Published } from "./model";
import type { ObjavaPort } from "./port";
import { useRegion } from "../../../settings/region/use-region";

type View =
  | { phase: "form" } | { phase: "sending" } | { phase: "failed"; message: string }
  | { phase: "result"; lines: readonly string[] };

/**
 * NF-N-OBRAZ-WEB: "Objavi pripremljeno" over the selection of the submissions page. The dialog lists the works
 * (alphabetical) and what the students get; the state is recorded only from the server's answer (B-6).
 */
export default function ObjavaBar({ people, assignmentId, port, onPublished }: {
  people: readonly Candidate[]; assignmentId: string; port: ObjavaPort; onPublished: (published: Published) => void;
}) {
  const region = useRegion("hr");
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ phase: "form" });
  const flying = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);
  const plan = planOf(people);
  const tooMany = plan.sent.length > OBJAVA_MAX;

  const close = () => { if (view.phase !== "sending") setOpen(false); };
  const send = async () => {
    if (flying.current || plan.sent.length === 0 || tooMany) return;
    flying.current = true;
    setView({ phase: "sending" });
    let outcome: ObjavaOutcome;
    try { outcome = await port.publish(assignmentId, plan.sent.map((p) => p.documentId)); } catch { outcome = { kind: "nepoznato" }; }
    flying.current = false;
    if (outcome.kind === "odgovor") {
      onPublished(outcome.published);
      setView({ phase: "result", lines: plan.sent.map((p) => text.line(p.name, dateOf(outcome.published.get(p.documentId) ?? "", region) )) });
    } else {
      setView({ phase: "failed", message: failureText(outcome) });
    }
  };

  const form = (
    <>
      <p>{text.consequence}</p>
      <p id="objava-list-h">{text.listHeading(plan.sent.length)}</p>
      <ul aria-labelledby="objava-list-h" data-testid="objava-names">{plan.sent.map((p) => <li key={p.documentId}>{p.name}</li>)}</ul>
      {plan.left > 0 && <p className="note">{text.noWork(plan.left)}</p>}
      {plan.sent.length === 0 && <p className="note" role="status">{text.nothingToSend}</p>}
      {tooMany && <p className="note" role="status">{text.tooMany(OBJAVA_MAX)}</p>}
    </>
  );
  const result = view.phase === "result" && (
    <>
      <p role="status" data-testid="objava-summary">{text.summary(view.lines.length)}</p>
      <ul aria-label={text.resultHeading} data-testid="objava-result">{view.lines.map((line) => <li key={line}>{line}</li>)}</ul>
    </>
  );

  return (
    <section aria-label={text.barLabel} className="acts" data-testid="objava-bar">
      <Button tone="secondary" size="small" disabled={people.length === 0} onClick={() => { setView({ phase: "form" }); setOpen(true); }}>{text.publish}</Button>
      <Dialog open={open} dismissible={view.phase !== "sending"} onClose={close} initialFocus={safe} title={text.dialogTitle}
        error={view.phase === "failed" ? view.message : undefined}
        actions={view.phase === "result" ? <Button ref={safe} tone="primary" onClick={() => setOpen(false)}>{text.close}</Button> : (
          <>
            <Button tone="primary" busy={view.phase === "sending"} disabled={plan.sent.length === 0 || tooMany} onClick={() => void send()}>
              {view.phase === "sending" ? text.sending : text.send}
            </Button>
            <Button ref={safe} tone="secondary" disabled={view.phase === "sending"} onClick={close}>{text.cancel}</Button>
          </>
        )}>
        {view.phase === "result" ? result : form}
      </Dialog>
    </section>
  );
}
