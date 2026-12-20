// STE-PRE-1 (logic): the full text of the student's declaration as the teacher gets it, with the link to the
// faculty's rules (pravilnik). The link is data of the faculty's configuration, never invented here: without a
// valid https address no link is offered. Nothing is sent anywhere; this only shapes what is already read.
import type { Declared } from "./model";
import { declarationStepText as t } from "./messages.hr";

export type FullTextLine = { readonly label: string; readonly value: string };

export type DeclarationFullText = {
  readonly title: string;
  readonly meta: string;
  readonly form: string;
  readonly lines: readonly FullTextLine[];
  /** The rules the declaration refers to; null when the faculty gives no usable address. */
  readonly rulesHref: string | null;
};

/** Only an absolute https address is a link; anything else (script, relative, malformed) is dropped. */
export function rulesLinkOf(href: string | null | undefined): string | null {
  if (typeof href !== "string") return null;
  try {
    const url = new URL(href.trim());
    return url.protocol === "https:" && url.hostname !== "" ? url.toString() : null;
  } catch {
    return null;
  }
}

const orNone = (value: string, empty: string) => (value.trim() === "" ? empty : value.trim());

/** The whole declaration in reading order; empty fields say so instead of disappearing. */
export function declarationFullText(declared: Declared, rulesHref?: string | null): DeclarationFullText {
  const used = declared.form === "used";
  return {
    title: t.title,
    meta: t.meta,
    form: used ? t.formUsed : t.formNone,
    lines: [
      { label: t.tools, value: orNone(declared.tools, t.noTools) },
      { label: t.purpose, value: orNone(declared.purpose, t.noValue) },
      { label: t.phase, value: orNone(declared.phase, t.noValue) },
      { label: t.humanHelp, value: orNone(declared.humanHelp.text, t.noValue) },
    ],
    rulesHref: rulesLinkOf(rulesHref),
  };
}
