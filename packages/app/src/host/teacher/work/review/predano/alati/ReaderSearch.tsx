import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { around, findAll, type SearchBlock, type SearchHit } from "./search";
import { ToolDialog } from "./ToolDialog";
import { alatiMessages as t } from "./messages.hr";
import css from "./alati.module.css";

export type ReaderSearchProps = {
  /** Every paragraph of the submitted version, the literature included, in the order of the work. */
  readonly blocks: readonly SearchBlock[];
  /** The teacher chose a result (or pressed Enter for the first one): the frame goes to that place. */
  readonly onPick: (hit: SearchHit) => void;
  readonly onClose: () => void;
};

/** "Pronađi u radu": the whole version and its literature, up to 150 places, each with its chapter. */
export function ReaderSearch({ blocks, onPick, onClose }: ReaderSearchProps) {
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const hits = useMemo(() => findAll(blocks, deferred), [blocks, deferred]);
  const text = useMemo(() => new Map(blocks.map((b) => [b.id, b.text])), [blocks]);
  const asked = deferred.trim() !== "";

  const pick = (hit: SearchHit) => { onPick(hit); onClose(); };

  return (
    <ToolDialog title={t.search.title} onClose={onClose}>
    <div className={css.stack}>
      <input
        type="search"
        data-first="query"
        className={css.input}
        placeholder={t.search.placeholder}
        aria-label={t.search.title}
        value={query}
        autoComplete="off"
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          const first = hits[0];
          if (event.key === "Enter" && first !== undefined) { event.preventDefault(); pick(first); }
        }}
      />
      {!asked ? <p className={css.fine}>{t.search.hint}</p> : (
        <>
        <div className={css.fine} role="status">
          {hits.length === 0 ? t.search.none : t.search.results(hits.length)}
        </div>
      {hits.length > 0 ? (
        <div className={css.picker}>
          {hits.map((hit, index) => {
            const parts = around(text.get(hit.block) ?? "", hit);
            return (
              <button key={`${hit.block}:${hit.start}:${index}`} type="button" className={css.pick} onClick={() => pick(hit)}>
                <strong>{hit.title}</strong>
                <span>
                  …{parts.before}<mark>{parts.quote}</mark>{parts.after}…
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
        </>
      )}
    </div>
    </ToolDialog>
  );
}

/** Ctrl or Cmd with K opens the search from anywhere in the reading room (the browser's own bar stays on Ctrl+F). */
export function useSearchShortcut(open: () => void, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); open(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, enabled]);
}
