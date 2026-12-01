"use client";

import { useState } from "react";
import { SearchField } from "../search-field/SearchField";
import { searchableListHr as t } from "./messages.hr";
import { filterItems, type SearchableListItem } from "./search";
import styles from "./SearchableList.module.css";

export type SearchableListProps<T extends SearchableListItem = SearchableListItem> = {
  items: readonly T[];
  onSelect: (item: T) => void;
  label?: string;
  resultsLabel?: string;
  emptyMessage?: string;
  noResultsMessage?: string;
  pending?: boolean;
  disabled?: boolean;
  error?: string;
};

export function SearchableList<T extends SearchableListItem>({
  items, onSelect, label = t.search, resultsLabel = t.results, emptyMessage = t.empty,
  noResultsMessage = t.noResults, pending = false, disabled = false, error,
}: SearchableListProps<T>) {
  const [query, setQuery] = useState("");
  const results = pending || error ? [] : filterItems(items, query);
  const status = pending ? t.loading : error ? null : items.length === 0 ? emptyMessage : results.length === 0 ? noResultsMessage : null;

  return (
    <div className={styles.search}>
      <SearchField label={label} fill enterChoosesFirst value={query} onChange={setQuery} disabled={disabled}
        suggestionsLabel={resultsLabel}
        suggestions={disabled ? [] : [{ id: "results", items: results.map((item) => ({ id: item.id, label: item.label, detail: item.description })) }]}
        onSelectSuggestion={(chosen) => {
          const item = results.find((entry) => entry.id === chosen.id);
          if (item) onSelect(item);
        }} />
      {error && <p role="alert">{error}</p>}
      <div role="status">{status}</div>
    </div>
  );
}
