import type { HostSectionContext } from "@/components/editor/EditorPageWork";
import { StudentComparison, type PendingVersions } from "./StudentComparison";
import { useEffect, useState } from "react";
import { listComments, type CommentThread } from "@/client/comments";
import type { TextAnchor } from "@/domain/collaboration";
import type { Plan } from "./SharedPlan";
import s from "./plan.module.css";

type Sources = Map<string, CommentThread>;
export type VisitQuote = (anchor: TextAnchor, button: HTMLButtonElement) => boolean;

// One list for the visible plan. Never block a response on the comments service.
export function usePlanSources(documentId: string, enabled: boolean, plans: Plan[], plan?: Plan) {
  const [result, setResult] = useState<{ plans: Plan[]; sources: Sources }>();
  const linked = enabled && plan?.items.some(item => item.threadId);
  useEffect(() => {
    if (!linked) return;
    let current = true;
    void listComments(documentId, () => current).then(answer => {
      if (!current) return;
      const sources: Sources = new Map();
      if (answer.kind === "ok") {
        for (const thread of answer.threads) sources.set(thread.id, thread);
      }
      setResult({ plans, sources });
    }).catch(() => {
      if (current) setResult({ plans, sources: new Map() });
    });
    return () => { current = false; };
  }, [documentId, linked, plans]);
  return linked && result?.plans === plans ? result.sources : undefined;
}

export function StudentSource({ pending, documentId, editor, sources, item, revision, visit }: {
  pending: PendingVersions; documentId: string; editor?: HostSectionContext["editor"]; sources?: Sources; item: Plan["items"][number]; revision: number; visit?: VisitQuote;
}) {
  const [missing, setMissing] = useState(false);
  if (!item.threadId) return null;
  if (!sources) return <p role="status">Učitavam komentar…</p>;
  const thread = sources.get(item.threadId);
  const first = thread?.comments[0];
  if (!thread || first?.role !== "teacher" || !first.body ||
      (thread.revision !== null && thread.revision > revision) ||
      (thread.anchor?.nodeId ?? null) !== item.nodeId) {
    return <p>Izvorni komentar nije dostupan. Pokušaj osvježiti plan.</p>;
  }
  const anchor = thread.anchor;
  return <div className={s.source}>
    <strong>Komentar nastavnika{thread.revision !== null && ", V" + thread.revision}</strong>
    {first.body.trim().normalize("NFC") !== item.text && <div>{first.body}</div>}
    {anchor && (editor && thread.revision !== null
      ? <StudentComparison pending={pending} key={JSON.stringify([documentId, thread.id, thread.revision, anchor])}
          documentId={documentId} editor={editor} revision={thread.revision} anchor={anchor} />
      : <q>{anchor.quote}</q>)}
    {anchor && visit && <button type="button" data-bare="" onClick={event => {
      setMissing(!visit(anchor, event.currentTarget));
    }}>Pronađi u radu
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="10" cy="10" r="6.5" /><path d="m15 15 6 6" />
      </svg></button>}
    {missing && <div role="status">Navod se više ne može pouzdano pronaći u tekstu.</div>}
  </div>;
}
