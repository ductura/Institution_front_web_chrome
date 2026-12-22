"use client";

import { useEffect, useRef, useState } from "react";
import { Button, SourceForm, TextField, type SourceDraft, type SourceFormAction } from "@ductura/ui";

import { scanBarcode } from "./barcode";
import { lookupSource, type SearchHit, type SourceLookup, type SourceSearch } from "./lookup";
import { quickSourceHr as t } from "./messages.hr";
import styles from "./QuickSource.module.css";

export type QuickSourceProps = {
  onClose: () => void;
  onSubmit: (source: SourceDraft, action: SourceFormAction) => void;
  allowCite?: boolean;
  disabled?: boolean;
  lookup?: SourceLookup;
  /** Prototype sources2.js: the same field takes a title; absent, only a DOI or an ISBN is accepted. */
  search?: SourceSearch;
  /** ED-CIJELI (prototype sources2.js scan): a scanned ISBN that is already in the identifier field. */
  initialIdentifier?: string;
  /** LM-N4-WEB: tells the host what the student types into the identifier field. */
  onIdentifierChange?: (value: string) => void;
  /** ED-CIJELI (r.524, prototype text2.js t2NewSrc): the author and year of a citation typed as text, already in the form. */
  prefill?: { author: string; year?: number };
};

/** A source author as the hit list shows it: the family name, or the organisation. */
function authorName(author: SourceDraft["authors"][number]): string {
  return author.kind === "person" ? author.family : author.name;
}

const lookupError = { limited: t.limited, invalid: t.invalid, not_found: t.notFound, unavailable: t.unavailable, offline: t.offline, failed: t.failed };
const scanError = { unsupported: t.scanUnsupported, none: t.scanNone, failed: t.scanFailed };

/** Quick source (E§3.3): fill the same bibliography form by hand, by lookup or from a book's ISBN barcode. */
export function QuickSource({ onClose, onSubmit, allowCite, disabled, lookup, search, initialIdentifier = "", onIdentifierChange, prefill }: QuickSourceProps) {
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [operation, setOperation] = useState<"scan" | "lookup" | null>(null);
  const [result, setResult] = useState<{ text: string; error: boolean } | null>(null);
  const [draft, setDraft] = useState<{ key: number; source: SourceDraft } | undefined>(() => prefill?.author
    ? { key: -1, source: { type: "book", authors: [{ kind: "person", family: prefill.author, given: "" }], title: "", year: prefill.year as number, place: "", publisher: "" } }
    : undefined);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const run = useRef(0);
  useEffect(() => () => { run.current += 1; }, []);

  async function find(input: string, mine: number) {
    setOperation("lookup");
    setResult(null);
    setHits(null);
    const outcome = await lookupSource(input, lookup, search);
    if (mine !== run.current) return;
    setOperation(null);
    if (outcome.state === "results") {
      setHits(outcome.hits);
      setResult({ text: t.results.replace("{n}", String(outcome.hits.length)), error: false });
    } else if (outcome.state === "found") {
      setDraft({ key: mine, source: outcome.draft });
      setResult({ text: t.found, error: false });
    } else {
      setResult({ text: lookupError[outcome.state], error: true });
    }
  }

  async function scan(file: File, mine: number) {
    setOperation("scan");
    setResult(null);
    const outcome = await scanBarcode(file);
    if (mine !== run.current) return;
    if (outcome.kind === "isbn") {
      setIdentifier(outcome.isbn);
      await find(outcome.isbn, mine);
    } else {
      setOperation(null);
      setResult({ text: scanError[outcome.kind], error: true });
    }
  }

  function choosePhoto() {
    if (disabled || operation !== null) return;
    if (!globalThis.BarcodeDetector) {
      setResult({ text: t.scanUnsupported, error: true });
      return;
    }
    // Keep the file picker out of the dialog's Tab order; the visible button opens it.
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = "image/*";
    picker.setAttribute("capture", "environment");
    const mine = ++run.current;
    picker.addEventListener("change", () => {
      const file = picker.files?.[0];
      if (file && mine === run.current) void scan(file, mine);
    }, { once: true });
    picker.click();
  }

  const status = operation === "scan" ? t.scanning : operation === "lookup" ? t.searching : result?.text;
  return (
    <div className={styles.content}>
      <form className={styles.lookup} onSubmit={(event) => {
        event.preventDefault();
        if (!disabled && operation === null) void find(identifier, ++run.current);
      }} noValidate>
        <p className={styles.hint}>{t.hint}</p>
        <TextField label={t.identifier} value={identifier} disabled={disabled} invalid={result?.error} onChange={(event) => {
          run.current += 1;
          setIdentifier(event.currentTarget.value);
          onIdentifierChange?.(event.currentTarget.value);
          setOperation(null);
          setResult(null);
          setHits(null);
        }} />
        <div className={styles.buttons}>
          <Button type="submit" tone="secondary" size="small" disabled={disabled} aria-disabled={operation !== null}>
            {t.lookup}
          </Button>
          <Button tone="secondary" size="small" disabled={disabled} aria-disabled={operation !== null} onClick={choosePhoto}>
            {t.scan}
          </Button>
        </div>
        <p role="status" className={styles.status} data-error={result?.error || undefined}>{status}</p>
        {hits !== null && (
          <ul className={styles.hits} aria-label={t.pick}>
            {hits.map((hit, i) => (
              <li key={`${hit.doi ?? ""}-${i}`}>
                <button type="button" className={styles.hit} disabled={disabled} onClick={() => {
                  setDraft({ key: ++run.current, source: hit.draft });
                  setHits(null);
                  setResult({ text: t.picked, error: false });
                }}>
                  <b>{hit.draft.title}</b>
                  <span>{[hit.draft.authors.map(authorName).join(", "), hit.draft.year].filter((x) => x !== undefined && x !== "").join(", ")}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>
      <SourceForm key={draft?.key ?? "manual"} open embedded initial={draft?.source}
        allowCite={allowCite} disabled={disabled} onClose={onClose} onSubmit={onSubmit} />
    </div>
  );
}
