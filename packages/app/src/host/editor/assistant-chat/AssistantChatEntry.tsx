"use client";

// ED-10 (NF2-P10, ASIST-1..9): the Asistent card, as in the prototype's nf2.js aiCard. The notice of
// the assignment decides whether and for what the Asistent may be asked; every question and answer
// is recorded by the server and read back from it (student.assistant-conversation.get).
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { useAssignmentNotice } from "../assistant-rules/assistant-rules";
import { assistantRulesHr } from "../assistant-rules/messages.hr";
import {
  SHOWN, SUMMARY_MIN_WORDS, SUMMARY_PURPOSE, askablePurposes, clockOf, createAssistantPort, exchangesOf, heldChat, keepConversation, keptConversations, mergeConversations, newKey, purposeCards, purposeReasonsOf, requestsLeft, summaryOnlyOf, titleOf, transferRecorder, wordCount,
  type AssistantPort, type PurposeCard, type AvailabilityRead, type ConversationRead, type ConversationsRead, type RemainingRead, type HeldChat, type Kept, type Message,
} from "./assistant-chat";
import type { Attached, AttachPort } from "./declaration-attach";
import { assistantChatHr as t } from "./messages.hr";
import { findPersonalData, removePersonalData, type PersonalDataFinding } from "./personal-data";
import { quickPromptsFor, withoutQuickPrompts, withQuickPrompt } from "./quick-prompts";
import type { Decisions, ProofreadPart } from "./proofread-hunks";
import { insertAccepted, type InsertOutcome, type RecordTransfer } from "./proofread-insert";
import { ProofreadAnswer } from "./ProofreadAnswer";
import { LITERATURE_PURPOSE, searchLinks } from "./search-links";
import styles from "./AssistantChat.module.css";

const PROOFREADING_PURPOSE = "proofreading";

type Banner = "failed" | "busy" | "purpose" | "forbidden" | "disabled" | "limit" | "signedOut";

