"use client";

/**
 * The list under the form of the "Literatura" tab (WEB-7C): search, "Citirano"
 * and "Nije citirano" groups, a tag for mandatory and recommended sources and
 * the "Stanje literature" summary (left out where the host draws its own). It writes nothing itself; `onCite` does.
 */

import { useContext, useId, useState, type DragEvent, type ReactNode } from "react";

import { Dialog, SearchField } from "@ductura/ui";

import { OglInfoBox, OglScope } from "@/components/editor/ogl-dialog/parts";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { QuietButton } from "../../panels/parts";
import { SourceExtrasContext } from "./source-extras";
import { LiteratureMatrix } from "./LiteratureMatrix";
import styles from "./SourceList.module.css";
import { filterSources, splitByCitation, summarize, type ListedSource } from "./source-list";

const t = messagesHr.workspace.sources.list;

/** The row's two lines: the title over "Autor (godina)" as in the sample, or the entry cut at its first ". " when they are not known apart. */
function linesOf({ entry, title, byline }: ListedSource): { head: string; rest: string } {
  if (title && byline) return { head: title, rest: byline };
  const cut = entry.indexOf(". ");
  return cut > 0 ? { head: entry.slice(0, cut), rest: entry.slice(cut + 2) } : { head: entry, rest: "" };
}

type Props<T extends ListedSource> = {
  items: readonly T[];
  editable: boolean;
  onCite: (item: T) => void;
  /** The host's own actions after "Citiraj" in a row (WEB-2123: "Uredi", "Ukloni"); none by default. */
  rowActions?: (item: T) => ReactNode;
  /** ED-PROTO-IZVORI: the buttons beside the search ("+ Izvor", "Uvezi"), as the prototype's first row. */
  searchActions?: ReactNode;
  /** Between the search row and the groups: the scope switch and the citations without a source. */
  lead?: ReactNode;
  /** The sources are listed by chapter ("U ovom poglavlju", "Ostali izvori") when set; otherwise cited and not cited. */
  byChapter?: boolean;
  /** The host draws its own "Stanje literature" under the list (the prototype's one `srcMore`), so this summary is left out. */
  summaryElsewhere?: boolean;
  /** The host's text for a work without sources (the sample's "Još nema spremljenih izvora."); the shared one by default. */
  emptyText?: string;
  /** "Detalji": the host opens its own window for the source (the sample's `sourceDialog`) and returns true; false or absent opens the shared one. */
  onDetails?: (item: T) => boolean;
  /** ED-POB-84: a row of an editable work can be dragged; the host says what the drag carries. */
  onDrag?: (item: T, event: DragEvent<HTMLElement>) => void;
};

