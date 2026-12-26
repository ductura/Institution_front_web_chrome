/** ED-POB-111. Only bibliographic fields cross the existing CSL-JSON boundary.
 * EndNote attachments, database identifiers, notes and file paths stay local. */
// EndNote XML reference numbers differ from the tagged text format.
// Keep the label and number together so both exports use the same CSL type.
const types = [
  ["5", "book section", "chapter"], ["6", "book", "book"], ["12", "web page", "webpage"],
  ["17", "journal article", "article-journal"], ["19", "magazine article", "article-magazine"],
  ["23", "newspaper article", "article-newspaper"], ["27", "report", "report"], ["32", "thesis", "thesis"],
  ["43", "electronic article", "article-journal"], ["44", "electronic book", "book"],
  ["47", "conference paper", "paper-conference"], ["60", "electronic book section", "chapter"],
] as const;

function webUrl(record: Element) {
  for (const node of record.querySelectorAll(":scope > urls > related-urls > url")) {
    const value = node.textContent?.trim();
    if (!value || !/^https?:\/\/[^\s\\]+$/i.test(value)) continue;
    try {
      const url = new URL(value);
      if (!url.username && !url.password) return value;
    } catch { /* A later related URL may still be usable. */ }
  }
  return undefined;
}

function accessDate(value: string | undefined) {
  const match = value?.match(/^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/);
  if (!match) return undefined;
  const parts = [Number(match[1]), Number(match[3]), Number(match[4])] as const;
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (date.getUTCFullYear() === parts[0] && date.getUTCMonth() + 1 === parts[1] && date.getUTCDate() === parts[2])
    return { "date-parts": [parts] };
  return undefined;
}

function person(name: string) {
  const comma = name.indexOf(",");
  if (comma < 0) {
    const words = name.split(/\s+/);
    return words.length === 1 ? { literal: name } : { family: words.at(-1)!, given: words.slice(0, -1).join(" ") };
  }
  // EndNote escapes the first internal comma of a corporate name by doubling it.
  if (name.includes(",,") || name.endsWith(",")) return { literal: name.replace(/,$/, "").replace(",,", ",").trim() };
  const family = name.slice(0, comma).trim();
  const [given, ...suffix] = name.slice(comma + 1).split(",");
  return { family, given: given!.trim(), suffix: suffix.join(",").trim() || undefined };
}

function item(record: Element) {
  const field = (path: string) => record.querySelector(":scope > " + path)?.textContent?.trim() || undefined;
  const people = (path: string) => Array.from(record.querySelectorAll(":scope > contributors > " + path))
    .map(node => node.textContent?.trim()).filter((name): name is string => !!name).map(person);
  const label = record.querySelector(":scope > ref-type")?.getAttribute("name")?.trim().toLowerCase();
  const number = field("ref-type");
  const type = types.find(([id, name]) => label ? name === label : id === number)?.[2];
  if (!type) return null;
  const year = field("dates > year") ?? field("dates > pub-dates > date")?.match(/^\d{4}(?=$|[-/])/)?.[0];
  const url = webUrl(record);
  const doi = field("electronic-resource-num")?.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "");
  const secondary = field("titles > secondary-title");
  // For a book the secondary contributor is a series editor, not the book editor.
  const editor = type === "book" ? people("tertiary-authors > author") : people("secondary-authors > author");
  return {
    type, title: field("titles > title"), author: people("authors > author"),
    editor, "container-title": secondary ?? field("periodical > full-title"),
    issued: year && /^\d{4}$/.test(year) ? { "date-parts": [[Number(year)]] } : undefined,
    accessed: accessDate(field("access-date")),
    volume: field("volume"), issue: field("number"), page: field("pages"),
    publisher: field("publisher"), "publisher-place": field("pub-location"),
    DOI: doi && /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : undefined,
    ISBN: type === "book" || type === "chapter" ? field("isbn") : undefined,
    URL: url,
  };
}

export function endNoteToCsl(xml: string, limit: number) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) return { error: "invalid" } as const;
  const doc = new DOMParser().parseFromString(xml.replace(/^\uFEFF/, "").trim(), "application/xml");
  const root = doc.documentElement;
  const groups = root.tagName === "records" ? [root] : root.querySelectorAll(":scope > records");
  if (doc.querySelector("parsererror") || !["xml", "records"].includes(root.tagName) || groups.length !== 1)
    return { error: "invalid" } as const;
  const records = groups[0]!.children;
  if (records.length > limit) return { error: "limit" } as const;
  if (root.querySelectorAll("record").length !== records.length) return { error: "invalid" } as const;
  const rows = [];
  for (const record of Array.from(records)) {
    if (record.tagName !== "record") return { error: "invalid" } as const;
    const row = item(record);
    if (!row) return { error: "unsupported", index: rows.length + 1 } as const;
    rows.push(row);
  }
  return { text: JSON.stringify(rows) } as const;
}
