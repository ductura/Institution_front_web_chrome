import { Button, Dialog, SegmentedControl, Select, TextArea, TextField, replyKeyAction } from "@ductura/ui";
import { useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";

import {
  changeThreadState, createPlacedComment, createRevisionComment, createSuggestionComment, replyComment,
  type ListOutcome, type ReplyOutcome,
} from "@/client/comments";
import type { CommentState } from "@/client/shown-versions";
import { commentBankMessages as bankText } from "../comment-bank/messages.hr";
import {
  BANK_KINDS, insertIntoComment, recordUse, saveBankEntry, saveEntryMessage, type BankEntry, type BankKind, type CommentBankPort,
} from "../comment-bank/model";
import { commentBankPort } from "../comment-bank/port";
import { ANCHOR_QUOTE_MAX, createTextAnchor, isTextAnchorInput, limitBody, type TextAnchor } from "@/domain/collaboration";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { blockText, type LiveBlock, type TextRange } from "@/components/teacher/comment-place";
import { consultationEntries, consultationText, printConsultation } from "@/components/teacher/comments/consultation";
import printStyles from "../../../../../../src/components/teacher/comments/consultation.module.css";
import { consultationHr as tp } from "@/components/teacher/comments/messages.hr";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import styles from "@/components/teacher/LiveWorkView.module.css";
import studio from "./studio.module.css";

import { commentDrafts, useComposer, type CommentDrafts } from "./comment-drafts";
import type { PlacedBlock } from "./placed-blocks";
import { useUnsentSource } from "../../shared/unsent/unsent-source";
import { CommentChange } from "./CommentChange";
import { ThreadCard as SharedThreadCard } from "../../editor/right/thread/ThreadCard";
import { CommentReplay } from "../../editor/comments/CommentReplay";
import EarlierPlace from "../../editor/comments/EarlierPlace";
import { countHr } from "@/lib/i18n/hr";
import { PlanContext } from "../n06/PlanContext";
import { workFrameMessages as frame } from "../n06/messages.hr";
import { useNarrow } from "../work/review/CardTable";
import { ALONG_WIDE, alongText, bandIn, elementsById, useScreenTick, viewOf } from "./along-text";
import { COMMENT_TOAST_MS, teacherCommentsMessages as t } from "./messages.hr";
import { useRegion } from "../../settings/region/use-region";
import { entryWho, revisionLabel, threadKind, threadTitle } from "./model";
import { ConsultationsLink } from "../n12/ConsultationsWindow";

/** A bank text to put into the comment being written; `n` grows with every insertion, so the same text can be inserted twice. */
export type BankInsertion = { readonly n: number; readonly text: string };
/** The comment limit of limitBody (code points). */
const COMMENT_LIMIT = 2000;

const c = messagesHr.comments;
const tt = messagesHr.teacherComments;

const icons = {
  list: "M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1",
  pen: "M20 4a5 5 0 0 0-7 0l-8 8-2 9 9-2 8-8a5 5 0 0 0 0-7ZM3 21l11-11M9 15h7",
  close: "M6 6l12 12M6 18 18 6",
  people: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M12.5 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 4a3.7 3.7 0 0 1 0 7.2M18 15a4 4 0 0 1 4 4v2",
  reply: "M20.5 12a8.5 8.5 0 0 1-8.5 8.5 11 11 0 0 1-4.3-.9L3 21l1.4-4.4a9 9 0 0 1-1.1-4.5A8.6 8.6 0 1 1 20.5 12z",
  check: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M7.5 12l3 3 6-6",
  up: "m6 15 6-6 6 6", down: "m6 9 6 6 6-6", plus: "M5 12h14M12 5v14",
  bookmark: "M6 3.5h12v17L12 16l-6 4.5z",
  history: "M12 7v5l3 2M4 6a9.5 9.5 0 1 1-1 10 M3 2v5h5",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
};
function Icon({ name }: { name: keyof typeof icons }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>;
}

function ThreadCard({ store, placed, replayHref, chapter, visible, active, onActivate, current, readOnly, onChanged, onShow, onToast, documentId, selected, locate }: {
  store: ReturnType<CommentDrafts["reply"]>;
  replayHref?: string;
  chapter?: string; visible: boolean; active: boolean; onActivate: () => void;
  placed: PlacedThread; current: () => boolean; readOnly: boolean;
  onChanged: () => void; onShow: (range: TextRange) => void; onToast: (text: string) => void;
  documentId: string; selected: TextAnchor | null; locate?: (anchor: TextAnchor) => TextRange | null;
}) {
  const region = useRegion("hr");
  const { thread, range, pending } = placed;
  const revision = revisionLabel(thread.revision);
  const plan = useContext(PlanContext);
  const included = plan?.included(thread.number);
  const label = included ? t.removeFromPlan : t.addToPlan;
  const [showPlaces, setShowPlaces] = useState(false);
  const { draft, replying, busy, error } = useSyncExternalStore(store.subscribe, store.read, store.read);
  const replyInput = useRef<HTMLTextAreaElement>(null);
  const replyTrigger = useRef<HTMLButtonElement>(null);
  const writing = replying && active && !readOnly && thread.state !== "resolved";
  // Keep the question and the most recent exchange together in a narrow rail.
  const [historyOpen, setHistoryOpen] = useState(false);
  const earlier = Math.max(0, thread.comments.length - 3);
  const start = historyOpen ? 1 : earlier + 1;
  const unsentId = useId();
  const quote = thread.anchor?.quote ?? "";
  const quoteLength = active ? 160 : 65;
  const closeReply = () => {
    store.set({ replying: false });
    requestAnimationFrame(() => replyTrigger.current?.focus({ preventScroll: true }));
  };
  useEffect(() => {
    if (!writing || !visible) return;
    replyInput.current?.focus({ preventScroll: true });
    replyInput.current?.form?.scrollIntoView?.({ block: "nearest" });
  }, [writing, visible]);
  const kind = threadKind(thread);
  const hasDraft = draft.trim() !== "";
  const act = async (run: () => Promise<ReplyOutcome>, publishesReply: boolean) => {
    if (store.read().busy || readOnly) return;
    store.set({ busy: true });
    const outcome = await run();
    if (outcome !== "ok") return store.set({ busy: false, error: outcome });
    if (publishesReply) {
      store.clear();
      onToast(t.replySent);
    } else store.set({ busy: false, replying: false, error: null });
    onChanged();
  };
  const send = () => {
    if (draft.trim() !== "") void act(() => replyComment(thread.id, draft, current), true);
  };

  // Filtering changes visibility only. Keep the component and its unsent reply mounted.
  if (!visible) return null;
  const cut = quote.length > quoteLength ? quote.slice(0, quoteLength).trimEnd() + "…" : quote;
  const pin = plan && thread.state !== "resolved" && thread.comments[0]?.body?.trim() ? (
    <button type="button" className={studio.bookmark} aria-label={label} title={label}
      aria-pressed={included} onClick={() => plan.toggle(thread.number)}><Icon name="bookmark" /></button>
  ) : null;
  const unplaced = thread.anchor !== null && !pending && !range;
  const place = thread.anchor === null && thread.place?.type === "node" ? thread.place : null;
  return (
    <SharedThreadCard as="article" id={String(thread.number)} number={thread.number} kind={kind} label={kind ? bankText.kinds[kind] : t.comment}
      state={undefined} chapter={chapter || (thread.anchor ? c.state[thread.state] : t.wholeWork)} active={active}
      resolved={thread.state === "resolved"} moreLabel={t.history} headExtra={<>{revision && <span className={studio.version} title={revision}>{revision}</span>}{pin}</>}
      quote={thread.anchor ? cut : place?.quote.slice(0, quoteLength)} quoteTitle={thread.anchor ? threadTitle(thread.anchor.quote) : place ? t.showBlock : undefined}
      onShowQuote={thread.anchor && range ? () => onShow(range) : place ? () => onShow({ nodeId: place.nodeId as TextRange["nodeId"], start: 0, end: 0 }) : undefined}
      rootProps={{
        tabIndex: 0, "data-thread-number": thread.number, "data-kind": kind ?? undefined, "data-state": thread.state, "data-active": active,
        // The name a screen reader says for the card carries who wrote the comment (ED-POB-07).
        "aria-label": [c.number.replace("{n}", String(thread.number)), thread.comments[0] && entryWho(thread.comments[0], region)].filter(Boolean).join(", "),
        onFocus: onActivate,
        onClick: (event) => {
          onActivate();
          if (range && !(event.target as Element).closest("a, button, form, input, textarea, select, [data-comment-change]")) onShow(range);
          else if (place && !(event.target as Element).closest("a, button, form, input, textarea, select, [data-comment-change]")) onShow({ nodeId: place.nodeId as TextRange["nodeId"], start: 0, end: 0 });
        },
        onKeyDown: (event) => {
          if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
          event.preventDefault();
          onActivate();
          if (range) onShow(range);
          else if (place) onShow({ nodeId: place.nodeId as TextRange["nodeId"], start: 0, end: 0 });
        },
      }}
      menu={<p className={studio.info}>{c.state[thread.state]}{thread.comments[0] && <>, {entryWho(thread.comments[0], region)}</>}</p>}
      below={!readOnly && thread.state !== "resolved" && (
        <form className={studio.replyForm} hidden={!writing} onSubmit={(event: FormEvent) => { event.preventDefault(); send(); }}>
          <TextArea ref={replyInput} rows={3} label={t.replyLabel} placeholder={t.replyPlaceholder} busy={busy}
            value={draft} onChange={(event) => { if (!store.read().busy) store.set({ draft: limitBody(event.target.value) }); }}
            onKeyDown={(event) => {
              if (busy || event.nativeEvent.isComposing) return;
              const action = replyKeyAction(event.key, event.ctrlKey, event.metaKey);
              if (action === null) return;
              event.preventDefault();
              if (action === "cancel") { event.stopPropagation(); closeReply(); }
              else send();
            }} />
          <div className={studio.buttons}>
            <button type="submit" disabled={busy || draft.trim() === ""}>{busy ? t.replying : t.sendReply}</button>
            <button type="button" disabled={busy} onClick={closeReply}>{t.cancel}</button>
          </div>
        </form>
      )}
      foot={writing ? null : <>
        {!readOnly && thread.state !== "resolved" && (
          <button type="button" ref={replyTrigger} aria-describedby={hasDraft ? unsentId : undefined} aria-expanded={writing} onClick={() => store.set({ replying: true })}>
            <Icon name="reply" />{t.reply}
          </button>
        )}
        {!readOnly && (thread.state === "resolved" ? (
          <button type="button" disabled={busy}
            onClick={() => void act(() => changeThreadState(thread.id, "reopen", current), false)}>{t.reopen}</button>
        ) : (
          <button type="button" disabled={busy} title={t.resolve}
            onClick={() => void act(() => changeThreadState(thread.id, "resolve", current), false)}>
            <Icon name="check" />{plan ? t.resolveShort : t.resolve}
          </button>
        ))}
        {active && replayHref && !readOnly && !pending && range && thread.anchor?.nodeId === range.nodeId &&
          <CommentReplay href={replayHref} paragraph={range.nodeId} thread={thread.id} />}
      </>}>
      {unplaced && <p className={styles.muted}>{c.notPlaced}</p>}
      {/* V11-PREMJESTENO-WEB: the text is gone; the earlier submitted version and a link kept only on screen. */}
      {unplaced && thread.anchor && (
        <EarlierPlace documentId={documentId} anchor={thread.anchor} revision={thread.revision}
          selected={selected} locate={locate} onShow={onShow} />
      )}
      {thread.comments.slice(0, 1).map((entry) => (
        <p key={entry.id} className={studio.feedback}>
          <span className={entry.isOwn ? studio.sr : undefined}>{entryWho(entry, region)}</span>{" "}
          {entry.body}
        </p>
      ))}

      {thread.also && thread.also.length > 0 && <>
        <button type="button" className={studio.places} aria-expanded={showPlaces} onClick={() => setShowPlaces(!showPlaces)}>
          <Icon name="link" />{countHr(thread.also.length + (thread.anchor ? 1 : 0), "povezano mjesto", "povezana mjesta", "povezanih mjesta")}
        </button>
        {showPlaces && <ol data-unfold="" className={studio.linked}>
          {[...(thread.anchor ? [thread.anchor] : []), ...thread.also].map((anchor, i) => {
            const target = locate?.(anchor);
            return <li key={i}>{target
              ? <button type="button" onClick={() => onShow(target)}>{anchor.quote}</button>
              : <span>{anchor.quote}, {c.notPlaced}</span>}</li>;
          })}
        </ol>}
      </>}
      {/* ED-D-PRIJEDLOG (prototype app.js): the proposed text after the comment, before the replies; the student decides. */}
      {active && thread.suggestion && thread.anchor && (
        <div className={styles.sugg} data-suggestion={thread.suggestion.state}>
          <del>{thread.anchor.quote}</del> → <ins>{thread.suggestion.text}</ins>
          {thread.suggestion.state !== "pending" && (
            <div className={`${styles.muted} ${styles.suggNote}`}>
              {thread.suggestion.state === "accepted" ? t.suggestion.accepted : t.suggestion.rejected}
            </div>
          )}
        </div>
      )}
      {!active && thread.comments.length > 1 && <button type="button" className={studio.replyCount} onClick={onActivate}>
        <Icon name="reply" />{countHr(thread.comments.length - 1, "odgovor", "odgovora", "odgovora")}
      </button>}
      {active && earlier > 0 && (
        <button type="button" className={studio.history} aria-expanded={historyOpen}
          onClick={() => setHistoryOpen(open => !open)}>
          {historyOpen ? t.hideEarlier : t.showEarlier} ({earlier})
        </button>
      )}
      {active && thread.comments.slice(start).map((entry) => (
        <p key={entry.id} className={studio.reply} data-role={entry.role}>
          <span className={styles.muted}>{entryWho(entry, region)}</span>
          {entry.body}
        </p>
      ))}
      {!pending && <div className={studio.compare} hidden={writing}><CommentChange thread={thread} /></div>}
      {!writing && !readOnly && thread.state !== "resolved" && hasDraft &&
        <p id={unsentId} className={studio.unsent}>{t.unsent}</p>}
      {error ? <p role="alert" className={styles.error}>{c.replyErrors[error]}</p> : null}
    </SharedThreadCard>
  );
}

/**
 * The inline form follows a verified selection. The separate dialog starts on
 * the whole revision and may attach a paragraph. A closed dialog keeps its
 * private draft only in this work's React tree. Both paths require a revision.
 */
function NewComment({ store, documentId, anchor: selection, locate, pick, revision, commentState, refreshRevision, current, onDone, insert, bank }: {
  locate?: (anchor: TextAnchor) => TextRange | null;
  store: CommentDrafts["inline"];
  commentState?: CommentState; refreshRevision?: () => void;
  pick?: { available: boolean; blocks: readonly (LiveBlock | { id: string })[]; places?: readonly PlacedBlock[] };
  documentId: string; anchor: TextAnchor | null; revision: number | null; current: () => boolean;
  onDone: (created: boolean) => void; insert: BankInsertion | null; bank: CommentBankPort;
}) {
  const { dialogOpen, picked, block: chosen, body, proposal, kind, busy, error, inPlan, changed, source, write } = useComposer(store, revision, commentState);
  const anchor = selection ?? picked;
  const proposalRequired = commentState?.shared === true;
  // A block is a comment's place of its own (ED-POB-57); a selection in the text wins over it.
  const block = anchor ? null : chosen;
  const needsParagraph = !anchor && proposal.trim() !== "";
  const misplaced = !!anchor && ((picked !== null && !isTextAnchorInput(picked)) || locate?.(anchor) === null);
  const places = proposalRequired ? [] : pick?.places ?? [];
  const blockGone = !!block && !places.some((place) => place.nodeId === block.nodeId && place.quote === block.quote);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // An insertion that was already there when the form opened is not applied again.
  const applied = useRef(insert?.n ?? 0);
  useEffect(() => {
    if (insert === null || insert.n === applied.current) return;
    applied.current = insert.n;
    write({ body: insertIntoComment(store.read().body, insert.text, COMMENT_LIMIT) });
  }, [insert, store, write]);
  const plan = useContext(PlanContext);
  const [showBank, setShowBank] = useState(false);
  const [entries, setEntries] = useState<readonly BankEntry[] | null>(null);
  const [bankFailed, setBankFailed] = useState(false);
  const visible = dialogOpen && pick?.available;
  const bankVisible = visible && showBank;
  useEffect(() => {
    if (!bankVisible) return;
    let active = true;
    const unavailable = () => { if (active) setBankFailed(true); };
    void bank.read().then((result) => {
      if (!active || !current()) return;
      if (result.kind === "ready") setEntries(result.entries);
      else unavailable();
    }).catch(unavailable);
    return () => { active = false; };
  }, [bank, bankVisible, current]);
  const [bankNote, setBankNote] = useState<{ text: string; saved: boolean } | null>(null);
  const [bankBusy, setBankBusy] = useState(false);
  const titleId = useId();
  // The written text goes into the bank as it is, with the chosen kind; the note says what the server answered.
  const saveToBank = async () => {
    if (bankBusy || busy || body.trim() === "") return;
    setBankBusy(true);
    const result = await saveBankEntry(bank, { text: body, kind: kind || "sugg", label: null, category: null });
    setBankBusy(false);
    if (!current()) return;
    setBankNote({ text: saveEntryMessage(result), saved: result.kind === "saved" });
    if (result.kind === "saved") setEntries((previous) => previous ? [result.entry, ...previous] : null);
  };
  const publish = async (event: FormEvent) => {
    event.preventDefault();
    // ED-D-PRIJEDLOG: a proposal alone is a comment too, with the prototype's text. Only blank text
    // counts as no proposal; any other text goes as written, spaces at its ends included.
    const withProposal = !!anchor && proposal.trim() !== "";
    if (store.read().busy || changed || needsParagraph || misplaced || blockGone || (proposalRequired ? !withProposal : body.trim() === "" && !withProposal)) return;
    if (revision === null) return store.set({ error: { outcome: "unavailable", withProposal } });
    store.set({ busy: true });
    const omit = pick && !inPlan ? plan?.omitCreated : undefined;
    const options = commentState ? { commentState } : undefined;
    const creationOptions: [options?: typeof options, onCreated?: typeof omit, kind?: BankKind] =
      kind ? [options, omit, kind] : omit ? [options, omit] : options ? [options] : [];
    const outcome = withProposal && anchor
      ? await createSuggestionComment(documentId, body.trim() === "" ? t.suggestion.body : body, anchor, revision, proposal, current, ...creationOptions)
      : block
        ? await createPlacedComment(documentId, body, { type: "node", nodeId: block.nodeId, quote: block.quote },
          revision, current, options ?? {}, omit, ...(kind ? [kind] : []))
        : await createRevisionComment(documentId, body, anchor, revision, current, ...creationOptions);
    if (outcome === "ok") {
      store.clear();
      setBankNote(null);
      setShowBank(false);
      if (current()) onDone(true);
      return;
    }
    store.set({ busy: false, error: { outcome, withProposal, withKind: !!kind } });
    if (outcome === "conflict" && commentState) refreshRevision?.();
  };
  if (pick && !visible) return null;
  const empty = (proposalRequired || body.trim() === "") && (!anchor || proposal.trim() === "");
  const close = () => {
    if (store.read().busy) return;
    if (pick) store.set({ dialogOpen: false });
    else store.clear();
    setShowBank(false);
    onDone(false);
  };
  const paragraphs = pick?.blocks.filter((item): item is LiveBlock =>
    "type" in item && item.type !== "heading" && !!blockText(item).trim()) ?? [];
  const kindField = <Select label={bankText.kindFilter} value={kind} disabled={busy || bankBusy}
    placeholder={t.uncategorized}
    options={BANK_KINDS.map((value) => ({ value, label: bankText.kinds[value] }))}
    onChange={(event) => {
      write({ kind: event.target.value as BankKind | "" });
      if (error?.outcome === "invalid" && error.withKind) store.set({ error: null });
    }} />;
  const saveButton = <Button title={kind ? bankText.saveToBank : t.bankDefault} tone="quiet" busy={bankBusy} disabled={busy || body.trim() === ""} onClick={() => void saveToBank()}>{bankText.saveToBank}</Button>;
  const proposalField = (anchor || needsParagraph) && <TextField label={t.suggestion.label} placeholder={t.suggestion.placeholder} value={proposal} busy={busy}
        onChange={(event) => write({ proposal: limitBody(event.target.value) })} />;
  const dismiss = <button type="button" disabled={busy} onClick={close}>{pick ? t.keepDraft : t.cancel}</button>;
  const form = (
    <form className={studio.composer} onSubmit={(event) => void publish(event)}
      aria-labelledby={pick ? undefined : titleId} aria-label={pick ? t.newTitle : undefined}>
      {pick ? <>
        <button type="button" className={studio.close} aria-label={t.close} onClick={close} disabled={busy}><Icon name="close" /></button>
        <p>{revision !== null && t.version(revision)}{!anchor && revision !== null && ", "}{!anchor && (block?.label ?? t.wholeWork)}</p>
        {(paragraphs.length > 0 || places.length > 0 || picked || block) && <div className={studio.bind}>
          <span aria-hidden="true"><Icon name="list" />{t.chooseParagraph}</span>
          <Select label={t.chooseParagraph}
          value={misplaced || blockGone ? "missing" : block ? `block:${block.nodeId}` : picked?.nodeId ?? ""} disabled={busy}
          options={[{ value: "", label: t.wholeWork }, ...(misplaced || blockGone ? [{ value: "missing", label: c.notPlaced }] : []),
          ...paragraphs.map((block, i) => ({
            value: block.id, label: `${i + 1}. ${blockText(block).trim().slice(0, 76)}`,
          })), ...places.map((place) => ({ value: `block:${place.nodeId}`, label: place.label }))]}
          onChange={(event) => {
            const place = places.find((item) => `block:${item.nodeId}` === event.target.value);
            if (place) return write({ picked: null, block: place });
            const block = paragraphs.find((item) => item.id === event.target.value);
            if (!block) {
              if (!event.target.value) write({ picked: null, block: null });
              return;
            }
            const nodeText = blockText(block);
            const start = nodeText.length - nodeText.trimStart().length;
            const quote = [...nodeText.trim()].slice(0, ANCHOR_QUOTE_MAX).join("").trimEnd();
            const next = createTextAnchor({ nodeId: block.id, nodeText, start, end: start + quote.length });
            write({ picked: next, block: null });
          }} />
        </div>}
        <div className={studio.myComments}>
          <button type="button" aria-expanded={showBank} disabled={busy} onClick={() => {
            setEntries(null);
            setBankFailed(false);
            setShowBank(!showBank);
          }}><Icon name="pen" />Moji komentari</button>
          {showBank && <div>
            {bankFailed ? <p role="alert">{bankText.bankUnavailable}</p>
              : !entries ? <p role="status">{bankText.bankLoading}</p>
              : !entries.length ? <p>{bankText.emptyBank}</p>
              : <ul>{entries.map((item) => <li key={item.id}>
                <button type="button" disabled={busy} onClick={() => {
                  write({ body: insertIntoComment(body, item.body, COMMENT_LIMIT), kind: item.kind });
                  setShowBank(false);
                  inputRef.current?.focus();
                  recordUse(bank, item.id);
                }}>{item.body}</button>
              </li>)}</ul>}
            {saveButton}
          </div>}
        </div>
        <div className={studio.kind}>{kindField}<Icon name="down" /></div>
      </> : <span className={studio.sr} id={titleId}>{t.newTitle}</span>}
      {anchor && <blockquote>{anchor.quote}</blockquote>}
      {misplaced || blockGone ? <p role="status">{t.missingSelection}</p> : pick || revision === null ? null : <p>{revisionLabel(revision)}</p>}
      <TextArea ref={inputRef} rows={pick ? 4 : 3} label={pick ? t.wholeLabel : t.newLabel} placeholder={t.newPlaceholder} value={body} busy={busy}
        onChange={(event) => write({ body: limitBody(event.target.value) })} />
      {pick && proposalField}
      {proposalRequired && <p>{t.sharedProposal}</p>}
      {needsParagraph && !proposalRequired && <p role="status">{t.proposalNeedsParagraph}</p>}
      {pick ? plan?.omitCreated && <label className={studio.inPlan}>
        <input type="checkbox" checked={inPlan} disabled={busy} onChange={(event) => write({ inPlan: event.target.checked })} />
        Uvrsti u plan dorade
      </label>
        : <details className={studio.options}>
          <summary>{t.extras}
            {proposal.trim() !== "" && <span>{t.attached}</span>}
            {kind && <span>{bankText.kinds[kind]}</span>}
          </summary>
          {proposalField}
          <div className={studio.bank}>{kindField}{saveButton}</div>
        </details>}
      {bankNote === null ? null
        : bankNote.saved ? <p role="status">{bankNote.text}</p> : <p role="alert" className={styles.error}>{bankNote.text}</p>}
      {pick && <p>{t.draftNotice}</p>}
      {changed && <p role="status">{t.changedRevision} {revision !== null && !misplaced &&
        <Button tone="secondary" disabled={busy} onClick={() => store.set({ source, error: null })}>
          {t.confirmVersion(revision)}
        </Button>}</p>}
      <div className={studio.buttons}>
        {pick && dismiss}
        <button type="submit" disabled={busy || changed || empty || needsParagraph || misplaced || blockGone}>{busy ? t.newSubmitting : t.newSubmit}</button>
        {!pick && dismiss}
      </div>
      {error ? (
        <p role="alert" className={styles.error}>
          {error.outcome === "conflict" ? (error.withProposal ? t.suggestion.errors.conflict : t.changedRevision)
            : error.outcome === "invalid" && error.withProposal ? t.suggestion.errors.invalid : tt.errors[error.outcome]}
          {error.outcome === "invalid" && error.withKind && " " + t.retryWithoutKind}
        </p>
      ) : null}
    </form>
  );
  return pick ? <Dialog open title={t.newTitle} initialFocus={inputRef} dismissible={!busy} onClose={close}>{form}</Dialog> : form;
}

function ConsultationPrint({ placed, nodeOrder, current }: {
  placed: readonly PlacedThread[]; nodeOrder: readonly { id: string }[]; current: () => boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState("");
  const frameRef = useRef<HTMLIFrameElement>(null);
  const entries = open ? consultationEntries(placed, nodeOrder) : [];
  const copy = async () => {
    if (!current()) return;
    setError(undefined);
    setStatus("");
    try {
      await navigator.clipboard.writeText(consultationText(entries));
      setStatus(tp.copied);
    } catch {
      setError(tp.copyError);
    }
  };
  const print = () => {
    if (!current()) return;
    setStatus("");
    const frame = frameRef.current;
    setError(frame && printConsultation(frame, entries) ? undefined : tp.printError);
  };
  return (
    <>
      <Button tone="quiet" onClick={() => {
        if (!current()) return;
        setError(undefined);
        setStatus("");
        setOpen(true);
      }}>{tp.title}</Button>
      <Dialog sheet closeLabel={tp.close} open={open} title={tp.title} error={error} onClose={() => setOpen(false)} actions={
        <>
          <Button tone="quiet" disabled={entries.length === 0} onClick={() => void copy()}>{tp.copy}</Button>
          <Button disabled={entries.length === 0} onClick={print}>{tp.print}</Button>
        </>
      }>
        {entries.length === 0 ? <p>{tp.empty}</p> : (
          <ol className={studio.printList}>
            {entries.map((entry) => (
              <li key={entry.id} className={printStyles.entry}>
                <strong>{entry.label}</strong>
                <blockquote>{entry.quote}</blockquote>
                {entry.messages.map(({ id, author, role, body }) => <p key={id} data-author={role}><b>{author}: </b>{body}</p>)}
              </li>
            ))}
          </ol>
        )}
        <p role="status" hidden={!status}>{status}</p>
        <iframe ref={frameRef} className={printStyles.frame} tabIndex={-1} aria-hidden="true" title={tp.title} />
      </Dialog>
    </>
  );
}

/**
 * The teacher's comments panel with the prototype's texts and behaviour (WEB-2154, N-08).
 * Same data and props as the shared `TeacherComments`; the list comes from the server only.
 */
export default function TeacherCommentsPanel({
  documentId, consultationHref, replayHref, outcome, placed, nodeOrder, places, draft, revision, forms, commentState, refreshRevision, current, readOnly = false, insert = null, bank = commentBankPort, textRoot, locate, onReload, onDraftDone, onShow,
}: {
  documentId: string;
  consultationHref?: string;
  replayHref?: string;
  outcome: (ListOutcome & { stale?: boolean }) | null;
  placed: PlacedThread[];
  nodeOrder: readonly (LiveBlock | { id: string })[];
  /** Images, tables, formulas and boxes a comment can be about (ED-POB-57). */
  places?: readonly PlacedBlock[];
  draft: TextAnchor | null;
  forms?: CommentDrafts;
  commentState?: CommentState;
  refreshRevision?: () => void;
  /** The revision of the text on screen (INT-15); null while it is not known. */
  revision: number | null;
  current: () => boolean;
  readOnly?: boolean;
  /** A text from the comment bank for the new comment (WEB-V17-BANK-INSERT). */
  insert?: BankInsertion | null;
  /** The comment bank „Spremi u banku” writes to; the real one when absent. */
  bank?: CommentBankPort;
  /** ED-131: the text on screen, for „Uz tekst”; absent, the panel has no such switch. */
  textRoot?: () => HTMLElement | null;
  /** V11-PREMJESTENO-WEB: where an anchor stands in the text on screen, for a link kept only on screen. */
  locate?: (anchor: TextAnchor) => TextRange | null;
  onReload: () => void;
  onDraftDone: () => void;
  onShow: (range: TextRange) => void;
}) {
  const drafts = useMemo(() => forms?.documentId === documentId ? forms : commentDrafts(documentId), [documentId, forms]);
  useUnsentSource(drafts.held);
  // Only attach a section name to a verified location in the currently shown text.
  const sections = useMemo(() => {
    const byId = new Map<string, string>();
    let title = "";
    for (const block of nodeOrder) {
      if ("type" in block && block.type === "heading") title = blockText(block).trim();
      if (title) byId.set(block.id, title);
    }
    return byId;
  }, [nodeOrder]);
  const [toast, setToast] = useState("");
  const [along, setAlong] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsId = useId();
  const showRetry = !toolsOpen && (outcome?.stale || outcome?.kind !== "ok");
  const toolsButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (toolsOpen) toolsButton.current?.parentElement?.scrollIntoView?.({ block: "nearest" });
  }, [toolsOpen]);
  const panel = useRef<HTMLElement>(null);
  const [filter, setFilter] = useState<keyof typeof t.filters>("open");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const wide = useNarrow(ALONG_WIDE);
  // Only a text drawn with paragraph ids can be followed; another view of the text has no switch.
  const shownText = textRoot?.() ?? null;
  const canAlong = wide && outcome?.kind === "ok" && placed.length > 0 && shownText?.querySelector("[data-node-id]") != null;
  const alongOn = canAlong && along;
  // Read again whenever the text moves on screen; the tick only asks for a new render.
  useScreenTick(alongOn);
  const root = alongOn ? shownText : null;
  const elements = root ? elementsById(root) : null;
  const listed = root && elements ? alongText(placed, (id) => bandIn(elements, id), viewOf(root)) : placed;
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), COMMENT_TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  // A margin pin can point to a thread outside the active filter. Wait until it is drawn before moving focus.
  const [pin, setPin] = useState<number | null>(null);
  useEffect(() => {
    const target = panel.current;
    const reveal = (event: Event) => {
      const match = placed.find((p) => p.thread.number === (event as CustomEvent<number>).detail);
      if (!match) return;
      setAlong(false);
      setFilter((previous) => previous === "all" ? previous : match.thread.state === "resolved" ? "resolved" : "open");
      setSelectedId(match.thread.id);
      setPin(match.thread.number);
    };
    target?.addEventListener("studio-thread", reveal);
    return () => target?.removeEventListener("studio-thread", reveal);
  }, [placed]);
  useEffect(() => {
    if (pin === null) return;
    const card = panel.current?.querySelector<HTMLElement>(`[data-thread-number="${pin}"]`);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView?.({ block: "center" });
    setPin(null);
  }, [pin]);

  const openCount = listed.filter((p) => p.thread.state !== "resolved").length;
  const counts = { open: openCount, resolved: listed.length - openCount, all: listed.length };
  const visible = listed.filter(({ thread }) => filter === "all" || (filter === "resolved") === (thread.state === "resolved"));
  const visibleIds = new Set(visible.map(({ thread }) => thread.id));
  const index = Math.max(0, visible.findIndex(({ thread }) => thread.id === selectedId));
  const step = (direction: number) => {
    const next = visible[(index + direction + visible.length) % visible.length];
    if (!next) return;
    setSelectedId(next.thread.id);
    panel.current?.querySelector(`[data-thread-number="${next.thread.number}"]`)?.scrollIntoView?.({ block: "center" });
    if (next.range) onShow(next.range);
  };
  useEffect(() => {
    const target = panel.current;
    const open = () => target?.querySelector<HTMLButtonElement>("[data-new-comment]")?.click();
    target?.addEventListener("studio-new-comment", open);
    return () => target?.removeEventListener("studio-new-comment", open);
  }, []);
  const add = () => {
    if (draft) panel.current?.querySelector<HTMLTextAreaElement>("form[aria-labelledby] textarea")?.focus();
    else drafts.whole.set({ dialogOpen: true });
  };
  const done = (created: boolean) => {
    if (created) { setFilter("open"); setAlong(false); setToast(t.added); onReload(); }
  };

  const misplaced = draft !== null && locate?.(draft) === null;
  const paragraphs = new Set(replayHref && !outcome?.stale ? nodeOrder.flatMap(
    (node) => "type" in node && node.type === "paragraph" ? [node.id] : [],
  ) : []);
  let list;
  if (outcome === null) list = <p className={styles.muted}>{c.loading}</p>;
  else if (outcome.kind === "forbidden") list = <p className={styles.muted}>{c.notAvailable}</p>;
  else if (outcome.kind !== "ok") list = <p className={styles.muted} role="status">{c[outcome.kind]}</p>;
  else if (placed.length === 0) list = !draft && <p className={styles.muted}>{t.empty}</p>;
  else list = <>
    {root && listed.length === 0 && <p className={styles.muted}>{t.along.none}</p>}
    {listed.length > 0 && !visible.length && <p className={styles.muted}>{t.noMatch}</p>}
    {[...visible, ...placed.filter((p) => !visibleIds.has(p.thread.id))].map((p) => (
      <ThreadCard key={p.thread.id} store={drafts.reply(p.thread.id)} placed={p} current={current} readOnly={readOnly}
        replayHref={p.range && paragraphs.has(p.range.nodeId) ? replayHref : undefined}
        chapter={p.range ? sections.get(p.range.nodeId) : undefined}
        visible={visibleIds.has(p.thread.id)} active={visible[index]?.thread.id === p.thread.id}
        onActivate={() => setSelectedId(p.thread.id)}
        onChanged={onReload} onShow={onShow} onToast={setToast} documentId={documentId} selected={misplaced ? null : draft} locate={locate} />
    ))}
    {root && listed.length < placed.length && (
      <p className={styles.muted}>{t.along.rest.replace("{n}", String(placed.length - listed.length))}</p>
    )}
  </>;

  return (
    <section ref={panel} data-studio-comments="" data-ogl="" className={studio.panel} aria-label={t.title}>
      <div className={studio.top}>
        <div className={studio.head}>
          <h2>{c.title}</h2>
          {consultationHref && <nav aria-label={frame.linksLabel}>
            <ConsultationsLink href={consultationHref} documentId={documentId}><Icon name="people" />{frame.linkConsultations}</ConsultationsLink>
          </nav>}
        </div>
        {outcome?.kind === "ok" && <div role="group" aria-label={t.filterLabel} className={studio.filters}>
          {(["open", "resolved", "all"] as const).map((id) =>
            <button type="button" key={id} aria-pressed={filter === id}
              onClick={() => { setSelectedId(null); setFilter(id); }}>
              {t.filters[id]}<span>{counts[id]}</span>
            </button>)}
        </div>}
      </div>
      <div className={studio.list}>
        {outcome?.stale && <p role="status">{t.stale}</p>}
        {!readOnly && outcome?.kind === "ok" && <>
          <NewComment store={drafts.whole} key={`whole:${documentId}`} pick={{ available: !draft, blocks: nodeOrder, places }} locate={locate}
            documentId={documentId} anchor={null} revision={revision} commentState={commentState} refreshRevision={refreshRevision} current={current} insert={null} bank={bank}
            onDone={done} />
          {draft && <NewComment store={drafts.inline} key={documentId}
            documentId={documentId} anchor={draft} locate={locate} revision={revision} commentState={commentState} refreshRevision={refreshRevision} current={current} insert={insert} bank={bank}
            onDone={(created) => { onDraftDone(); done(created); }} />}
        </>}
        {list}
        <div className={studio.tools} data-comment-tools="" onKeyDown={(event) => {
          if (!toolsOpen || event.key !== "Escape" || event.defaultPrevented ||
              !(event.target instanceof Element) || event.target.closest("dialog") !== event.currentTarget.closest("dialog")) return;
          event.preventDefault();
          event.stopPropagation();
          setToolsOpen(false);
          toolsButton.current?.focus();
        }}>
          <button type="button" ref={toolsButton} className={studio.toolsToggle} aria-expanded={toolsOpen}
            aria-controls={toolsId} onClick={() => setToolsOpen(open => !open)}>
            {t.tools}
            {alongOn && !toolsOpen && <span>{t.along.button}</span>}
            <Icon name={toolsOpen ? "up" : "down"} />
          </button>
          <div data-unfold="" id={toolsId} hidden={!toolsOpen} className={studio.toolsBody}>
            {canAlong && (
              <div data-along="">
                <SegmentedControl slide label={t.along.label} value={along ? "along" : "all"}
                  options={[{ value: "all", label: t.along.all }, { value: "along", label: t.along.button }]}
                  onChange={(value) => setAlong(value === "along")} />
                <p>{along ? t.along.on : t.along.off}</p>
              </div>
            )}
            <div className={studio.utilities}>
              {!showRetry && <Button tone="quiet" onClick={onReload}>{c.refresh}</Button>}
              {outcome?.kind === "ok" && (
                <ConsultationPrint key={documentId} placed={placed} nodeOrder={nodeOrder} current={current} />
              )}
            </div>
            <p>{t.note}</p>
            {!readOnly && outcome?.kind === "ok" && !draft && <p>{t.hint}</p>}
          </div>
          {showRetry && (
            <div className={studio.utilities}><Button tone="quiet" onClick={onReload}>{c.refresh}</Button></div>
          )}
        </div>
      </div>
      <div className={studio.foot}>
        <p role="status" hidden={!toast}>{toast}</p>
        {visible.length > 0 && <>
          <button type="button" aria-label={t.previous} onClick={() => step(-1)}><Icon name="up" /></button>
          <button type="button" aria-label={t.next} onClick={() => step(1)}><Icon name="down" /></button>
          <span>{t.position(index + 1, visible.length)}</span>
        </>}
        {!readOnly && outcome?.kind === "ok" &&
          <button type="button" className={studio.add} data-new-comment="" onClick={add}><Icon name="plus" />{t.comment}</button>}
      </div>
    </section>
  );
}
