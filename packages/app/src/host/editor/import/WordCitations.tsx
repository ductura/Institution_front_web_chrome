"use client";

// ED-POB-34: the sources found in a Word file, in the preview of its import. Nothing is written before the student
// confirms the import; then only sources the account does not have are added, and no existing record is changed.
import { useEffect, useMemo, useState } from "react";
import type { Editor } from "@tiptap/core";
import { Checkbox } from "@ductura/ui";

import { createApi } from "@/client/api";
import type { DocxReview, ImportPreview } from "@/client/import";
import type { CanonicalDocumentV5 } from "../../../../../editor-core/src/document/document/schema";
import { MAX_DOCUMENT_SOURCES } from "@/domain/document/schema";

import { bibSourceLabel } from "../bibliography/student/bibliography-model";
import { sourceDetails } from "../bibliography/student/duplicates";
import { editorContent } from "./import-model";
import { citationsInPlace, citedContent, offerSources, placeCitations, settleSources, type SourceOffer, type WordSource } from "./word-citations";
import { wordCitationsHr as t } from "./word-citations.messages.hr";
import { addSources, readSources, type SourcesCall } from "./word-sources";
import styles from "./Import.module.css";

type Raw = Record<string, unknown>;
type Held = { importId: string; list: Raw[] | null };

const ownSources = (doc: Editor["state"]["doc"]): Raw[] => Array.isArray(doc.attrs?.sources) ? doc.attrs.sources as Raw[] : [];
/** Pages, prefixes and several sources in one citation exist only in document v5, as does all a Word file brings when it enters whole. */
export const takesCitations = (editor: Editor | null) => editor?.schema?.nodes?.citation?.spec.attrs?.also !== undefined;
const named = (source: Raw) => {
  const label = bibSourceLabel(source);
  return label.startsWith(String(source.title)) ? label : `${label}, ${String(source.title)}`;
};
const twins = (offers: readonly SourceOffer[]) => offers.map(({ twin }) => String(twin?.id ?? "")).join(" ");

type Settled = { target: ReadonlyMap<string, string>; sources?: readonly Raw[] };
type Given = { editor: Editor | null; assignmentId?: string; client?: SourcesCall; preview: ImportPreview | null; review: DocxReview | null | undefined;
  /** The file enters the work whole, so no citation needs a place in the previewed text. */
  whole?: boolean };

