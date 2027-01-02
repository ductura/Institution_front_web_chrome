// ED-POB-44: the macros of a work (`formulaMacros`, document v5 §2.27) as macros of KaTeX.
import { createContext } from "react";

import type { FormulaMacro } from "../../../../../editor-core/src/document/document/schema";
import { normalizeUnits } from "./units.ts";

export type Macros = readonly FormulaMacro[];
export const NO_MACROS: Macros = [];

/** The macros of a document as read, whether it is the saved work or the editor's `doc.attrs`. */
export const macrosOf = (holder: unknown): Macros => {
  const list = (holder as { formulaMacros?: unknown } | null | undefined)?.formulaMacros;
  return Array.isArray(list) ? (list as Macros) : NO_MACROS;
};

/** The macros of the work shown around a read-only formula. */
export const WorkMacros = createContext<Macros>(NO_MACROS);

/** What the KaTeX expander gives a function macro; only what is used here. */
type Expander = { _getExpansion: (name: string) => { tokens: unknown[] } };

/** A fresh object each time: KaTeX writes into the one it is given. */
export function katexMacros(macros: Macros): Record<string, string | ((expander: Expander) => unknown)> {
  const all: Record<string, string | ((expander: Expander) => unknown)> = {};
  for (const { name, args, body } of macros) {
    const held = `\\ductura@${name.slice(1)}`;
    all[held] = normalizeUnits(body);
    // KaTeX would count only the arguments the body uses; the call carries all it declares.
    all[name] = (expander) => ({ tokens: expander._getExpansion(held).tokens, numArgs: args });
  }
  return all;
}
