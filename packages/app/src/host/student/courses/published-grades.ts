"use client";

// "Moji radovi": which of the listed works have a published grade or explanation. The list of own works
// says the grade; an explanation, and the grade of a work whose list entry does not say it (an older server, a team's work
// that another member holds), is asked for each submitted work, a few at a time and once per visit. What could not be read is never guessed.
import { useCallback, useEffect, useMemo, useState } from "react";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import type { MyNumbersRead } from "../my-numbers/MyNumbers";
import type { ListedGrade } from "../rubric/grade-read";
import { readPublished, type Published, type PublishedRead } from "../rubric/published";
import type { Work } from "./works-list";

const AT_ONCE = 4;
type Asked = { readonly id: string; readonly documentId: string; readonly since?: string; readonly grade?: ListedGrade | null };

export async function readAll(asked: readonly Asked[], read: (one: Asked) => Promise<PublishedRead>): Promise<{ readonly of: ReadonlyMap<string, Published>; readonly unread: boolean; readonly signedOut: boolean }> {
  const of = new Map<string, Published>();
  const queue = [...asked];
  let unread = false, signedOut = false;
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
    for (let one = queue.shift(); one !== undefined && !signedOut; one = queue.shift()) {
      const answer = await read(one);
      if (answer.kind === "ready") { if (answer.published !== null) of.set(one.id, answer.published); }
      else if (answer.kind === "signedOut") signedOut = true;
      else unread = true;
    }
  }));
  return { of, unread, signedOut };
}

export type PublishedGrades = { readonly of: ReadonlyMap<string, Published>; readonly unread: boolean; readonly retry: () => void };
const NONE: ReadonlyMap<string, Published> = new Map();

export function usePublishedGrades(works: readonly Work[], numbers: MyNumbersRead, here: string): PublishedGrades {
  const { base } = useHost();
  const [state, setState] = useState<{ key: string; of: ReadonlyMap<string, Published>; unread: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const { view } = numbers;
  // A string, so the same works do not start the reads again when the page draws itself.
  const key = useMemo(() => JSON.stringify(view?.kind !== "ready" ? [] : works.flatMap((work): Asked[] => {
    const own = view.items.find((one) => one.work.assignmentId === work.id)?.work;
    return own !== undefined && (work.kind === "submitted" || work.row.submitted) ? [{ id: work.id, documentId: own.workId, since: work.row.submitted?.submittedAt, grade: own.publishedGrade }] : [];
  })), [works, view]);
  useEffect(() => {
    let live = true;
    const call = createApi();
    void readAll(JSON.parse(key) as Asked[], (one) => readPublished(call, one.documentId, one.since, one.grade)).then((read) => {
      if (!live) return;
      if (read.signedOut) goToSignIn(appHref(base, here));
      else setState({ key, of: read.of, unread: read.unread });
    });
    return () => { live = false; };
  }, [key, attempt, base, here]);
  const again = useCallback(() => setAttempt((n) => n + 1), []);
  // Without the list of works there is nothing to ask about, so that read has to come first.
  const noWorks = view?.kind === "unavailable" && works.some((work) => work.kind === "submitted");
  return { of: state?.key === key ? state.of : NONE, unread: noWorks || (state?.key === key && state.unread), retry: noWorks ? numbers.retry : again };
}
