"use client";

// ED-PARITET-STUDENT (row 2.23): the sample's `citation()` window: search among the sources, then the page, how the citation
// reads in the text and "Umetni". One window for the toolbar's request (CiteDialog) and for a card of Literatura (LiteratureList).
// Ours beyond the sample: the recently cited sources, "Citirano prema" and "Otvori Literaturu".
import type { Editor } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";

import { validCitationPage, validCitationVia, type citationRange } from "@/components/editor/citations/citation-document";
import { citationMessagesHr as t } from "@/components/editor/citations/messages.hr";
import { requestPanel } from "@/components/editor/layout-prefs/open-panel";
import { OglButton, OglField, OglFoot, OglModal, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { OglGlyph, OglLead, OglRow } from "../ogl-naredbe-b/OglRow";
import { Muted } from "../rules/RuleRows";
import { useLocalDocumentId } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { ChosenNotes } from "./ChosenNotes";
import { chapterSourceIds } from "./chapter-sources";
import { citationPreview } from "./citation-labels";
import { sourcesMentionHr } from "./messages.hr";
import { usePurposeAccepted } from "./purpose-accepted";
import { CITATION_PURPOSES, type CitationPurpose } from "@/domain/document/schema";
import type { CitationLocatorKind } from "../../../../../editor-core/src/document/document/schema";

export type CiteChoice = { readonly id: string; readonly label: string; readonly description?: string; readonly search?: string };

const text = sourcesMentionHr.citeWindow;

export function CiteWindow({ editor, range, sources, recent, onClose, onInsert, onNewSource, onImport }: {
  readonly editor: Editor;
  /** Where the citation goes, for the preview; null when the place is not known. */
  readonly range: ReturnType<typeof citationRange>;
  readonly sources: readonly CiteChoice[];
  readonly recent: readonly CiteChoice[];
  readonly onClose: () => void;
  /** Writes the citation; false when the place is no longer there. */
  readonly onInsert: (source: CiteChoice, page: string, via: string, purpose?: CitationPurpose, locatorKind?: CitationLocatorKind) => boolean;
  readonly onNewSource: () => void;
  readonly onImport: () => void;
}) {
  const first = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const [page, setPage] = useState("");
  const [via, setVia] = useState("");
  const [failed, setFailed] = useState(false);
  const [placeKind, setPlaceKind] = useState<keyof typeof text.placeKinds>("point");
  const [purpose, setPurpose] = useState<CitationPurpose | "">("");
  const selected = sources.find((source) => source.id === chosen);
  const wanted = query.trim().toLocaleLowerCase("hr");
  const found = sources.filter((s) => `${s.search ?? ""} ${s.label} ${s.description ?? ""}`.toLocaleLowerCase("hr").includes(wanted));
  const documentId = useLocalDocumentId();
  // IDE-R2: the sources of this chapter come before the ones cited last.
  const chapter = wanted || !range ? [] : chapterSourceIds(range.doc, range.from).flatMap((id) => sources.find((s) => s.id === id) ?? []).slice(0, 5);
  const latest = wanted ? [] : recent.filter((s) => !chapter.some((c) => c.id === s.id));
  const viaSupported = "via" in (editor.schema.nodes.citation?.spec.attrs ?? {});
  const purposeSupported = usePurposeAccepted("purpose" in (editor.schema.nodes.citation?.spec.attrs ?? {}));
  // Only a schema with the kind of a place can say it; the work's record of the chosen source says its type.
  const held: unknown = selected && "locatorKind" in (editor.schema.nodes.citation?.spec.attrs ?? {}) ? editor.state.doc.attrs.sources : null;
  const standard = Array.isArray(held) && held.some((source) => source?.id === selected?.id && source?.type === "standard");
  const locatorKind = standard ? placeKind : undefined;
  const pageError = validCitationPage(page) ? undefined : t.pageInvalid;
  const viaError = validCitationVia(via.trim()) ? undefined : t.viaInvalid;
  const preview = selected && range && !pageError && !viaError ? citationPreview(editor.state, range, selected.id, page, via, locatorKind) : null;

  useEffect(() => { first.current?.focus(); }, [selected?.id]);

  const row = (source: CiteChoice) =>
    <OglRow key={source.id} icon="BookOpen" title={source.description || source.label} small={source.description ? source.label : undefined}
      onClick={() => setChosen(source.id)} />;

  return <OglModal title={t.insert} onClose={onClose} error={failed ? t.selectionChanged : pageError ?? viaError}>
    <form onSubmit={(event) => {
      event.preventDefault();
      // Enter in the search field takes the first source found.
      if (!selected) return void (wanted && found[0] && setChosen(found[0].id));
      if (!pageError && !viaError && !onInsert(selected, page, via, purpose || undefined, locatorKind)) setFailed(true);
    }}>
      {selected ? <>
        <OglLead title={selected.description || selected.label}>{selected.description ? selected.label : null}</OglLead>
        {standard && <OglField name={text.placeKind}>
          <select value={placeKind} onChange={(event) => setPlaceKind(event.currentTarget.value as keyof typeof text.placeKinds)}>
            {Object.entries(text.placeKinds).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </OglField>}
        <OglField name={standard ? text.place : text.page}><input ref={first} value={page} placeholder={standard ? text.placeHint : text.pageHint}
          aria-invalid={pageError !== undefined} onChange={(event) => setPage(event.currentTarget.value)} /></OglField>
        {preview && <OglField name={preview.styleName ? `${text.shown}, ${preview.styleName}` : text.shown}>
          <input readOnly value={preview.text} data-cite-preview="" /></OglField>}
        {viaSupported && <>
          <OglField name={t.via}><input value={via} placeholder={t.viaHint} aria-invalid={viaError !== undefined}
            onChange={(event) => setVia(event.currentTarget.value)} /></OglField>
          {via.trim() !== "" && <Muted>{t.viaNote}</Muted>}
        </>}
        {purposeSupported && <OglField name={t.purpose}>
          <select value={purpose} onChange={(event) => setPurpose(event.currentTarget.value as CitationPurpose | "")}>
            <option value="">{t.purposeNone}</option>
            {CITATION_PURPOSES.map((value) => <option key={value} value={value}>{t.purposes[value]}</option>)}
          </select>
        </OglField>}
        <ChosenNotes key={selected.id} documentId={documentId} sourceId={selected.id} />
        <OglFoot>
          <OglButton kind="quiet" onClick={() => { setChosen(null); setPurpose(""); setFailed(false); }}>{t.chooseAgain}</OglButton>
          <OglButton kind="quiet" onClick={onClose}>{t.cancel}</OglButton>
          <button type="submit" className={oglStyles.primary} disabled={Boolean(pageError ?? viaError) || failed}><OglGlyph name="AtSign" />{t.insertShort}</button>
        </OglFoot>
      </> : <>
        <OglField name={text.search}><input ref={first} type="search" value={query} placeholder={text.searchHint} autoComplete="off"
          onChange={(event) => setQuery(event.currentTarget.value)} /></OglField>
        {chapter.length > 0 && <section aria-label={text.chapter}><h3>{text.chapter}</h3>{chapter.map(row)}</section>}
        {latest.length > 0 && <section aria-label={t.recent}><h3>{t.recent}</h3>{latest.map(row)}</section>}
        <section aria-label={t.sources}>
          {chapter.length + latest.length > 0 && <h3>{t.allSources}</h3>}
          {found.map(row)}
          {found.length === 0 && <p className={oglStyles.empty} role="status">{sources.length === 0 ? text.empty : text.noMatch}</p>}
        </section>
        <div className={`${oglStyles.flex} ${oglStyles.wrap}`}>
          <OglButton kind="soft" onClick={onNewSource}><OglGlyph name="Plus" />{text.add}</OglButton>
          <OglButton kind="quiet" onClick={onImport}><OglGlyph name="FileUp" />{text.import}</OglButton>
          <OglButton kind="quiet" onClick={() => { onClose(); requestPanel("sources"); }}>{t.openLiterature}</OglButton>
        </div>
        <Muted>{t.fasterHint}</Muted>
      </>}
    </form>
  </OglModal>;
}
