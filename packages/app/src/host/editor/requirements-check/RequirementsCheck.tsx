"use client";

// WEB-LEKTA-JEZGRA: "Provjera prema pravilima fakulteta", shown with the work's requirements (the "Zahtjevi rada" dialog).
// It reads the document the editor holds, runs Lekta's structure analysis in the browser and lists the result.
// Advisory: it never holds the submission, changes the text or sends it anywhere.
import { StepPlaces } from "@ductura/ui";
import { useMemo } from "react";

import { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { tiptapToCanonical } from "../../../../../editor-core/src/editor/interop.ts";
import type { RulesRead } from "../format-check/format-rules-port";
import { lektaCoreText as t } from "../lekta-core/messages.hr";
import { linesOf, summaryOf } from "../lekta-core/lines";
import { checkAgainstRules, type CoreReport, type CoreRules } from "../lekta-core/report";

export type CoreRead = { readonly kind: "empty" } | { readonly kind: "unavailable" } | { readonly kind: "ready"; readonly report: CoreReport };
type EditorDocument = { toJSON(): unknown };

/** The rules the analysis takes from the server's answer; none while it is loading or unavailable (the structure is still checked). */
export function coreRulesOf(read: RulesRead | null): CoreRules | null {
  return read?.kind === "ready" ? { wordMin: read.rules.wordMin, wordMax: read.rules.wordMax, requiredSections: read.rules.requiredSections } : null;
}

/** One analysis of the document in hand; a document the model refuses, or an analysis that fails, is `unavailable`, never "all fine". */
export function readCoreCheck(document: EditorDocument | null, rules: CoreRules | null): CoreRead {
  if (document === null) return { kind: "unavailable" };
  try {
    const canonical = tiptapToCanonical(document.toJSON());
    if (!canonical.ok) return { kind: "unavailable" };
    if (canonical.doc.nodes.every((node) => !("children" in node) || node.children.every((child) => child.type !== "text" || child.text.trim() === ""))) return { kind: "empty" };
    return { kind: "ready", report: checkAgainstRules(canonical.doc, rules) };
  } catch {
    return { kind: "unavailable" };
  }
}

export function RequirementsCheckView({ read }: { readonly read: CoreRead }) {
  return (
    <section aria-label={t.title} data-lekta-core="">
      <h3>{t.title}</h3>
      {read.kind === "empty" ? <p>{t.empty}</p> : null}
      {read.kind === "unavailable" ? <p role="status">{t.unavailable}</p> : null}
      {read.kind === "ready" ? (
        <>
          <p>{summaryOf(read.report)}</p>
          <StepPlaces>{linesOf(read.report).map((line) => <li key={line.id}>{`${line.label}: ${line.state}. ${line.detail}`}</li>)}</StepPlaces>
        </>
      ) : null}
      <p className="meta">{t.advisory}</p>
    </section>
  );
}

/** Mounted inside the work's editor provider; outside one (a page with no editor) there is nothing to check and nothing is drawn. */
export function RequirementsCheck({ format }: { readonly format: RulesRead | null }) {
  const editor = useLocalEditorIfAny();
  const doc = editor?.state.doc ?? null;
  const read = useMemo(() => readCoreCheck(doc, coreRulesOf(format)), [doc, format]);
  return editor === null ? null : <RequirementsCheckView read={read} />;
}
