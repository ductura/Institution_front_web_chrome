"use client";
import { Button, SearchField, hrCount, searchMatcher } from "@ductura/ui";
import { useReturnScroll, useReturnState } from "./return-state";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAppearance } from "../settings/display/Appearance";
import { InlineChoice } from "./InlineChoice";
import css from "./Grouped.module.css";

type Bucket<T> = { label: string; items: T[] };
/** How the list is drawn: by the primary key, by the alternative one, or as one flat list. */
export type GroupMode = "primary" | "secondary" | "flat";
type Props<T> = {
  items: readonly T[];
  scope: string;
  label: string;
  by: (item: T) => string;
  identity?: (item: T) => string;
  alternative?: { label: string; by: (item: T) => string };
  filters?: ReactNode;
  initialQuery?: string;
  queryTrigger?: object;
  search?: (item: T) => string | readonly string[];
  summary?: (items: readonly T[]) => ReactNode;
  count?: (items: readonly T[]) => number;
  children: (items: readonly T[], expanded?: boolean, term?: string, mode?: GroupMode) => ReactNode;
};

export function Grouped<T>({
  items,
  scope,
  label,
  by,
  identity,
  alternative,
  filters,
  initialQuery = "",
  queryTrigger,
  search,
  count,
  summary,
  children,
}: Props<T>) {
  const focus = useAppearance().look === "Focus";
  const storage = "ductura.group." + scope;
  const [mode, select] = useReturnState<string>(storage, () => {
    try {
      const kept = localStorage.getItem(storage);
      if (kept === "flat" || (kept === "secondary" && alternative)) return kept;
    } catch {
      /* optional */
    }
    return "primary";
  });
  const [expanded, expand] = useReturnState<Set<string>>(storage + ":open", () => new Set());
  const [foldedHits, foldHits] = useReturnState<Set<string>>(storage + ":fold", () => new Set());
  const [query, find] = useReturnState(storage + ":query", initialQuery);
  const pager = useReturnState(storage + ":position", 0);
  const [, resetPosition] = pager;
  const field = useRef<HTMLInputElement>(null);
  const previousTarget = useRef({ initialQuery, queryTrigger });
  const [animate, transition] = useState(false);
  useReturnScroll(items.length > 0);
  useEffect(() => {
    // On Back the initial search must not overwrite the restored visit.
    const previous = previousTarget.current;
    previousTarget.current = { initialQuery, queryTrigger };
    if (!initialQuery || (previous.initialQuery === initialQuery && previous.queryTrigger === queryTrigger)) return;
    resetPosition(0);
    find(initialQuery);
    foldHits(previous => previous.size ? new Set() : previous);
  }, [initialQuery, queryTrigger, find, foldHits, resetPosition]);
  const updateQuery = (value: string) => {
    find(value);
    resetPosition(0);
    foldHits(new Set());
  };
  const term = query.trim().toLocaleLowerCase("hr");
  const visible = useMemo(() => {
    if (!search || !term) return items;
    const match = searchMatcher(term);
    return items.filter(item => {
      const text = search(item);
      return typeof text === "string" ? match(text) : text.some(match);
    });
  }, [items, search, term]);
  const flat = mode === "flat";
  const groupBy = mode === "secondary" && alternative ? alternative.by : by;
  const entries = useMemo(() => {
    if (mode === "flat") return [];
    const groups = new Map<string, Bucket<T>>();
    for (const item of visible) {
      const name = groupBy(item);
      const id = mode + ":" + (mode === "primary" && identity ? identity(item) : name);
      const group = groups.get(id);
      if (group) group.items.push(item);
      else groups.set(id, { label: name, items: [item] });
    }
    return Array.from(groups);
  }, [visible, mode, groupBy, identity]);
  const isOpen = (id: string) => term ? !foldedHits.has(id) : expanded.has(id);
  // Filters may temporarily hide groups. Keep their choices until they return.
  const setOpen = (ids: readonly string[], open: boolean) => {
    const update = term ? foldHits : expand;
    const include = term ? !open : open;
    update(previous => {
      const next = new Set(previous);
      for (const id of ids) {
        if (include) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };
  const all = entries.every(([key]) => isOpen(key));
  const sequence = useMemo(() => focus && !flat ? entries.flatMap(([, group]) => group.items) : visible,
    [focus, flat, entries, visible]);

  if (!items.length)
    return (
      <>
        {filters}
        {children(items)}
      </>
    );
  return (
    <div className={css.root} data-group-scope={scope}>
      {search && (
        <SearchField
          className={css.search}
          fill
          label="Pretraži popis"
          clearLabel="Očisti pretragu"
          resultCount={visible.length}
          countText={n => hrCount(n, ["rezultat", "rezultata", "rezultata"])}
          value={query}
          inputRef={field}
          onChange={updateQuery}
        />
      )}
      {filters}
      <div className={css.controls}>
        <InlineChoice<string> label="Grupiranje" value={mode}
          options={[
            { value: "primary", label },
            ...(alternative ? [{ value: "secondary", label: alternative.label }] : []),
            { value: "flat", label: "Bez grupiranja" },
          ]}
          onChange={next => {
            transition(next === "flat");
            select(next);
            resetPosition(0);
            try {
              localStorage.setItem(storage, next);
            } catch {
              /* optional */
            }
          }}
          after={!focus && !flat && entries.length > 0 && (
            <button type="button" data-expand-all="" className={css.expand} onClick={() => setOpen(entries.map(([key]) => key), !all)}>
              {all ? "Sažmi sve" : "Proširi sve"}
            </button>
          )}
        />
      </div>
      {visible.length === 0 ? (
        <div className={css.empty}>
          <p role="status">Nema rezultata za ovaj odabir.</p>
          <Button tone="secondary" onClick={() => {
            updateQuery("");
            field.current?.focus();
          }}>Izbriši upit</Button>
        </div>
      ) : focus ? (
        <FocusList key={mode + query} items={sequence} pager={pager}>
          {subset => children(subset, true, term, flat ? "flat" : (mode as GroupMode))}
        </FocusList>
      ) : flat ? (
        <div className={animate ? css.reveal : undefined}>{children(visible, true, term, "flat")}</div>
      ) : (
        entries.map(([id, group]) => {
          const open = isOpen(id);
          return (
            <section className={css.group} key={id} data-appearance-card="">
              <button
                type="button"
                className={css.heading}
                aria-expanded={open}
                onClick={() => setOpen([id], !open)}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
                <strong>{group.label}</strong>
                {summary ? summary(group.items) : <span>{count ? count(group.items) : group.items.length}</span>}
              </button>
              <div hidden={!open}>{children(group.items, open, term, mode as GroupMode)}</div>
            </section>
          );
        })
      )}
    </div>
  );
}

/** Keep the full set available for export and bulk actions outside the pager. */
export function FocusList<T>({
  initialIndex = 0,
  pager,
  items,
  children,
}: {
  initialIndex?: number;
  pager?: [number, (index: number) => void];
  items: readonly T[];
  children: (items: readonly T[]) => ReactNode;
}) {
  const local = useState(initialIndex);
  const [position, move] = pager ?? local;
  const focus = useAppearance().look === "Focus";
  const index = Math.max(0, Math.min(position, items.length - 1));
  // Keep the displayed position after a shorter result set grows again.
  useEffect(() => {
    if (focus && items.length && position !== index) move(index);
  }, [focus, items.length, position, index, move]);
  if (!focus || items.length < 2) return <>{children(items)}</>;
  return (
    <>
      <div className={css.pager} role="group" aria-label="Kretanje po popisu"
        aria-keyshortcuts="Home End"
        onKeyDown={event => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          if (event.key !== "Home" && event.key !== "End") return;
          event.preventDefault();
          move(event.key === "Home" ? 0 : items.length - 1);
        }}>
        <button type="button" aria-label="Prethodno" onClick={() => move((index + items.length - 1) % items.length)}>
          ←
        </button>
        <span aria-live="polite" aria-atomic="true">
          {index + 1} od {items.length}
        </span>
        <button type="button" aria-label="Sljedeće" onClick={() => move((index + 1) % items.length)}>
          →
        </button>
      </div>
      {children([items[index]!])}
    </>
  );
}
