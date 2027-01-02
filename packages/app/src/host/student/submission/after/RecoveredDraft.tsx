"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { withinHoldLimit } from "@/client/logout-hold";
import { pagePerson, subscribePagePerson } from "@/client/page-person";
import { watchSessionEnd, type SessionWatch } from "@/client/session-end";
import type { SessionMark } from "@/client/session-marks";
import { documentText } from "@/components/editor/conflict-resolution";
import { readJournalScope } from "@/components/editor/EditorPage.scope";
import { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";

import { sha256WebCrypto } from "../../../../../../editor-core/src/document/forensics/crypto";
import { canonicalizeJcs } from "../../../../../../editor-core/src/document/forensics/jcs";
import { downloadPlainText, plainTextFileName } from "../../../editor/ogl-alati/plain-text";

export type DraftOwner = {
  readonly scope: string;
  readonly session: SessionMark;
  readonly artifactSha256: string;
};

/** Read the journal and the recovery copies for the signed receipt's document only. */
async function recover(documentId: string, owner: DraftOwner): Promise<string | null> {
  const who = await readJournalScope();
  if (who.kind !== "scope" || who.scope !== owner.scope || who.session.tag !== owner.session.tag) return null;
  const { held, undelivered } = await AtomicDexieJournal.peekDocumentText(owner.scope, documentId);
  if (!held && !(await AtomicDexieJournal.peekCopies(owner.scope, documentId))) return null;
  const journal = new AtomicDexieJournal(owner.scope);
  try {
    const work = await journal.readVerifiedWork(documentId);
    const { snapshot, pending } = work ? await journal.readEvidence(documentId, work) : await journal.read(documentId);
    const local = pending.length > 0 && snapshot?.documentId === documentId ? snapshot.document : undelivered;
    if (local && local.schemaVersion !== 2 && await sha256WebCrypto(canonicalizeJcs(local)) !== owner.artifactSha256) {
      return documentText(local);
    }
    const copies = await journal.readSalvage(documentId, work ?? undefined, true);
    for (const { unreceived: draft } of copies) {
      if (!draft || draft.schemaVersion === 2 || await sha256WebCrypto(canonicalizeJcs(draft)) === owner.artifactSha256) continue;
      return documentText(draft);
    }
    return null;
  } finally {
    journal.close();
  }
}

export function RecoveredDraft({ owner, documentId, title }: {
  owner: DraftOwner | Promise<DraftOwner | null>;
  documentId: string;
  title: string;
}) {
  const scope = useSyncExternalStore(subscribePagePerson, pagePerson, () => null);
  const [draft, setDraft] = useState<{ owner: typeof owner; scope: string; documentId: string; text: string } | null>(null);
  useEffect(() => {
    setDraft(null);
    let live = true;
    let watch: SessionWatch | null = null;
    const read = async () => {
      const expected = await owner;
      if (!live || expected === null || scope !== expected.scope) return;
      watch = watchSessionEnd(expected.session, () => setDraft(null));
      if (watch.ended()) return;
      const text = await withinHoldLimit(() => recover(documentId, expected), null);
      if (live && !watch.ended() && pagePerson() === expected.scope && text !== null) {
        setDraft({ owner, scope: expected.scope, documentId, text });
      }
    };
    void read().catch(() => undefined);
    return () => { live = false; watch?.close(); };
  }, [scope, documentId, owner]);

  if (draft?.scope !== scope || draft?.owner !== owner || draft.documentId !== documentId) return null;
  return (
    <details className="earlier-draft">
      <summary>Otvori neslani lokalni nacrt</summary>
      <p>Tekst je spremljen samo u ovom pregledniku.</p>
      <div className="earlier-draft__text">
        {draft.text.split("\n\n").map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      </div>
      <button className="btn" type="button" onClick={() => downloadPlainText(draft.text, plainTextFileName(`Lokalni nacrt ${title}`))}>Preuzmi tekst nacrta</button>
    </details>
  );
}
