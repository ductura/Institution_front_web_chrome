// Types of ./jezgra.mjs. The model is Lekta's own (src/core/types.ts, types only), so it cannot drift.
import type { CoreDoc, CoreReport, CoreRules } from "../src/core/types.ts";

export type * from "../src/core/types.ts";
export function runCore(doc: CoreDoc, rules: CoreRules): CoreReport;
export function bodyWords(doc: CoreDoc): number;
export function aliasesOf(name: string): string[];
export const LITERATURE: RegExp;
export function normalize(value: string): string;
export function normalizedWithoutLeadingNumber(raw: string): string;
export function matchesAlias(rawText: string, normalizedAliases: readonly string[]): boolean;
