"use client";

import { Button, Dialog, type SourceDraft, type SourceFormAction } from "@ductura/ui";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { citationRange, insertCitation } from "@/components/editor/citations/citation-document";
import { useLocalEditor, useLocalSignedOut } from "@/components/editor/LocalDocument";
import { useEditorRead } from "@/components/editor/use-editor-read";
import { QuickSource } from "@/components/editor/sources/quick-source/QuickSource";
import { createSourceLookup, createSourceSearch } from "@/components/editor/sources/quick-source/server-lookup";
import { documentSources } from "@/components/editor/sources/proofs/proof-sources";
import { ClaimSearchLinks } from "../claim-source/ClaimSearchLinks";
import { claimSourceHr } from "../claim-source/messages.hr";
import { ImportTextHost } from "../import-text/ImportTextHost";
import { readLocally } from "../quick-citation/read-entry";
import { ProofMarksHost } from "../proof-marks/ProofMarksHost";
import { TriggerPopover } from "@/components/editor/triggers/TriggerPopover";
import { mentionCommands, offerWorkOrigin } from "./mention-commands";
import { useSlashCommands } from "../slash-commands";
import { loadNotebook } from "../source-notebook/notebook";
import { noteWorkDocument } from "../citation-styles/use-institution-style";
import { CitationLabels } from "./CitationLabels";
import { CiteDialog } from "./CiteDialog";
import { announceSource, NEW_SOURCE_REQUEST, type NewSourcePrefill } from "./new-source-request";
import { readRecent, recentFirst, rememberRecent } from "./recent-sources";
import { addSourceAt, canCiteAfterSelection, mentionSources, unsourcedCitationPlaces, type MentionNote } from "./mention-model";
import { sourcesMentionHr as t } from "./messages.hr";
import { firstField } from "@/components/editor/ogl-modal/first-field";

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

const sameRead = (a: Read, b: Read) => a.key === b.key;
const readOfOpen = (editor: NonNullable<LocalEditor>): Read => readOf(editor);

/** The sources, the "[izvor]" places and whether the sheet is editable: the text read again once typing pauses. */
function useRead(editor: LocalEditor): Read {
  return useEditorRead(editor, readOfOpen, NONE, sameRead);
}
/**
 * The "@" and "/" menus of the editor with the sources of the work (E§2.2, PARITET E 2): "@" lists up to 8 sources
 * and their notes, "Dodaj novi izvor…" opens the quick source dialog, Umetni (toolbar) opens the same list.
 * ED-34 (P2-9): `/podrijetlo` (group Rad) opens the work's provenance page through `openOrigin`.
 */
export function SourcesMention({ documentId, openOrigin, assignmentId }: { documentId: string; openOrigin?: () => void; assignmentId?: string }) {
  // ED-14: "Brzi izvor" asks the server (`sources.lookup.post`); only the identifier is sent.
  const lookup = useMemo(() => createSourceLookup(), []);
  useEffect(() => { if (assignmentId !== undefined) noteWorkDocument(assignmentId, documentId); }, [assignmentId, documentId]);
  const search = useMemo(() => createSourceSearch(), []);
  const editor = useLocalEditor();
  const signedOut = useLocalSignedOut();
  const [notes, setNotes] = useState<readonly MentionNote[]>([]);
  const [quick, setQuick] = useState<{ author: string; identifier?: string; prefill?: NewSourcePrefill; claim?: boolean } | null>(null);
  // LM-N4-WEB: what stands in the search field now, so the Hrčak and CROSBI links follow the student's edits.
  const [claimText, setClaimText] = useState("");
  const [problem, setProblem] = useState<"addFailed" | "limit" | null>(null);

  // WorkEditorPage passes an inline callback. Keep it current without revoking an
  // open palette on every render of the same work.
  const origin = useRef(openOrigin);
  useLayoutEffect(() => { origin.current = openOrigin; }, [openOrigin]);
  const hasOrigin = !!openOrigin && !signedOut;
  useLayoutEffect(() => {
    if (!editor || !hasOrigin) return;
    return offerWorkOrigin(editor, () => { if (!editor.isDestroyed) origin.current?.(); });
  }, [editor, documentId, assignmentId, hasOrigin]);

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
      const detail = (event as CustomEvent<{ identifier?: string; prefill?: NewSourcePrefill; claim?: string } | null>).detail;
      if (detail?.claim) {
        setClaimText(detail.claim);
        return setQuick({ author: "", identifier: detail.claim, claim: true });
      }
      const identifier = detail?.identifier;
      setQuick({ author: "", ...(identifier ? { identifier } : {}), ...(detail?.prefill?.author ? { prefill: detail.prefill } : {}) });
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
    const id = crypto.randomUUID();
    const outcome = addSourceAt(editor.view, draft, id, action === "cite");
    if (outcome === "ok") announceSource(id);
    setProblem(outcome === "ok" ? null : outcome === "limit" ? "limit" : "addFailed");
    editor.commands.focus();
  };
  const { refer, ...slash } = offered;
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
    commands: mentionCommands(slash, openOrigin), refer,
  };

  return <>
    <CitationLabels editor={editor} assignmentId={assignmentId} />
    <ImportTextHost workId={documentId} />
    {assignmentId ? <ProofMarksHost assignmentId={assignmentId} /> : null}
    <CiteDialog editor={editor} sources={items} recent={recent} writable={writable}
      onInserted={(sourceId) => { setRecent(rememberRecent(deviceStore(), documentId, sourceId)); setProblem(null); }}
      onNewSource={() => setQuick({ author: "" })} />
    <TriggerPopover editor={editor} sources={items} actions={actions} />
    {/* ED-CIJELI: no "Navod" button and no counter inside the sheet (the prototype has none there): Navod is in Umetni and
        "@", the count and "Pokaži" are in the Literatura card (LiteratureList). Only a failed write is said here. */}
    {problem && <p role="alert">{t[problem]}</p>}
    {/* Under <body>, not in the sheet: the white sheet sets its own ink but no raised surface (tokens.test.ts),
        so a dialog inside it would put the sheet's dark ink on the theme's dark dialog. */}
    {createPortal(<Dialog sheet wide initialFocus={firstField} open={quick !== null} title={quick?.claim ? claimSourceHr.dialogTitle : t.quickTitle} onClose={() => setQuick(null)}>
      {quick?.claim && <ClaimSearchLinks query={claimText} />}
      {quick && <QuickSource onIdentifierChange={setClaimText} allowCite={canCiteAfterSelection(editor.state)} disabled={!read.editable} lookup={lookup} search={search} onClose={() => setQuick(null)} onSubmit={write} auto={!quick.claim} readLocally={quick.claim ? undefined : readLocally} initialIdentifier={quick.identifier} prefill={quick.prefill} />}
    </Dialog>, document.body)}
  </>;
}
