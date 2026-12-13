"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { FinalReview, type Stage } from "../osvrt";
import { ReaderSearch, ReaderToolRow, ReadingSettings, readingScope, useFocusMode, useReadingLook, useSearchShortcut, type SearchBlock } from "../alati";
import { okvirMessages as t } from "./messages.hr";
import type { SlotContext } from "./slots";

/**
 * The reading tools of the submitted work (P4): search, appearance and focus in the bar under the mast. The reading
 * look is put on the shell root as data attributes; the dialogs are mounted only while open.
 */
export function ReadingTools({ context }: { context: SlotContext }) {
  const { look, change } = useReadingLook();
  const { focus, toggle } = useFocusMode();
  const [open, setOpen] = useState<"none" | "search" | "settings">("none");
  const anchor = useRef<HTMLDivElement>(null);
  const blocks = useMemo<readonly SearchBlock[]>(
    () => context.chapters.flatMap((c) => c.paragraphs.map((p) => ({ id: p.id, title: c.title, text: p.text }))),
    [context.chapters],
  );
  useSearchShortcut(() => setOpen("search"));
  useEffect(() => {
    const on = () => setOpen("settings");
    window.addEventListener("okvir:reading-settings", on);
    return () => window.removeEventListener("okvir:reading-settings", on);
  }, []);
  useEffect(() => {
    const root = anchor.current?.closest<HTMLElement>("[data-okvir]");
    if (!root) return;
    const scope = readingScope(look);
    root.setAttribute("data-reading-theme", scope["data-reading-theme"]);
    root.setAttribute("data-reading-paper", scope["data-reading-paper"]);
    root.setAttribute("data-reading-sans", scope["data-reading-sans"]);
    root.style.setProperty("--reading-size", String(look.size / 100));
    if (focus) root.setAttribute("data-reading-focus", ""); else root.removeAttribute("data-reading-focus");
  }, [look, focus]);
  const pick = (id: string) => {
    setOpen("none");
    document.querySelector<HTMLElement>(`[data-paragraph="${CSS.escape(id)}"]`)?.scrollIntoView?.({ block: "center" });
  };
  return (
    <div ref={anchor} style={{ display: "contents" }}>
      <ReaderToolRow reading focus={focus} onSearch={() => setOpen("search")} onSettings={() => setOpen("settings")} onToggleFocus={toggle} />
      {open === "search" && <ReaderSearch blocks={blocks} onPick={(hit) => pick(hit.block)} onClose={() => setOpen("none")} />}
      {open === "settings" && <ReadingSettings look={look} onChange={change} onClose={() => setOpen("none")} />}
    </div>
  );
}

/**
 * The final review (P2). The server has no route to confirm a review yet, so `onPublish` is absent and the dialog
 * says so; the draft stays in this page only. Private notes of the margin are not wired here yet.
 */
export function ReviewHost({ context, student, title, close }: { context: SlotContext; student: string; title: string; close: () => void }) {
  const [draft, setDraft] = useState("");
  const [stage, setStage] = useState<Stage>("review");
  return (
    <FinalReview stage={stage} onStage={(next) => { if (next === "closed") close(); else setStage(next); }}
      student={student} teacher={t.teacherFallback} title={title} version={context.version ?? 0}
      readCount={context.readChapters ?? 0} chapterCount={context.chapters.length} notes={[]} draft={draft} onDraftChange={setDraft} published={null} />
  );
}
