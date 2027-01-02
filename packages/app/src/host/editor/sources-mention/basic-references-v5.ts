import { citingBlocks } from "../../../../../editor-core/src/document/citation/citing-blocks.ts";
import { footnoteWords } from "../../../../../editor-core/src/document/citation/footnote-words.ts";
import {
  CITATION_ADDED_FIELDS_V5, citedSourcesOf, isCellCitation, type CitationNodeV5, type CitedSourceV5,
  SOURCE_TYPES, type DocumentSourceV5, type FootnoteNodeV4, type InlineNodeV4, type SourceAuthor,
} from "../../../../../editor-core/src/document/document/schema.ts";
import { missingSourceFields } from "../../../../../editor-core/src/document/document/validate-sources.ts";
import { thesisKindNames } from "../bibliography/added-type-names.hr";
import { MISSING_SOURCE, withVia } from "./citation-text";

const locator = { page: "str.", chapter: "pogl.", article: "čl.", paragraph: "st.", point: "t." };
const people = (authors: readonly SourceAuthor[] | undefined) => authors?.map(author =>
  author.kind === "person" ? author.family + ", " + author.given :
    author.name + (author.acronym ? " (" + author.acronym + ")" : "")).join(", ");
// The legacy style engine knows only the four types of v4, so an added type is always shown as recorded.
const extended = (source: DocumentSourceV5) => !(SOURCE_TYPES as readonly string[]).includes(source.type) ||
  missingSourceFields(source).length > 0 || source.doi || source.isbn || source.edition || source.series || source.translator ||
  (source.type !== "web" && source.accessed) || (source.type !== "article" && source.type !== "chapter" && source.pages);

const named = (name: string, value: string | undefined) => value && name + " " + value;

// What only the added types have, in the order of the contract.
function addedDetails(s: DocumentSourceV5) {
  return [s.thesisKind && thesisKindNames[s.thesisKind], s.institution, s.gazette, named("broj", s.gazetteIssue),
    named("CELEX", s.celex), named("ELI", s.eli), s.court, named("broj predmeta", s.caseNumber),
    named("datum odluke", s.decisionDate), named("ECLI", s.ecli), s.archive, s.collection, named("signatura", s.signature),
    named("oznaka norme", s.standardNumber), named("broj patenta", s.patentNumber), s.office, s.repository,
    named("verzija", s.version), named("Razgovor vodi", people(s.interviewer)), named("datum razgovora", s.interviewDate),
    s.medium, s.holder, named("trajanje", s.duration)];
}

function description(s: DocumentSourceV5) {
  return [s.title, people(s.authors), s.year, s.edition && "Izdanje " + s.edition, s.series,
    s.bookTitle, s.editors && "Urednici " + people(s.editors), s.translator && "Prijevod " + people(s.translator),
    ...addedDetails(s), s.place, s.publisher, s.journal, s.volume, s.issue, s.pages && "str. " + s.pages, s.url,
    s.accessed && "Pristupljeno " + s.accessed, s.doi && "DOI " + s.doi, s.isbn && "ISBN " + s.isbn,
    missingSourceFields(s).length > 0 && "(nepotpun izvor)"].filter(Boolean).join(", ");
}

// `purpose` (R-190) says why a work is cited and prints nothing, so it never costs a citation its style.
// The legacy style engine requires complete V4 sources and one locator.
// When a cited record exceeds that contract, show the recorded fields in
// order of first mention, without pretending to apply a publication style.
export function basicReferencesV5(atoms: readonly InlineNodeV4[], sources: readonly DocumentSourceV5[],
  chapterNumbers: Map<string, string>, asNotes: boolean) {
  const cited = atoms.flatMap((atom): CitationNodeV5[] => atom.type === "citation" ? [atom] :
    atom.type === "footnote" ? (atom.content ?? []).filter(child => child.type === "citation") : []);
  if (!sources.some(extended) && !cited.some(atom => CITATION_ADDED_FIELDS_V5.some(key => key !== "purpose" && atom[key] !== undefined))) return null;

  const sourcesById = new Map(sources.map(source => [source.id, source]));
  const numbers = new Map<string, number>();
  const literature: string[] = [];
  const citations = new Map<InlineNodeV4, string>();
  const footnotes: string[] = [];
  const footnoteNumbers = new Map<InlineNodeV4, number>();
  const formatted = new Map<number, FootnoteNodeV4>();
  const show = (part: CitedSourceV5) => {
    const source = sourcesById.get(part.sourceId);
    if (source && !numbers.has(source.id)) {
      numbers.set(source.id, literature.length + 1);
      literature.push("[" + numbers.get(source.id) + "] " + description(source));
    }
    // TEH-18: a standard is cited by its designation.
    const designation = source?.type === "standard" ? source.standardNumber : undefined;
    const named = designation || source?.title;
    // A designation that already carries the year is not followed by it again.
    const year = designation?.includes(":" + source?.year) ? undefined : source?.year;
    const label = source ? ["[" + numbers.get(source.id) + "]", !part.suppressAuthor && people(source.authors), named, year]
      .filter(Boolean).join(" ") : MISSING_SOURCE;
    const at = part.locator && locator[part.locatorKind ?? "page"] + " " + part.locator;
    return [part.prefix, withVia(label, part.via), at, part.suffix].filter(Boolean).join(" ");
  };
  const words = (atom: CitationNodeV5) => {
    const text = citedSourcesOf(atom).map(show).join("; ");
    citations.set(atom, text);
    return text;
  };
  for (const atom of atoms) {
    if (atom.type === "citation") {
      const citation = words(atom);
      if (asNotes && !isCellCitation(atom)) footnoteNumbers.set(atom, footnotes.push(citation));
    } else if (atom.type === "footnote") {
      if (atom.content) formatted.set(footnotes.length, atom);
      footnoteNumbers.set(atom, footnotes.push(footnoteWords(atom, words)));
    }
  }
  const body = atoms.filter((node): node is CitationNodeV5 => node.type === "citation");
  return { basic: true, numbers, body, citations, footnoteNumbers, chapterNumbers, footnotes, formatted, literature };
}

export function basicDocumentV5(doc: import("../../../../../editor-core/src/document/document/schema.ts").CanonicalDocumentV5, asNotes: boolean) {
  return basicReferencesV5(citingBlocks(doc.nodes).flatMap(({ children }) => children), doc.sources, new Map(), asNotes);
}
