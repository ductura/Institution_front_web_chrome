"use client";

import { Button, Details, TextArea } from "@ductura/ui";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { deviceOwner } from "@/client/device-forget";
import { readWorkMessages, sendWorkMessage, settleShownMessages, type WorkMessage } from "@/client/work-messages";
import { zagrebParts } from "@/components/summary/zagreb-time";

import { useMentorRead, type MentorAccess } from "../milestones/useMentorRead";
import { workMessagesHr as t } from "./messages.hr";
import { useReportGroupCount } from "../../layout-prefs/panel-counts";
import { freshMessageIds, readMessagesSeen, writeMessagesSeen } from "./seen";
import styles from "./WorkMessages.module.css";

const VISIBLE = 6;

export function WorkMessages({ role, ...access }: MentorAccess & { role: WorkMessage["senderRole"] }) {
  const { data, setData, status, retry } = useMentorRead(readWorkMessages, access);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  /** Texts whose answer was lost and that no list has shown since. */
  const lost = useRef(new Set<string>());
  const messages = data?.messages ?? [];
  // ED-CIJELI D12: what the other side wrote after this reader last opened the list; read once per mount.
  const [seenAt] = useState(() => readMessagesSeen(access.documentId, role));
  const [owner] = useState(() => deviceOwner());
  const fresh = useMemo(() => freshMessageIds(messages, role, seenAt), [messages, role, seenAt]);

  // ED-CIJELI D12: the count beside the Mentor tab (prototype radBadge); leaves with the list.
  useReportGroupCount("work", fresh.size);

  // Lost before this panel was opened again: once the list shows it, the same text is a new message.
  useEffect(() => { if (data) settleShownMessages(access.documentId, data.messages, role); }, [data, access.documentId, role]);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current || !access.current()) return;
    const text = draft.trim();
    if (!text) { setError(t.blank); return; }
    if ([...text].length > 2000) { setError(t.tooLong); return; }
    inFlight.current = true;
    setSending(true);
    setError(undefined);
    const result = await sendWorkMessage(access.documentId, text, undefined, messages).catch(() => null);
    // Not known whether it was written: a 5xx or no answer, or a refusal after an earlier attempt like that.
    const unknown = !result || (!result.ok && (result.unconfirmed === true || result.status === 0 || result.status >= 500));
    if (unknown) lost.current.add(text);
    else if (result.ok) lost.current.delete(text);
    // The list says whether a lost message was written; if it cannot be read, the next press repeats the same message.
    const list = lost.current.size > 0 && result?.status !== 401 && access.current() ? await readWorkMessages(access.documentId).catch(() => null) : null;
    inFlight.current = false;
    if (!access.current()) return;
    setSending(false);
    const settled = list?.ok ? settleShownMessages(access.documentId, list.body.messages, role) : [];
    for (const one of settled) lost.current.delete(one);
    if (result?.ok) {
      const saved = result.body;
      setData((now) => now && { messages: now.messages.some(({ id }) => id === saved.id) ? now.messages : [...now.messages, saved] });
      setDraft("");
    } else if (result?.status === 401) {
      access.onSessionEnd();
    } else if (settled.includes(text)) {
      // It was sent and the list shows it: left in the field, the next press would write it again. A text changed since stays.
      setDraft((now) => (now.trim() === text ? "" : now));
    } else {
      setError(!unknown && (result.status === 422 || result.status === 413) ? t.rejected : t.failed);
    }
    if (list?.ok) setData(list.body);
  };

  // ED-CIJELI D12 (mentor2.js det(..., !!nNew)): the section opens by itself once when there is something new; the reader's own toggling wins after that.
  const [open, setOpen] = useState(false);
  const autoOpened = useRef(false);
  useEffect(() => {
    if (fresh.size > 0 && !autoOpened.current) { autoOpened.current = true; setOpen(true); }
  }, [fresh]);

  // The right panel keeps a closed tab mounted under a `hidden` panel: the section may be open there without anyone seeing it.
  // Only when the section is open and its panel is shown, the messages count as read (also when the tab is opened later).
  // The <details> element itself, taken from its toggle event (Details of @ductura/ui does not pass a ref).
  const [element, setElement] = useState<HTMLDetailsElement | null>(null);
  const [panelShown, setPanelShown] = useState(true);
  useEffect(() => {
    const panel = element?.closest('[role="tabpanel"]');
    if (!open || !element || !panel) return undefined;
    const update = () => setPanelShown(element.closest("[hidden]") === null);
    update();
    const watcher = new MutationObserver(update);
    watcher.observe(panel, { attributes: true, attributeFilter: ["hidden"] });
    return () => watcher.disconnect();
  }, [open, element]);
  useEffect(() => {
    if (open && panelShown && element !== null && element.closest("[hidden]") === null && deviceOwner() === owner) writeMessagesSeen(access.documentId, role, Date.now());
  }, [open, panelShown, element, access.documentId, role, owner]);

  return <Details summary={(data ? t.count.replace("{total}", String(messages.length)) : t.heading) + (fresh.size > 0 ? ` (${fresh.size} ${t.fresh})` : "")}
    open={open}
    onToggle={(event) => { setElement(event.currentTarget); setOpen(event.currentTarget.open); }}>
    {status === "loading" && <p role="status">{t.loading}</p>}
    {(status === "unavailable" || status === "notFound") && <p role="alert">{t.unavailable}</p>}
    {status === "unavailable" && <Button tone="quiet" onClick={retry}>{t.retry}</Button>}
    {status === "ready" && <>
      {messages.length === 0 ? <p>{t.empty}</p> : <ol className={styles.list}>
        {messages.slice(-VISIBLE).map((message) => {
          const parts = zagrebParts(message.createdAt);
          return <li key={message.id}>
            <strong>{t.sender[message.senderRole]}</strong>{fresh.has(message.id) && <> <mark>{t.fresh}</mark></>}
            {parts && <>, <time dateTime={message.createdAt}>{parts.date} {parts.time}</time></>}
            <p>{message.text}</p>
          </li>;
        })}
      </ol>}
      {messages.length > VISIBLE && <p>{t.shown.replace("{shown}", String(VISIBLE)).replace("{total}", String(messages.length))}</p>}
      <form onSubmit={(event) => void send(event)} className={styles.form}>
        <TextArea rows={2} label={t.label[role]} value={draft} error={error} busy={sending}
          onChange={(event) => { setDraft(event.target.value); setError(undefined); }} />
        <Button type="submit" disabled={sending}>{sending ? t.sending : t.send}</Button>
      </form>
    </>}
  </Details>;
}
