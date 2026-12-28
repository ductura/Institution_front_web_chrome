"use client";

// IDE-A10: what the student wrote down about a source (why it was taken, where it is used), shown while citing it.
import { useEffect, useState } from "react";

import { readSourceNotes, type SourceNotesRead } from "@/client/source-notebook";
import { Muted } from "../rules/RuleRows";
import { sourcesMentionHr } from "./messages.hr";

const t = sourcesMentionHr.citeWindow;
const SHOWN = 3;

type Props = { readonly documentId: string; readonly sourceId: string };

export function ChosenNotes(props: Props) {
  // A source id can recur in another work. Drop the old notes before the next request starts.
  return props.documentId === "" ? null : <Notes key={JSON.stringify([props.documentId, props.sourceId])} {...props} />;
}

function Notes({ documentId, sourceId }: Props) {
  const [read, setRead] = useState<SourceNotesRead | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void readSourceNotes(documentId, sourceId, controller.signal).then((result) => { if (!controller.signal.aborted) setRead(result); });
    return () => controller.abort();
  }, [documentId, sourceId]);

  if (read?.kind === "unavailable") return <Muted>{t.notesUnavailable}</Muted>;
  if (read?.kind !== "ready") return null;
  // The student's own words come before the quotes.
  const notes = read.notes.map((n) => ({ id: n.id, page: n.page?.trim(), own: n.note?.trim(), quote: n.quote?.trim() }))
    .filter((n) => n.own || n.quote).sort((a, b) => Number(!a.own) - Number(!b.own));
  if (notes.length === 0) return null;
  return <section aria-label={t.notes} data-cite-notes="">
    <h3>{t.notes}</h3>
    {notes.slice(0, SHOWN).map((n) => <p key={n.id}>{n.page ? `${t.notePage(n.page)}: ` : ""}{n.own || `„${n.quote}”`}</p>)}
    {notes.length > SHOWN && <Muted>{t.notesMore(notes.length - SHOWN)}</Muted>}
  </section>;
}
