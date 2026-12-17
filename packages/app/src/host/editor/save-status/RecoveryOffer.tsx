"use client";

import { useEffect, useState } from "react";
import { Button } from "@ductura/ui";

import { exportText } from "@/components/editor/EarlierDraft";
import { readJournalScope } from "@/components/editor/EditorPage.scope";
import SessionObserver from "@/components/shell/SessionObserver";
import { watchSessionEnd } from "@/client/session-end";
import { browserMarkStore, hasEnded, type SessionMark } from "@/client/session-marks";

import type { Base } from "../../../bases";
import { copyStorage, dropExpiredExitCopies, readExitCopies } from "./recovery";
import { exitCopyHr as t } from "./messages.hr";

type Offer = { session: SessionMark; copies: ReturnType<typeof readExitCopies> };

export function RecoveryOffer({ base }: { base: Base }) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const store = copyStorage();
    // Copies past their seven days go first; with none left on this device there is nothing to ask the server.
    if (!store || dropExpiredExitCopies(store) === 0) return;
    let live = true;
    let watch: ReturnType<typeof watchSessionEnd> | undefined;
    let reading = false;
    let reconnected = false;
    // A reconnect may precede the failure of the original request. Keep one
    // pending retry in that case, without polling or overlapping requests.
    const load = () => {
      if (reading) { reconnected = true; return; }
      reading = true;
      reconnected = false;
      const startedAt = Date.now();
      void readJournalScope({ now: () => startedAt }).catch(() => null).then((read) => {
        if (!live) return;
        reading = false;
        if (!read || read.kind === "unavailable") {
          if (reconnected) load();
          return;
        }
        window.removeEventListener("online", load);
        if (read.kind !== "scope" || hasEnded(store, read.session)) return;
        const copies = readExitCopies(store, read.scope);
        if (!copies.length) return;
        watch = watchSessionEnd(read.session, () => setOffer(null));
        if (!watch.ended()) setOffer({ session: read.session, copies });
      }).catch(() => { /* Without a working session observer, keep the offer closed. */ });
    };
    window.addEventListener("online", load);
    load();
    return () => {
      live = false;
      window.removeEventListener("online", load);
      watch?.close();
    };
  }, []);

  const shown = offer !== null && !hidden && offer.copies.length > 0;
  // NF2-P21: the status region exists before the offer does, so its text is announced when it comes.
  return (
    <>
      {offer !== null && <SessionObserver tag={offer.session.tag} at={offer.session.at} />}
      <div role="status" className={shown ? "editor-notice" : undefined} data-recovery-offer="">
        {shown && <>
          <p>{t.offer}</p>
          <ul>
            {offer.copies.map(({ key, copy: { assignmentId, at, text } }) => (
              <li key={key}>
                <time dateTime={new Date(at).toISOString()}>{new Date(at).toLocaleString("hr-HR")}</time>{" "}
                <a href={`${base}/student/radni-prostor/${encodeURIComponent(assignmentId)}`}>{t.resume}</a>
                {text !== null && <Button tone="quiet" onClick={() => {
                  if (!hasEnded(browserMarkStore(), offer.session)) exportText(text, "kopija-teksta.txt");
                }}>{t.download}</Button>}
              </li>
            ))}
          </ul>
          <Button tone="quiet" onClick={() => setHidden(true)}>{t.hide}</Button>
        </>}
      </div>
    </>
  );
}

