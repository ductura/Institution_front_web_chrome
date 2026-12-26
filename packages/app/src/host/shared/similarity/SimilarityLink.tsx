"use client";

// The way to "Provjera podudarnosti". It stands only where the server has the check for this work: "off", a work that
// is not submitted yet (for its teacher) and a failed read show nothing, so no page offers a door that does not open.
import { useEffect, useState, type ReactNode } from "react";

import { similarityPort, type SimilarityPort } from "./port";

export default function SimilarityLink({ documentId, children, port = similarityPort }: { documentId: string; children: ReactNode; port?: SimilarityPort }) {
  const [here, setHere] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void port.read(documentId).then((read) => {
      if (live) setHere(read.kind === "ready" && read.value.state !== "off" && read.value.state !== "not_submitted" ? documentId : null);
    }, () => undefined);
    return () => { live = false; };
  }, [port, documentId]);
  return here === documentId ? <>{children}</> : null;
}
