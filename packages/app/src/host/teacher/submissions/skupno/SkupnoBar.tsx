"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Dialog, Select, TextArea, TextField } from "@ductura/ui";

import { useRequestKey } from "../../../shared/actions/request-key";
import type { AnyAnswer } from "../../../shared/actions/write-outcome";
import { SKUPNO_MAX, SKUPNO_REASONS, type SkupnoOp, type SkupnoOutcome } from "./contract";
import {
  afterOutcome, allSelected, chosen, counts, EMPTY_DRAFT, failureText, planOf, requestOf, resultLines,
  type Draft, type Plan, type Selection, type Subject,
} from "./model";
import { skupnoMessages as text } from "./messages.hr";
import { targetsFor, type TargetMap } from "./targets";
import type { SkupnoPort } from "./port";

const OPS: readonly SkupnoOp[] = ["extend", "return", "publish"];

const REFUSED = { conflict: 409, not_found: 404, invalid: 422 } as const;

/** The outcome in the terms of the shared request key: what the server settled, refused, or left unknown. */
function answerOf(outcome: SkupnoOutcome): AnyAnswer {
  if (outcome.kind === "odgovor") return { ok: true };
  if (outcome.kind === "session-expired") return { ok: false, status: 401, code: outcome.kind };
  if (outcome.kind === "greska") return { ok: false, status: REFUSED[outcome.code], code: outcome.code };
  return { ok: false, status: 0, code: outcome.kind };
}

/** The selection checkbox of one person, labelled with their name. */
export function SelectOne({ subject, selection, onChange }: { subject: Subject; selection: Selection; onChange: (key: string) => void }) {
  return <Checkbox label={text.selectOne(subject.name)} checked={selection.has(subject.key)} onChange={() => onChange(subject.key)} />;
}

type View =
  | { phase: "form" }
  | { phase: "sending" }
  | { phase: "failed"; message: string; conflict: boolean }
  | { phase: "result"; lines: readonly string[]; done: number; skipped: number };

/**
 * NF-N-SKUPNO-WEB: the bar over a selection and its dialog. Before sending, the dialog lists the chosen names
 * (alphabetical) and the consequence; after sending it lists the outcome per person. The selection leaves only
 * with the server's answer (B-6): on an error or an answer that proves nothing it stays, so the teacher can send again.
 */
