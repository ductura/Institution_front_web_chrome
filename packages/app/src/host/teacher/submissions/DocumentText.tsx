import { useFormulasReady } from "../../editor/formula/katex";
import type { DocumentBlock, DocumentView } from "./model";
import { submissionsMessages as text } from "./messages.hr";
import type { ReferenceStyle } from "./work-style";
import { FootnoteList, LiteratureList } from "./v4-view/Notes";
import V4Blocks, { Run } from "./v4-view/V4Blocks";

export default function DocumentText({ view, style }: { view: DocumentView; style?: ReferenceStyle }) {
  const drawable = useFormulasReady(view);
  if (!drawable) return <p role="status">Učitavanje…</p>;
  if (view.kind === "unreadable") return <p role="alert">{text.unreadable}</p>;
  if (view.kind === "v3" || view.kind === "v4") return <V4Blocks document={view.document} style={style} />;
  const block = (b: DocumentBlock, i: number) => {
    const content = b.runs?.map((node, index) => <Run key={index} node={node} />) ?? b.text;
    if (b.kind === "heading") return <h4 key={i}>{content}</h4>;
    if (b.kind === "quote") return <blockquote key={i}>{content}</blockquote>;
    return <p key={i}>{b.kind === "bulletItem" ? "• " : null}{content}</p>;
  };
  return (
    <article data-submitted-text="">
      {view.blocks.map(block)}
      <FootnoteList notes={view.notes ?? []} />
      <LiteratureList entries={view.literature ?? []} id="v2-literature-h" style={style} />
    </article>
  );
}