export function useWordCitations({ editor, assignmentId, client, preview, review, whole = false }: Given) {
  const importId = preview?.importId ?? "";
  const blocks = preview?.blocks;
  const able = Boolean(assignmentId) && takesCitations(editor);
  const found = useMemo(() => blocks && review && able ? whole ? citationsInPlace(review.content) : placeCitations(blocks, review.content) : null, [able, blocks, review, whole]);
  const wanted = found !== null && found.placed > 0;
  const [held, setHeld] = useState<Held | null>(null);
  const [off, setOff] = useState("");
  const [choices, setChoices] = useState<ReadonlyMap<string, boolean>>(new Map());

  useEffect(() => {
    if (!wanted || !assignmentId) return;
    let current = true;
    void readSources(client ?? createApi(), assignmentId).then((read) => {
      if (current) setHeld({ importId, list: read.kind === "read" ? read.held : null });
    });
    return () => { current = false; };
  }, [wanted, assignmentId, client, importId]);

  const known = held?.importId === importId ? held : null;
  const offers = found && editor && !editor.isDestroyed ? offerSources(found.sources, ownSources(editor.state.doc), known?.list ?? []) : [];
  const carry = wanted && off !== importId;
  /** A choice belongs to the two records it was made about, so a different match is asked about again. */
  const pair = ({ source, twin }: SourceOffer) => `${source.id} ${String(twin?.id)}`;
  const isLinked = (offer: SourceOffer) => offer.twin !== null && (choices.get(pair(offer)) ?? offer.certain);

  /** Adds the missing sources to the account; the sources of the work and where each citation points, or why the import has to stop. */
  async function settle(doc: Editor["state"]["doc"], current: () => boolean, cited: readonly WordSource[]): Promise<Settled | { error: string }> {
    if (!assignmentId) return { target: new Map() };
    const call = client ?? createApi();
    const read = await readSources(call, assignmentId);
    if (read.kind !== "read") return { error: t[read.kind] };
    if (!current()) return { error: "" };
    const own = ownSources(doc);
    const now = offerSources(cited, own, read.held);
    if (twins(now) !== twins(offers)) {
      setHeld({ importId, list: read.held });
      return { error: t.changed };
    }
    const { target, added, create } = settleSources(now, new Set(now.filter(isLinked).map(({ source }) => source.id)), own, read.held);
    if (own.length + added.length > MAX_DOCUMENT_SOURCES) return { error: t.capacity(MAX_DOCUMENT_SOURCES) };
    const written = await addSources(call, assignmentId, create, current);
    if (written.kind !== "added") return { error: t[written.kind] };
    return { target, ...(added.length > 0 && { sources: [...own, ...added] }) };
  }

  /** The text to insert with its citations. */
  async function prepare(doc: Editor["state"]["doc"], current: () => boolean) {
    const plain = editorContent(blocks ?? []);
    if (!carry || !found) return { content: plain, sources: undefined, citations: 0 };
    const settled = await settle(doc, current, found.sources);
    if ("error" in settled) return settled;
    const content = plain.map((block, index) => {
      const pieces = found.blocks.get(index);
      return pieces ? { ...block, content: citedContent(pieces, settled.target) } : block;
    });
    return { content, sources: settled.sources, citations: found.placed };
  }

  /** The same for a file that enters the work whole: `held` was asked for with its citations only when `carry` is on. */
  async function prepareWhole(doc: Editor["state"]["doc"], current: () => boolean, held: CanonicalDocumentV5): Promise<Settled & { citations: number } | { error: string }> {
    const { sources, placed } = citationsInPlace(held as unknown as DocxReview["content"]);
    if (placed === 0) return { target: new Map(), citations: 0 };
    const settled = await settle(doc, current, sources);
    return "error" in settled ? settled : { ...settled, citations: placed };
  }

  const fields = review?.omitted.find(({ omittedKind }) => omittedKind === "field")?.count ?? 0;
  const cites = review?.content.nodes.some((node) => "children" in node && node.children.some((child) => child.type === "citation")) ?? false;
  const view = { found: wanted ? found : null, offers, carry, isLinked, state: known ? known.list ? "read" as const : "notRead" as const : "reading" as const,
    unplaced: wanted ? found.unplaced : 0, allText: !wanted && (fields > 0 || cites),
    setCarry: (on: boolean) => setOff(on ? "" : importId),
    link: (offer: SourceOffer, on: boolean) => setChoices((old) => new Map(old).set(pair(offer), on)) };
  return { prepare, prepareWhole, carry, view };
}

export function WordCitations({ view, disabled }: { view: ReturnType<typeof useWordCitations>["view"]; disabled: boolean }) {
  const { found, offers, carry, state, unplaced } = view;
  if (!found) return view.allText ? <p>{t.allText}</p> : null;
  return <>
    <h3 id="uvoz-izvori">{t.heading}</h3>
    <p>{t.found(found.placed, found.sources.length)}</p>
    <Checkbox label={t.carry} hint={carry ? t.carryHint : t.plainHint} checked={carry} disabled={disabled}
      onChange={(event) => view.setCarry(event.currentTarget.checked)} />
    {carry && <>
      {state !== "read" && <p>{state === "reading" ? t.reading : t.notRead}</p>}
      <ul className={styles.sources} aria-labelledby="uvoz-izvori">{offers.map((offer) => <SourceRow key={offer.source.id} offer={offer} settled={state === "read"}
        linked={view.isLinked(offer)} disabled={disabled} onLink={(on) => view.link(offer, on)} />)}</ul>
    </>}
    {carry && <p>{t.staysText}{unplaced > 0 && ` ${t.unplaced(unplaced)}`}</p>}
  </>;
}

function SourceRow({ offer, settled, linked, disabled, onLink }: { offer: SourceOffer; settled: boolean; linked: boolean; disabled: boolean; onLink: (on: boolean) => void }) {
  const { source, same, twin, certain } = offer;
  const details = sourceDetails(source);
  return <li>
    <strong>{named(source)}</strong>
    {details && <small>{details}</small>}
    {same ? <small>{t.here}</small>
      : twin ? <Checkbox label={t.link(named(twin))} hint={certain ? t.sameDoi : t.sameTitle} checked={linked} disabled={disabled}
        onChange={(event) => onLink(event.currentTarget.checked)} />
        : settled && <small>{t.added}</small>}
  </li>;
}
