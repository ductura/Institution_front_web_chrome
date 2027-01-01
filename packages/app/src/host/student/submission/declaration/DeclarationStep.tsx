"use client";

// Step 2 of the submission, E-9 "Izjava", with the PD-2 dialog "Razgovor N" (WEB-2107).
// What Ductura recorded and what the student declares stand in separate blocks (D-40, D-44). The
// declaration is read and confirmed on the server (declaration-v1, PIL-K-IZJAVA) through the
// step's ports; the human help and the printout are edited in StudentStatement on the same read.
import {
  Button, Dialog, Select, StepCheck, StepEntry,
} from "@ductura/ui";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { LoadAlert } from "../../../states/States";
import { useSessionTag, writeConfirmed } from "../../../../../../../src/components/predaja/Declaration.tsx";
import { confirmationKey, stepHref } from "../../../../../../../src/components/predaja/flow.ts";
import { routerPath } from "../../../../bases";
import StudentStatement from "../../statement/StudentStatement";
import TeacherQuestion from "../../statement/TeacherQuestion";
import { Fact } from "../../look/Look";
import look from "../../look/look.module.css";
import { FlowDuo, FlowFoot, FlowLoading, FlowNote, FlowStep } from "../steps/Flow";
import flow from "../steps/flow.module.css";
import StepLink from "../steps/StepLink";
import { declarationStepText } from "./messages.hr";
import { useDeclarationWords } from "./words";
import {
  attachedOf, canConfirm, canProceed, chatTitle, confirmLine, entryLabel, formMenuShown, mismatchTarget, mismatchText, recordedLine, stepView,
  type Chat, type ConfirmState, type DeclarationRead, type FormChoice,
} from "./model";
import type { StepPorts, StepRead } from "./step-ports";

/** PD-2: the exact conversation, closed by its button, Escape or a click on the backdrop. */
export function ChatDialog({ chat, onClose }: { chat: Chat | null; onClose: () => void }) {
  const body = useRef<HTMLDivElement>(null);
  const words = useDeclarationWords();
  useEffect(() => {
    const dialog = body.current?.closest("dialog");
    if (!dialog || chat === null) return;
    const close = (event: MouseEvent) => { if (event.target === dialog) onClose(); };
    dialog.addEventListener("click", close);
    return () => dialog.removeEventListener("click", close);
  }, [chat, onClose]);
  if (chat === null || words === null) return null;
  const t = words.step;
  const d = words.chat;
  return (
    <Dialog open title={chatTitle(chat, words)} onClose={onClose} actions={<Button tone="secondary" onClick={onClose}>{d.close}</Button>}>
      <div ref={body} className={flow.chat}>
        <p className="meta">{d.meta}</p>
        {chat.unreadable && <p className="note" role="alert">{t.chatUnavailable}</p>}
        {chat.entries.map((entry, index) => <StepEntry key={index} who={entryLabel(entry, words)} whoFirst>{entry.text}</StepEntry>)}
      </div>
    </Dialog>
  );
}

export type DeclarationStepProps = {
  readonly assignmentId: string;
  readonly workState: string;
  /** Both halves of the step on one session (createStepPorts). */
  readonly ports: StepPorts;
  readonly hrefOf: (path: string) => string;
  /** Signed out: AAI@EduHr sign-in, back to this step. */
  readonly onSignIn: () => void;
};

const FAILED_READ: StepRead = { kind: "read", view: { kind: "error" }, statement: { kind: "unavailable" }, confirmed: false, confirmedAt: null };

