"use client";

import { useLayoutEffect, useRef, type HTMLAttributes } from "react";

import { applyStyles, styleAsData } from "./paint.ts";

/** KaTeX markup (`renderTex`, trust off) in a React tree, drawn as the page policy allows (paint.ts). */
export function FormulaHtml({ html, ...rest }: { html: string } & Omit<HTMLAttributes<HTMLSpanElement>, "children" | "dangerouslySetInnerHTML">) {
  const root = useRef<HTMLSpanElement>(null);
  const markup = styleAsData(html);
  // React writes the markup again only when it changes, and then the styles are waiting again.
  useLayoutEffect(() => { if (root.current) applyStyles(root.current); }, [markup]);
  return <span {...rest} ref={root} dangerouslySetInnerHTML={{ __html: markup }} />;
}
