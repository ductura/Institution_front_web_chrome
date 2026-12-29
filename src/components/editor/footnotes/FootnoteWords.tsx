import { Fragment, type ReactNode } from "react";

import type { FootnoteLike } from "@/domain/citation/footnote-words";
import type { CitationNodeV3 } from "@/domain/document";

const WEB_LINK = /^https?:\/\//i;

/**
 * ED-POB-38: the words of a footnote, with the bold, italic and citations its `content` holds; a note without `content`
 * is its text. A link opens only where `links` says so; elsewhere it reads as its text, like the links of the sheet.
 */
export function FootnoteWords({ note, cite, links = false }: {
  note: FootnoteLike; cite: (citation: CitationNodeV3) => string; links?: boolean;
}): ReactNode {
  if (!note.content) return note.text;
  return note.content.map((node, i) => {
    if (node.type !== "text") return <span key={i} data-atom="citation">{cite(node)}</span>;
    let out: ReactNode = node.text;
    if (node.marks.includes("sub")) out = <sub>{out}</sub>;
    if (node.marks.includes("sup")) out = <sup>{out}</sup>;
    if (node.marks.includes("italic")) out = <em>{out}</em>;
    if (node.marks.includes("bold")) out = <strong>{out}</strong>;
    const link = node.marks.find((mark) => typeof mark === "object" && mark.type === "link");
    if (links && typeof link === "object" && link.type === "link" && WEB_LINK.test(link.href)) {
      out = <a href={link.href} target="_blank" rel="noopener noreferrer">{out}</a>;
    }
    return <Fragment key={i}>{out}</Fragment>;
  });
}
