/**
 * ED-POB-34: the Zotero and Mendeley citations of a Word file. The text that enters the work is that of the import the
 * student confirms; the review only says which part of it is a citation and of what source. A citation therefore takes the
 * place of its shown text only where the two agree on the whole paragraph and the text between them reads as that
 * citation. Anywhere else the paragraph stays as it is shown. Pure.
 */
import type { DocxReview, ImportBlock } from "@/client/import";
import { doiOf, findTwin, known, type Known } from "../bibliography/student/duplicates";

type Node = DocxReview["content"]["nodes"][number];
type Child = Extract<Node, { children: unknown }>["children"][number];
export type WordCitation = Extract<Child, { type: "citation" }>;
export type WordSource = Extract<DocxReview["content"]["sources"][number], { id: string }>;
type Piece = { type: "text"; text: string; marks: ("bold" | "italic")[] } | WordCitation;

/** The blocks that take citations, by their index in the previewed text, and how many citations stay text. */
export type PlacedCitations = { blocks: ReadonlyMap<number, readonly Piece[]>; sources: readonly WordSource[]; placed: number; unplaced: number };

const citedOf = ({ sourceId, also }: WordCitation) => [sourceId, ...(also ?? []).map((cited) => cited.sourceId)];
/** The two readings may differ in spaces and line breaks, never in a letter. */
const compact = (text: string) => text.normalize("NFC").replace(/[\s\u00ad]+/gu, "");
/** A shown citation longer than this for each of its sources is more likely text the review lost. */
const LONGEST = 200;
const NUMBERED = /^[[(]?\d+(?:[,;\u2013-]\d+)*[\])]?$/u;

/** Whether the shown text reads as a citation of these sources: a number of the list, or the author, title or year of one of them. */
function readsAs(shown: string, sources: readonly WordSource[]): boolean {
  if (shown.length > LONGEST * sources.length) return false;
  if (NUMBERED.test(shown)) return true;
  const text = shown.toLocaleLowerCase("hr");
  return sources.some((source) => {
    const names = (source.authors ?? []).map((author) => author.kind === "person" ? author.family : author.acronym ?? author.name);
    const first = source.title.split(/\s+/u).slice(0, 2).join("");
    return [...names, first, ...(source.year === undefined ? [] : [String(source.year)])]
      .map((word) => compact(word).toLocaleLowerCase("hr")).some((word) => word.length > 1 && text.includes(word));
  });
}

/** The fixed text of a paragraph and, between every two parts of it, the sources cited there. */
function patternOf(children: readonly Child[], byId: ReadonlyMap<string, WordSource>) {
  const fixed = [""];
  const cited: WordSource[][] = [];
  let open = false;
  for (const child of children) {
    if (child.type === "citation") {
      const sources = citedOf(child).map((id) => byId.get(id));
      if (sources.includes(undefined)) return null;
      if (open) cited.at(-1)!.push(...sources as WordSource[]);
      else { cited.push(sources as WordSource[]); fixed.push(""); }
      open = true;
    } else if (child.type === "text" && compact(child.text) !== "") {
      fixed[fixed.length - 1] += compact(child.text);
      open = false;
    }
  }
  return { fixed, cited };
}

/** Whether `text` is the fixed parts in order with a shown citation in each gap. */
function fits(text: string, { fixed, cited }: NonNullable<ReturnType<typeof patternOf>>): boolean {
  if (!text.startsWith(fixed[0]!)) return false;
  let starts = new Set([fixed[0]!.length]);
  for (let gap = 0; gap < cited.length; gap++) {
    const next = fixed[gap + 1]!;
    const last = gap === cited.length - 1;
    const ends = new Set<number>();
    for (const start of starts) {
      if (last) {
        const end = text.length - next.length;
        if (end > start && text.endsWith(next) && readsAs(text.slice(start, end), cited[gap]!)) return true;
        continue;
      }
      for (let end = text.indexOf(next, start + 1); end !== -1 && end - start <= LONGEST * cited[gap]!.length; end = text.indexOf(next, end + 1)) {
        if (readsAs(text.slice(start, end), cited[gap]!)) ends.add(end + next.length);
      }
    }
    starts = ends;
  }
  return false;
}

const inked = (children: readonly Child[]): Piece[] => children.flatMap((child): Piece[] => child.type === "citation" ? [child]
  : child.type === "text" && child.text !== ""
    ? [{ type: "text", text: child.text, marks: (["bold", "italic"] as const).filter((mark) => (child.marks as readonly unknown[]).includes(mark)) }] : []);

/**
 * Finds the previewed block of every paragraph with a citation. Paragraphs that read the same pair up in their order, and
 * only when there are as many of them on both sides; a block that two different paragraphs could be stays text.
 */
