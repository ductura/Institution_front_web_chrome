import type { ReactNode } from "react";

/** What a slides or a sheet reading puts under the work; a function gets the revision on screen, null while none is. */
export type BelowReader = ReactNode | ((shown: number | null) => ReactNode);

export const renderBelow = (below: BelowReader, shown: number | null): ReactNode =>
  typeof below === "function" ? below(shown) : below;
