import { createElement, Fragment, useMemo, type ReactNode } from "react";

const blocks = new Map(Object.entries({
  paragraph: "p", table: "table", tableRow: "tr", tableCell: "td", tableHeader: "th",
  bulletList: "ul", orderedList: "ol", listItem: "li", orderedItem: "li", bulletItem: "li",
  codeBlock: "pre", blockquote: "blockquote", quote: "blockquote",
}));
const marks = new Map(Object.entries({
  bold: "strong", italic: "em", underline: "u", strike: "s", superscript: "sup", subscript: "sub", code: "code",
}));
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const typeOf = (item: unknown) => record(item) ? item.type : undefined;

// Only text and known elements cross from the stored document into the preview.
function render(value: unknown, depth = 0): ReactNode {
  if (depth > 64) return null;
  if (Array.isArray(value)) {
    const parts: ReactNode[] = [];
    for (let i = 0; i < value.length;) {
      const start = i;
      const type = typeOf(value[i]);
      const first = render(value[i++], depth + 1);
      if (type === "orderedItem" || type === "bulletItem") {
        while (typeOf(value[i]) === type) i++;
        const items = value.slice(start, i).map((child, j) =>
          <Fragment key={j}>{j === 0 ? first : render(child, depth + 1)}</Fragment>);
        parts.push(createElement(type === "orderedItem" ? "ol" : "ul", { key: start }, items));
      } else parts.push(<Fragment key={start}>{first}</Fragment>);
    }
    return parts;
  }
  if (!record(value)) return null;
  const type = typeof value.type === "string" ? value.type : "";
  const attrs = record(value.attrs) ? value.attrs : {};
  if (type === "image") return <em>{typeof attrs.alt === "string" && attrs.alt || "Slika u izvornom radu"}</em>;
  if (type === "hardBreak") return <br />;
  if (type === "horizontalRule") return <hr />;
  let body: ReactNode;
  if (typeof value.text === "string") {
    body = value.text;
    if (Array.isArray(value.marks)) for (const mark of value.marks.slice(0, 16)) {
      const name = typeof mark === "string" ? mark : typeOf(mark);
      const tag = typeof name === "string" ? marks.get(name) : undefined;
      if (tag) body = createElement(tag, null, body);
    }
  } else body = render(value.content ?? value.nodes ?? value.children, depth + 1);
  const level = attrs.level ?? value.level;
  const tag = type === "heading" ? "h" + (typeof level === "number" && Number.isInteger(level) && level >= 1 && level <= 6 ? level : 2) : blocks.get(type);
  if (!tag) return body;
  const align = attrs.textAlign;
  const style = align === "right" || align === "center" || align === "justify" ? { textAlign: align } : undefined;
  return createElement(tag, { style }, tag === "table" ? <tbody>{body}</tbody> : body);
}

export function PaperBody({ source }: { source: string }) {
  return useMemo(() => {
    try {
      return render(JSON.parse(source));
    } catch {
      return <p role="alert">Tekst rada nije dostupan.</p>;
    }
  }, [source]);
}
