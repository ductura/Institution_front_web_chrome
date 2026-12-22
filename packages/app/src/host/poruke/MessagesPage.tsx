"use client";

// PORUKE-WEB (poruke-u-obavijestima): the conversations of the signed-in person, reached from the bell. The list of
// their own conversations, the messages of one with a field to write, and a new conversation with recipients of their
// own institution (any role) or, for a teacher, a whole group of a course. Everything goes through src/client/messages.ts
// (the contract of PORUKE-SRV); who may read and write is the server's (C-23), so a refusal is shown as it is.
import { Button, CalmGroup, CalmRow, CalmRows, Checkbox, PageFrame, PageState, Tag, TextArea, TextField } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from "react";

import { createApi, goToSignIn, signInHref } from "@/client/api";
import {
  markConversationRead, MAX_OTHERS, normalizeText, noteShown, readConversations, readMessages, sendMessage, startConversation, textProblem, titleProblem,
  type Conversation, type Message, type MessagePage,
} from "@/client/messages";

import { appHref } from "../../../../../src/components/index.ts";
import { routerPath, type Base } from "../../bases";
import { routeOf } from "../../routes";
import { visiblePoll, type VisiblePoll } from "../shared/visible-poll";
import { useHost } from "../context";
import { porukeMessages as t } from "./messages.hr";
import {
  awayNow, chronological, conversationHead, conversationName, EMPTY_DIRECTORY, matches, mergeConversations, messageHead, nameOf,
  pickablePeople, readToHead, selfIdOf, stampOf, type CourseGroup, type Directory, type Head,
} from "./model";
import { conversationPath, MESSAGES_PATH } from "./path";
import { readPeople, type People } from "./people";
import styles from "./MessagesPage.module.css";

type Api = ReturnType<typeof createApi>;
type Role = "student" | "teacher" | "admin" | null;

/** How often the open page reads again while visible; the gap grows while nothing changes (shared/visible-poll.ts). */
export const LIST_POLL_MS = 30_000;
export const THREAD_POLL_MS = 15_000;
export const POLL_MAX_MS = 5 * 60_000;

type ListState =
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly conversations: readonly Conversation[]; readonly nextBefore: string | null }
  | { readonly kind: "unavailable" };

/** The page of the host: /poruke and /poruke/[conversationId]. */
export default function MessagesPage({ conversationId = null }: { conversationId?: string | null }) {
  const { base, role } = useHost();
  const call = useMemo(() => createApi(), []);
  const router = useRouter();
  const go = useCallback((path: string) => router.push(routerPath(appHref(base, path))), [router, base]);
  const signedOut = useCallback(() => goToSignIn(appHref(base, routeOf(window.location.pathname, base))), [base]);
  return <MessagesView base={base} role={role} call={call} conversationId={conversationId} go={go} onSignedOut={signedOut} />;
}

export type MessagesViewProps = {
  readonly base: Base;
  readonly role: Role;
  readonly call: Api;
  readonly conversationId: string | null;
  /** Opens another path of the app (a started conversation). */
  readonly go: (path: string) => void;
  readonly onSignedOut: () => void;
};

