// ED-CIJELI (prototype text2.js plainPop): a citation typed as text, "(Autor, 2020)", is offered the source of the work's
// list that fits its author and year; the other sources stay behind "Drugi izvor iz popisa". Only reads the work.
import type { Node as PmNode } from "@tiptap/pm/model";

import { sourcesOf } from "./hole-source";
import type { Place } from "./marks-model";

export type PlainSources = {
  /** The typed text, "(Autor, 2020)". */
  readonly text: string;
  /** The author and the year of it ("Autor", 2020), for the new source; empty author when the text does not read so. */
  readonly author: string;
  readonly year?: number;
  readonly match: readonly { id: string; label: string }[];
  readonly rest: readonly { id: string; label: string }[];
};

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/gu, "");
const SKIP = /^(?:i|et|al\.?|sur\.?)$/u;

/** The sources that fit the author and year typed at `place`, and the others. */
export function plainSources(doc: PmNode, place: Place): PlainSources {
  const text = doc.textBetween(place.from, place.to, "", "");
  const inner = /^\((.*),\s*(\d{4})[a-z]?\)$/u.exec(text);
  const names = fold(inner?.[1] ?? "").split(/[\s,]+/u).filter((w) => w.length > 1 && !SKIP.test(w));
  const year = inner?.[2] ?? "";
  const all = sourcesOf(doc);
  const fits = (label: string) => year !== "" && label.includes(year) && names.some((w) => fold(label).includes(w));
  const author = (inner?.[1] ?? "").trim();
  return { text, author, ...(year ? { year: Number(year) } : {}), match: all.filter((s) => fits(s.label)), rest: all.filter((s) => !fits(s.label)) };
}
