import type { DataTableProps } from "@ductura/ui";
import { useReturnState } from "./return-state";

/** Restore only navigation state. Row data is always read again from the current view. */
export function useTableVisit(scope: string) {
  const [sortState, onSortChange] = useReturnState<NonNullable<DataTableProps<unknown>["sortState"]> | null>(scope + ".sort", null);
  const [expandedRows, onExpandedRowsChange] = useReturnState<string[]>(scope + ".expanded", []);
  const [searchQuery, onSearchChange] = useReturnState(scope + ".query", "");
  return { searchQuery, onSearchChange, sortState, onSortChange, expandedRows, onExpandedRowsChange };
}
