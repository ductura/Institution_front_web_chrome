"use client";

// PORUKE-WEB (poruke-u-obavijestima): the conversations of the signed-in person, reached from the bell. The list of
// their own conversations, the messages of one with a field to write, and a new conversation with recipients of their
// own institution (any role) or, for a teacher, a whole group of a course. Everything goes through src/client/messages.ts
// (the contract of PORUKE-SRV); who may read and write is the server's (C-23), so a refusal is shown as it is.
import { Button, Checkbox, ListRow, ListRows, PageFrame, PageState, SectionPanel, Tag, TextArea, TextField } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { createApi, goToSignIn } from "@/client/api";
import {
  markConversationRead, MAX_OTHERS, normalizeText, readConversations, readMessages, sendMessage, startConversation, textProblem, titleProblem,
  type Conversation, type Message, type MessagePage,
} from "@/client/messages";

import { appHref } from "../../../../../src/components/index.ts";
import { routerPath, type Base } from "../../bases";
import { routeOf } from "../../routes";
import { visiblePoll } from "../shared/visible-poll";
import { useHost } from "../context";
import { porukeMessages as t } from "./messages.hr";
import {
  chronological, conversationName, EMPTY_DIRECTORY, matches, mergeConversations, nameOf, pickablePeople, selfIdOf, stampOf,
  type CourseGroup, type Directory,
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

export function MessagesView({ base, role, call, conversationId, go, onSignedOut }: MessagesViewProps) {
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [known, setKnown] = useState<string | null>(null);
  const [people, setPeople] = useState<People | null>(null);
  const [starting, setStarting] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const alive = useRef(true);
  const lastAnswer = useRef("");

  const refreshList = useCallback(async (): Promise<boolean> => {
    const read = await readConversations(call);
    if (!alive.current) return false;
    if (read.kind === "signedOut") { onSignedOut(); return false; }
    const answer = JSON.stringify(read);
    const changed = answer !== lastAnswer.current;
    lastAnswer.current = answer;
    setList((now) => {
      if (read.kind !== "ok") return now.kind === "ready" ? now : { kind: "unavailable" };
      // Older pages the person asked for stay; the first page brings what changed at the top.
      const kept = now.kind === "ready" ? now.conversations : [];
      return { kind: "ready", conversations: mergeConversations(kept, read.page.conversations), nextBefore: now.kind === "ready" && kept.length > read.page.conversations.length ? now.nextBefore : read.page.nextBefore };
    });
    return changed;
  }, [call, onSignedOut]);

  const loadOlder = useCallback(async () => {
    if (list.kind !== "ready" || list.nextBefore === null) return;
    const read = await readConversations(call, list.nextBefore);
    if (!alive.current) return;
    if (read.kind === "signedOut") { onSignedOut(); return; }
    if (read.kind !== "ok") return;
    setList((now) => (now.kind === "ready" ? { kind: "ready", conversations: mergeConversations(now.conversations, read.page.conversations), nextBefore: read.page.nextBefore } : now));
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
    setStarting(false);
    opener.current?.focus();
  };

  return (
    <PageFrame title={t.title} lede={t.lede} align="start">
      <div className="acts">
        <Button ref={opener} tone="primary" aria-expanded={starting} aria-controls="novi-razgovor" onClick={() => setStarting((now) => !now)}>{t.start.open}</Button>
      </div>
      {starting ? (
        <NewConversation id="novi-razgovor" call={call} people={people} conversations={conversations} selfId={selfId} directory={directory}
          onCancel={closeStart} onSignedOut={onSignedOut} onUnknown={() => void refreshList()}
          onStarted={(conversation, message) => {
            learn(message.senderId);
            setStarting(false);
            void refreshList();
            go(conversationPath(conversation.conversationId));
          }} />
      ) : null}
      <div className={styles.layout} data-open={conversationId !== null ? "true" : "false"}>
        <div className={`${styles.stack} ${styles.list}`}>
          <SectionPanel title={t.listLabel}>
            {list.kind === "loading" ? <PageState kind="loading" label={t.loading} />
              : list.kind === "unavailable" ? <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={() => { setList({ kind: "loading" }); void refreshList(); }} />
              : list.conversations.length === 0 ? <PageState kind="empty" text={t.empty} />
              : (
                <>
                  <ListRows label={t.listLabel}>
                    {list.conversations.map((c) => {
                      const name = conversationName(c, directory, selfId);
                      const current = c.conversationId.toLowerCase() === conversationId;
                      return (
                        <ListRow key={c.conversationId}
                          name={<a href={appHref(base, conversationPath(c.conversationId))} aria-current={current ? "page" : undefined}>{name}</a>}
                          meta={c.lastMessage === null ? t.noMessages : `${nameOf(c.lastMessage.senderId, directory, selfId)}: ${preview(c.lastMessage.body)} · ${stampOf(c.lastMessage.createdAt)}`}
                          status={c.unreadCount > 0 ? <Tag>{t.unread(c.unreadCount)}</Tag> : c.kind === "group" ? <Tag>{t.group}</Tag> : undefined} />
                      );
                    })}
                  </ListRows>
                  {list.nextBefore !== null ? <div className="acts"><Button tone="secondary" onClick={() => void loadOlder()}>{t.more}</Button></div> : null}
                </>
              )}
          </SectionPanel>
        </div>
        <div className={styles.stack}>
          {conversationId === null ? (
            <p className="note">{t.thread.choose}</p>
          ) : (
            <Thread key={conversationId} base={base} call={call} conversationId={conversationId} conversation={open} directory={directory} selfId={selfId}
              onLearnSelf={learn} onChanged={() => void refreshList()} onSignedOut={onSignedOut} />
          )}
        </div>
      </div>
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
  | { readonly kind: "ready"; readonly messages: readonly Message[]; readonly older: string | null; readonly away: NonNullable<MessagePage["awayNotices"]> }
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
  readonly onSignedOut: () => void;
};

function Thread({ base, call, conversationId, conversation, directory, selfId, onLearnSelf, onChanged, onSignedOut }: ThreadProps) {
  const [state, setState] = useState<ThreadState>({ kind: "loading" });
  const alive = useRef(true);
  const marked = useRef<string | null>(null);
  const lastAnswer = useRef("");

  const refresh = useCallback(async (): Promise<boolean> => {
    const read = await readMessages(call, conversationId);
    if (!alive.current) return false;
    if (read.kind === "signedOut") { onSignedOut(); return false; }
    const answer = JSON.stringify(read);
    const changed = answer !== lastAnswer.current;
    lastAnswer.current = answer;
    setState((now) => {
      if (read.kind === "notFound") return { kind: "notFound" };
      if (read.kind !== "ok") return now.kind === "ready" ? now : { kind: "unavailable" };
      const kept = now.kind === "ready" ? now.messages : [];
      return { kind: "ready", messages: chronological(kept, read.page.messages), older: now.kind === "ready" ? now.older : read.page.nextBefore, away: read.page.awayNotices ?? [] };
    });
    return changed;
  }, [call, conversationId, onSignedOut]);

  useEffect(() => {
    alive.current = true;
    void refresh();
    const poll = visiblePoll({ read: refresh, baseMs: THREAD_POLL_MS, maxMs: POLL_MAX_MS });
    return () => { alive.current = false; poll.stop(); };
  }, [refresh]);

  // Reading the conversation marks it read up to its newest message (and its notifications in the bell), once per newest message.
  const newest = state.kind === "ready" ? state.messages[state.messages.length - 1] ?? null : null;
  useEffect(() => {
    if (newest === null || marked.current === newest.messageId || document.hidden) return;
    marked.current = newest.messageId;
    void markConversationRead(call, conversationId).then((mark) => {
      if (mark.kind === "signedOut") onSignedOut();
      else if (mark.kind === "marked" && (conversation?.unreadCount ?? 0) > 0) onChanged();
    });
  }, [newest, call, conversationId, conversation, onChanged, onSignedOut]);

  const loadOlder = async () => {
    if (state.kind !== "ready" || state.older === null) return;
    const read = await readMessages(call, conversationId, state.older);
    if (!alive.current) return;
    if (read.kind === "signedOut") { onSignedOut(); return; }
    if (read.kind !== "ok") return;
    setState((now) => (now.kind === "ready" ? { ...now, messages: chronological(now.messages, read.page.messages), older: read.page.nextBefore } : now));
  };

  const title = conversation === null ? t.title : conversationName(conversation, directory, selfId);
  const now = Date.now();
  return (
    <SectionPanel title={title}>
      <a className={styles.backLink} href={appHref(base, MESSAGES_PATH)}>{t.thread.back}</a>
      {conversation !== null && conversation.kind === "group" ? <p className="note">{t.members(conversation.memberIds.length)}</p> : null}
      {state.kind === "loading" ? <PageState kind="loading" label={t.thread.loading} />
        : state.kind === "notFound" ? <p className="note" role="status">{t.thread.notFound}</p>
        : state.kind === "unavailable" ? <PageState kind="error" text={t.thread.unavailable} retryLabel={t.retry} onRetry={() => { setState({ kind: "loading" }); void refresh(); }} />
        : (
          <>
            {state.older !== null ? <div className="acts"><Button tone="secondary" onClick={() => void loadOlder()}>{t.thread.older}</Button></div> : null}
            {state.messages.length === 0 ? <p className="note">{t.thread.empty}</p> : (
              <ol className={styles.messages} role="log" aria-label={t.thread.label}>
                {state.messages.map((m) => (
                  <li key={m.messageId} className={styles.message}>
                    <span className={styles.who}>
                      <strong>{nameOf(m.senderId, directory, selfId)}</strong>
                      <time className={styles.when} dateTime={m.createdAt}>{stampOf(m.createdAt)}</time>
                    </span>
                    <p className={styles.body}>{m.body}</p>
                  </li>
                ))}
              </ol>
            )}
            {state.away.filter((a) => Date.parse(a.endsAt) > now && a.userId.toLowerCase() !== selfId).map((a) => (
              <p key={a.messageId} className="note">{t.thread.away(nameOf(a.userId, directory, selfId), stampOf(a.endsAt))}</p>
            ))}
            <Compose call={call} conversationId={conversationId} onSignedOut={onSignedOut} onUnknown={() => { void refresh(); onChanged(); }}
              onSent={(message) => {
                onLearnSelf(message.senderId);
                marked.current = message.messageId;
                setState((s) => (s.kind === "ready" ? { ...s, messages: chronological(s.messages, [message]) } : s));
                onChanged();
              }} />
          </>
        )}
    </SectionPanel>
  );
}

const composeProblem = { empty: t.compose.empty, tooLong: t.compose.tooLong, badCharacter: t.compose.badCharacter } as const;

function Compose({ call, conversationId, onSent, onUnknown, onSignedOut }: { call: Api; conversationId: string; onSent: (message: Message) => void; onUnknown: () => void; onSignedOut: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [said, setSaid] = useState("");
  const [alert, setAlert] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);

  const send = async () => {
    if (busy) return;
    const body = normalizeText(text);
    const local = textProblem(body);
    setSaid("");
    setAlert("");
    if (local !== null) { setProblem(composeProblem[local]); field.current?.focus(); return; }
    setProblem(undefined);
    setBusy(true);
    const outcome = await sendMessage(call, conversationId, body);
    setBusy(false);
    if (outcome.kind === "sent") {
      setText("");
      setSaid(t.compose.sent);
      onSent(outcome.value);
      field.current?.focus();
      return;
    }
    if (outcome.kind === "signedOut") { setAlert(t.compose.signedOut); onSignedOut(); return; }
    // The text stays in the field in every other case, so nothing the person wrote is lost.
    setAlert(t.compose[outcome.kind]);
    // The message may have been written: the thread is read again, so the person sees it before sending twice.
    if (outcome.kind === "unknown") onUnknown();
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
    </form>
  );
}

type NewConversationProps = {
  readonly id: string;
  readonly call: Api;
  readonly people: People | null;
  readonly conversations: readonly Conversation[];
  readonly directory: Directory;
  readonly selfId: string | null;
  readonly onCancel: () => void;
  readonly onSignedOut: () => void;
  readonly onUnknown: () => void;
  readonly onStarted: (conversation: Conversation, message: Message) => void;
};

function NewConversation({ id, call, people, conversations, directory, selfId, onCancel, onSignedOut, onUnknown, onStarted }: NewConversationProps) {
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<{ readonly people?: string; readonly title?: string; readonly text?: string }>({});
  const [alert, setAlert] = useState("");
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => { search.current?.focus(); }, []);

  const everyone = useMemo(() => pickablePeople(directory, conversations, selfId), [directory, conversations, selfId]);
  const shown = everyone.filter((p) => matches(p, query));
  const groups: readonly CourseGroup[] = people?.kind === "ready" ? people.groups : [];

  const toggle = (ids: readonly string[], on: boolean) => setChosen((now) => {
    const next = new Set(now);
    for (const one of ids) if (on) next.add(one); else next.delete(one);
    return next;
  });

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
    setBusy(true);
    const outcome = await startConversation(call, { participantIds: [...chosen], title: groupTitle, body });
    setBusy(false);
    if (outcome.kind === "sent") { onStarted(outcome.value.conversation, outcome.value.message); return; }
    if (outcome.kind === "signedOut") { onSignedOut(); return; }
    setAlert(outcome.kind === "notFound" ? t.start.notFound : outcome.kind === "tooMany" ? t.start.rateLimited : outcome.kind === "invalid" ? t.start.invalid : outcome.kind === "refused" ? t.start.refused : t.start.unknown);
    // The conversation may have been started: the list is read again, so the person sees it before trying twice.
    if (outcome.kind === "unknown") onUnknown();
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); onCancel(); }
  };

  return (
    <div id={id} onKeyDown={onKey}>
      <SectionPanel title={t.start.title}>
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
                      onChange={(event) => {
                        toggle(g.memberIds, event.target.checked);
                        // A whole group makes a group conversation named after it, unless the person wrote a title.
                        if (event.target.checked && title === "") setTitle(g.label);
                      }} />
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : null}
          <p className="note" role="status">{t.start.chosen(chosen.size)}</p>
          {problems.people !== undefined ? <p id={`${id}-people`} className="note" role="alert">{problems.people}</p> : null}
          <TextField label={t.start.titleLabel} hint={problems.title === undefined ? t.start.titleHint : undefined} error={problems.title} value={title} maxLength={240}
            onChange={(event) => setTitle(event.target.value)} />
          <TextArea label={t.start.message} hint={problems.text === undefined ? t.start.messageHint : undefined} error={problems.text} value={text} rows={4}
            onChange={(event) => setText(event.target.value)} />
          <div className="acts">
            <Button type="submit" tone="primary" busy={busy} busyLabel={t.start.sending}>{t.start.submit}</Button>
            <Button type="button" tone="secondary" onClick={onCancel}>{t.start.close}</Button>
          </div>
          {alert !== "" ? <p role="alert" className="note">{alert}</p> : null}
        </form>
      </SectionPanel>
    </div>
  );
}
