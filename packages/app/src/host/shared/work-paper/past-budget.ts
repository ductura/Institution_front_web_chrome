import { createContext, useMemo } from "react";

import { hasFormulas, useKatex } from "../../editor/formula/katex";
import type { Macros } from "../../editor/formula/macros";
import { pastBudgetNodes } from "../../editor/formula/render.ts";

const NONE: ReadonlySet<object> = new Set();

/** The formula nodes of the shown work that are past the bound for a whole work. */
export const PastBudget = createContext<ReadonlySet<object>>(NONE);

export function usePastBudget(nodes: readonly unknown[], macros?: Macros): ReadonlySet<object> {
  const state = useKatex(useMemo(() => hasFormulas(nodes), [nodes]));
  return useMemo(() => (state === "ready" ? pastBudgetNodes(nodes, macros) : NONE), [nodes, macros, state]);
}