export function MessagesView({ base, role, call, conversationId, go, onSignedOut: leaveToSignIn }: MessagesViewProps) {
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [known, setKnown] = useState<string | null>(null);
  const [people, setPeople] = useState<People | null>(null);
  const [starting, setStarting] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  /** A new conversation is on its way: its form stays until the answer, so a refusal has where to be said. */
  const sending = useRef(false);
  const [olderFailed, setOlderFailed] = useState(false);
  const alive = useRef(true);
  const lastAnswer = useRef("");
  const head = useRef<Head | null>(null);
  const turn = useRef({ asked: 0, applied: 0 });

  /**
   * Forms that hold a text whose first sending has no known outcome. While one does, an expired sign-in met by a refresh
   * does not take the page away: the text, its request key and the warning would go with it.
   */
  const holds = useRef(0);
  const onSignedOut = useCallback(() => { if (holds.current === 0) leaveToSignIn(); }, [leaveToSignIn]);
  const onHold = useCallback(() => { holds.current += 1; return () => { holds.current -= 1; }; }, []);

  const refreshList = useCallback(async (): Promise<boolean> => {
    const mine = ++turn.current.asked;
    const read = await readConversations(call);
    if (!alive.current) return false;
    if (read.kind === "signedOut") { onSignedOut(); return false; }
    const answer = JSON.stringify(read);
    const changed = answer !== lastAnswer.current;
    lastAnswer.current = answer;
    if (read.kind !== "ok") {
      setList((now) => (now.kind === "ready" ? now : { kind: "unavailable" }));
      return changed;
    }
    const run = await readToHead({ items: read.page.conversations, nextBefore: read.page.nextBefore }, head.current, conversationHead, async (before) => {
      const more = await readConversations(call, before);
      return more.kind === "ok" ? { items: more.page.conversations, nextBefore: more.page.nextBefore } : null;
    });
    // An answer that a later refresh has overtaken says nothing new.
    if (!alive.current || mine < turn.current.applied) return false;
    turn.current.applied = mine;
    head.current = run.items[0] === undefined ? null : conversationHead(run.items[0]);
    // Older pages the person asked for stay while the news reaches them; otherwise the list starts again from the newest.
    setList((now) => (now.kind === "ready" && run.joined
      ? { kind: "ready", conversations: mergeConversations(now.conversations, run.items), nextBefore: run.nextBefore === null ? null : now.nextBefore }
      : { kind: "ready", conversations: mergeConversations([], run.items), nextBefore: run.nextBefore }));
    return changed;
  }, [call, onSignedOut]);

  const loadOlder = useCallback(async () => {
    if (list.kind !== "ready" || list.nextBefore === null) return;
    const before = list.nextBefore;
    setOlderFailed(false);
    const read = await readConversations(call, before);
    if (!alive.current) return;
    if (read.kind === "signedOut") { onSignedOut(); return; }
    if (read.kind !== "ok") { setOlderFailed(true); return; }
    // A page of a cursor the list no longer has would leave a gap above it.
    setList((now) => (now.kind === "ready" && now.nextBefore === before ? { kind: "ready", conversations: mergeConversations(now.conversations, read.page.conversations), nextBefore: read.page.nextBefore } : now));
  }, [call, list, onSignedOut]);

  useEffect(() => {
    alive.current = true;
    void refreshList();
    const poll = visiblePoll({ read: refreshList, baseMs: LIST_POLL_MS, maxMs: POLL_MAX_MS });
    return () => { alive.current = false; poll.stop(); };
  }, [refreshList]);

  useEffect(() => {
    let live = true;
    void readPeople(call, role).then((read) => {
      if (!live) return;
      if (read.kind === "signedOut") onSignedOut();
      else setPeople(read);
    });
    return () => { live = false; };
  }, [call, role, onSignedOut]);

  const conversations = list.kind === "ready" ? list.conversations : [];
  const selfId = selfIdOf(conversations, known);
  const directory: Directory = people?.kind === "ready" ? people.directory : EMPTY_DIRECTORY;
  const open = conversationId === null ? null : conversations.find((c) => c.conversationId.toLowerCase() === conversationId) ?? null;
  const learn = useCallback((id: string) => setKnown((now) => now ?? id.toLowerCase()), []);

  const closeStart = () => {
    if (sending.current) return;
    setStarting(false);
    opener.current?.focus();
  };

  return (
    <PageFrame title={t.title} lede={t.lede} align="start">
      <div className="acts">
        <Button ref={opener} tone="primary" aria-expanded={starting} aria-controls="novi-razgovor" onClick={() => { if (!sending.current) setStarting((now) => !now); }}>{t.start.open}</Button>
      </div>
      {starting ? (
        <NewConversation id="novi-razgovor" call={call} people={people} conversations={conversations} selfId={selfId} directory={directory}
          onCancel={closeStart} base={base} onHold={onHold} onSignedOut={onSignedOut} onSending={(now) => { sending.current = now; }}
          onStarted={(conversation, message) => {
            learn(message.senderId);
            setStarting(false);
            void refreshList();
            go(conversationPath(conversation.conversationId));
          }} />
      ) : null}
      <div className={styles.frame}><div className={styles.layout} data-open={conversationId !== null ? "true" : "false"}>
        <div className={styles.list}>
          <CalmGroup heading={t.listLabel} foldable={false} headingLevel={2}>
            {list.kind === "loading" ? <PageState kind="loading" label={t.loading} />
              : list.kind === "unavailable" ? <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={() => { setList({ kind: "loading" }); void refreshList(); }} />
              : list.conversations.length === 0 ? <PageState kind="empty" text={t.empty} />
              : (
                <>
                  <CalmRows label={t.listLabel}>
                    {list.conversations.map((c) => {
                      const name = conversationName(c, directory, selfId);
                      const current = c.conversationId.toLowerCase() === conversationId;
                      return (
                        <CalmRow key={c.conversationId}
                          title={(
                            <span className={styles.name}>
                              <a className={styles.open} href={appHref(base, conversationPath(c.conversationId))} aria-current={current ? "page" : undefined}>{name}</a>
                              {c.unreadCount > 0 ? <Tag>{t.unread(c.unreadCount)}</Tag> : c.kind === "group" ? <Tag>{t.group}</Tag> : null}
                            </span>
                          )}
                          meta={c.lastMessage === null ? t.noMessages : (
                            <>
                              <span className={styles.preview}>{`${nameOf(c.lastMessage.senderId, directory, selfId)}: ${preview(c.lastMessage.body)}`}</span>
                              <time className={styles.when} dateTime={c.lastMessage.createdAt}>{stampOf(c.lastMessage.createdAt)}</time>
                            </>
                          )} />
                      );
                    })}
                  </CalmRows>
                  {list.nextBefore !== null ? <div className="acts"><Button tone="secondary" onClick={() => void loadOlder()}>{t.more}</Button></div> : null}
                  {list.nextBefore !== null && olderFailed ? <p className="note" role="alert">{t.moreFailed}</p> : null}
                </>
              )}
          </CalmGroup>
        </div>
        <div className={styles.thread}>
          {conversationId === null ? (
            <p className={`note ${styles.choose}`}>{t.thread.choose}</p>
          ) : (
            <Thread key={conversationId} base={base} call={call} conversationId={conversationId} conversation={open} directory={directory} selfId={selfId}
              onLearnSelf={learn} onChanged={() => void refreshList()} onHold={onHold} onSignedOut={onSignedOut} />
          )}
        </div>
      </div></div>
    </PageFrame>
  );
}