export default function SourceList<T extends ListedSource>({ items, editable, onCite, rowActions, searchActions, lead, byChapter = false, summaryElsewhere = false, emptyText, onDetails, onDrag }: Props<T>) {
  const id = useId();
  const [query, setQuery] = useState("");
  const shown = filterSources(items, query);
  const { cited, uncited } = splitByCitation(shown);
  const here = shown.filter((item) => item.here === true);
  const elsewhere = shown.filter((item) => item.here !== true);
  const total = summarize(items);

  const extras = useContext(SourceExtrasContext);
  const [openRow, setOpenRow] = useState<string | null>(null);
  // The prototype's `.rps` (right.js vSrc): the label in bold, the title under it, "n×" and "Citiraj" in one row; the row's
  // own actions ("Uredi", "Ukloni", the tag) are in what opens under it, as the prototype's `.rps-x`.
  const rowsOf = (rows: readonly T[]) => (
    <div className={styles.sources}>
      {rows.map((item) => {
        const { head, rest } = linesOf(item);
        const on = openRow === item.entry;
        const kind = item.tag ? t.tags[item.tag] : t.kindFallback;
        return (
          // ED-132: "Pokaži u literaturi" finds the row of a citation's source by its entry.
          // ED-OGL-5 (sample `sourcesPane`): a `section.source` row with the kind and the citation count, the name,
          // the rest of the entry, "Umetni navod" and "Detalji"; the row's own actions open under "Detalji".
          <section key={item.entry} className={styles.source} data-literature-entry={item.entry} data-open={on ? "" : undefined}
            draggable={editable && onDrag ? true : undefined}
            // Selected text dragged out of the row stays the browser's.
            onDragStart={editable && onDrag ? (event) => { if (event.target === event.currentTarget) onDrag(item, event); } : undefined}>
            <small>{item.uses === undefined ? kind : `${kind}, ${t.uses(item.uses)}`}</small>
            <h4>{head}</h4>
            {rest ? <p>{rest}</p> : null}
            <div className={styles.sourceActions}>
              <QuietButton
                icon="AtSign"
                data-bare=""
                aria-label={`${t.insertCite}: ${item.entry}`}
                aria-disabled={editable ? undefined : "true"}
                // A script's click writes nothing (contract on #866).
                onClick={(event) => { if (event.isTrusted) onCite(item); }}
              >
                {t.insertCite}
              </QuietButton>
              <QuietButton icon="ChevronRight" data-bare="" aria-haspopup="dialog" onClick={() => { if (!onDetails?.(item)) setOpenRow(item.entry); }}>{t.details}</QuietButton>
            </div>
          </section>
        );
      })}
    </div>
  );
  const group = (key: string, title: string, rows: readonly T[], empty?: string) => (
    <section aria-labelledby={`${id}-${key}`}>
      <h3 id={`${id}-${key}`} className={styles.group}>{title.replace("{n}", String(rows.length))}</h3>
      {rows.length === 0 && empty ? <p className="rail-empty">{empty}</p> : rowsOf(rows)}
    </section>
  );

  // The sample's `srcDetails` window: what lay open under the row (kind, tag, the host's actions) is one sheet window; a click
  // on one of the host's actions closes it first, as the sample's entries do, unless the action marks itself `data-keep-open`.
  const detailed = openRow === null ? undefined : items.find((item) => item.entry === openRow);
  const closeDetails = () => setOpenRow(null);
  const detailsWindow = detailed ? (() => {
    const { head, rest } = linesOf(detailed);
    const kind = detailed.tag ? t.tags[detailed.tag] : t.kindFallback;
    return (
      <Dialog open sheet title={t.details} onClose={closeDetails}>
        <OglScope />
        <OglInfoBox title={head}>{rest ? `${rest} ` : null}{detailed.uses === undefined ? kind : `${kind}, ${t.uses(detailed.uses)}`}</OglInfoBox>
        <div className={styles.rpsX}
          onClick={(event) => { if (!(event.target as Element).closest("[data-keep-open]")) closeDetails(); }}>
          {detailed.tag ? <span className={styles.tag}>{t.tags[detailed.tag]}</span> : null}
          {rowActions?.(detailed)}
        </div>
        {detailed.id !== undefined ? extras.row?.(detailed.id) : null}
      </Dialog>
    );
  })() : null;

  return (
    <div className={styles.root}>
      {detailsWindow}
      <div className={styles.toolbar}>
        <SearchField fill className={styles.search} label={t.search.replace("{n}", String(items.length))} placeholder={t.searchHint.replace("{n}", String(items.length))} value={query} onChange={setQuery} />
        {searchActions ? <div className={styles.actions}>{searchActions}</div> : null}
      </div>
      {lead}
      {items.length === 0 ? <p className="rail-empty">{emptyText ?? t.none}</p> : shown.length === 0 ? <p className="rail-empty">{t.noMatch}</p> : byChapter && query.trim() === "" ? (
        <>
          {here.length > 0 ? group("here", t.here, here) : <p className="rail-empty">{t.hereNone}</p>}
          {elsewhere.length > 0 ? (
            <details className={styles.review}>
              <summary>{t.elsewhere.replace("{n}", String(elsewhere.length))}</summary>
              {rowsOf(elsewhere)}
            </details>
          ) : null}
        </>
      ) : (
        <>
          {/* Both groups always show, with the prototype's note when empty (right.js vSrc). */}
          {group("cited", t.cited, cited, t.citedNone)}
          {group("uncited", t.uncited, uncited, t.uncitedNone)}
        </>
      )}
      {editable && onDetails && items.some((item) => item.id) && <LiteratureMatrix />}
      {items.length > 0 && !summaryElsewhere ? (
        <details className={styles.review}>
          <summary>{t.review}</summary>
          <p>{t.summary.replace("{total}", String(total.total)).replace("{cited}", String(total.cited)).replace("{uncited}", String(total.uncited))}</p>
          {total.mandatory + total.recommended > 0 ? (
            <p>{t.origin.replace("{mandatory}", String(total.mandatory)).replace("{recommended}", String(total.recommended))}</p>
          ) : null}
        </details>
      ) : null}
    </div>
  );
}
