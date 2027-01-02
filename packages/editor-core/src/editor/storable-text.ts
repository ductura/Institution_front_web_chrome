/**
 * Text the canonical boundary cannot store, removed before it is journalled
 * (#131, plan #197 attack 10).
 *
 * `validateDocument` accepts a lone UTF-16 surrogate and U+0000, but JCS
 * (B-8) rejects the first and PostgreSQL `jsonb` the second. A row holding
 * either would sit in the queue as LOCAL_DURABLE and be refused by the server
 * for ever. Both can only arrive by paste or from a broken source, never as
 * readable text, so they are made explicit before saving: a lone surrogate
 * becomes U+FFFD (the visible replacement character), U+0000 is dropped.
 */

import {
  normalizeDocument,
  normalizeDocumentV4,
  type CanonicalDocument,
  type CanonicalDocumentV3,
  type CanonicalDocumentV4,
  type CanonicalDocumentV4Plus,
  type DocumentNode,
  type DocumentNodeV3,
  type DocumentNodeV4,
  type InlineNodeV3,
  type InlineNodeV4,
  type ParagraphNodeV4,
} from "../document/document";

// With the `u` flag a valid pair is one code point outside this range, so the
// class matches only surrogates that stand alone.
const LONE_SURROGATE = /[\uD800-\uDFFF]/gu;
const UNSTORABLE = /[\uD800-\uDFFF\u0000]/u;
// Built, not written as a literal: the interface-text scan (#223) reads every
// string in this file and would see a raw NUL.
const NUL = String.fromCodePoint(0);

/** The same text with lone surrogates replaced and NUL removed. */
export function storableText(text: string): string {
  if (!UNSTORABLE.test(text)) return text;
  return text.replace(LONE_SURROGATE, "\uFFFD").replaceAll(NUL, "");
}

/**
 * The document with every text run made storable. Returns `doc` itself when
 * nothing changed; otherwise a normalised copy (a run that held only NUL is
 * dropped, so the empty-text invariant still holds). Node ids are kept.
 */
export function storableDocument(doc: CanonicalDocument): CanonicalDocument {
  let changed = false;
  const nodes = doc.nodes.map((node): DocumentNode => {
    const children = node.children.map((child) => {
      const text = storableText(child.text);
      if (text === child.text) return child;
      changed = true;
      return { ...child, text };
    });
    return { ...node, children };
  });
  return changed ? normalizeDocument({ ...doc, nodes }) : doc;
}

/**
 * `storableDocument` for a v3 document (PIL-K-SPREMANJE-V3): text runs and
 * the text of a footnote are made storable; a citation and a cross reference
 * hold no free text. Returns `doc` itself when nothing changed.
 */
export function storableDocumentV3(doc: CanonicalDocumentV3): CanonicalDocumentV3 {
  let changed = false;
  const nodes = doc.nodes.map((node): DocumentNodeV3 => {
    const children = (node.children as readonly InlineNodeV3[]).map((child): InlineNodeV3 => {
      if (child.type !== "text" && child.type !== "footnote") return child;
      const text = storableText(child.text);
      if (text === child.text) return child;
      changed = true;
      return { ...child, text };
    });
    return { ...node, children } as DocumentNodeV3;
  });
  return changed ? normalizeDocument({ ...doc, nodes }) : doc;
}

/**
 * `storableDocumentV3` for a v4 document (KR-V4-WEB): text runs and the text
 * of a footnote are made storable in every text block, the paragraphs of a
 * box and a code block included. The other text of v4 (a formula, a code
 * caption, a table cell, a figure title or source, the cover) and the
 * attributes of a mark are refused by `validateDocumentV4` when they hold a
 * lone surrogate or U+0000, so they are left as they are. Returns `doc`
 * itself when nothing changed; otherwise a `normalizeDocumentV4` copy (a run
 * that held only NUL is dropped). Node ids, the sources and the cover are kept.
 */
export function storableDocumentV4<D extends CanonicalDocumentV4Plus = CanonicalDocumentV4>(doc: D): D {
  let changed = false;
  const children = (inline: readonly InlineNodeV4[]): InlineNodeV4[] =>
    inline.map((child): InlineNodeV4 => {
      if (child.type !== "text" && child.type !== "footnote") return child;
      // Formatted content is validated with its text; changing one alone would part them.
      if (child.type === "footnote" && child.content) return child;
      const text = storableText(child.text);
      if (text === child.text) return child;
      changed = true;
      return { ...child, text };
    });
  const block = (node: DocumentNodeV4): DocumentNodeV4 => {
    switch (node.type) {
      case "table":
      case "image":
      case "formula":
      case "pageBreak":
      case "music":
      case "horizontalRule":
        return node;
      case "box":
        return { ...node, children: node.children.map((child) => block(child) as ParagraphNodeV4) };
      default:
        return { ...node, children: children(node.children as readonly InlineNodeV4[]) } as DocumentNodeV4;
    }
  };
  const nodes = (doc.nodes as readonly DocumentNodeV4[]).map(block);
  // v5 (ED-OGL-POPISI) shares the v4 node types; its own fields ride along in the spread.
  return changed ? normalizeDocumentV4<D>({ ...doc, nodes } as unknown as D) : doc;
}
