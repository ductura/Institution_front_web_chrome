import { useEffect, useState } from "react";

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

/**
 * The page one version of a work is exported on, the same for its student and its teacher (PRODUCT §5 rule 5).
 * Undefined while it is read, without faculty rules and when it cannot be read: the sheet then has its usual page.
 */
export function usePageShape(documentId: string, revision?: number, current: () => boolean = ALWAYS): PageFormat | undefined {
  const [shape, setShape] = useState<{ key: string; format: PageFormat } | null>(null);
  const key = JSON.stringify([documentId, revision ?? null]);
  useEffect(() => {
    if (!current()) return;
    let active = true;
    void createApi()("work.page-shape.get", {
      params: { documentId }, query: revision === undefined ? {} : { versionId: String(revision) }, body: undefined,
    }).then((answer) => {
      if (active && current() && answer.ok && answer.body.page !== null) setShape({ key, format: formatOfShape(answer.body.page) });
    }, () => undefined);
    return () => { active = false; };
  }, [documentId, revision, key, current]);
  return shape?.key === key ? shape.format : undefined;
}
