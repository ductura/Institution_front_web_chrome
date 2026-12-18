"use client";

import { useHost } from "../../context";
import { skicaText as t } from "./messages.hr";
import { SkicaEditor } from "./SkicaEditor";
import { useSkicaStore } from "./use-store";

/** /student/skica/[skicaId]: the editor of one skica. Reads the person's scope only to key the local store. */
export function SkicaPage({ skicaId }: { skicaId: string }) {
  const { base } = useHost();
  const state = useSkicaStore();
  if (state.kind === "loading") return null;
  if (state.kind === "unavailable") return <p role="alert">{t.unavailable}</p>;
  return <SkicaEditor store={state.store} id={skicaId} base={base} />;
}
