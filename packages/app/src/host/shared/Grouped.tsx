"use client";
import { Button, SearchField, hrCount, searchMatcher } from "@ductura/ui";
import { useReturnScroll, useReturnState } from "./return-state";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useAppearance } from "../settings/display/Appearance";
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
      {/* Daniel 18. 12.: the filters, the grouping and "Proširi sve" share one row, as on the student's tasks. */}
      <div className={css.controls}>
        {filters}
        <span className={css.end}>
          {!focus && !flat && entries.length > 0 && (
            <button type="button" className={css.quiet} onClick={() => setOpen(entries.map(([key]) => key), !all)}>
              {all ? "Sažmi sve" : "Proširi sve"}
            </button>
          )}
        </span>
        <GroupMenu
          value={mode}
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
                <span>{count ? count(group.items) : group.items.length}</span>
              </button>
              <div hidden={!open}>{children(group.items, open, term, mode as GroupMode)}</div>
            </section>
          );
        })
      )}
    </div>
  );
}

/**
 * The grouping chooser, built like the order menu on the student's tasks: a quiet button whose
 * choices open in the page and push the list down; closed, the row folds to nothing and is inert.
 */
function GroupMenu({ value, options, onChange }: {
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();
  const current = options.find(option => option.value === value) ?? options[0]!;
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  return (
    <div className={css.menu} ref={root} onKeyDown={event => {
      if (!open || event.key !== "Escape" || event.nativeEvent.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      toggle.current?.focus();
    }}>
      <button ref={toggle} type="button" className={css.menuBtn} aria-expanded={open} aria-controls={id}
        aria-label={`Grupiranje: ${current.label}`} onClick={() => setOpen(was => !was)}>
        <span aria-hidden="true">{current.label}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <div className={css.pop} id={id} role="group" aria-label="Grupiranje" data-open={open} inert={!open}>
        <div className={css.popInner}>
          {options.map(option => (
            <button key={option.value} type="button" aria-pressed={option.value === value}
              onClick={() => { onChange(option.value); setOpen(false); toggle.current?.focus(); }}>{option.label}</button>
          ))}
        </div>
      </div>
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
