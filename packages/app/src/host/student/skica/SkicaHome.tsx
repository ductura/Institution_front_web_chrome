"use client";

import { useRouter } from "next/navigation";

import { routerPath } from "../../../bases";
import { useHost } from "../../context";
import { SkicaList } from "./SkicaList";
import { useSkicaStore } from "./use-store";

/** The "Novi rad" entry and the local skice on the student home. Shown only once the local store is ready. */
export function SkicaHome() {
  const { base } = useHost();
  const router = useRouter();
  const state = useSkicaStore();
  if (state.kind !== "ready") return null;
  return <SkicaList store={state.store} base={base} onOpen={(href) => router.push(routerPath(href))} />;
}
