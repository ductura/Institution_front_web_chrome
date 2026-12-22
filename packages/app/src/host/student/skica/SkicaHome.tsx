"use client";

import { useRouter } from "next/navigation";

import { pagePerson } from "../../../../../../src/client/page-person.ts";
import { readJournalScope } from "../../../../../../src/components/editor/EditorPage.scope.ts";
import { routerPath } from "../../../bases";
import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { SkicaList } from "./SkicaList";
import { useSkicaStore } from "./use-store";

/** The shell has read the session before the home page shows, so its person is used and the session is not read again. */
const homePerson = async () => {
  const person = pagePerson();
  return person === null ? readJournalScope() : { kind: "scope" as const, scope: person };
};

/** The "Novi rad" entry and the local skice on the student home. Shown only once the local store is ready. */
export function SkicaHome() {
  const { base } = useHost();
  const router = useRouter();
  const region = useRegion("hr");
  const state = useSkicaStore(homePerson);
  if (state.kind !== "ready") return null;
  return <SkicaList store={state.store} base={base} stamp={region} onOpen={(href) => router.push(routerPath(href))} />;
}
