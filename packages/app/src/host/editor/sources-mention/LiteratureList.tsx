"use client";

import { requestDialog } from "@/components/editor/commands/dialog-request";
import { Button, Checkbox, Chip, Dialog, SearchableList, SourceForm, type SourceDraft } from "@ductura/ui";
import type { Transaction } from "@tiptap/pm/state";
import { useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";

import { citationRange, insertCitation } from "@/components/editor/citations/citation-document";
import { editableOrHeld } from "@/components/editor/isolated-edit";
import { useLocalEditor, useLocalSignedOut } from "@/components/editor/LocalDocument";
import { useSettledDoc } from "@/components/editor/use-editor-read";
import SourceList from "@/components/editor/sources/panel/SourceList";
import { SourceExtrasContext } from "@/components/editor/sources/panel/source-extras";
import styles from "./LiteratureList.module.css";
import { documentSources } from "@/components/editor/sources/proofs/proof-sources";
import { QuickSource } from "@/components/editor/sources/quick-source/QuickSource";
import { createSourceLookup, createSourceSearch } from "@/components/editor/sources/quick-source/server-lookup";
import {
  addSourceTransaction, citationCount, citedSourcesIn, editSourceTransaction, jumpTo, linkPlaceTransaction, listedSources,
  placeExcerpt, unsourcedCitationPlaces, removeSourceTransaction, sourceDraftOf,
} from "./mention-model";
import { CiteWindow } from "./CiteWindow";
import { LiteratureMatrix } from "./LiteratureMatrix";
import { announceSource, EDIT_SOURCE_REQUEST, IMPORT_SOURCES_REQUEST, SYNC_SOURCES_REQUEST } from "./new-source-request";
import { journalCheckHr as journal } from "./journal-check.hr";
import { sourcesMentionHr as t } from "./messages.hr";
import { readLocally } from "../quick-citation/read-entry";
import { bibSources } from "../bibliography/student/bibliography-model";
import { AttachedPdfReader } from "../pdf-reader/PdfReaderHost";
import { dragSource } from "./source-drag";
import { distinctSources } from "./distinct-sources";
import { useSourcePdfs } from "./use-source-pdfs";
import { SourceRuleWarning } from "./SourceRuleWarning";
import { PdfSourcePreview } from "../bibliography/import/PdfSourcePreview";
import { effectiveStyle } from "../bibliography/student/styled-entries";
import { styleNameOf } from "../citation-styles/catalog";
import { citationStyleText } from "../citation-styles/messages.hr";
import { FOOTNOTE_STYLE_ID } from "../citation-styles/catalog";
import { StyleChoice } from "../citation-styles/StyleChoice";
import { useInstitutionStyle } from "../citation-styles/use-institution-style";
import { Entry, Group, IconButton, Row, Stack, TitleRow } from "@/components/editor/panels/parts";
import { PanelIcon } from "@/components/editor/panels/icons";
import { OglScope, oglStyles as o } from "@/components/editor/ogl-dialog/parts";
import { useChapterScope } from "../comments/chapter-scope";
import { listsStartWholeWork } from "@/components/editor/layout-prefs/preferences";
import { firstField } from "@/components/editor/ogl-modal/first-field";
import { lazyPart } from "../../lazy-part";

// Loaded apart from the editor: drawn only once it is opened.
const ImportRefs = lazyPart(() => import("../bibliography/student/StudentBibliographyHost").then((m) => m.ImportRefs), undefined, true);

type Doc = NonNullable<ReturnType<typeof useLocalEditor>>["state"]["doc"];
type Open = { kind: "link" | "add"; pos: number; error?: string } | { kind: "cite"; id: string } | { kind: "new"; error?: string; pdf?: { query: string; file: File; attach: boolean } } | { kind: "import" } | { kind: "sync" } | { kind: "edit"; id: string; draft: SourceDraft; detached?: boolean; error?: string } | null;
const focusDetached = (node: HTMLParagraphElement | null) => { node?.focus(); };
type Notice = { alert: boolean; text: string } | null;

/** The embedded form owns its type. Follow only that selector, never the author selectors. */
function JournalAdvice({ article, children }: { article: boolean; children: ReactNode }) {
  const [show, setShow] = useState(article);
  return <div className={styles.advised} onChange={({ target }) => {
    if (target instanceof HTMLSelectElement && target.querySelector('option[value="article"]')) {
      setShow(target.value === "article");
    }
  }}>
    {show && <div role="note" aria-label={journal.title}>
      <strong>{journal.title}</strong>
      <p>{journal.signs}</p>
      <p>{journal.check}</p>
    </div>}
    {children}
  </div>;
}

/** The document, read again once typing pauses: the list walks and serialises the whole work (Daniel 7. 12.: letters lagged). */
function useDoc(): Doc | null {
  return useSettledDoc(useLocalEditor());
}

/** The sample's `row citationStyle`: the style in use, read from the institution's setting of the assignment. */
export function StyleRow({ assignmentId }: { assignmentId: string }) {
  const read = useInstitutionStyle(assignmentId);
  const shown = effectiveStyle(read);
  const known = read.kind === "style" || read.kind === "footnote" ? read : null;
  // A faculty style nobody confirmed is not selected for the student (ED-POB-107); the student's own choice is.
  const value = known === null || (known.unconfirmed && known.faculty !== undefined) ? "" : shown.footnote ? FOOTNOTE_STYLE_ID : shown.id;
  const name = shown.footnote ? citationStyleText.footnoteName : shown.label === null && shown.note !== null ? shown.note : styleNameOf(shown.id);
  return <>
    <Row icon="Quote" title={t.citationStyle} small={shown.unconfirmed && shown.label !== null ? `${name}. ${citationStyleText.unconfirmed}` : name} />
    {(known !== null && known.assignment !== true) || read.kind === "unknown"
      ? <StyleChoice assignmentId={assignmentId} value={value} confirmed={known !== null && !known.unconfirmed} faculty={known?.faculty} />
      : null}
  </>;
}

/**
 * "Literatura" of the sources card (PARITET E 2, INVENTAR §2.1 vSrc): "Navodi bez izvora (n)" with "Pokaži",
 * "Poveži s izvorom" and "Dodaj izvor", then the sources of the work, cited or not yet, with "Citiraj",
 * "Uredi" and "Ukloni". Only the author of a work that is still open edits; others only read.
 */
export function LiteratureList({ assignmentId, sync }: {
  assignmentId?: string;
  /** "Uskladi literaturu" (sample `bibliography`): the work's list of references and its state, in a window of the sample. */
  sync?: (close: () => void) => ReactNode;
} = {}) {
  // ED-14: "Brzi izvor" asks the server (`sources.lookup.post`); only the identifier is sent.
  const lookup = useMemo(() => createSourceLookup(), []);
  const search = useMemo(() => createSourceSearch(), []);
  const editor = useLocalEditor();
  const signedOut = useLocalSignedOut();
  const doc = useDoc();
  const anchor = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<Open>(null);
  // A short checkpoint can lock and unlock without a React context change.
  // Read editor.isEditable again after the isolated operation actually ends.
  const [, readAfterImport] = useReducer((tick: number) => tick + 1, 0);
  const pdfs = useSourcePdfs(editor, signedOut, assignmentId, () => setNotice({ alert: true, text: t.pdfNotKept }));
  // A file chosen for one work must not follow the next editor or sign-in.
  useEffect(() => { setOpen(null); }, [editor, signedOut]);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const json = useMemo(() => (doc ? doc.toJSON() : null), [doc]);
  const items = useMemo(() => listedSources(json), [json]);
  const choices = useMemo(() => distinctSources(json), [json]);
  // ED-CIJELI (C-23): "Dopuni" of the student's list asks for the edit form of one source.
  const takeEdit = useRef<(id: string) => boolean>(() => false);
  useEffect(() => {
    const listen = (event: Event) => {
      const id = (event as CustomEvent<{ sourceId?: string } | null>).detail?.sourceId;
      if (typeof id === "string" && takeEdit.current(id)) event.preventDefault();
    };
    document.addEventListener(EDIT_SOURCE_REQUEST, listen);
    return () => document.removeEventListener(EDIT_SOURCE_REQUEST, listen);
  }, []);
  // ED-OGL-3b: "Uvoz izvora" in Svi alati opens the import dialog of this list.
  useEffect(() => {
    const listen = (event: Event) => { event.preventDefault(); setOpen({ kind: "import" }); };
    document.addEventListener(IMPORT_SOURCES_REQUEST, listen);
    return () => document.removeEventListener(IMPORT_SOURCES_REQUEST, listen);
  }, []);
  // "Uskladi literaturu" in Svi alati opens the window behind this list's own button.
  const canSync = Boolean(sync);
  useEffect(() => {
    if (!canSync) return undefined;
    const listen = (event: Event) => { event.preventDefault(); setOpen({ kind: "sync" }); };
    document.addEventListener(SYNC_SOURCES_REQUEST, listen);
    return () => document.removeEventListener(SYNC_SOURCES_REQUEST, listen);
  }, [canSync]);
  const allPlaces = useMemo(() => (doc ? unsourcedCitationPlaces(doc) : []), [doc]);
  // ED-PROTO-IZVORI (prototype right.js scopeBar, vSrc): "Ovo poglavlje / Cijeli rad", the chapter under the cursor.
  const chapter = useChapterScope(editor);
  const [wholeWork, setWholeWork] = useState(listsStartWholeWork);
  const byChapter = !wholeWork && chapter !== null;
  const places = useMemo(() => (byChapter ? allPlaces.filter(({ pos }) => pos >= chapter.from && pos < chapter.to) : allPlaces), [allPlaces, byChapter, chapter]);
  const citedHere = useMemo(
    () => (doc && byChapter ? citedSourcesIn(doc, chapter.from, chapter.to) : new Set<string>()),
    [doc, byChapter, chapter]);
  const bib = useMemo(() => bibSources(json), [json]);
  const extras = useContext(SourceExtrasContext);
  // ED-POB-109: the source that is opened takes its file back from the device.
  const editedId = open?.kind === "edit" ? open.id : undefined;
  useEffect(() => { if (editedId) void pdfs.restore(editedId); }, [editedId, editor, signedOut]);
  if (signedOut || !editor || !doc) return null;
  // Rendered during a held operation, the panels stay as they were; each action still asks editor.isEditable.
  const editable = editableOrHeld(editor);

  const failed = (text: string) => {
    if (open?.kind === "new" || open?.kind === "add") setOpen({ ...open, error: text });
    else setNotice({ alert: true, text });
  };
  const apply = (build: () => Transaction | null | "limit", done: string, report = failed) => {
    if (editor.isDestroyed || !editor.isEditable) return report(t.addFailed);
    const tr = build();
    if (tr === "limit") return report(t.limit);
    if (!tr) return report(t.placeChanged);
    editor.view.dispatch(tr);
    setNotice({ alert: false, text: done });
    return true;
  };
  const close = () => setOpen(null);
  takeEdit.current = (id) => {
    if (!editor.isEditable) return false;
    const draft = sourceDraftOf(editor.state.doc.attrs.sources, id);
    if (!draft) { setNotice({ alert: true, text: t.editUnavailable }); return true; }
    setOpen({ kind: "edit", id, draft });
    return true;
  };

  const edited = open?.kind === "edit" ? items.find((item) => item.id === open.id) : undefined;
  const attachment = edited && pdfs.get(edited.id);
  const attachedSource = attachment && choices.find((source) => source.id === edited?.id);
  // A cited source asks once more before it goes; the first click leaves the window open.
  const removeButton = (item: { readonly id: string; readonly entry: string }, done: () => void) => {
    const count = citationCount(doc, item.id);
    const ask = count > 0 && confirm !== item.id;
    return <Button tone="quiet" aria-label={`${t.remove}: ${item.entry}`} data-keep-open={ask ? "" : undefined} onClick={() => {
      if (ask) { setConfirm(item.id); return setNotice({ alert: false, text: t.removeConfirm(count) }); }
      setConfirm(null);
      done();
      apply(() => removeSourceTransaction(editor.state, item.id), count > 0 ? t.removedCited : t.removed);
    }}>{t.remove}</Button>;
  };

  return <div ref={anchor}>
    {/* ED-OGL-5 (sample `sourcesPane`): the title row, the citation style and the stack of actions above the list.
        ED-OGL-7: data-ogl gives this block the sample's colour names and keeps the older panel rules off it (prototype-look.css). */}
    <div data-ogl="">

    <TitleRow title={t.title}>{editable && <IconButton icon="Plus" label={t.addSource} onClick={() => setOpen({ kind: "new" })} />}</TitleRow>
    {assignmentId !== undefined && <StyleRow assignmentId={assignmentId} />}
    {editable && <Stack><button type="button" className={o.primary} onClick={() => setOpen({ kind: "new" })}><PanelIcon name="Plus" />{t.newSource}</button></Stack>}
    </div>
    <SourceList items={items.map((i) => ({ ...i, uses: citationCount(doc, i.id), ...(byChapter ? { here: citedHere.has(i.id) } : {}) }))} editable={editable} byChapter={byChapter}
      // The work page puts StudentBibliographyHost ("Stanje literature") right under this list (WorkEditorPage literature).
      summaryElsewhere emptyText={editable ? t.listEmptyNext : t.listEmpty}
      lead={<>
        <div className={styles.scope}>
          <div role="group" aria-label={t.scope}>
            <Chip pressed={!wholeWork} onClick={() => setWholeWork(false)}>{t.scopeChapter}</Chip>
            <Chip pressed={wholeWork} onClick={() => setWholeWork(true)}>{t.scopeWork}</Chip>
          </div>
          {!wholeWork && <p data-scope-where="">{chapter ? chapter.title : t.noChapter}</p>}
        </div>
        {/* The mentor's requests, where the prototype puts them (right.js vSrc: scopeBar, then srcTop). */}
        {extras.requests}
    <SourceRuleWarning assignmentId={assignmentId} items={items} sources={doc.attrs.sources} />
    {places.length > 0 && <section aria-label={t.plainHeading(places.length)}>
      <h3>{t.plainHeading(places.length)}</h3>
      {/* IDE-R3: all of them one by one, each with its window at its place in the text. */}
      {editable && <Button tone="quiet" onClick={() => requestDialog("unsourced")}>{t.plainNext}</Button>}
      {places.map(({ pos, marker }) => <div key={pos} className={styles.card}>
          <div className={styles.q}>{placeExcerpt(doc, pos)}</div>
          <div className={styles.row}>
            <button type="button" data-bare="" className={styles.lnk} onClick={() => { editor.view.dispatch(jumpTo(editor.state, pos)); editor.commands.focus(); }}>{t.show}</button>
            {editable && marker && <>
              <Button tone="quiet" disabled={choices.length === 0} onClick={() => setOpen({ kind: "link", pos })}>{t.link}</Button>
              <Button tone="quiet" onClick={() => setOpen({ kind: "add", pos })}>{t.add}</Button>
            </>}
          </div>
        </div>)}
    </section>}
      </>}
      // Sample `citation()`: "Umetni navod" of a card opens the pick list of the sources (this one first) with page and "cit. prema".
      onCite={(item) => {
        if (editor.isDestroyed || !editor.isEditable || !citationRange(editor.state)) return;
        setOpen({ kind: "cite", id: item.id });
      }}
      // Sample `sourceDialog(id)`: "Detalji" of a source that can be edited is the form itself; "Ukloni" and the source's proofs
      // stand under it. A source the form cannot hold keeps the shared window with "Ukloni".
      onDetails={(item) => {
        const draft = editable ? sourceDraftOf(editor.state.doc.attrs.sources, item.id) : null;
        if (draft) { setConfirm(null); setOpen({ kind: "edit", id: item.id, draft }); }
        return Boolean(draft);
      }}
      onDrag={(item, event) => dragSource(editor, item.id, event.nativeEvent)}
      rowActions={(item) => editable && removeButton(item, () => undefined)} />
    {editable && items.length > 0 && <LiteratureMatrix />}
    <p role={notice?.alert ? "alert" : "status"}>{notice?.text ?? ""}</p>
    {/* Uredjivac-paneli: the work on the whole list, under it. A work that is only read keeps "Uskladi literaturu": its window
        also shows the state of the list. */}
    {editable && <PdfSourcePreview area={anchor} choose={(query, file) => setOpen({ kind: "new", pdf: { query, file, attach: true } })} />}
    {(editable || sync) && <div data-ogl=""><Group title={t.manage}>
      {sync && <Entry icon="Library" title={t.syncSources} onClick={() => setOpen({ kind: "sync" })} />}
      {editable && <Entry icon="FileUp" title={t.importSources} onClick={() => setOpen({ kind: "import" })} />}
    </Group></div>}

    {sync && <Dialog open={open?.kind === "sync"} sheet title={t.syncSources} onClose={close}>
      <OglScope />
      {open?.kind === "sync" && sync(close)}
    </Dialog>}
    <Dialog sheet initialFocus={firstField} open={open?.kind === "link"} title={t.link} onClose={close}
      actions={<Button tone="quiet" onClick={close}>{t.cancel}</Button>}>
      {open?.kind === "link" && <SearchableList items={choices} emptyMessage={t.noSources} onSelect={(source) => {
        close();
        if (apply(() => linkPlaceTransaction(editor.state, open.pos, source.id), t.linked)) editor.commands.focus();
      }} />}
    </Dialog>
    <Dialog sheet wide initialFocus={firstField} open={open?.kind === "new"} title={t.quickTitle} onClose={close}>
      {open?.kind === "new" && <QuickSource auto={!open.pdf} initialIdentifier={open.pdf?.query}
        onIdentifierChange={() => {
          if (open.pdf?.attach) setOpen({ ...open, pdf: { ...open.pdf, attach: false } });
        }}
        attachment={open.pdf && <Checkbox label={t.attachPdf(open.pdf.file.name)} hint={t.localPdf}
          checked={open.pdf.attach} disabled={!editable} onChange={(event) => {
            if (open.pdf) setOpen({ ...open, pdf: { ...open.pdf, attach: event.currentTarget.checked } });
          }} />}
        readLocally={readLocally} disabled={!editable} lookup={lookup} search={search} onClose={close} onSubmit={(draft) => {
        const id = crypto.randomUUID();
        if (!apply(() => addSourceTransaction(editor.state, draft, id), t.added)) return;
        // A transaction filter may have rejected the source after dispatch.
        if (!documentSources({ attrs: { sources: editor.state.doc.attrs.sources } }).some((s) => s.id === id)) {
          setNotice(null);
          return failed(t.addFailed);
        }
        close();
        if (open.pdf?.attach) {
          pdfs.attach(id, open.pdf.file);
          setNotice({ alert: false, text: t.pdfAdded });
        }
        announceSource(id);
      }} />}
      {open?.kind === "new" && open.error && <p role="alert">{open.error}</p>}
    </Dialog>
    <Dialog sheet open={open?.kind === "import"} title={t.importSources} onClose={close}>
      {open?.kind === "import" && <ImportRefs editor={editor} sources={bib} editable={editable} onSettled={readAfterImport} />}
    </Dialog>
    <Dialog sheet wide initialFocus={firstField} open={open?.kind === "add"} title={t.quickTitle} onClose={close}>
      {open?.kind === "add" && <QuickSource auto readLocally={readLocally} disabled={!editable} lookup={lookup} search={search} onClose={close} onSubmit={(draft) => {
        const id = crypto.randomUUID();
        // Two steps, as "Dodaj i citiraj": the source must be in the work before the place can point at it.
        // The form stays open, with what was typed, until the source is in the work.
        if (!apply(() => addSourceTransaction(editor.state, draft, id), t.linked)) return;
        close();
        apply(() => linkPlaceTransaction(editor.state, open.pos, id), t.linked, (text) => setNotice({ alert: true, text }));
        announceSource(id);
      }} />}
      {open?.kind === "add" && open.error && <p role="alert">{open.error}</p>}
    </Dialog>
    {open?.kind === "cite" && <CiteWindow editor={editor} range={citationRange(editor.state)}
      sources={choices} recent={choices.filter((s) => s.id === open.id)}
      onClose={() => { close(); editor.commands.focus(); }}
      onNewSource={() => setOpen({ kind: "new" })}
      onImport={() => setOpen({ kind: "import" })}
      onInsert={(source, page, via, purpose, locatorKind) => {
        if (editor.isDestroyed || !editor.isEditable) return false;
        const range = citationRange(editor.state);
        const tr = range && insertCitation(editor.state, range, source.id, page, via, false, purpose, locatorKind);
        if (!tr) return false;
        editor.view.dispatch(tr);
        close();
        editor.commands.focus();
        return true;
      }} />}
    <Dialog sheet wide initialFocus={firstField} open={open?.kind === "edit"} title={t.editTitle} onClose={close}>
      {open?.kind === "edit" && <JournalAdvice key={open.id} article={open.draft.type === "article"}>
        <SourceForm open embedded editing initial={open.draft}
          disabled={!editable} onClose={close} onSubmit={(draft) => {
            if (apply(() => editSourceTransaction(editor.state, open.id, draft), t.saved,
              () => setOpen({ ...open, error: t.editFailed }))) close();
          }} />
      </JournalAdvice>}
      {open?.kind === "edit" && open.error && <p role="alert">{open.error}</p>}
      {edited && <div className={styles.under}>
        {attachment && attachedSource && <>
          <AttachedPdfReader file={attachment} source={attachedSource} />
          <Button tone="quiet" onClick={() => {
            pdfs.detach(edited.id);
            if (open?.kind === "edit") setOpen({ ...open, detached: true });
          }}>{t.detachPdf}</Button>
        </>}
        {open?.kind === "edit" && open.detached &&
          <p role="status" tabIndex={-1} ref={focusDetached}>{t.pdfDetached}</p>}
        {extras.row?.(edited.id)}
        {confirm === edited.id && <p role="status">{t.removeConfirm(citationCount(doc, edited.id))}</p>}
        {editable && removeButton(edited, close)}
      </div>}
    </Dialog>
  </div>;
}