export default function DeclarationStep({ assignmentId, workState, ports, hrefOf, onSignIn }: DeclarationStepProps) {
  const router = useRouter();
  const tag = useSessionTag();
  const key = tag === null ? null : confirmationKey(tag, assignmentId);
  const [step, setStep] = useState<StepRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [confirm, setConfirm] = useState<ConfirmState>("none");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<FormChoice | null>(null);
  const [chat, setChat] = useState<Chat | null>(null);
  const [attaching, setAttaching] = useState<string | null>(null);
  const [attachLine, setAttachLine] = useState<"conflict" | "attachStale" | "attachUnconfirmed" | "attachFailed" | null>(null);
  const words = useDeclarationWords();
  const why = useId();
  const statementId = useId();
  const statementRef = useRef<HTMLDivElement>(null);
  // index.tsx gives a new onSignIn on every render; the read must not run again for it.
  const signIn = useRef(onSignIn);
  signIn.current = onSignIn;
  // Both halves are read together: one answer of the server, one version to write on.
  const reload = () => setAttempt((n) => n + 1);
  useEffect(() => {
    let live = true;
    void ports.read(assignmentId).then((next) => {
      if (!live) return;
      if (next.kind === "signedOut") return signIn.current();
      setStep(next);
      // What the server holds decides. A held confirmation the server dropped (the declaration
      // changed) is said so; an alert about a failed write stays until the next try.
      setConfirm((current) => (next.confirmed ? "saved" : current === "saved" ? "reopened" : current));
    }, () => { if (live) setStep(FAILED_READ); });
    return () => { live = false; };
  }, [ports, assignmentId, attempt]);
  // Step 3 still reads the confirmation for this sign-in from the browser: mirror only what the server holds.
  const held = step?.kind === "read" && step.confirmed;
  useEffect(() => { if (step !== null) writeConfirmed(key, held); }, [key, step, held]);

  const read: DeclarationRead = step?.kind === "read" ? step.view : { kind: "loading" };
  const view = stepView(workState, read);
  const ready = read.kind === "ready" ? read : null;
  const chosen = form ?? ready?.declared?.form ?? "used";
  const target = ready ? mismatchTarget(ready.recorded, chosen) : null;
  const optional = step?.kind === "read" && step.notRequired === true;
  const proceed = canProceed(view, confirm, optional);
  const confirmable = canConfirm(view, read, confirm);
  useEffect(() => { if (editing) statementRef.current?.focus(); }, [editing]);
  const back = () => router.push(routerPath(hrefOf(stepHref(assignmentId, "tekst"))));

  const send = async (next: boolean) => {
    // Only what the student filled in is confirmed; a held confirmation is withdrawn by changing the declaration.
    if (!next || !confirmable) return;
    setConfirm("sending");
    const outcome = await ports.confirm(assignmentId);
    if (outcome === "signedOut") return signIn.current();
    setConfirm(outcome);
    // R-32: the box stays enabled, so focus is kept on it; put back explicitly after saving, as the prototype does.
    if (outcome === "saved") document.getElementById("sb-confirm")?.focus();
    // Saved, conflict and stale read both halves again: the step shows what the server now holds.
    if (outcome === "saved" || outcome === "conflict" || outcome === "stale") reload();
  };

  // F4-PRE-R02: a server conversation's messages are read when it is opened; a fake chat carries its own.
  const openChat = async (c: Chat) => {
    if (c.conversationId === undefined || !ports.chat) return setChat(c);
    const entries = await ports.chat(c.conversationId);
    setChat(entries === null ? { ...c, entries: [], unreadable: true } : { ...c, entries });
  };

  // Attaching changes the draft on the server; the step then reads what the server holds.
  const toggle = async (conversationId: string, on: boolean) => {
    if (!ports.attachChange) return;
    setAttaching(conversationId);
    setAttachLine(null);
    const outcome = await ports.attachChange(assignmentId, conversationId, on);
    setAttaching(null);
    if (outcome === "signedOut") return signIn.current();
    if (outcome !== "saved") setAttachLine(outcome === "conflict" ? "conflict" : outcome === "stale" ? "attachStale" : outcome === "unconfirmed" ? "attachUnconfirmed" : "attachFailed");
    reload();
  };

  if (words === null) return null;
  const t = words.step;
  const line = confirmLine(confirm, words);
  // The values the read fills in where the draft names nothing are words of the interface.
  const value = (v: string) => (v === declarationStepText.noTools ? t.noTools : v === declarationStepText.noValue ? t.noValue : v);

  // The loading and error pages are titled "Izjava" too; the whole title stands on the document itself.
  if (view === "loading") return <FlowLoading title={t.shortTitle} message={t.loading} current={2} />;
  if (view === "error") {
    return (
      <FlowStep title={t.shortTitle} current={2}>
        <FlowNote><LoadAlert body={t.error} retry={{ label: t.retry, onRetry: reload }} /></FlowNote>
      </FlowStep>
    );
  }
  const closed = view === "submitted";
  const declared = ready?.declared ?? null;
  const signedAt = confirm === "saved" && step?.kind === "read" && typeof step.confirmedAt === "string" ? step.confirmedAt : null;
  const attached = ready === null ? null : attachedOf(ready.chats);
  // The declaration as the document the student confirms: the faculty's text, what the student declared, and the confirmation.
  const sheet = (
    <>
      <div className={flow.sheet}>
        <h2>{t.title}</h2>
        {!optional && <p className={flow.fineprint}>{t.meta}</p>}
        {step?.kind === "read" && step.statement.kind === "ready" && step.statement.statementText !== "" && <>
          {words.officialNote !== null && <p className={flow.fineprint}>{words.officialNote}</p>}
          {!editing && !closed && <p lang="hr">{step.statement.statementText}</p>}
        </>}
        <h3>{t.declared} <small>{t.declaredTag}</small></h3>
        {declared === null ? !optional && <p>{t.emptyDeclared}</p> : (
          <dl className={flow.declared}>
            <Fact name={t.tools}>{value(declared.tools)}</Fact>
            <Fact name={t.purpose}>{value(declared.purpose)}</Fact>
            <Fact name={t.phase}>{value(declared.phase)}</Fact>
            <Fact name={t.humanHelp}>{words.humanHelp(declared.humanHelp.text)}</Fact>
          </dl>
        )}
        {signedAt !== null && <p className={flow.signed}>{t.confirmedAt.replace("{at}", words.at(signedAt))}</p>}
      </div>
      {!closed && (
        <StepLink className={look.link} href={`#${statementId}`} aria-expanded={editing} aria-controls={statementId} onClick={() => setEditing((open) => !open)}>
          {editing ? t.closeEdit : declared === null ? t.fillDeclaration : t.editDeclaration}
        </StepLink>
      )}
      <div id={statementId} ref={statementRef} tabIndex={-1} className={flow.form}>
        {(editing || closed) && step?.kind === "read" && (
          <StudentStatement port={ports.statement} assignmentId={assignmentId} read={step.statement} onReload={reload} onSignIn={() => signIn.current()} />
        )}
      </div>
    </>
  );
  return (
    <FlowStep title={t.shortTitle} current={2} sub={optional ? words.notRequired : undefined}>
      <FlowDuo paper={sheet}>
        {ready && (
          <>
            <section className={flow.block}>
              <h2>{t.recorded} <small>{t.recordedTag}</small></h2>
              {ready.recorded.length === 0 ? <p>{t.emptyRecorded}</p> : (
                <ul className={flow.lines}>{ready.recorded.map((item, index) => {
                  const { line: entry, who } = recordedLine(item, words);
                  return <li key={index}><span>{entry}</span><small>{who}</small></li>;
                })}</ul>
              )}
              {/* NF-3 PR-4 (E-9a): the block says what it holds; without conversations, that none can be attached. */}
              <p className={flow.fine}>{t.recordedExplained}</p>
              {ready.chats.length === 0 && <p className={flow.fine}>{ready.chatsUnavailable ? t.chatsUnavailable : t.emptyChats}</p>}
            </section>
            {ready.chats.length > 0 && (
              <section className={flow.block}>
                <h2>{t.attachments}</h2>
                {attached !== null && <p>{t.attachedCount.replace("{a}", String(attached)).replace("{n}", String(ready.chats.length))}</p>}
                <ul className={flow.lines}>
                  {ready.chats.map((c) => (
                    <li key={c.n}>
                      <span>{chatTitle(c, words)}</span>
                      {c.required && <small>{t.required}</small>}
                      {typeof c.attached === "boolean" && <small data-on={c.attached || undefined}>{c.attached ? t.attachedMeta : t.notAttachedMeta}</small>}
                      <div>
                        <Button tone="secondary" size="small" onClick={() => void openChat(c)}>{t.review}</Button>
                        {!closed && typeof c.attached === "boolean" && c.conversationId !== undefined && ports.attachChange && !(c.required && c.attached) && (
                          <Button tone="secondary" size="small" aria-pressed={c.attached} disabled={attaching !== null}
                            onClick={() => void toggle(c.conversationId as string, !c.attached)}>{c.attached ? t.detach : t.attach}</Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                <p className={flow.fine}>{t.attachmentsNote}</p>
                {ready.chats.some((c) => c.conversationId !== undefined && c.attached === null) && <p className={flow.fine}>{t.attachUnavailable}</p>}
                {attachLine !== null && <p role="alert">{t[attachLine]}</p>}
              </section>
            )}
            {/* NF-3 PR-20: the teacher's question and the answer, written on the step's read. */}
            {step?.kind === "read" && (
              <TeacherQuestion port={ports.statement} assignmentId={assignmentId} read={step.statement} onReload={reload} onSignIn={() => signIn.current()} />
            )}
            {!closed && formMenuShown(ready.recorded) && (
              <div className={flow.block}>
                <Select label={t.form} value={chosen} onChange={(event) => setForm(event.currentTarget.value as FormChoice)}
                  options={[{ value: "no_use", label: t.formNone }, { value: "used", label: t.formUsed }]} />
                {target !== null && <p role="status">{mismatchText(target, words)}</p>}
              </div>
            )}
          </>
        )}
        <div className={flow.block}>
          {!closed && (!optional || declared !== null) && (
            <>
              {/* Checked only once the server holds it, never ahead of its answer. Off only while there is no
                  declaration to confirm (prototype); it stays focusable while saving and once saved (R-32). */}
              <div className={flow.confirm}><StepCheck id="sb-confirm" checked={confirm === "saved"} disabled={declared === null}
                describedBy={proceed || optional ? undefined : why} onChange={(next) => void send(next)}>{t.confirm}</StepCheck></div>
              {line !== null && <p role={line.role}>{line.text}</p>}
              {!proceed && !optional && <p className={flow.fine} id={why}>{declared === null ? t.fillFirst : t.why}</p>}
            </>
          )}
          {closed && <p role="status">{t.submitted}</p>}
          <FlowFoot>
            <Button tone="secondary" onClick={back}>{t.back}</Button>
            {!closed && (
              <Button aria-disabled={!proceed || undefined} aria-describedby={proceed || optional ? undefined : why}
                onClick={() => { if (proceed) router.push(routerPath(hrefOf(stepHref(assignmentId, "pregled", held ? tag ?? undefined : undefined)))); }}>{t.next}</Button>
            )}
          </FlowFoot>
        </div>
      </FlowDuo>
      <ChatDialog chat={chat} onClose={() => setChat(null)} />
    </FlowStep>
  );
}