/** One line of a message in the list: its first 80 characters on one line. */
function preview(body: string): string {
  const line = body.replace(/\s+/g, " ").trim();
  const chars = [...line];
  return chars.length > 80 ? `${chars.slice(0, 80).join("")}…` : line;
}

type ThreadState =
  | { readonly kind: "loading" }
  /** newest: the newest message the server has answered with; every message from it down to the cursor `older` is shown. watched: that answer came to a visible tab. */
  | { readonly kind: "ready"; readonly messages: readonly Message[]; readonly newest: string | null; readonly watched: boolean; readonly older: string | null; readonly away: NonNullable<MessagePage["awayNotices"]> }
  | { readonly kind: "notFound" }
  | { readonly kind: "unavailable" };

type ThreadProps = {
  readonly base: Base;
  readonly call: Api;
  readonly conversationId: string;
  readonly conversation: Conversation | null;
  readonly directory: Directory;
  readonly selfId: string | null;
  readonly onLearnSelf: (id: string) => void;
  readonly onChanged: () => void;
  readonly onHold: Hold;
  readonly onSignedOut: () => void;
};

function Thread({ base, call, conversationId, conversation, directory, selfId, onLearnSelf, onChanged, onHold, onSignedOut }: ThreadProps) {
  const [state, setState] = useState<ThreadState>({ kind: "loading" });
  const alive = useRef(true);
  const marked = useRef<string | null>(null);
  const poll = useRef<VisiblePoll | null>(null);
  const lastAnswer = useRef("");
  const head = useRef<Head | null>(null);
  const turn = useRef({ asked: 0, applied: 0 });
  const [olderFailed, setOlderFailed] = useState(false);
  const settled = useRef<Settled | null>(null);

  const refresh = useCallback(async (): Promise<boolean> => {
    const mine = ++turn.current.asked;
    const read = await readMessages(call, conversationId);
    if (!alive.current) return false;
    if (read.kind === "signedOut") { onSignedOut(); return false; }
    const answer = JSON.stringify(read);
    const changed = answer !== lastAnswer.current;
    lastAnswer.current = answer;
    if (read.kind !== "ok") {
      setState((now) => (read.kind === "notFound" ? { kind: "notFound" } : now.kind === "ready" ? now : { kind: "unavailable" }));
      return changed;
    }
    const run = await readToHead({ items: read.page.messages, nextBefore: read.page.nextBefore }, head.current, messageHead, async (before) => {
      const more = await readMessages(call, conversationId, before);
      return more.kind === "ok" ? { items: more.page.messages, nextBefore: more.page.nextBefore } : null;
    });
    // An answer that a later refresh has overtaken says nothing new.
    if (!alive.current || mine < turn.current.applied) return false;
    turn.current.applied = mine;
    const newest = run.items[0];
    head.current = newest === undefined ? null : messageHead(newest);
    const seen = { kind: "ready", newest: newest?.messageId ?? null, watched: !document.hidden, away: read.page.awayNotices ?? [] } as const;
    setState((now) => {
      if (now.kind !== "ready") return { ...seen, messages: chronological([], run.items), older: run.nextBefore };
      if (run.joined) return { ...seen, messages: chronological(now.messages, run.items), older: now.older };
      // The news does not reach what was shown: start again from it. Only a message sent since this answer stays.
      const sent = now.messages.filter((m) => newest === undefined || m.createdAt >= newest.createdAt);
      return { ...seen, messages: chronological(sent, run.items), older: run.nextBefore };
    });
    return changed;
  }, [call, conversationId, onSignedOut]);

  useEffect(() => {
    alive.current = true;
    void refresh();
    const reads = visiblePoll({ read: refresh, baseMs: THREAD_POLL_MS, maxMs: POLL_MAX_MS });
    poll.current = reads;
    return () => { alive.current = false; poll.current = null; reads.stop(); };
  }, [refresh]);

  // A lost message that the thread now shows is settled: the field no longer offers it, and the same text written again is a new message.
  useEffect(() => {
    if (state.kind !== "ready" || selfId === null) return;
    const bodies = noteShown(conversationId, state.messages, selfId);
    if (bodies.length > 0) settled.current?.(bodies);
  }, [state, conversationId, selfId]);

  // Reading the conversation marks it read up to its newest message (and its notifications in the bell), once per newest message.
  // The server marks everything up to its own newest, so only an answer that came to a visible tab counts: a thread opened in a
  // hidden tab is marked by the read that follows its becoming visible (shared/visible-poll.ts), with its messages on the page.
  useEffect(() => {
    if (state.kind !== "ready" || state.newest === null || !state.watched || marked.current === state.newest) return;
    marked.current = state.newest;
    void markConversationRead(call, conversationId).then((mark) => {
      if (mark.kind === "signedOut") onSignedOut();
      else if (mark.kind === "marked" && (conversation?.unreadCount ?? 0) > 0) onChanged();
    });
  }, [state, call, conversationId, conversation, onChanged, onSignedOut]);

  const loadOlder = async () => {
    if (state.kind !== "ready" || state.older === null) return;
    const before = state.older;
    setOlderFailed(false);
    const read = await readMessages(call, conversationId, before);
    if (!alive.current) return;
    if (read.kind === "signedOut") { onSignedOut(); return; }
    if (read.kind !== "ok") { setOlderFailed(true); return; }
    // A page of a cursor the thread no longer has would leave a gap above it.
    setState((now) => (now.kind === "ready" && now.older === before ? { ...now, messages: chronological(now.messages, read.page.messages), older: read.page.nextBefore } : now));
  };

  const title = conversation === null ? t.title : conversationName(conversation, directory, selfId);
  const now = Date.now();
  return (
    <CalmGroup heading={<span className={styles.title}>{title}</span>} foldable={false} headingLevel={2}><div className={styles.stack}>
      <a className={styles.backLink} href={appHref(base, MESSAGES_PATH)}>{t.thread.back}</a>
      {conversation !== null && conversation.kind === "group" ? <p className="note">{t.members(conversation.memberIds.length)}</p> : null}
      {state.kind === "loading" ? <PageState kind="loading" label={t.thread.loading} />
        : state.kind === "notFound" ? <p className="note" role="status">{t.thread.notFound}</p>
        : state.kind === "unavailable" ? <PageState kind="error" text={t.thread.unavailable} retryLabel={t.retry} onRetry={() => { setState({ kind: "loading" }); void refresh(); }} />
        : (
          <>
            {state.older !== null ? <div className="acts"><Button tone="secondary" onClick={() => void loadOlder()}>{t.thread.older}</Button></div> : null}
            {state.older !== null && olderFailed ? <p className="note" role="alert">{t.thread.olderFailed}</p> : null}
            {state.messages.length === 0 ? <p className="note">{t.thread.empty}</p> : (
              // The log announces a new message politely; the list inside keeps its list semantics (axe: listitem).
              <div role="log" aria-label={t.thread.label}><ol className={styles.messages}>
                {state.messages.map((m) => (
                  <li key={m.messageId} className={styles.message}>
                    <span className={styles.who}>
                      <strong>{nameOf(m.senderId, directory, selfId)}</strong>
                      <time className={styles.when} dateTime={m.createdAt}>{stampOf(m.createdAt)}</time>
                    </span>
                    <p className={styles.body}>{m.body}</p>
                  </li>
                ))}
              </ol></div>
            )}
            {awayNow(state.away, now, selfId).map((a) => (
              <p key={a.userId} className="note">{t.thread.away(nameOf(a.userId, directory, selfId), stampOf(a.endsAt))}</p>
            ))}
            <Compose base={base} call={call} conversationId={conversationId} onHold={onHold} onSignedOut={onSignedOut}
              shown={new Set(state.messages.map((m) => m.messageId))}
              settled={settled}
              onUnclear={() => poll.current?.refresh()}
              onSent={(message) => {
                onLearnSelf(message.senderId);
                setState((s) => (s.kind === "ready" ? { ...s, messages: chronological(s.messages, [message]) } : s));
                // An answer may follow soon: a thread that has been quiet reads at its shortest gap again.
                poll.current?.refresh();
                onChanged();
              }} />
          </>
        )}
    </div></CalmGroup>
  );
}

