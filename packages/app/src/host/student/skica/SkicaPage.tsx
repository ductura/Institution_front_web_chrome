"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { routerPath } from "../../../bases";
import { useHost } from "../../context";
import { skicaText as t } from "./messages.hr";
import { SkicaEditor } from "./SkicaEditor";
import { NEW_SKICA, skicaHref } from "./SkicaList";
import type { SkicaStore } from "./store.ts";
import { useSkicaStore } from "./use-store";

/** /student/skica/nova: starts a skica and takes its address instead, so going back or reloading starts no other. */
export function NewSkica({ store, onOpen, now = Date.now }: { store: SkicaStore; onOpen: (id: string) => void; now?: () => number }) {
  const [failed, setFailed] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void store.create(now()).then((made) => (made.kind === "created" ? onOpen(made.id) : setFailed(true)));
  }, [store, onOpen, now]);
  return failed ? <p role="alert">{t.createFailed}</p> : <p role="status">{t.loading}</p>;
}

/** /student/skica/[skicaId]: the editor of one skica. Reads the person's scope only to key the local store. */
export function SkicaPage({ skicaId }: { skicaId: string }) {
  const { base } = useHost();
  const router = useRouter();
  const state = useSkicaStore();
  const open = (id: string) => router.replace(routerPath(skicaHref(base, id)));
  if (state.kind === "loading") return <p role="status">{t.loading}</p>;
  if (state.kind === "unavailable") return <p role="alert">{t.unavailable}</p>;
  if (skicaId === NEW_SKICA) return <NewSkica store={state.store} onOpen={open} />;
  return <SkicaEditor key={skicaId} store={state.store} id={skicaId} base={base} onOpen={open} />;
}
