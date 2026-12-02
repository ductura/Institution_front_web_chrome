"use client";

import { Button, Dialog, type SourceDraft, type SourceFormAction } from "@ductura/ui";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { citationRange, insertCitation } from "@/components/editor/citations/citation-document";
import { useLocalEditor, useLocalSignedOut } from "@/components/editor/LocalDocument";
import { QuickSource } from "@/components/editor/sources/quick-source/QuickSource";
import { createSourceLookup } from "@/components/editor/sources/quick-source/server-lookup";
import { documentSources } from "@/components/editor/sources/proofs/proof-sources";
import { SpellingHost } from "../spelling/SpellingHost";
import { ImportTextHost } from "../import-text/ImportTextHost";
import { HolesBanner } from "../praznine/HolesBanner";
import { ProofMarksHost } from "../proof-marks/ProofMarksHost";
import { TriggerPopover } from "@/components/editor/triggers/TriggerPopover";
import { dialogOffered, requestDialog } from "../../../../../../src/components/editor/commands/dialog-request";
import { requestWorkHistory, workHistoryOffered } from "../../../../../../src/components/editor/commands/work-history-event";
import { useSlashCommands } from "../slash-commands";
import { loadNotebook } from "../source-notebook/notebook";
import { CitationLabels } from "./CitationLabels";
import { NEW_SOURCE_REQUEST } from "./new-source-request";
import { readRecent, recentFirst, rememberRecent } from "./recent-sources";
import { addSourceAt,mentionSources, unsourcedCitationPlaces, type MentionNote } from "./mention-model";
import { sourcesMentionHr as t } from "./messages.hr";

/** Notes are read for the first sources only: a long bibliography must not start hundreds of requests (as the notebook). */
const MAX_NOTE_SOURCES = 30;

