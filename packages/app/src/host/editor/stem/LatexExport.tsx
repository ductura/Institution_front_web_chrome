"use client";

// WEB-2134: "LaTeX (.tex)" in the Izvezi menu (stem.js `stTex`). The file is built on the device from the work
// the editor holds; nothing is sent. Where a download cannot start, the text says so instead of claiming it did.
import { Button } from "@ductura/ui";
import { useState } from "react";

import type { AttachmentRead } from "../../../../../../src/client/work-attachments";
import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import type { CanonicalDocumentV4 } from "../../../../../editor-core/src/document/document/index.ts";
import type { TexCitations } from "./latex";
import { buildLatexPackage } from "./latex-export-menu";
import { stemHr as t } from "./messages.hr";

type State = { readonly kind: "idle" | "busy" | "failed" } | { readonly kind: "done"; readonly images: number } | { readonly kind: "refused"; readonly reason: string };

export default function LatexExport({ doc, title, citations, canDownload = true, read = async () => ({ kind: "unavailable" }) }: {
  doc: CanonicalDocumentV4;
  title: string;
  /** The institution's citation style, from the shell. */
  citations: TexCitations;
  canDownload?: boolean;
  /** Reads one picture of the work; without it a work with pictures cannot be exported. */
  read?: (attachmentId: string) => Promise<AttachmentRead>;
}) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const hasImages = doc.nodes.some((n) => n.type === "image");

  async function start() {
    setState({ kind: "busy" });
    try {
      const built = await buildLatexPackage(doc, title, citations, read);
      if (!built.ok) { setState({ kind: "refused", reason: built.reason }); return; }
      downloadBlob(built.blob, built.fileName);
      setState({ kind: "done", images: built.images });
    } catch {
      setState({ kind: "failed" });
    }
  }

  return (
    <div>
      <Button tone="quiet" onClick={() => { void start(); }} disabled={!canDownload || state.kind === "busy"}>{t.latex.item}</Button>
      <p><small>{t.latex.note}{hasImages ? ` ${t.latex.imagesNote}` : ""}</small></p>
      {!canDownload && <p role="status">{t.latex.unavailable}</p>}
      {state.kind === "done" && <p role="status">{state.images > 0 ? t.latex.donePackage(state.images) : t.latex.done}</p>}
      {state.kind === "refused" && <p role="alert">{state.reason}</p>}
      {state.kind === "failed" && <p role="alert">{t.latex.failed}</p>}
    </div>
  );
}
