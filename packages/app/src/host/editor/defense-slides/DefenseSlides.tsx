"use client";

// LM-N9-WEB: "Nacrt slajdova", under "Kostur za obranu". Composed in the browser on request and only shown and
// copied: nothing is stored or sent, and the work is not changed.
import { ActionRow, Button } from "@ductura/ui";
import { useState } from "react";

import { EMPTY_THREAD, parseThread } from "../left/left-model";
import { useDeviceValue } from "../left/use-left";
import type { DefenseNode } from "../mentor/defense-model";

import { defenseSlidesHr as t } from "./messages.hr";
import { slidesDraftOf, slidesOutline, type SlidesDraft } from "./model";

export function DefenseSlides({ workId, doc, onCopy, newId = () => crypto.randomUUID() }: {
  workId: string;
  doc: () => DefenseNode | null;
  onCopy?: ((text: string) => Promise<boolean>) | undefined;
  newId?: () => string;
}) {
  const [thread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  const [draft, setDraft] = useState<SlidesDraft | "failed" | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  const make = () => {
    const now = doc();
    if (now === null) return;
    setCopied(null);
    try {
      setDraft(slidesDraftOf(now, thread.question, newId));
    } catch {
      setDraft("failed");
    }
  };
  const copy = async (text: string) => setCopied(await (onCopy?.(text) ?? Promise.resolve(false)).catch(() => false));
  const ready = draft === null || draft === "failed" ? null : draft;
  // Title slide, hypotheses, limits and thanks are the frame; an agenda is there only when there are chapters.
  const hasChapters = ready?.document.slides.some((s) => s.blocks.some((b) => b.type === "heading" && b.text === t.agenda)) ?? false;

  return (
    <section data-defense-slides="" aria-label={t.title}>
      <h3>{t.title}</h3>
      <p>{t.intro}</p>
      <Button size="dense" tone="quiet" onClick={make}>{ready === null ? t.make : t.remake}</Button>
      {draft === "failed" && <p role="alert">{t.failed}</p>}
      {ready !== null && (
        <>
          {!hasChapters && <p role="status">{t.noChapters}</p>}
          {ready.shortened > 0 && <p role="status">{t.shortened.replace("{n}", String(ready.shortened))}</p>}
          {ready.omitted > 0 && <p role="status">{t.omitted.replace("{n}", String(ready.omitted))}</p>}
          <ol aria-label={t.list}>
            {ready.document.slides.map((s) => (
              <li key={s.id}>
                {s.blocks.map((b) => {
                  if (b.type === "list") return <ul key={b.id}>{b.items.map((item, i) => <li key={i}>{item}</li>)}</ul>;
                  if (b.type === "image") return null;
                  return b.slot === "title" ? <strong key={b.id}>{b.text}</strong> : <p key={b.id}>{b.text}</p>;
                })}
                {s.notes !== undefined && <p><em>{t.notes}:</em> {s.notes}</p>}
              </li>
            ))}
          </ol>
          {onCopy && <ActionRow><Button size="dense" tone="secondary" onClick={() => void copy(slidesOutline(ready.document))}>{t.copy}</Button></ActionRow>}
          {copied === true && <p role="status">{t.copied}</p>}
          {copied === false && <p role="alert">{t.copyFailed}</p>}
        </>
      )}
    </section>
  );
}