export default function SkupnoBar({ subjects, selection, onSelection, assignmentId, port, children, listBlocked = false, onRefreshList }: {
  subjects: readonly Subject[];
  selection: Selection;
  onSelection: (next: Selection) => void;
  /** The assignment the actions are for; null while none is chosen (the buttons stay off). */
  assignmentId: string | null;
  port: SkupnoPort;
  listBlocked?: boolean;
  onRefreshList?: () => void;
  /** Extra controls of the bar, e.g. the assignment choice of the course list. */
  children?: React.ReactNode;
}) {
  const [op, setOp] = useState<SkupnoOp | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [view, setView] = useState<View>({ phase: "form" });
  // What was sent without a known outcome: reopening it for the same people brings the same request back.
  const unresolved = useRef<{ about: string; draft: Draft } | null>(null);
  const flying = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);

  // Retry the read explicitly or after closing a conflicted return, never retarget an open dialog.
  const documents = JSON.stringify([...new Set(subjects.flatMap(s => s.documentId === null ? [] : [s.documentId]))].sort());
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<{ assignmentId: string; documents: string; targets: TargetMap | null } | null>(null);
  const refresh = () => { setSnapshot(null); setAttempt(n => n + 1); };
  const [opened, setOpened] = useState<{ assignmentId: string; plan: Plan; ids: (string | null)[] } | null>(null);
  useEffect(() => {
    let active = true;
    setSnapshot(null);
    if (!listBlocked && assignmentId && port.targets && documents !== "[]") {
      const receive = (targets: TargetMap | null) => {
        if (active) setSnapshot({ assignmentId, documents, targets });
      };
      void port.targets(assignmentId, JSON.parse(documents), () => active).then(receive, () => receive(null));
    }
    return () => { active = false; };
  }, [assignmentId, documents, port, attempt, listBlocked]);
  const current = !listBlocked && snapshot?.assignmentId === assignmentId && snapshot?.documents === documents ? snapshot : null;
  const people = chosen(selection, subjects);
  const selected = planOf("return", people);
  const ids = targetsFor(selected, current?.targets ?? null);
  const checking = !!port.targets && !current && selected.sent.length > 0;
  const plan: Plan = op === "return" && opened ? opened.plan : op === null ? { sent: [], left: [] } : planOf(op, people);
  const sameRecipients = opened && opened.assignmentId === assignmentId && selected.sent.length === opened.plan.sent.length &&
    selected.sent.every(({ id, subject }, i) => id === opened.plan.sent[i]?.id && subject.key === opened.plan.sent[i]?.subject.key);
  const conflict = view.phase === "failed" && view.conflict;
  const changed = op === "return" && view.phase !== "result" && (!opened || !sameRecipients || !ids ||
    ids.some((id, i) => id !== opened.ids[i]) || conflict);
  const request = op === null || assignmentId === null || changed ? null :
    requestOf(op, assignmentId, "", plan, draft, opened?.ids);
  const ready = view.phase === "form" || view.phase === "failed";

  // The key outlives the dialog: the same request keeps it until the server settles the outcome.
  const write = useRequestKey(`teacher.skupno.${op ?? "none"}.${assignmentId ?? ""}`, request);
  const aboutOf = (of: SkupnoOp, sent: Plan) => JSON.stringify([of, assignmentId, sent.sent.map(({ id }) => id)]);
  const open = (next: SkupnoOp) => {
    if (next === "return") {
      if (!assignmentId || !ids) return;
      setOpened({ assignmentId, plan: selected, ids });
    } else setOpened(null);
    // A name lookup may reorder the same recipients. Only a new dialog can bind the new order.
    const previous = new Map(opened?.plan.sent.map(({ id, subject }) => [subject.key, id]));
    if (next !== "return" || !conflict || opened?.assignmentId !== assignmentId ||
        selected.sent.length !== previous.size || selected.sent.some(({ id, subject }) => previous.get(subject.key) !== id)) {
      const kept = unresolved.current;
      setDraft(kept?.about === aboutOf(next, planOf(next, people)) ? kept.draft : EMPTY_DRAFT);
    }
    setView({ phase: "form" });
    setOp(next);
  };
  const close = () => {
    if (view.phase === "sending") return;
    if (op === "return" && conflict) refresh();
    setOp(null);
  };

  const send = async () => {
    if (op === null || request === null || flying.current) return;
    flying.current = true;
    setView({ phase: "sending" });
    const about = aboutOf(op, plan);
    let outcome = { kind: "nepoznato" } as SkupnoOutcome;
    await write(async (requestKey) => {
      outcome = await port.send({ ...request, requestKey });
      return answerOf(outcome);
    });
    flying.current = false;
    // A later refusal (session, input) says nothing about the earlier attempt, so only an answer or a conflict forgets it.
    if (outcome.kind === "nepoznato") unresolved.current = { about, draft };
    else if (outcome.kind === "odgovor" || (outcome.kind === "greska" && outcome.code === "conflict")) unresolved.current = null;
    if (outcome.kind === "odgovor") {
      onSelection(afterOutcome(selection, plan, outcome));
      setView({ phase: "result", lines: resultLines(op, plan, outcome.items), ...counts(outcome.items) });
    } else {
      setView({ phase: "failed", message: failureText(outcome), conflict: outcome.kind === "greska" && outcome.code === "conflict" });
    }
  };

  const tooMany = selection.size > SKUPNO_MAX;
  const none = listBlocked || selection.size === 0 || assignmentId === null || tooMany;
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const form = op === null ? null : (
    <>
      <p>{text.consequence[op]}</p>
      <p id="skupno-list-h">{text.listHeading(plan.sent.length)}</p>
      <ul aria-labelledby="skupno-list-h" data-testid="skupno-names">
        {plan.sent.map(({ subject }) => <li key={subject.key}>{subject.name}</li>)}
      </ul>
      {plan.left.length > 0 && <p className="note">{text.notApplicable(plan.left.length)}</p>}
      {plan.sent.length === 0 && <p className="note" role="status">{text.nothingToSend}</p>}
      {op === "extend" && (
        <>
          <TextField disabled={!ready} label={text.dueLabel} hint={text.dueHint} type="datetime-local" value={draft.due} onChange={(e) => set({ due: e.target.value })} />
          <Select disabled={!ready} label={text.reasonLabel} placeholder={text.reasonPlaceholder} value={draft.reasonId} onChange={(e) => set({ reasonId: e.target.value })}
            options={SKUPNO_REASONS.map((value) => ({ value, label: text.reasons[value] }))} />
        </>
      )}
      {op === "return" && (
        <>
          <TextArea disabled={!ready} label={text.commentLabel} hint={text.commentHint} value={draft.comment} maxLength={2000} onChange={(e) => set({ comment: e.target.value })} />
          <TextField disabled={!ready} label={text.revisionDueLabel} hint={text.revisionDueHint} type="datetime-local" value={draft.revisionDue} onChange={(e) => set({ revisionDue: e.target.value })} />
        </>
      )}
      <p className="note">{text.kept}</p>
    </>
  );

  const resultView = view.phase === "result" && (
    <>
      <p role="status" data-testid="skupno-summary">{text.summary(view.done, view.skipped)}</p>
      <ul aria-label={text.resultHeading} data-testid="skupno-result">
        {view.lines.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </>
  );

  return (
    <section aria-label={text.barLabel} className="acts" data-testid="skupno-bar">
      <Checkbox label={text.selectAll} checked={allSelected(selection, subjects)} disabled={listBlocked || subjects.length === 0}
        onChange={(e) => onSelection(e.target.checked ? new Set(subjects.map((s) => s.key)) : new Set())} />
      <p role="status" data-testid="skupno-count">{tooMany ? text.tooMany(SKUPNO_MAX) : text.selected(selection.size)}</p>
      {children}
      {OPS.map((value) => (
        <Button key={value} tone="secondary" size="small" disabled={none || (value === "return" && !ids)} onClick={() => open(value)}>{text[value]}</Button>
      ))}
      {!none && !ids && op === null && current?.targets && onRefreshList &&
        <Button tone="secondary" size="small" onClick={onRefreshList}>{text.refreshList}</Button>}
      {!none && !ids && op === null && <p role="status">{checking ? text.checking : text.unconfirmed}</p>}
      {!none && !ids && op === null && port.targets && current?.targets === null &&
        <Button tone="secondary" size="small" onClick={refresh}>{text.retryTargets}</Button>}
      <Button tone="quiet" size="small" disabled={listBlocked || selection.size === 0} onClick={() => onSelection(new Set())}>{text.clear}</Button>
      <Dialog open={op !== null} dismissible={view.phase !== "sending"} onClose={close} initialFocus={safe}
        title={op === null ? "" : text.dialogTitle(op)} error={changed ? text.conflict : view.phase === "failed" ? view.message : undefined}
        actions={view.phase === "result" ? (
          <Button ref={safe} tone="primary" onClick={() => setOp(null)}>{text.close}</Button>
        ) : (
          <>
            <Button tone="primary" busy={view.phase === "sending"} disabled={!ready || request === null} onClick={() => void send()}>
              {view.phase === "sending" ? text.sending : op === null ? "" : text.send[op]}
            </Button>
            <Button ref={safe} tone="secondary" disabled={view.phase === "sending"} onClick={close}>{text.cancel}</Button>
          </>
        )}>
        {view.phase === "result" ? resultView : form}
      </Dialog>
    </section>
  );
}