function deviceStore(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

type LocalEditor =ReturnType<typeof useLocalEditor>;
type Read = { key: string; sources: unknown[]; places: number[]; editable: boolean };
const NONE: Read = { key: "none", sources: [], places: [], editable: false };

function readOf(editor: LocalEditor): Read {
  if (!editor || editor.isDestroyed) return NONE;
  const sources = Array.isArray(editor.state.doc.attrs.sources) ? (editor.state.doc.attrs.sources as unknown[]) : [];
  const places = unsourcedCitationPlaces(editor.state.doc).map((p) => p.pos);
  return { key: JSON.stringify([sources, places, editor.isEditable]), sources, places, editable: editor.isEditable };
}

/** The sources, the "[izvor]" places and whether the sheet is editable, read again after every transaction. */
function useRead(editor: LocalEditor): Read {
  const last = useRef(NONE);
  return useSyncExternalStore(
    (notify) => {
      editor?.on("transaction", notify);
      return () => { if (!editor?.isDestroyed) editor?.off("transaction", notify); };
    },
    () => {
      const next = readOf(editor);
      if (next.key !== last.current.key) last.current = next;
      return last.current;
    },
    () => NONE,
  );
}

/**
 * The "@" and "/" menus of the editor with the sources of the work (E§2.2, PARITET E 2): "@" lists up to 8 sources
 * and their notes, "Dodaj novi izvor…" opens the quick source dialog, Umetni (toolbar) opens the same list.
 * ED-34 (P2-9): `/podrijetlo` (group Rad) opens the work's provenance page through `openOrigin`.
 */
export function SourcesMention({ documentId, openOrigin, assignmentId }: { documentId: string; openOrigin?: () => void; assignmentId?: string }) {
  // ED-14: "Brzi izvor" asks the server (`sources.lookup.post`); only the identifier is sent.
  const lookup = useMemo(() => createSourceLookup(), []);
  const editor = useLocalEditor();
  const signedOut = useLocalSignedOut();
  const [notes, setNotes] = useState<readonly MentionNote[]>([]);
  const [quick, setQuick] = useState<{ author: string; identifier?: string } | null>(null);
  const [problem, setProblem] = useState<"addFailed" | "limit" | null>(null);

  const offered = useSlashCommands(editor);
  const read = useRead(editor);
  const sources = read.sources;
  const ids = useMemo(() => documentSources({ attrs: { sources } }), [sources]);
  const idsKey = JSON.stringify(ids);

  useEffect(() => {
    if (signedOut || ids.length === 0) { setNotes([]); return; }
    const controller = new AbortController();
    void loadNotebook(documentId, ids.slice(0, MAX_NOTE_SOURCES), controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      // A failed or signed-out read leaves the menu without notes; the sources themselves are still there.
      setNotes(result.kind === "ready" ? result.entries.map((e) => ({
        sourceId: e.source.id, id: e.id, page: e.page, text: e.note ?? e.quote ?? "" })) : []);
    }, () => { if (!controller.signal.aborted) setNotes([]); });
    return () => controller.abort();
    // `ids` is read through its key: the same sources must not read the notes again.
  }, [documentId, idsKey, signedOut]); // eslint-disable-line react-hooks/exhaustive-deps

  // ED-92: Umetni and the palette ask for this dialog ("Novi izvor"); only a sheet that can be written takes it.
  const writable = !signedOut && !!editor && read.editable;
  useEffect(() => {
    if (!writable) return;
    const take = (event: Event) => {
      event.preventDefault();
      const identifier = (event as CustomEvent<{ identifier?: string } | null>).detail?.identifier;
      setQuick(identifier ? { author: "", identifier } : { author: "" });
    };
    document.addEventListener(NEW_SOURCE_REQUEST, take);
    return () => document.removeEventListener(NEW_SOURCE_REQUEST, take);
  }, [writable]);

  const [recent, setRecent] = useState<readonly string[]>(() => readRecent(deviceStore(), documentId));
  const items = useMemo(() => recentFirst(mentionSources(sources, notes), recent), [sources, notes, recent]);
  if (signedOut || !editor) return null;

  const write = (draft: SourceDraft, action: SourceFormAction) => {
    setQuick(null);
    if (editor.isDestroyed || !editor.isEditable) return setProblem("addFailed");
    const outcome = addSourceAt(editor.view, draft, crypto.randomUUID(), action === "cite");
    setProblem(outcome === "ok" ? null : outcome === "limit" ? "limit" : "addFailed");
    editor.commands.focus();
  };
  const actions = {
    cite: (sourceId: string, page: string) => {
      const range = citationRange(editor.state);
      const tr = range && insertCitation(editor.state, range, sourceId, page);
      if (!tr) return setProblem("addFailed");
      editor.view.dispatch(tr);
      setRecent(rememberRecent(deviceStore(), documentId, sourceId));
      setProblem(null);
    },
    addSource: (author: string) => setQuick({ author }),
    // ED-46 (P2-18): "/fusnota" and "/ref" come from the toolbar's Umetni dialogs (slash-commands).
    // ED-CIJELI (prototype "/fakultet", "/sastavnice"): both open the work's rules dialog while a host offers it.
    commands: { ...offered, ...(openOrigin ? { podrijetlo: openOrigin } : {}),
      ...(dialogOffered("rules") ? { fakultet: () => { requestDialog("rules"); }, sastavnice: () => { requestDialog("rules"); } } : {}),
      // ED-CIJELI (prototype "/predaje"): the comparison of two submissions is in "Povijest i usporedba" (#1418), so the command opens it.
      ...(workHistoryOffered() ? { predaje: () => { requestWorkHistory(); } } : {}) },
  };

  return <>
    <CitationLabels editor={editor} assignmentId={assignmentId} />
    {/* ED-CIJELI: the spelling check (Prikaz > Pravopis) lives with the open work, like the "@" menu. */}
    <SpellingHost workId={documentId} />
    <ImportTextHost workId={documentId} />
    <HolesBanner />
    {assignmentId ? <ProofMarksHost assignmentId={assignmentId} /> : null}
    <TriggerPopover editor={editor} sources={items} actions={actions} />
    {/* ED-CIJELI: no "Navod" button and no counter inside the sheet (the prototype has none there): Navod is in Umetni and
        "@", the count and "Pokaži" are in the Literatura card (LiteratureList). Only a failed write is said here. */}
    {problem && <p role="alert">{t[problem]}</p>}
    {/* Under <body>, not in the sheet: the white sheet sets its own ink but no raised surface (tokens.test.ts),
        so a dialog inside it would put the sheet's dark ink on the theme's dark dialog. */}
    {createPortal(<Dialog open={quick !== null} title={t.quickTitle} onClose={() => setQuick(null)}>
      {quick && <QuickSource allowCite disabled={!read.editable} lookup={lookup} onClose={() => setQuick(null)} onSubmit={write} initialIdentifier={quick.identifier} />}
    </Dialog>, document.body)}
  </>;
}
