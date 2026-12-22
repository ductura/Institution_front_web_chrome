"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Dialog } from "@ductura/ui";

import { OBJAVA_MAX, type ObjavaOutcome } from "./contract";
import { objavaMessages as text } from "./messages.hr";
import type { TargetMap } from "../skupno/targets";
import { changedSince, dateOf, failureText, planOf, remember, type Candidate, type Published, type Seen } from "./model";
import type { ObjavaPort } from "./port";
import { useRegion } from "../../../settings/region/use-region";

type Sent = Candidate & { documentId: string };
/** The works of the open dialog and their submissions as the server named them when it opened. */
type Shown = { readonly sent: readonly Sent[]; readonly targets: TargetMap | "loading" | null };

type View =
  | { phase: "form" } | { phase: "sending" } | { phase: "failed"; message: string; conflict: boolean }
  | { phase: "result"; lines: readonly string[] };

/**
 * NF-N-OBRAZ-WEB: "Objavi pripremljeno" over the selection of the submissions page. The dialog lists the works
 * (alphabetical) and what the students get. It opens on the submissions the list shows and publishes only for those:
 * a newer one, found before or by the send, keeps the selection and asks for a fresh list. The state is recorded
 * only from the server's answer (B-6).
 */
export default function ObjavaBar({ people, assignmentId, port, onPublished, lost, onLost, onRefreshList, workHref }: {
  people: readonly Candidate[]; assignmentId: string; port: ObjavaPort; onPublished: (published: Published) => void;
  /** Works whose publication got no answer. The page keeps them, because a fresh list mounts this bar anew and proves nothing. */
  lost: ReadonlySet<string>; onLost: (change: (before: ReadonlySet<string>) => ReadonlySet<string>) => void;
  onRefreshList: () => void; workHref?: (documentId: string) => string;
}) {
  const region = useRegion("hr");
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ phase: "form" });
  const [shown, setShown] = useState<Shown>({ sent: [], targets: "loading" });
  /** Kept while this list is shown, also after closing the dialog; a fresh list mounts the bar anew. */
  const [seen, setSeen] = useState<Seen>(new Map());
  const flying = useRef(false);
  const reading = useRef(0);
  const safe = useRef<HTMLButtonElement>(null);
  const plan = planOf(people);
  const sent = open ? shown.sent : plan.sent;
  const tooMany = sent.length > OBJAVA_MAX;
  const targets = shown.targets === "loading" ? null : shown.targets;
  const changed = targets === null ? [] : changedSince(shown.sent, targets, seen);
  const conflict = view.phase === "failed" && view.conflict;
  const unsure = shown.sent.some((p) => lost.has(p.documentId));
  const blocked = conflict || sent.length === 0 || tooMany || targets === null || changed.length > 0;
  useEffect(() => () => { reading.current += 1; }, []);

  const read = async (works: readonly Sent[]): Promise<TargetMap | null> => {
    const turn = ++reading.current;
    const active = () => reading.current === turn;
    const next = await port.targets(assignmentId, works.map((p) => p.documentId), active).catch(() => null);
    if (active()) {
      setShown({ sent: works, targets: next });
      if (next !== null) setSeen((before) => remember(before, works, next));
    }
    return next;
  };
  const check = (works: readonly Sent[]) => {
    setShown({ sent: works, targets: "loading" });
    if (works.length > 0 && works.length <= OBJAVA_MAX) void read(works);
  };
  const start = () => { setView({ phase: "form" }); check(plan.sent); setOpen(true); };

  const close = () => { if (view.phase !== "sending") { reading.current += 1; setOpen(false); } };
  const refresh = () => { close(); onRefreshList(); };
  const send = async () => {
    if (flying.current || blocked || targets === null) return;
    flying.current = true;
    setView({ phase: "sending" });
    let outcome: ObjavaOutcome;
    try { outcome = await port.publish(assignmentId, sent.map((p) => p.documentId), sent.map((p) => targets.get(p.documentId)?.submissionId ?? null)); } catch { outcome = { kind: "nepoznato" }; }
    flying.current = false;
    if (outcome.kind === "odgovor") {
      onPublished(outcome.published);
      onLost((before) => new Set([...before].filter((id) => !sent.some((p) => p.documentId === id))));
      setView({ phase: "result", lines: sent.map((p) => text.line(p.name, dateOf(outcome.published.get(p.documentId) ?? "", region) )) });
    } else {
      if (outcome.kind === "nepoznato") onLost((before) => new Set([...before, ...sent.map((p) => p.documentId)]));
      // The refusal does not say whose submission changed: read them again before saying so.
      if (outcome.kind === "greska" && outcome.code === "conflict") await read(sent);
      setView({ phase: "failed", message: failureText(outcome), conflict: outcome.kind === "greska" && outcome.code === "conflict" });
    }
  };

  const form = (
    <>
      <p>{text.consequence}</p>
      <p id="objava-list-h">{text.listHeading(sent.length)}</p>
      <ul aria-labelledby="objava-list-h" data-testid="objava-names">{sent.map((p) => <li key={p.documentId}>{p.name}</li>)}</ul>
      {plan.left > 0 && <p className="note">{text.noWork(plan.left)}</p>}
      {sent.length === 0 && <p className="note" role="status">{text.nothingToSend}</p>}
      {tooMany && <p className="note" role="status">{text.tooMany(OBJAVA_MAX)}</p>}
      {sent.length > 0 && !tooMany && shown.targets === "loading" && <p className="note" role="status">{text.checking}</p>}
      {sent.length > 0 && !tooMany && shown.targets === null && (
        <p className="note" role="status">{text.unchecked} <Button tone="secondary" size="small" onClick={() => check(sent)}>{text.retry}</Button></p>
      )}
      {changed.length > 0 && (
        <ul aria-label={text.changedHeading} data-testid="objava-changed">
          {changed.map((p) => <li key={p.documentId}>{workHref
            ? <a href={workHref(p.documentId)} target="_blank" rel="noopener noreferrer">{text.openWork(p.name)}</a> : p.name}</li>)}
        </ul>
      )}
      {(changed.length > 0 || conflict) && view.phase !== "sending" && <Button tone="secondary" size="small" onClick={refresh}>{text.refreshList}</Button>}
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
      <Button tone="secondary" size="small" disabled={people.length === 0} onClick={start}>{text.publish}</Button>
      <Dialog open={open} dismissible={view.phase !== "sending"} onClose={close} initialFocus={safe} title={text.dialogTitle}
        error={changed.length > 0 && view.phase !== "sending" && view.phase !== "result" ? (unsure ? text.newSubmissionUnsure : text.newSubmission) : conflict && unsure ? text.conflictUnsure : view.phase === "failed" ? view.message : undefined}
        actions={view.phase === "result" ? <Button ref={safe} tone="primary" onClick={() => setOpen(false)}>{text.close}</Button> : (
          <>
            <Button tone="primary" busy={view.phase === "sending"} disabled={blocked} onClick={() => void send()}>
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
