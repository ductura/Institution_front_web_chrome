import { useEffect, useMemo, useState } from "react";

import { createApi, type ApiResult } from "../../../../../../src/client/api.ts";
import { derivePageFormat, type PageFormat } from "@/components/editor/pages/page-format";

type Shape = NonNullable<Extract<ApiResult<"work.page-shape.get">, { ok: true }>["body"]["page"]>;

const ALWAYS = () => true;

/** The server's page of the Word file as the sheet's format; "body" (the rules do not say) counts as the sheet's own "all". */
export function formatOfShape({ font, size, spacing, margins, numberStart, numberPosition, romanFront }: Shape): PageFormat {
  const usual = derivePageFormat({ font, size, spacing });
  return {
    ...usual, margins, numberPosition, romanFront,
    numberStart: numberStart === "intro" ? "intro" : "all",
    known: { ...usual.known, margins: true, numbering: numberStart !== "body" },
  };
}

/** Undefined while reading, null on failure. Only an explicit empty page confirms the usual format. */
export function usePageShape(documentId: string, revision?: number, current: () => boolean = ALWAYS): PageFormat | null | undefined {
  const request = useMemo(() => ({ documentId, revision, current }), [documentId, revision, current]);
  const [shape, setShape] = useState<{ request: typeof request; format: PageFormat | null } | null>(null);
  useEffect(() => {
    if (!request.current()) return;
    let active = true;
    const finish = (format: PageFormat | null) => {
      if (active && request.current()) setShape({ request, format });
    };
    // A StrictMode cleanup before the first microtask must not issue a second read.
    void Promise.resolve().then(async () => {
      if (!active || !request.current()) return;
      const answer = await createApi()("work.page-shape.get", {
        params: { documentId: request.documentId },
        query: request.revision === undefined ? {} : { versionId: String(request.revision) },
        body: undefined,
      });
      if (!answer.ok) return finish(null);
      finish(answer.body.page === null ? derivePageFormat() : formatOfShape(answer.body.page));
    }).catch(() => finish(null));
    return () => { active = false; };
  }, [request]);
  return shape?.request === request ? shape.format : undefined;
}
