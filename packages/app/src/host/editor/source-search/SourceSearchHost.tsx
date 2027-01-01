"use client";

import { Details } from "@ductura/ui";
import { useState } from "react";
import type { ProofSource } from "@/components/editor/sources/proofs/proof-sources";
import { sourceSearchHr as t } from "./messages.hr";
import { type PdfOpener } from "./read-pdf";
import { lazyPart } from "../../lazy-part";

export type Props = {
  documentId: string;
  sources: readonly ProofSource[];
  /** The work holds a source list, so the notebook and the reader work for it. */
  supported: boolean;
  /** The PDF library, replaced in tests. */
  open?: PdfOpener;
};

const Search = lazyPart(() => import("./Search").then((m) => m.Search));

export function SourceSearchHost(props: Props) {
  const [open, setOpen] = useState(false);
  // Once opened the panel stays mounted: folding it away must not drop the PDFs already read.
  const [seen, setSeen] = useState(false);
  return <Details summary={t.title} open={open}
    onToggle={(event) => { setOpen(event.currentTarget.open); if (event.currentTarget.open) setSeen(true); }}>
    {seen && <Search key={props.documentId} {...props} />}
  </Details>;
}

