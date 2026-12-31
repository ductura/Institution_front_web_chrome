"use client";

// The name of an imported file beside its moment. The record's key event carries only the minute, so the name is taken
// from the list of imports by time, and only when exactly one confirmed import stands there. A null name means the server
// hides it; nothing is guessed and the row keeps its plain words.
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { createApi } from "../../../../../../src/client/api";

export type ImportFile = { readonly state: string; readonly confirmedAt: string | null; readonly fileName: string | null };

const NEAR_MS = 60_000;

export function fileNameAt(files: readonly ImportFile[], from: string, to: string = from): string | null {
  const start = Date.parse(from) - NEAR_MS, end = Date.parse(to) + NEAR_MS;
  const there = files.filter((file) => {
    const at = file.state === "confirmed" && file.confirmedAt !== null ? Date.parse(file.confirmedAt) : Number.NaN;
    return at >= start && at <= end;
  });
  return there.length === 1 ? there[0]!.fileName || null : null;
}

const Files = createContext<readonly ImportFile[]>([]);

/** Asks only for a work whose record names an import. */
export function ImportFiles({ documentId, needed, children }: { documentId: string; needed: boolean; children: ReactNode }) {
  const [read, setRead] = useState<{ documentId: string; files: readonly ImportFile[] } | null>(null);
  useEffect(() => {
    if (!needed) return;
    let live = true;
    void (async () => {
      try {
        const answer = await createApi()("work.imports.get", { params: { documentId }, query: undefined, body: undefined });
        if (live && answer.ok) setRead({ documentId, files: answer.body.imports });
      } catch { /* Without the list the rows keep their plain words. */ }
    })();
    return () => { live = false; };
  }, [documentId, needed]);
  return <Files.Provider value={read?.documentId === documentId ? read.files : []}>{children}</Files.Provider>;
}

export function useImportFiles(): readonly ImportFile[] {
  return useContext(Files);
}
