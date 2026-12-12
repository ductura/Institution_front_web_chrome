import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { Dialog } from "./Dialog";
import { snippet, type SearchIndex } from "./search";
import { searchMessages as sm } from "./search.messages.hr";
import styles from "./Dialogs.module.css";

/**
 * "Pretraži zapis": the words of the record, including what was taken out afterwards. A result names the paragraph, the change
 * and whether the words were added or removed; a click, or Enter on the chosen one, jumps to that change and closes the dialog.
 */
export function Search({ index, ordinalOf, onJump, onClose }: {
  index: SearchIndex; ordinalOf: (blockId: string) => number | null; onJump: (change: number) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // A long work is searched a moment after the key, so typing is never held back by the search.
  const asked = useDeferredValue(query);
  const found = useMemo(() => index.search(asked), [index, asked]);
  useEffect(() => setActive(0), [found]);
  useEffect(() => { list.current?.querySelector<HTMLElement>("[aria-selected=true]")?.scrollIntoView?.({ block: "nearest" }); }, [active, found]);
  const jump = (change: number) => { onClose(); onJump(change); };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      const hit = found.hits[active];
      if (hit !== undefined) { e.preventDefault(); jump(hit.index); }
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const last = found.hits.length - 1;
      setActive((a) => Math.max(0, Math.min(last, a + (e.key === "ArrowDown" ? 1 : -1))));
    }
  };
  const typed = asked.trim() !== "";
  return (
    <Dialog title={sm.searchTitle} onClose={onClose} initialFocus={input}>
      <label className={styles.query}>
        <svg aria-hidden="true" focusable="false" viewBox="0 0 256 256" width="18" height="18" fill="currentColor">
          <path d="M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z" />
        </svg>
        <input ref={input} type="search" autoComplete="off" spellCheck={false} maxLength={160} aria-label={sm.searchLabel} placeholder={sm.searchPlaceholder}
          role="combobox" aria-expanded={found.hits.length > 0} aria-controls="rp-search-results" aria-activedescendant={found.hits.length > 0 ? `rp-hit-${active}` : undefined}
          value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown} />
      </label>
      {!typed ? <p className={styles.text}>{sm.searchHint}</p>
        : <p className={styles.text} role="status">{found.total > 0 ? sm.resultsCount(found.total, found.hits.length) : sm.noResults}</p>}
      <div ref={list} id="rp-search-results" role="listbox" aria-label={sm.searchTitle} className={styles.results} hidden={found.hits.length === 0}>
        {found.hits.map((hit, i) => {
          const s = snippet(hit);
          const removed = hit.kind === "removed";
          return (
            <button key={i} id={`rp-hit-${i}`} type="button" role="option" tabIndex={-1} aria-selected={i === active} data-kind={hit.kind}
              className={`${styles.hit} ${removed ? styles.hitRemoved : ""}`} onClick={() => jump(hit.index)} onMouseMove={() => setActive(i)}>
              <small>{sm.hitWhere(ordinalOf(hit.blockId), hit.index, removed)}</small>
              {s.cutBefore && "…"}{s.before}<mark>{s.match}</mark>{s.after}{s.cutAfter && "…"}
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}
