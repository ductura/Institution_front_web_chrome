// DAN-1633: the model of the checks is Lekta's (packages/lekta/src/core/types.ts). Ductura adds only what Lekta's model
// does not have: footnotes of the editor and the area of legal papers.
import type { Taxon } from "./taxa";
import type { CoreArea as LektaArea, CoreDoc as LektaDoc, CoreFinding as LektaFinding } from "../../../../../lekta/ductura/jezgra.mjs";

export type { CoreBlock, CoreBlockKind, CoreCitation, CoreRules, CoreSource, CoreStatus } from "../../../../../lekta/ductura/jezgra.mjs";

/** A footnote of the work, numbered from 1 in the order the editor holds them. */
export type CoreFootnote = { readonly id: number; readonly text: string };
/** A Latin species name found in block `block` (PRAZ-36). */
export type CoreTaxon = Taxon & { readonly block: number };
/** `footnotes` is absent when the reader did not collect them; they then read as none. */
/** A table or a picture with no declared source; `number` is its place among the work's elements of that kind. */
export type CoreUnsourced = { readonly kind: "table" | "figure"; readonly number: number; readonly block: number };
export type CoreDoc = LektaDoc & { readonly footnotes?: readonly CoreFootnote[]; readonly taxa?: readonly CoreTaxon[]; readonly unsourced?: readonly CoreUnsourced[] };
export type CoreArea = LektaArea | "legal" | "keywords";
export type CoreFinding = Omit<LektaFinding, "area"> & { readonly area: CoreArea };
export type CoreReport = { readonly findings: readonly CoreFinding[]; readonly deviations: number };