export function placeCitations(blocks: readonly ImportBlock[], content: DocxReview["content"]): PlacedCitations {
  const sources = content.sources as readonly WordSource[];
  const byId = new Map(sources.map((source) => [source.id, source]));
  const groups = new Map<string, { pattern: ReturnType<typeof patternOf>; nodes: (readonly Child[])[] }>();
  let found = 0;
  for (const node of content.nodes as readonly Node[]) {
    if (!("children" in node)) continue;
    const count = node.children.filter((child) => child.type === "citation").length;
    if (count === 0) continue;
    found += count;
    const pattern = patternOf(node.children, byId);
    const key = JSON.stringify([pattern?.fixed, pattern?.cited.map((list) => list.map(({ id }) => id))]);
    const group = groups.get(key) ?? { pattern, nodes: [] };
    group.nodes.push(node.children);
    groups.set(key, group);
  }
  const texts = found === 0 ? [] : blocks.map((block) => block.type === "heading" ? null : compact(block.children.map(({ text }) => text).join("")));
  const claims = new Map<number, (readonly Child[])[]>();
  for (const { pattern, nodes } of groups.values()) {
    if (!pattern) continue;
    const at = texts.flatMap((text, index) => text !== null && fits(text, pattern) ? [index] : []);
    // Every candidate is claimed, so a block that fits two paragraphs is given to neither.
    at.forEach((index, n) => claims.set(index, [...claims.get(index) ?? [], ...(at.length === nodes.length ? [nodes[n]!] : [[], []])]));
  }
  const placed = new Map<number, readonly Piece[]>();
  const used = new Set<string>();
  let count = 0;
  for (const [index, [children, ...others]] of claims) {
    if (!children || others.length > 0) continue;
    const pieces = inked(children);
    for (const piece of pieces) if (piece.type === "citation") { count += 1; citedOf(piece).forEach((id) => used.add(id)); }
    placed.set(index, pieces);
  }
  return { blocks: placed, sources: sources.filter(({ id }) => used.has(id)), placed: count, unplaced: found - count };
}

/** ED-POB-62: in a file that enters the work whole, every citation already stands at its place. */
export function citationsInPlace({ nodes, sources }: Pick<DocxReview["content"], "nodes" | "sources">): PlacedCitations {
  const placed = (nodes as readonly Node[]).reduce((sum, node) => sum + ("children" in node ? node.children.filter(({ type }) => type === "citation").length : 0), 0);
  return { blocks: new Map(), sources: sources as readonly WordSource[], placed, unplaced: 0 };
}

type Raw = Record<string, unknown>;
/** What the student can settle about a source of the file: nothing (it is here already under the same id), or whether to link it. */
export type SourceOffer = { source: WordSource; same: Raw | null; twin: Raw | null; certain: boolean };

/** `own` are the sources of the work, `held` those on the account; one that is in both is that of the work. */
export function offerSources(sources: readonly WordSource[], own: readonly Raw[], held: readonly Raw[]): SourceOffer[] {
  const ids = new Set(own.map(({ id }) => id));
  const here = [...own, ...held.filter(({ id }) => !ids.has(id))];
  const pool: Known[] = here.map((raw) => known(raw));
  return sources.map((source) => {
    const same = here.find(({ id }) => id === source.id) ?? null;
    const twin = same ? null : findTwin(source, pool);
    return { source, same, twin, certain: twin !== null && known(source).doi !== null && known(source).doi === (doiOf(twin.doi) ?? doiOf(twin.url)) };
  });
}

/** The sources the work gets, those of them the account does not have yet, and the id each citation points at. An existing record is never changed. */
export function settleSources(offers: readonly SourceOffer[], linked: ReadonlySet<string>, own: readonly Raw[], held: readonly Raw[]) {
  const target = new Map<string, string>();
  const added = new Map<string, Raw>();
  const ownIds = new Set(own.map(({ id }) => id));
  const heldIds = new Set(held.map(({ id }) => id));
  const create: WordSource[] = [];
  for (const { source, same, twin } of offers) {
    const existing = same ?? (linked.has(source.id) ? twin : null);
    const id = String((existing ?? source).id);
    target.set(source.id, id);
    if (!ownIds.has(id)) added.set(id, existing ?? source);
    if (!existing && !heldIds.has(id)) create.push(source);
  }
  return { target, added: [...added.values()], create };
}

const ADDED = ["locator", "locatorKind", "prefix", "suffix", "suppressAuthor"] as const;

/** The pieces of a block as editor content; a citation points at the source the student settled on. */
export function citedContent(pieces: readonly Piece[], target: ReadonlyMap<string, string>) {
  return pieces.map((piece) => {
    if (piece.type === "text") return { type: "text", text: piece.text, ...(piece.marks.length > 0 && { marks: piece.marks.map((type) => ({ type })) }) };
    const fields = (cited: Omit<WordCitation, "type" | "also">) => ({
      sourceId: target.get(cited.sourceId)!,
      ...Object.fromEntries(ADDED.flatMap((name) => cited[name] === undefined ? [] : [[name, cited[name]]])),
    });
    return { type: "citation", attrs: { ...fields(piece), ...(piece.also && { also: piece.also.map(fields) }) } };
  });
}
