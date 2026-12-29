import { MAX_CELL_CODE_POINTS, MAX_TABLE_CELLS } from "@/components/editor/rich/table-image/table-ops";

export const tableLimitsHr = {
  size: `Tablica može imati najviše ${MAX_TABLE_CELLS} ćelija. Podijelite podatke u dvije tablice.`,
  text: `Ćelija može sadržavati najviše ${MAX_CELL_CODE_POINTS} znakova. Skratite tekst ili dio premjestite u drugu ćeliju.`,
  merge: `Spojeni tekst premašio bi ${MAX_CELL_CODE_POINTS} znakova. Odaberite manje ćelija ili skratite tekst.`,
} as const;
