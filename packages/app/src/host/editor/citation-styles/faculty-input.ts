// ED-FAK-02: a source of the document as the input of a faculty style. Nothing is guessed or filled in: an empty
// field stays empty, and what the style's input has no place for is listed, so it does not disappear silently.
import type { CitationInput } from "../../../../../lekta/ductura/stilovi.mjs";

type Person = Readonly<{ family: string; given?: string }>;
type Author = Person | Readonly<{ kind: "organization"; name: string }>;

/** The fields of a stored source this mapping reads; a source of the document is assignable to it. */
export type FacultySource = Readonly<{
  type: string;
  title: string;
  authors?: readonly Author[];
  editors?: readonly Person[];
  year?: number;
  thesisKind?: string;
  accessed?: string;
}> &
  Readonly<Partial<Record<TextField, string>>> &
  Readonly<{ translator?: readonly Person[] }>;

type TextField =
  | "place" | "publisher" | "journal" | "volume" | "issue" | "pages" | "bookTitle" | "url" | "doi" | "institution"
  | "gazette" | "gazetteIssue" | "celex" | "eli" | "edition" | "series" | "isbn";

/** The types Lekta's faculty templates know; the other types of a source have no faculty template. */
const TYPES: Readonly<Record<string, CitationInput["type"]>> = {
  book: "knjiga", article: "clanak", chapter: "poglavlje", web: "mrezni", thesis: "zavrsni", legislation: "propis",
};

const WORK_KIND: Readonly<Record<string, string>> = {
  undergraduate: "završni rad", graduate: "diplomski rad", specialist: "specijalistički rad", doctoral: "doktorski rad",
};

const UNPRINTED = ["edition", "translator", "series", "isbn", "celex", "eli"] as const;

// ";" separates names in Lekta's input and "{…}" marks an institution, so a name cannot carry them.
const name = (text: string): string => text.replace(/[;{}]/g, " ").replace(/\s+/g, " ").trim();

// The comma stays when there is no given name: without it "van Dijk" would be read as a name and a surname.
const author = (a: Author): string =>
  "kind" in a && a.kind === "organization"
    ? `{${name(a.name)}}`
    : `${name((a as Person).family)}, ${name((a as Person).given ?? "")}`.trimEnd();

/** "2026-07-02" as "2. 7. 2026."; anything else is kept as it is written. */
const date = (iso: string): string => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return parts ? `${Number(parts[3])}. ${Number(parts[2])}. ${parts[1]}.` : iso;
};

export type FacultyInput = Readonly<{ input: CitationInput; unprinted: readonly (typeof UNPRINTED)[number][] }>;

/** Null: no faculty template covers this type. */
export function facultyInput(source: FacultySource): FacultyInput | null {
  if (!Object.hasOwn(TYPES, source.type)) return null;
  const type = TYPES[source.type]!;
  const fields: Partial<Record<Exclude<keyof CitationInput, "type">, string | undefined>> = {
    title: source.title,
    authors: source.authors?.map(author).join("; "),
    editor: source.editors?.map((e) => name(`${e.given ?? ""} ${e.family}`)).join("; "),
    year: source.year?.toString(),
    container: type === "clanak" ? source.journal : type === "poglavlje" ? source.bookTitle : type === "propis" ? source.gazette : undefined,
    place: source.place,
    publisher: source.publisher,
    institution: source.institution,
    workKind: type === "zavrsni" && source.thesisKind ? WORK_KIND[source.thesisKind] : undefined,
    volume: source.volume,
    issue: type === "propis" ? source.gazetteIssue : source.issue,
    pages: source.pages,
    url: source.url,
    doi: source.doi,
    accessed: source.accessed && date(source.accessed),
  };
  return {
    input: { type, ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value)) },
    unprinted: UNPRINTED.filter((key) => source[key]?.length),
  };
}