const composeProblem = { empty: t.compose.empty, tooLong: t.compose.tooLong, badCharacter: t.compose.badCharacter } as const;

type Hold = () => () => void;

/** Sign-in in another tab, so this one keeps the text and the request key it was first sent with. */
function SignInAgain({ base, onHold }: { base: Base; onHold: Hold }) {
  useEffect(() => onHold(), [onHold]);
  return <p className="note"><a href={signInHref(appHref(base, routeOf(window.location.pathname, base)))} target="_blank" rel="noopener">{t.compose.signInNewTab}</a></p>;
}

/** Told the texts whose lost answer the thread has made up for: they are written. */
type Settled = (bodies: readonly string[]) => void;

type ComposeProps = {
  readonly base: Base;
  readonly call: Api;
  readonly conversationId: string;
  /** The messages on the page: an answer that names one of them is a repeat of it, not this message. */
  readonly shown: ReadonlySet<string>;
  readonly onSent: (message: Message) => void;
  /** It is not known whether the message arrived: the thread reads again and shows it if it did. */
  readonly onUnclear: () => void;
  readonly settled: RefObject<Settled | null>;
  readonly onHold: Hold;
  readonly onSignedOut: () => void;
};

function Compose({ base, call, conversationId, shown, onSent, onUnclear, settled, onHold, onSignedOut }: ComposeProps) {
  const [signInAgain, setSignInAgain] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [said, setSaid] = useState("");
  const [alert, setAlert] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  /** The text the warning is about: sent, and it is not known whether it arrived. */
  const lost = useRef<string | null>(null);

  // The lost message is on the page: say so, and take it out of the field, or the next press would write it again. A text changed since stays.
  useEffect(() => {
    settled.current = (bodies) => {
      if (lost.current !== null && bodies.includes(lost.current)) {
        lost.current = null;
        setAlert("");
        setSignInAgain(false);
        setSaid(t.compose.sent);
      }
      setText((now) => (bodies.includes(normalizeText(now)) ? "" : now));
    };
    return () => { settled.current = null; };
  }, [settled]);

  const send = async () => {
    if (busy) return;
    lost.current = null;
    const body = normalizeText(text);
    const local = textProblem(body);
    setSaid("");
    setAlert("");
    if (local !== null) { setProblem(composeProblem[local]); field.current?.focus(); return; }
    setProblem(undefined);
    setBusy(true);
    const outcome = await sendMessage(call, conversationId, body, shown);
    setBusy(false);
    setSignInAgain(outcome.kind === "signedOut" && outcome.unconfirmed === true);
    if (outcome.kind === "unknown" || ("unconfirmed" in outcome && outcome.unconfirmed)) lost.current = body;
    if (outcome.kind === "sent") {
      // The person may write on while the message is on its way: only the text that was sent is cleared.
      setText((now) => (now === text ? "" : now));
      setSaid(t.compose.sent);
      onSent(outcome.value);
      field.current?.focus();
      return;
    }
    if (outcome.kind === "signedOut" && outcome.unconfirmed) { setAlert(t.compose.signedOutAfterUnknown); return; }
    if (outcome.kind === "signedOut") { setAlert(t.compose.signedOut); onSignedOut(); return; }
    // The text stays in the field in every other case, so nothing the person wrote is lost.
    const unclear = "unconfirmed" in outcome && outcome.unconfirmed === true;
    setAlert(unclear && outcome.kind === "refused" ? t.compose.refusedAfterUnknown
      : unclear && outcome.kind === "invalid" ? t.compose.invalidAfterUnknown
      : unclear && outcome.kind === "notFound" ? t.compose.notFoundAfterUnknown
      : t.compose[outcome.kind]);
    if (unclear || outcome.kind === "unknown") onUnclear();
  };

  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void send();
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void send();
  };

  return (
    <form onSubmit={onSubmit} noValidate className={styles.stack}>
      <TextArea ref={field} label={t.compose.label} hint={problem === undefined ? t.compose.hint : undefined} error={problem} value={text} rows={3}
        onChange={(event) => { setText(event.target.value); if (problem !== undefined) setProblem(undefined); }} onKeyDown={onKey} />
      <div className="acts">
        <Button type="submit" tone="primary" busy={busy} busyLabel={t.compose.sending}>{t.compose.send}</Button>
        <span className={styles.when} aria-hidden="true">{t.compose.count([...text].length)}</span>
      </div>
      <p role="status" className={said === "" ? styles.visuallyHidden : "note"}>{said}</p>
      {alert !== "" ? <p role="alert" className="note">{alert}</p> : null}
      {signInAgain ? <SignInAgain base={base} onHold={onHold} /> : null}
    </form>
  );
}

