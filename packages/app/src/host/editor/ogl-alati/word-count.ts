// ED-OGL-7: one rule for counting the work's words (the sample's model.js `words` and workspace.js `fullText`).
// Hyphens and apostrophes inside a word do not split it. Headings, generated parts, references and the bibliography
// are left out of the main text; footnotes are added.

/** The few fields of a document node that counting needs (a ProseMirror JSON node fits). */
export type CountNode = {
  readonly type?: string;
  readonly text?: string;
  readonly attrs?: Readonly<Record<string, unknown>> | null;
  readonly content?: readonly CountNode[] | null;
};

const WORD = /[\p{L}\d]+(?:[-’'][\p{L}\d]+)*/gu;

export const WORDS_PER_PAGE_DEFAULT = 300;
export const WORDS_PER_MINUTE = 210;

export const countWords = (text: string): number => text.match(WORD)?.length ?? 0;

const HEADINGS = new Set(["heading", "title"]);
const SKIPPED_CHAPTERS = new Set(["toc", "declaration", "refs", "cover", "abstract", "keywords"]);

const hasFlag = (n: CountNode, key: string): boolean => n.attrs?.[key] !== undefined && n.attrs[key] !== null && n.attrs[key] !== false;

/** The text of a node and its children, blocks separated by a line break. */
export function textOf(node: CountNode): string {
  if (typeof node.text === "string") return node.text;
  const kids = node.content ?? [];
  const parts = kids.map(textOf);
  const block = kids.some((k) => k.content !== undefined || k.text === undefined);
  return parts.join(block ? "\n" : "");
}

// Sections the statement of length names as left out. They are ordinary text under a heading (the skeleton writes them
// so), so the heading is the only thing that tells them apart. A number in front of the title does not count.
// The names of the list of sources cover those the app reads as one (../lekta-core/references-heading.ts).
const LEFT_OUT = /^(\d+(\.\d+)*\.? )?(sadrzaj|sazetak|summary|abstract|kljucne rijeci|keywords|literatura|popis literature|literatura i izvori|izvori|izvori i literatura|popis izvora|bibliografija|references|bibliography|izjava( o .*)?)[.:]*$/;
const plain = (text: string) => text.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/\s+/g, " ");

/** The top level blocks without those sections: each runs to the next heading of its own level or higher. */
export function mainBlocks(blocks: readonly CountNode[]): CountNode[] {
  let out: number | null = null;
  return blocks.filter((block) => {
    if (block.type === "heading") {
      const level = Number(block.attrs?.level) || 1;
      if (out !== null && level <= out) out = null;
      if (out === null && LEFT_OUT.test(plain(textOf(block)))) out = level;
    }
    return out === null;
  });
}

export type WorkCount = { readonly words: number; readonly chars: number; readonly compactChars: number;
  readonly cards: number; readonly authorSheets: number; readonly footnoteWords: number };

/** Words and characters of the main text plus the words of every footnote. */
export function countWorkWords(blocks: readonly CountNode[], footnotes: readonly CountNode[] = []): WorkCount {
  const main: string[] = [];
  const collect = (node: CountNode) => {
    if (HEADINGS.has(node.type ?? "")) return;
    if (hasFlag(node, "generated") || hasFlag(node, "data-generated") || hasFlag(node, "ref")) return;
    if (node.type === "footnote") return;
    if (typeof node.text === "string") { main.push(node.text); return; }
    const chapter = node.attrs?.chapter;
    if (typeof chapter === "string" && SKIPPED_CHAPTERS.has(chapter)) return;
    const kids = node.content ?? [];
    if (kids.length === 0) return;
    const isBlock = kids.some((k) => k.text === undefined);
    for (const k of kids) collect(k);
    if (!isBlock) main.push("\n");
  };
  // An inline atom (e.g. a footnote) can leave a paragraph without a trailing separator.
  for (const b of blocks) { collect(b); main.push("\n"); }
  const raw = main.join("");
  // ProseMirror stores both plain and styled footnotes as inline atoms.
  // attrs.text is their plain projection. Counting attrs.content too would double it.
  const footnoteWords = footnotes.reduce((n, f) => {
    const text = f.type === "footnote" && typeof f.attrs?.text === "string" ? f.attrs.text : textOf(f);
    return n + countWords(text);
  }, 0);
  // ED-NOV-03: publishing units include spaces, but neither paragraph boundaries nor footnotes.
  // Iterate Unicode code points so a supplementary character counts once in both totals.
  let chars = 0;
  let compactChars = 0;
  for (const char of raw) {
    if (char === "\n" || char === "\r") continue;
    chars++;
    if (!/\s/u.test(char)) compactChars++;
  }
  return { words: countWords(raw) + footnoteWords, chars, compactChars, footnoteWords,
    cards: chars / 1800, authorSheets: chars / 30000 };
}

export const readingMinutes = (words: number): number => Math.ceil(words / WORDS_PER_MINUTE);

/**
 * Pages as an estimate. A faculty profile that sets words per page wins; otherwise 300 words (the sample).
 * Never less than one page.
 */
export function estimatePages(words: number, profileWordsPerPage?: number | null): number {
  const per = typeof profileWordsPerPage === "number" && Number.isFinite(profileWordsPerPage) && profileWordsPerPage > 0
    ? profileWordsPerPage
    : WORDS_PER_PAGE_DEFAULT;
  return Math.max(1, Math.ceil(words / per));
}
