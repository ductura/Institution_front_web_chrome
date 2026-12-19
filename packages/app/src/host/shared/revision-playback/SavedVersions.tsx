"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@ductura/ui";
import { goToSignIn } from "../../../../../../src/client/api.ts";
import { appHref } from "../../../../../../src/components/shell/nav.ts";
import { useHost } from "../../context";
import { versionText as t } from "./messages.hr";

type Props = { documentId: string; path: string; kind: "slides" | "spreadsheet" };

// Keep the live editor mounted. Load a separate, read-only view only on request.
export function SavedVersions(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>{t.saved}</summary>
      {open && <Versions key={props.documentId} {...props} />}
    </details>
  );
}

function Versions({ documentId, path, kind }: Props) {
  const { base } = useHost();
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<ReactNode>(null);
  useEffect(() => {
    let live = true;
    setView(null);
    const failed = () => {
      if (live) setView(<><p role="status">{t.unavailable}</p><Button onClick={() => setAttempt(n => n + 1)}>{t.retry}</Button></>);
    };
    const load = async () => {
      if (kind === "slides") {
        const [{ readSlidesRevisions }, { SlidesReview }] = await Promise.all([
          import("../../teacher/slides/read"), import("../../teacher/slides/SlidesReview"),
        ]);
        if (!live) return;
        const result = await readSlidesRevisions(documentId);
        if (!live) return;
        if (result.kind === "signedOut") return goToSignIn(appHref(base, path));
        if (result.kind !== "slides") return failed();
        setView(<SlidesReview documentId={documentId} path={path} revisions={result.revisions} more={result.more} embedded />);
      } else {
        const [{ readSheetReview }, { SheetVersions }] = await Promise.all([
          import("../../teacher/work/sheet/read"), import("../../teacher/work/sheet/SheetReview"),
        ]);
        if (!live) return;
        const result = await readSheetReview(documentId);
        if (!live) return;
        if (result.kind === "signedOut") return goToSignIn(appHref(base, path));
        if (result.kind !== "sheet") return failed();
        setView(<SheetVersions documentId={documentId} latest={result} path={path} />);
      }
    };
    void load().catch(failed);
    return () => { live = false; };
  }, [documentId, path, kind, base, attempt]);
  return view ?? <p role="status">{t.loading}</p>;
}
