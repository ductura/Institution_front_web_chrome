// ED-NOV-04: local hints, never an identity check. Only the kind and UTF-16 position leave this function.
type Kind = "name" | "oib" | "date" | "address" | "email" | "phone";
type Hit = { kind: Kind; offset: number };

// Horizontal separators only. A heading must not claim a name from the following paragraph.
const nameLabel = /(?<![\p{L}\d_])(?:ime(?:[ \t]+i[ \t]+prezime)?|prezime|student(?:ica)?|autor(?:ica)?|ispitanik|ispitanica|pacijent(?:ica)?|mentor(?:ica)?)[ \t]*[:–-][ \t]*/giu;
const person = /\p{Lu}[\p{L}'’-]{1,39}(?![\p{L}\d_])/uy;
const addressLabel = /(?<![\p{L}\d_])(?:adresa(?:[ \t]+(?:stanovanja|prebivališta))?|prebivalište|boravište)[ \t]*[:–-][ \t]*/giu;
const street = /(?<![\p{L}\d_])(?:ulica|ul\.|trg|avenija|obala|šetalište|prilaz)[ \t]+/giu;
const streetEnd = /(?:[\p{L}][\p{L}.'’-]{0,39}[ \t]{1,6}){1,6}\d{1,5}\p{L}?(?![\p{L}\d_])/uy;
const namedStreet = /(?<![\p{L}\d_])\p{Lu}[\p{L}'’-]{1,35}(?:ova|eva|ića|ska|čka|ška|[ \t]ulica)[ \t]{1,6}\d{1,3}\p{L}?(?![\p{L}\d_])/gu;
const date = /(?<![\p{L}\d_])(\d{1,2})\.[ \t\u00a0]*(\d{1,2})\.[ \t\u00a0]*(\d{4})(?![\p{L}\d_])/gu;
const phone = /(?<![\p{L}\d_+])(?:\+385|00385|0)[ \u00a0-]?(?:\([1-9]\d?\)|[1-9]\d?)[ \u00a0/-]?\d{3}[ \u00a0-]?\d{3,4}(?![\p{L}\d_])/gu;
const oib = /(?<![\p{L}\d_+])\d{11}(?![\p{L}\d_])/gu;
const email = /(?<![\p{L}\d_.+-])[\p{L}\d_.+-]{1,64}@[\p{L}\d-]{1,63}(?:\.[\p{L}\d-]{1,63}){1,16}(?![\p{L}\d_-])/gu;

function validDate(day: number, month: number, year: number): boolean {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return year > 0 && day > 0 && day <= (lengths[month - 1] ?? 0);
}

export function personalHits(text: string): Hit[] {
  const hits: (Hit & { end?: number })[] = [];
  for (const match of text.matchAll(email)) {
    const [local, domain] = match[0].split("@");
    if (!local || !domain || local.startsWith(".") || local.endsWith(".") || local.includes("..")) continue;
    if (!/\.\p{L}{2,}$/u.test(domain) || domain.split(".").some((part) => part.startsWith("-") || part.endsWith("-"))) continue;
    hits.push({ kind: "email", offset: match.index, end: match.index + match[0].length });
  }

  // A phone or a numbered mailbox may contain eleven digits. Keep just the outer finding.
  for (const match of text.matchAll(phone)) {
    hits.push({ kind: "phone", offset: match.index, end: match.index + match[0].length });
  }
  for (const match of text.matchAll(oib)) hits.push({ kind: "oib", offset: match.index });
  for (const match of text.matchAll(date)) {
    if (validDate(Number(match[1]), Number(match[2]), Number(match[3]))) hits.push({ kind: "date", offset: match.index });
  }

  const nameAt = new RegExp(person);
  const streetAt = new RegExp(streetEnd);
  for (const match of text.matchAll(nameLabel)) {
    const offset = match.index + match[0].length;
    nameAt.lastIndex = offset;
    if (nameAt.test(text)) hits.push({ kind: "name", offset });
  }
  for (const pattern of [street, addressLabel]) {
    for (const match of text.matchAll(pattern)) {
      const offset = match.index + match[0].length;
      streetAt.lastIndex = offset;
      if (!streetAt.test(text)) continue;
      const from = pattern === street ? match.index : offset;
      hits.push({ kind: "address", offset: from, end: streetAt.lastIndex });
    }
  }
  for (const match of text.matchAll(namedStreet)) hits.push({ kind: "address", offset: match.index });

  // A labelled street can also match its shorter form. Prefer the outer range at the same offset.
  hits.sort((a, b) => a.offset - b.offset || (b.end ?? 0) - (a.end ?? 0));
  const result: Hit[] = [];
  let until = 0;
  for (const { kind, offset, end } of hits) {
    if (offset < until) continue;
    result.push({ kind, offset });
    until = end ?? offset + 1;
  }
  return result;
}
