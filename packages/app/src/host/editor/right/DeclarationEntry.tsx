"use client";

// ED-CIJELI D78 (owner decision 13, prototype app.js "Izjava o alatima"): the declaration on the use of AI tools
// is a dialog of the editor, not only a step of the submission. It reads and confirms the same declaration-v1
// through the existing step ports (DeclarationDialog); nothing is saved by this file. The entry button and the
// palette ask through requestRevisionAction("declaration"), the host listens on window.
import { Button } from "@ductura/ui";
import { lazy, Suspense, useEffect, useState } from "react";

import { goToSignIn } from "../../../../../../src/client/api";
import { appHref } from "../../../../../../src/components/shell/nav.ts";
import { requestRevisionAction, requestedRevisionAction, REVISION_ACTION_EVENT } from "../../../../../../src/components/editor/review/revision-action";
import { declarationEntryHr as t } from "./messages.hr";

// Loaded when first opened: the submission step's ports are not needed to type.
const DeclarationDialog = lazy(() => import("../../student/submission/declaration/DeclarationDialog"));

export function DeclarationHost({ assignmentId, base, readOnly = false }: { assignmentId: string; base: string; readOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // Submitted work is read-only: the palette's request does not open the declaration there.
    if (readOnly) return undefined;
    const listen = (event: Event) => { if (requestedRevisionAction(event, "declaration") !== null) setOpen(true); };
    window.addEventListener(REVISION_ACTION_EVENT, listen);
    return () => window.removeEventListener(REVISION_ACTION_EVENT, listen);
  }, [readOnly]);
  return <>
    <section aria-label={t.title} data-declaration-entry="">
      <h3>{t.title}</h3>
      <p className="meta">{readOnly ? t.submitted : t.hint}</p>
      {!readOnly && <Button tone="secondary" onClick={() => requestRevisionAction("declaration")}>{t.open}</Button>}
    </section>
    {open && <Suspense fallback={null}><DeclarationDialog assignmentId={assignmentId} open={open} onClose={() => setOpen(false)}
      onSignIn={() => goToSignIn(appHref(base, `/student/radni-prostor/${assignmentId}`))} /></Suspense>}
  </>;
}
