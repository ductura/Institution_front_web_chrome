"use client";

import { LinkArrow } from "@ductura/ui";
import { useEffect, useState } from "react";

import { loadVersions, submittedVersions, type N11Port, type N11Version } from "./model";
import { n11Messages as text } from "./messages.hr";

/** Share the existing read with the rail. Only submitted revisions may be shown to the teacher. */
export default function N11Entry({ port, documentId, href, onVersions }: {
  port: N11Port; documentId: string; href: string; onVersions?: (versions: readonly N11Version[]) => void;
}) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let live = true;
    void loadVersions(port, documentId).then((r) => {
      if (!live) return;
      const submissions = r.kind === "ready" ? submittedVersions(r.versions) : [];
      setShown(submissions.length > 0);
      onVersions?.(submissions);
    });
    return () => { live = false; };
  }, [port, documentId, onVersions]);
  return shown ? <li><a href={href}>{text.entry}<LinkArrow /></a></li> : null;
}