type NewConversationProps = {
  readonly id: string;
  readonly base: Base;
  readonly onHold: Hold;
  readonly call: Api;
  readonly people: People | null;
  readonly conversations: readonly Conversation[];
  readonly directory: Directory;
  readonly selfId: string | null;
  readonly onCancel: () => void;
  readonly onSignedOut: () => void;
  readonly onSending: (sending: boolean) => void;
  readonly onStarted: (conversation: Conversation, message: Message) => void;
};

function NewConversation({ id, base, call, people, conversations, directory, selfId, onCancel, onHold, onSignedOut, onSending, onStarted }: NewConversationProps) {
  const [signInAgain, setSignInAgain] = useState(false);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [title, setTitle] = useState("");
  /** The title a chosen group gave, while the person has not written their own. */
  const [groupName, setGroupName] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<{ readonly people?: string; readonly title?: string; readonly text?: string }>({});
  const [alert, setAlert] = useState("");
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => { search.current?.focus(); }, []);

  const everyone = useMemo(() => pickablePeople(directory, conversations, selfId), [directory, conversations, selfId]);
  const shown = everyone.filter((p) => matches(p, query));
  const groups: readonly CourseGroup[] = people?.kind === "ready" ? people.groups : [];

  const toggle = (ids: readonly string[], on: boolean, group: string | null = null) => {
    const next = new Set(chosen);
    for (const one of ids) if (on) next.add(one); else next.delete(one);
    setChosen(next);
    // A whole group makes a group conversation named after it, unless the person wrote a title.
    // Only from two recipients: with one, a title would make a group instead of the pair's conversation.
    if (on && group !== null && title === "" && next.size >= 2) { setTitle(group); setGroupName(group); }
    // Without the group its name goes too: with a title, one recipient would get a group instead of the pair's conversation.
    if (!on && groupName !== null && (group === groupName || next.size < 2)) { setTitle(""); setGroupName(null); }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setAlert("");
    const body = normalizeText(text);
    // An empty field is no title; a title of spaces only is refused like the server does.
    const groupTitle = title === "" ? null : title;
    const found: { people?: string; title?: string; text?: string } = {};
    if (chosen.size === 0) found.people = t.start.noneChosen;
    else if (chosen.size > MAX_OTHERS) found.people = t.start.tooMany;
    const titleIssue = groupTitle === null ? null : titleProblem(groupTitle);
    if (titleIssue !== null) found.title = titleIssue === "tooLong" ? t.start.titleTooLong : titleIssue === "badCharacter" ? t.start.titleBadCharacter : t.start.titleEmpty;
    const textIssue = textProblem(body);
    if (textIssue !== null) found.text = composeProblem[textIssue];
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    // The form closes with the answer, so its texts are read-only and it cannot be cancelled until then: nothing typed
    // meanwhile can be lost with it.
    setBusy(true);
    onSending(true);
    const outcome = await startConversation(call, { participantIds: [...chosen], title: groupTitle, body }, new Set(conversations.flatMap((c) => (c.lastMessage ? [c.lastMessage.messageId] : []))));
    setBusy(false);
    onSending(false);
    setSignInAgain(outcome.kind === "signedOut" && outcome.unconfirmed === true);
    if (outcome.kind === "sent") { onStarted(outcome.value.conversation, outcome.value.message); return; }
    if (outcome.kind === "signedOut" && outcome.unconfirmed) { setAlert(t.start.signedOutAfterUnknown); return; }
    if (outcome.kind === "signedOut") { onSignedOut(); return; }
    if (outcome.kind === "refused" && outcome.unconfirmed) { setAlert(t.start.refusedAfterUnknown); return; }
    if (outcome.kind === "invalid" && outcome.unconfirmed) { setAlert(t.start.invalidAfterUnknown); return; }
    if (outcome.kind === "notFound" && outcome.unconfirmed) { setAlert(t.start.notFoundAfterUnknown); return; }
    setAlert(outcome.kind === "notFound" ? t.start.notFound : outcome.kind === "tooMany" ? t.start.rateLimited : outcome.kind === "invalid" ? t.start.invalid : outcome.kind === "refused" ? t.start.refused : t.start.unknown);
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); onCancel(); }
  };

  return (
    <div id={id} onKeyDown={onKey}>
      <CalmGroup heading={<span className={styles.title}>{t.start.title}</span>} foldable={false} headingLevel={2}><div className={styles.stack}>
        <p className="note">{t.start.lede}</p>
        <form onSubmit={(event) => void submit(event)} noValidate className={styles.stack}>
          <TextField ref={search} type="search" label={t.start.search} hint={t.start.searchHint} value={query} onChange={(event) => setQuery(event.target.value)} />
          {people === null ? <p className="note" role="status">{t.start.peopleLoading}</p> : null}
          {people?.kind === "unavailable" ? <p className="note" role="status">{t.start.peopleUnavailable}</p> : null}
          <fieldset className={styles.stack} aria-describedby={problems.people === undefined ? undefined : `${id}-people`}>
            <legend>{t.start.people}</legend>
            {everyone.length === 0 ? <p className="note">{t.start.noPeople}</p> : shown.length === 0 ? <p className="note">{t.start.nobody}</p> : (
              <ul className={styles.people}>
                {shown.map((p) => (
                  <li key={p.id}>
                    <Checkbox label={p.name} hint={p.detail ?? undefined} checked={chosen.has(p.id)} onChange={(event) => toggle([p.id], event.target.checked)} />
                  </li>
                ))}
              </ul>
            )}
          </fieldset>
          {groups.length > 0 ? (
            <fieldset className={styles.stack}>
              <legend>{t.start.groups}</legend>
              <p className="note">{t.start.groupsHint}</p>
              <ul className={styles.people}>
                {groups.map((g) => (
                  <li key={g.key}>
                    <Checkbox label={g.label} hint={t.start.groupMembers(g.memberIds.length)} checked={g.memberIds.every((m) => chosen.has(m))}
                      onChange={(event) => toggle(g.memberIds, event.target.checked, g.label)} />
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : null}
          <p className="note" role="status">{t.start.chosen(chosen.size)}</p>
          {problems.people !== undefined ? <p id={`${id}-people`} className="note" role="alert">{problems.people}</p> : null}
          <TextField label={t.start.titleLabel} hint={problems.title === undefined ? t.start.titleHint : undefined} error={problems.title} value={title} maxLength={240} busy={busy}
            onChange={(event) => { setTitle(event.target.value); setGroupName(null); }} />
          <TextArea label={t.start.message} hint={problems.text === undefined ? t.start.messageHint : undefined} error={problems.text} value={text} rows={4} busy={busy}
            onChange={(event) => setText(event.target.value)} />
          <div className="acts">
            <Button type="submit" tone="primary" busy={busy} busyLabel={t.start.sending}>{t.start.submit}</Button>
            <Button type="button" tone="secondary" disabled={busy} onClick={onCancel}>{t.start.close}</Button>
          </div>
          {alert !== "" ? <p role="alert" className="note">{alert}</p> : null}
          {signInAgain ? <SignInAgain base={base} onHold={onHold} /> : null}
        </form>
      </div></CalmGroup>
    </div>
  );
}
