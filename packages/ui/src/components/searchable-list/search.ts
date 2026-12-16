import { foldSearch as fold } from "../../search";

export type SearchableListItem = {
  id: string;
  label: string;
  description?: string;
  keywords?: string;
};

// Only normalize a row again when its searchable text changes. A row leaving
// the list need not be kept alive for subsequent keystrokes.
const normalized = new WeakMap<SearchableListItem, Omit<SearchableListItem, "id"> & { text: string }>();

function searchText(item: SearchableListItem) {
  const { label, description, keywords } = item;
  const cached = normalized.get(item);
  if (cached && cached.label === label && cached.description === description && cached.keywords === keywords) {
    return cached.text;
  }
  const text = fold([label, description, keywords].join(" "));
  normalized.set(item, { label, description, keywords, text });
  return text;
}

export function filterItems<T extends SearchableListItem>(items: readonly T[], query: string): readonly T[] {
  const terms = fold(query).trim().split(/\s+/u).filter(Boolean);
  if (!terms.length) return items;
  return items.filter((item) => {
    const text = searchText(item);
    return terms.every((term) => text.includes(term));
  });
}
