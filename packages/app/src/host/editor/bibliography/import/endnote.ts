/** ED-POB-111. Only bibliographic fields cross the existing CSL-JSON boundary.
 * EndNote attachments, database identifiers, notes and file paths stay local. */
const kinds = new Map([
  ["journal article", "article-journal"], ["magazine article", "article-magazine"],
  ["newspaper article", "article-newspaper"], ["book", "book"], ["book section", "chapter"],
  ["conference paper", "paper-conference"], ["web page", "webpage"], ["electronic article", "article-journal"],
  ["thesis", "thesis"], ["report", "report"],
]);
const numbers = new Map([["17", "article-journal"], ["6", "book"], ["5", "chapter"], ["12", "webpage"]]);

function person(name: string) {
  const comma = name.indexOf(",");
  if (comma < 0) {
    const words = name.split(/\s+/);
    return words.length === 1 ? { literal: name } : { family: words.at(-1)!, given: words.slice(0, -1).join(" ") };
  }
  if (name.endsWith(",")) return { literal: name.slice(0, -1).trim() };
  const family = name.slice(0, comma).trim();
  return { family, given: name.slice(comma + 1).trim() };
}

function item(record: Element) {
  const field = (path: string) => record.querySelector(":scope > " + path)?.textContent?.trim() || undefined;
  const people = (path: string) => Array.from(record.querySelectorAll(":scope > contributors > " + path))
    .map(node => node.textContent?.trim()).filter((name): name is string => !!name).map(person);
  const label = record.querySelector(":scope > ref-type")?.getAttribute("name")?.trim().toLowerCase();
  const type = kinds.get(label ?? "") ?? numbers.get(field("ref-type") ?? "");
  if (!type) return null;
  const year = field("dates > year");
  const url = field("urls > related-urls > url");
  const secondary = field("titles > secondary-title");
  const accessed = field("access-date");
  return {
    type, title: field("titles > title"), author: people("authors > author"),
    editor: people("secondary-authors > author"), "container-title": secondary ?? field("periodical > full-title"),
    issued: year && /^\d{4}$/.test(year) ? { "date-parts": [[Number(year)]] } : undefined,
    accessed: accessed && /^\d{4}-\d{2}-\d{2}$/.test(accessed) ? { "date-parts": [accessed.split("-").map(Number)] } : undefined,
    volume: field("volume"), issue: field("number"), page: field("pages"),
    publisher: field("publisher"), "publisher-place": field("pub-location"),
    DOI: field("electronic-resource-num")?.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, ""),
    ISBN: type === "book" || type === "chapter" ? field("isbn") : undefined,
    URL: url && /^https?:\/\//i.test(url) ? url : undefined,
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
  const rows = [];
  for (const record of Array.from(records)) {
    if (record.tagName !== "record") return { error: "invalid" } as const;
    const row = item(record);
    if (!row) return { error: "unsupported", index: rows.length + 1 } as const;
    rows.push(row);
  }
  return { text: JSON.stringify(rows) } as const;
}