function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(globalThis.navigator?.onLine !== false);
    update();
    globalThis.addEventListener("online", update);
    globalThis.addEventListener("offline", update);
    return () => {
      globalThis.removeEventListener("online", update);
      globalThis.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

/** State that outlives the card: read from and written through to the held slot (see heldChat). */
function useHeld<K extends keyof HeldChat>(slot: HeldChat, field: K): [HeldChat[K], (value: HeldChat[K]) => void] {
  const [value, setValue] = useState<HeldChat[K]>(slot[field]);
  const set = useCallback((next: HeldChat[K]) => {
    slot[field] = next;
    setValue(next);
  }, [slot, field]);
  return [value, set];
}

const purposeLabel = (key: string) =>
  (assistantRulesHr.purposes as Readonly<Record<string, string>>)[key] ?? key;

const cardCopy = (key: string): { title: string; desc: string } | undefined =>
  (t.picker.cards as Readonly<Record<string, { title: string; desc: string }>>)[key];
const cardTitle = (key: string) => cardCopy(key)?.title ?? purposeLabel(key);

/** One card of the prototype's purpose grid (assist.js `btn`): title, what it does, and the teacher's reason if any. */
function PurposeButton({ card, disabled, onPick }: { card: PurposeCard; disabled: boolean; onPick: () => void }) {
  const copy = cardCopy(card.key);
  return (
    <button type="button" className={styles.card} disabled={disabled} onClick={onPick} data-purpose={card.key} data-bare>
      <b>{copy?.title ?? purposeLabel(card.key)}{card.key === "transcription" ? <> <i className={styles.soon}>{t.picker.soon}</i></> : null}</b>
      {copy ? <span>{copy.desc}</span> : null}
      {card.why ? <span className={styles.why}>{card.why}</span> : null}
    </button>
  );
}

function BannerView({ kind, onRetry }: { kind: Banner; onRetry: () => void }) {
  if (kind === "failed") {
    return (
      <div className={`${styles.banner} ${styles.asb}`} role="alert">
        <span><b>{t.errorLead}</b>{t.error}</span>
        <button type="button" className={styles.btn} onClick={onRetry}>{t.retry}</button>
      </div>
    );
  }
  const text: Record<Exclude<Banner, "failed">, [string, string]> = {
    busy: ["", t.busyBanner],
    purpose: ["", t.purposeRefused],
    forbidden: ["", t.forbidden],
    disabled: [t.disabledLead, t.disabled],
    limit: [t.limitLead, t.limit],
    signedOut: ["", t.signedOut],
  };
  const [lead, rest] = text[kind];
  return <div className={`${styles.banner} ${styles.asb}`} role="status">{lead ? <b>{lead}</b> : null}{rest}</div>;
}

/** F4-EDI-R07: the conversation's place on the declaration. `attached` null: unknown, nothing is offered. */
type AttachView = { readonly attached: boolean | null; readonly canChange: boolean; readonly saving: boolean; readonly onToggle: () => void };

/** ED-D-PRIHVATI: puts the accepted proofreading changes of `sent` into the work; null with no editor. */
type Insert = ((sent: string, answer: Message, parts: readonly ProofreadPart[], decisions: Decisions) => Promise<{ readonly outcome: InsertOutcome; readonly count: number }>) | null;

function Conversation({ kept, read, open, attach, readOnly, insert }: { kept: Kept; read: ConversationRead | undefined; open: boolean; attach: AttachView; readOnly: boolean; insert: Insert }) {
  const messages = read?.kind === "ok" ? read.messages : [];
  const exchanges = exchangesOf(messages);
  const meta = [
    purposeLabel(kept.purposeKey),
    ...(read?.kind === "ok" ? [t.questions(exchanges.length)] : []),
    ...(attach.attached === null ? [] : [attach.attached ? t.attach.attached : t.attach.notAttached]),
  ].join(", ");
  return (
    <details className={styles.cv} open={open} data-conversation={kept.id} data-attached={attach.attached ?? undefined}>
      <summary>
        <b>{read === undefined ? t.loadingConversation : read.kind === "ok" ? titleOf(messages) : t.unreadable}</b>{" "}
        <span className={styles.muted}>({meta})</span>
      </summary>
      {read?.kind === "ok" ? exchanges.map((e, i) => (
        <div key={e.question.seq}>
          <div className={styles.m}><b>{t.you} u {clockOf(e.question.at)}</b>{e.question.text}</div>
          {e.answer === null
            ? <div className={`${styles.m} ${styles.a}`}><b>{t.assistant}</b>{t.noAnswer}</div>
            : <div className={`${styles.m} ${styles.a}`}><b>{t.assistant} u {clockOf(e.answer.at)}</b>{kept.purposeKey === PROOFREADING_PURPOSE && i === 0
              ? <ProofreadAnswer sent={withoutQuickPrompts(e.question.text)} answer={e.answer.text} readOnly={readOnly}
                onInsert={insert === null ? undefined : (parts, decisions) => insert(withoutQuickPrompts(e.question.text), e.answer!, parts, decisions)} />
              : e.answer.text}</div>}
          {e.answer !== null && kept.purposeKey === LITERATURE_PURPOSE ? (
            <div className={styles.m}>
              <p className={styles.muted}>{t.search.title}</p>
              <div className={styles.row} data-search-links>
                {searchLinks(exchanges[0]!.question.text).map((l) => (
                  <a key={l.name} className={styles.btn} href={l.href} target="_blank" rel="noopener">{l.name}</a>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )) : null}
      {attach.attached !== null && attach.canChange ? (
        <div className={`${styles.row} ${styles.m}`}>
          <button type="button" className={styles.btn} data-attach-toggle aria-pressed={attach.attached} disabled={attach.saving} onClick={attach.onToggle}>
            {attach.saving ? t.attach.saving : attach.attached ? t.attach.off : t.attach.on}
          </button>
        </div>
      ) : null}
    </details>
  );
}

export function AssistantChatView({ assignmentId, scope, readOnly, port, attachPort, editor = null, recordTransfer = null }: {
  assignmentId: string; scope: string; readOnly: boolean; port: AssistantPort;
  /**
   * ED-D-PRIHVATI: the work's editor, where accepted proofreading changes go; absent, none are put in. The work
   * page does not pass it yet: the recorder writes the transfer's link only on `evidence.commit-four.post`
   * (ED-D-AITRANSFER-SRV), and until the client sends v4 segments there nothing is put in.
   */
  editor?: Editor | null;
  /** ED-D-VEZA: records the transfer before the text goes in (`work.ai-transfer.post`); absent, no link. */
  recordTransfer?: RecordTransfer | null;
  /** F4-EDI-R07: the declaration's attachments; absent, the card offers no attaching. */
  attachPort?: AttachPort;
}) {
  const notice = useAssignmentNotice(assignmentId);
  const online = useOnline();
  const ids = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const refocus = useRef(false);

  // Held above the drawer's mount boundary: closing the panel on a narrow screen keeps all of this.
  const slot = useMemo(() => heldChat(scope, assignmentId), [scope, assignmentId]);
  const [keptHeld, setKeptHeld] = useHeld(slot, "kept");
  const kept: readonly Kept[] = keptHeld ?? [];
  const [reads, setReads] = useState<Readonly<Record<string, ConversationRead>>>({});
  const [current, setCurrent] = useHeld(slot, "current");
  const [purpose, setPurpose] = useHeld(slot, "purpose");
  const [draft, setDraft] = useHeld(slot, "draft");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [pendingKey, setPendingKey] = useHeld(slot, "pendingKey");
  const [say, setSay] = useState("");
  const [fieldError, setFieldError] = useState(false);
  // ED-80: personal data found in the question waits here for the student's choice; the text they
  // chose to send (as it is or cleaned) is not asked about again, so "Pokušaj ponovno" just retries.
  const [pii, setPii] = useState<readonly PersonalDataFinding[] | null>(null);
  const approved = useRef<string | null>(null);
  const piiTitle = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (pii !== null) piiTitle.current?.focus(); }, [pii]);

  const [availability, setAvailability] = useState<AvailabilityRead | null>(null);
  const [round, setRound] = useState(0);
  const countRequest = useMemo(() => ({ port, assignmentId, round }), [port, assignmentId, round]);
  const [count, setCount] = useState<{ request: typeof countRequest; value: RemainingRead } | null>(null);
  const remaining = count?.request === countRequest ? count.value : null;
  const [listRead, setListRead] = useState<ConversationsRead | null>(null);

  // Ids this instance has asked to read: the held list is shared with closed cards, so it cannot say that.
  const requested = useRef(new Set<string>());
  const load = useCallback(async (id: string) => {
    requested.current.add(id);
    const read = await port.read(id);
    setReads((prev) => ({ ...prev, [id]: read }));
  }, [port]);

  useEffect(() => {
    // Only the last SHOWN are kept and shown, and every one shown is read: none stays on "Učitavam razgovor…".
    const list = (slot.kept ?? keptConversations(scope, assignmentId)).slice(-SHOWN);
    setKeptHeld(list);
    for (const k of list) void load(k.id);
  }, [slot, scope, assignmentId, load, setKeptHeld]);

  // Read from the server: whether the Asistent is on for the course, today's count and the conversation list.
  // EF-55: a recovery can finish before the opening count arrives. Only the current read
  // may enable a new request. A stalled count takes the same path as an unavailable one.
  useEffect(() => {
    let live = true;
    const show = (value: RemainingRead) => {
      if (live) setCount({ request: countRequest, value });
    };
    const unavailable = () => show({ kind: "unavailable" });
    const timer = setTimeout(unavailable, 12_000);
    void countRequest.port.remaining(countRequest.assignmentId).then(show, unavailable).finally(() => clearTimeout(timer));
    return () => { live = false; clearTimeout(timer); };
  }, [countRequest]);

  const refreshList = useCallback(async (live: () => boolean = () => true) => {
    const list = await port.conversations(assignmentId);
    // A card closed meanwhile (drawer) must not change the held list or the state of a newer card.
    if (!live()) return;
    setListRead(list);
    if (list.kind !== "ok") return;
    const merged = mergeConversations(list.conversations, slot.kept ?? keptConversations(scope, assignmentId));
    setKeptHeld(merged);
    for (const k of merged) if (!requested.current.has(k.id)) void load(k.id);
  }, [port, assignmentId, slot, scope, load, setKeptHeld]);
  useEffect(() => {
    let live = true;
    void port.availability(assignmentId).then((a) => { if (live) setAvailability(a); });
    void refreshList(() => live);
    return () => { live = false; };
  }, [port, assignmentId, refreshList]);

  // F4-EDI-R07: which conversations the declaration attaches, read from the server (null: unknown).
  const [attached, setAttached] = useState<Attached | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [attachNote, setAttachNote] = useState<{ readonly text: string; readonly alert: boolean } | null>(null);
  const refreshAttached = useCallback(async (live: () => boolean = () => true) => {
    if (attachPort === undefined) return;
    const read = await attachPort.attached(assignmentId);
    if (live()) setAttached(read);
  }, [attachPort, assignmentId]);
  // Read again each time the network returns: a read that failed offline does not hide attaching for good.
  useEffect(() => {
    if (!online) return;
    let live = true;
    void refreshAttached(() => live);
    return () => { live = false; };
  }, [refreshAttached, online]);

  async function toggle(conversationId: string) {
    if (attachPort === undefined || attached === null || !attached.canChange || savingId !== null) return;
    const on = !attached.ids.has(conversationId);
    setSavingId(conversationId);
    setAttachNote(null);
    try {
      const outcome = await attachPort.set(assignmentId, conversationId, on);
      if (outcome === "saved") {
        const next = new Set(attached.ids);
        if (on) next.add(conversationId); else next.delete(conversationId);
        setAttached({ ids: next, canChange: true });
        setAttachNote({ text: on ? t.attach.saved : t.attach.removed, alert: false });
        setSay(on ? t.attach.saved : t.attach.removed);
        return;
      }
      setAttachNote({ text: t.attach[outcome], alert: true });
      // A conflict or a stale conversation: the server's state is read again before another try.
      if (outcome === "conflict" || outcome === "stale") await refreshAttached();
    } finally {
      setSavingId(null);
    }
  }

  const available = notice?.kind === "available" ? notice.view : null;
  const prohibited = available?.aiPolicy === "prohibited";
  const summaryOnly = !prohibited && summaryOnlyOf(available);
  const purposes = useMemo(() => summaryOnly ? [SUMMARY_PURPOSE] : askablePurposes(available?.aiPurposes ?? []), [available, summaryOnly]);
  const cards = useMemo(() => purposeCards(available?.aiPurposes ?? [], purposeReasonsOf(available)), [available]);
  // ED-D-SVRHE-PREKIDACI: the student picks the purpose on the grid; nothing is picked for them. Summary-only has
  // one purpose and no grid. A held purpose the assignment no longer allows goes back to the grid.
  useEffect(() => {
    if (available === null) return;
    if (summaryOnly) { if (purpose !== SUMMARY_PURPOSE) setPurpose(SUMMARY_PURPOSE); return; }
    if (purpose !== "" && !purposes.includes(purpose as (typeof purposes)[number])) setPurpose("");
  }, [available, summaryOnly, purposes, purpose, setPurpose]);
  const picked = purposes.includes(purpose as (typeof purposes)[number]);
  const focusAfterPick = useRef<"field" | "grid" | null>(null);
  const grid = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const target = focusAfterPick.current;
    focusAfterPick.current = null;
    if (target === "field") field.current?.focus();
    if (target === "grid") grid.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }, [purpose]);
  function pick(next: string) {
    focusAfterPick.current = next === "" ? "grid" : "field";
    setPurpose(next);
    setPendingKey(null);
    setPii(null);
  }

  const serverOff = availability?.kind === "ok" && !availability.enabled;
  const serverLimit = remaining?.kind === "ok" && requestsLeft(remaining) === 0;
  const left = remaining?.kind === "ok" ? requestsLeft(remaining) : null;
  // A request sent but not settled (pendingKey) can still be recovered with its key at the limit; new ones cannot.
  const waitingForCount = remaining === null && pendingKey === null;
  const blocked = banner === "disabled" || banner === "limit" || banner === "forbidden" || serverOff || (serverLimit && pendingKey === null);
  const canAsk = !readOnly && available !== null && !prohibited && purposes.length > 0 && !blocked;

  async function send(text: string = draft) {
    if (busy || !online || waitingForCount || !canAsk) return;
    if (text.trim() === "" || (summaryOnly && wordCount(text) < SUMMARY_MIN_WORDS)) {
      setFieldError(true);
      field.current?.focus();
      return;
    }
    const chosen = purposes.find((p) => p === purpose);
    if (chosen === undefined) return;
    if (approved.current !== text) {
      const found = findPersonalData(text);
      if (found.length > 0) {
        setPii(found);
        return;
      }
    }
    setPii(null);
    const key = pendingKey ?? newKey();
    const sent = text;
    // Held before asking: if the drawer closes mid-request, reopening retries this request, not a new one.
    setPendingKey(key);
    setFieldError(false);
    setBusy(true);
    setBanner(null);
    setSay(t.say.asking);
    try {
      const outcome = await port.ask({ assignmentId, conversationId: current, purposeKey: chosen, paragraph: sent }, key);
      if (outcome.kind === "unavailable" || outcome.kind === "signedOut") {
        setBanner(outcome.kind === "signedOut" ? "signedOut" : "failed");
        setSay(t.say.failed);
        return;
      }
      // in_progress (busy): the original request still runs, so its outcome is unknown. Keep its key, so
      // asking again recovers that request instead of recording and charging a duplicate.
      if (outcome.kind !== "busy") setPendingKey(null);
      if (outcome.conversationId !== null) {
        const id = outcome.conversationId;
        setKeptHeld(keepConversation(scope, assignmentId, { id, purposeKey: chosen }, undefined, slot.kept ?? []));
        setCurrent(id);
        await load(id);
      }
      setRound((previous) => previous + 1);
      if (outcome.kind === "answered") {
        // Only the question that was sent is cleared: never a newer draft.
        if (slot.draft === sent) setDraft("");
        setSay(t.say.answered);
      } else {
        setBanner(outcome.kind);
        setSay(t.say.failed);
      }
    } finally {
      // The form stays busy until the conversation is read and the draft is settled. Focus returns once
      // the fieldset is enabled again (the effect below), since a disabled field cannot take it.
      refocus.current = true;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (busy || !refocus.current) return;
    refocus.current = false;
    field.current?.focus();
  }, [busy]);

  function fresh() {
    setCurrent(null);
    setPendingKey(null);
    setSay(t.say.fresh);
    field.current?.focus();
  }

  const tag = prohibited ? t.tag.prohibited : banner === "disabled" || serverOff ? t.tag.disabled : banner === "limit" || serverLimit ? t.tag.limit : summaryOnly ? t.tag.summaryOnly : t.tag.on;
  const newestFirst = [...kept].reverse();
  const insert: Insert = editor === null || readOnly ? null : (sent, answer, parts, decisions) =>
    insertAccepted(editor, sent, answer.text, answer.id ?? null, parts, decisions, recordTransfer);
  const chips = summaryOnly ? [] : quickPromptsFor(purpose ?? "");
  const promptId = `${ids}-prompt`;
  const errorId = `${ids}-error`;

  return (
    <section className={styles.chat} aria-labelledby={`${ids}-title`} data-assistant-chat>
      <h3 id={`${ids}-title`} className={styles.title}>
        {t.title} <span className={`${styles.tag} ${prohibited || blocked ? styles.warn : styles.ok}`}>{tag}</span>
      </h3>
      <p className={styles.asn}><b>{t.noticeLead}</b>{t.notice}{attached !== null && attached.canChange && !readOnly ? t.attach.lead : ""}</p>
      <p className={styles.sr} aria-live="polite" role="status">{say}</p>

      {!online ? <div className={`${styles.banner} ${styles.asb}`} role="status"><b>{t.offlineLead}</b>{t.offline}</div> : null}
      {prohibited ? <div className={`${styles.banner} ${styles.asb}`} role="status"><b>{t.prohibitedLead}</b>{t.prohibited}</div> : null}
      {summaryOnly ? <div className={`${styles.banner} ${styles.asb}`} role="status" data-summary-only><b>{t.summaryOnlyLead}</b>{t.summaryOnly}</div> : null}
      {serverOff && banner === null ? <BannerView kind="disabled" onRetry={() => undefined} /> : null}
      {serverLimit && !serverOff && banner === null ? <BannerView kind="limit" onRetry={() => undefined} /> : null}
      {remaining?.kind === "ok" && remaining.limit !== null && !serverLimit
        ? <p className={styles.muted} data-requests-left>{t.remaining(left ?? 0, remaining.limit)}</p> : null}
      {remaining?.kind === "unavailable" ? <p className={styles.muted} role="status">{t.remainingUnavailable}</p> : null}
      {banner !== null ? <BannerView kind={banner} onRetry={() => void send()} /> : null}

      {readOnly ? <p className={styles.muted}>{t.readOnly}</p>
        : notice === null ? <p className={styles.muted} role="status">{t.rulesLoading}</p>
        : available === null ? <p className={styles.muted}>{t.rulesUnknown}</p>
        : summaryOnly && purposes.length === 0 ? <p className={styles.muted}>{t.noPurpose}</p>
        : null}

      {!readOnly && available !== null && !prohibited && !summaryOnly && !picked ? (
        <div className={styles.picker} role="group" aria-labelledby={`${ids}-picker`} data-purpose-picker>
          <div id={`${ids}-picker`} className={styles.ptitle}>{t.picker.title}</div>
          <div ref={grid} className={styles.grid}>
            {cards.on.length === 0 ? <p className={styles.muted}>{t.noPurpose}</p>
              : cards.on.map((c) => <PurposeButton key={c.key} card={c} disabled={!c.askable || !canAsk || !online || busy} onPick={() => pick(c.key)} />)}
          </div>
          {cards.off.length > 0 ? (
            <details className={styles.rpd} data-purposes-off>
              <summary>{t.picker.off(cards.off.length)}</summary>
              <div className={styles.grid}>
                {cards.off.map((c) => <PurposeButton key={c.key} card={c} disabled onPick={() => undefined} />)}
              </div>
              <p className={styles.muted}>{t.picker.offNote}</p>
            </details>
          ) : null}
        </div>
      ) : null}

      {canAsk && picked ? (
        <form className={styles.form} onSubmit={(e) => { e.preventDefault(); void send(); }} aria-busy={busy || undefined}>
          <fieldset className={styles.fieldset} disabled={!online || busy}>
            {summaryOnly ? null : (
              <div className={`${styles.row} ${styles.top}`} data-purpose-chosen={purpose}>
                <button type="button" className={`${styles.btn} ${styles.back}`} onClick={() => pick("")} data-bare>
                  <span aria-hidden="true">{"‹ "}</span>{t.picker.back}
                </button>
                <b>{cardTitle(purpose)}</b>
              </div>
            )}
            <label className={styles.f} htmlFor={promptId}>{summaryOnly ? t.summaryPrompt : t.prompt}</label>
            {chips.length > 0 ? (
              <div data-quick-prompts>
                <p className={styles.muted}>{t.quickTitle}</p>
                <div className={styles.row}>
                  {chips.map((c) => (
                    <button key={c} type="button" className={styles.btn} aria-pressed={draft === c}
                      onClick={() => { setDraft(withQuickPrompt(draft, c)); setFieldError(false); setPendingKey(null); setPii(null); field.current?.focus(); }}>{c}</button>
                  ))}
                </div>
              </div>
            ) : null}
            <textarea id={promptId} ref={field} className={styles.ta} rows={4} maxLength={2000} value={draft}
              placeholder={current === null ? t.promptNew : t.promptMore}
              aria-invalid={fieldError || undefined} aria-describedby={fieldError ? errorId : undefined}
              onChange={(e) => { setDraft(e.target.value); setFieldError(false); setPendingKey(null); setPii(null); }} />
            {fieldError ? <p id={errorId} className={styles.error}>{summaryOnly ? t.summaryTooShort(SUMMARY_MIN_WORDS) : t.empty}</p> : null}
            {/* The unnamed field lives only in this form, outside the held draft and the request. */}
            {purpose === PROOFREADING_PURPOSE && online && !busy ? (
              <details key={JSON.stringify([scope, assignmentId, current, round])} className={styles.rpd} data-self-review>
                <summary>{t.selfReview.title}</summary>
                <label className={styles.f} htmlFor={`${ids}-review`}>{t.selfReview.question}</label>
                <textarea className={styles.ta} id={`${ids}-review`} rows={2} autoComplete="off" spellCheck={false}
                  aria-describedby={`${ids}-review-note`} />
                <p className={styles.muted} id={`${ids}-review-note`}>{t.selfReview.note}</p>
              </details>
            ) : null}
            <div className={`${styles.row} ${styles.asl}`}>
              <button type="submit" disabled={waitingForCount} className={`${styles.btn} ${styles.pri}`}>{summaryOnly ? t.summarySend : t.send}</button>
              <button type="button" className={styles.btn} disabled={current === null} onClick={fresh}>{t.newConversation}</button>
            </div>
          </fieldset>
          {pii !== null && !busy ? (
            <div className={`${styles.banner} ${styles.asb} ${styles.pii}`} role="group" aria-labelledby={`${ids}-pii`} data-personal-data>
              <p id={`${ids}-pii`} ref={piiTitle} tabIndex={-1} className={styles.piiTitle}><b>{t.pii.title}</b></p>
              <p className={styles.piiBody}>{t.pii.body(pii.map((f) => `${t.pii.kinds[f.kind]}: ${f.matches.slice(0, 3).join(", ")}`).join("; "))}</p>
              <div className={styles.row}>
                <button type="button" disabled={waitingForCount} className={`${styles.btn} ${styles.pri}`} onClick={() => {
                  const cleaned = removePersonalData(draft);
                  setDraft(cleaned);
                  approved.current = cleaned;
                  void send(cleaned);
                }}>{t.pii.cut}</button>
                <button type="button" disabled={waitingForCount} className={styles.btn} onClick={() => { approved.current = draft; void send(draft); }}>{t.pii.go}</button>
                <button type="button" className={styles.btn} onClick={() => { setPii(null); field.current?.focus(); }}>{t.pii.cancel}</button>
              </div>
            </div>
          ) : null}
          {busy ?<p className={`${styles.muted} ${styles.asl}`}><span className={styles.dot} aria-hidden="true" /> {t.answering}</p> : null}
        </form>
      ) : null}

      {listRead !== null && listRead.kind !== "ok" && listRead.kind !== "signedOut" ? <p className={styles.muted} role="status">{t.listUnavailable}</p> : null}
      {kept.length === 0 ? <p className={styles.muted}>{t.none}</p> : <>
        <h4 className={styles.sub}>{t.conversations(kept.length)}</h4>
        {attachNote !== null
          ? <p className={attachNote.alert ? styles.error : styles.muted} role={attachNote.alert ? "alert" : undefined} data-attach-note>{attachNote.text}</p> : null}
        {newestFirst.map((k, i) => (
          <Conversation key={k.id} kept={k} read={reads[k.id]} open={i === 0} readOnly={readOnly} insert={insert} attach={{
            attached: attached === null ? null : attached.ids.has(k.id),
            canChange: !readOnly && online && attached?.canChange === true && (savingId === null || savingId === k.id),
            saving: savingId === k.id,
            onToggle: () => void toggle(k.id),
          }} />
        ))}
        <p className={styles.muted}>{listRead?.kind === "ok" ? "" : t.thisDevice}</p>
      </>}
    </section>
  );
}

export function AssistantChatEntry({ attachPort, assignmentId, scope, readOnly, editor = null, documentId = null }: {
  attachPort: AttachPort;
  assignmentId: string; scope: string; readOnly: boolean; editor?: Editor | null;
  /** ED-D-VEZA: the work the transfers are recorded on; absent, nothing is recorded. */
  documentId?: string | null;
}) {
  const port = useMemo(() => createAssistantPort(), []);
  const recordTransfer = useMemo(() => (documentId === null ? null : transferRecorder(documentId)), [documentId]);
  return <AssistantChatView assignmentId={assignmentId} scope={scope} readOnly={readOnly} port={port}
    attachPort={attachPort} editor={editor} recordTransfer={recordTransfer} />;
}
