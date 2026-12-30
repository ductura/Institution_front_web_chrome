import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { kindClass, type LookKind } from "./kinds";
import { KindIcon } from "./KindIcon";
import { ReplayDialog } from "./ReplayDialog";
import { snippet, type SearchIndex } from "./search";
import { searchMessages as sm } from "./search.messages.hr";

/**
 * "Pretraži zapis", in the rows of the approved prototype (`PR.trazi`, `trazi`): the words of the record, including what was
 * taken out afterwards. A click, or Enter on the chosen one (the first until an arrow chooses another), jumps to that change
 * and closes the dialog.
 */
export function Search({ initialQuery = "", index, kinds, placeOf, onJump, onClose }: {
  initialQuery?: string; index: SearchIndex; kinds: ReadonlyMap<number, LookKind>; placeOf: (blockId: string) => string; onJump: (change: number, words: string) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [active, setActive] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  // A long work is searched a moment after the key, so typing is never held back by the search.
  const asked = useDeferredValue(query);
  const typed = asked.trim().length > 1;
  const found = useMemo(() => index.search(typed ? asked : ""), [index, asked, typed]);
  useEffect(() => setActive(null), [found]);
  useEffect(() => { list.current?.querySelector<HTMLElement>("[aria-selected=true]")?.scrollIntoView?.({ block: "nearest" }); }, [active]);
  const jump = (change: number) => {
    // A deferred list may still belong to the previous input.
    if (asked !== query) return;
    onClose();
    onJump(change, asked);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      const hit = found.hits[active ?? 0];
      if (hit !== undefined) { e.preventDefault(); jump(hit.index); }
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && found.hits.length > 0) {
      e.preventDefault();
      const down = e.key === "ArrowDown";
      setActive((a) => (a === null ? (down ? 0 : found.hits.length - 1) : Math.max(0, Math.min(found.hits.length - 1, a + (down ? 1 : -1)))));
    }
  };
  const cut = found.total > found.hits.length;
  return (
    <ReplayDialog title={sm.searchTitle} onClose={onClose} initialFocus={input}>
      <input ref={input} type="search" autoComplete="off" spellCheck={false} maxLength={160} aria-label={sm.searchLabel} aria-description={sm.searchHint} placeholder={sm.searchPlaceholder}
        role="combobox" aria-expanded={found.hits.length > 0} aria-controls="rp-search-results" aria-activedescendant={active === null ? undefined : `rp-hit-${active}`}
        value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown} />
      <p role="status" className={typed && (found.total === 0 || cut) ? "nema" : "vh"}>
        {!typed ? "" : found.total > 0 ? sm.resultsCount(found.total, found.hits.length) : sm.noResults}
      </p>
      <ul ref={list} id="rp-search-results" role="listbox" aria-label={sm.searchTitle} className="popis" hidden={found.hits.length === 0}>
        {found.hits.map((hit, i) => {
          const s = snippet(hit);
          const kind = kinds.get(hit.index) ?? "type";
          return (
            <li key={i} role="presentation">
              <button id={`rp-hit-${i}`} type="button" className="red" role="option" tabIndex={-1} aria-selected={i === active} data-kind={hit.kind} onClick={() => jump(hit.index)}>
                <span className={`ik ${kindClass(kind)}`}><KindIcon name={kind} /></span>
                <b>{s.cutBefore && "… "}{s.before}{s.match}{s.after}{s.cutAfter && " …"}</b>{" "}
                <i aria-hidden="true">{hit.index}</i>
                <small>{placeOf(hit.blockId)}<span className="vh">{sm.hitWhat(hit.index, hit.kind === "removed")}</span></small>
              </button>
            </li>
          );
        })}
      </ul>
    </ReplayDialog>
  );
}