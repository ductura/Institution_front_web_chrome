"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button, Card } from "@ductura/ui";
import { createApi } from "@/client/api";
import { watchSessionEnd, type SessionWatch } from "@/client/session-end";
import { browserMarkStore, currentSession } from "@/client/session-marks";
import type { SubmissionReceipt } from "@/client/submission";
import { citationStyleText } from "../editor/citation-styles/messages.hr";
import { submissionStyleHr } from "./submission-style/messages.hr";
import { unknownPrint } from "./print-versions";
import { readStudentSubmissionStyle, readTeacherSubmissionStyle, type SubmissionBuild, type SubmissionStyle } from "./submission-styles";
import styles from "./SubmissionRules.module.css";

type Props = {
  receipt: SubmissionReceipt;
  assignmentId: string;
  onSignedOut: () => void;
} & ({ role: "student" } | { role: "teacher"; documentId: string; current: () => boolean });

/** A revision can be submitted twice, with a different print version each time. */
export function SubmissionRules(props: Props) {
  const { submissionId, assignmentId, documentId, revision, assignmentVersion } = props.receipt.payload;
  if (!submissionId || !documentId || !assignmentId || assignmentId !== props.assignmentId ||
      (props.role === "teacher" && props.documentId !== documentId)) return null;
  const key = JSON.stringify([props.role, submissionId, assignmentId, documentId, revision, assignmentVersion, props.receipt.payloadDigestSha256]);
  return <RuleRead key={key} {...props} />;
}

function styleName(style: string): string {
  const { names, footnoteName } = citationStyleText;
  return style === "fusnote" ? footnoteName : Object.hasOwn(names, style) ? names[style as keyof typeof names] : "Nije poznat.";
}

/** A teacher gets null also while the names are hidden, so the answer alone does not say that nothing was recorded. */
function buildFact(role: Props["role"], build: SubmissionBuild | undefined, value: string | null | undefined): string {
  if (build === undefined) return "Nije navedeno.";
  if (value != null) return value;
  return role === "teacher" && build.apiVersion === null
    ? "Nije zabilježeno ili je skriveno dok su imena studenata skrivena."
    : "Nije zabilježeno.";
}

/** S-08 K1, K2: the student's receipt shows no fingerprint, so the student reads only that it was recorded. */
function fingerprintFact(role: Props["role"], build: SubmissionBuild | undefined): string {
  return role === "student" && build?.componentsSha256 != null ? "Zabilježen je." : buildFact(role, build, build?.componentsSha256);
}

function RuleRead(props: Props) {
  const { assignmentVersion, submissionId } = props.receipt.payload;
  const [read, setRead] = useState<SubmissionStyle | "loading" | null>(null);
  const marker = useRef<symbol | null>(null);
  const session = useRef<SessionWatch | null>(null);
  const id = useId();
  function close() {
    marker.current = null;
    setRead(previous => previous && previous !== "loading" && previous.kind === "signedOut" ? previous : null);
  }

  useLayoutEffect(() => {
    const watcher = watchSessionEnd(currentSession(browserMarkStore()), () => {
      marker.current = null;
      setRead({ kind: "signedOut" });
    });
    session.current = watcher;
    // Hide the separate read before the browser can snapshot this page.
    const suspend = () => flushSync(close);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", close);
    document.addEventListener("visibilitychange", close);
    return () => {
      marker.current = null;
      session.current = null;
      watcher.close();
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("pageshow", close);
      document.removeEventListener("visibilitychange", close);
    };
  }, []);

  const allowed = () => session.current?.ended() === false && !document.hidden &&
    (props.role === "student" || props.current());
  async function load() {
    if (!allowed()) return;
    const token = Symbol();
    marker.current = token;
    setRead("loading");
    const result = await (props.role === "student"
      ? readStudentSubmissionStyle(createApi(), props.assignmentId, submissionId)
      : readTeacherSubmissionStyle(createApi(), props.documentId, submissionId));
    if (marker.current !== token || !allowed()) return;
    setRead(result);
    if (result.kind === "signedOut") props.onSignedOut();
  }

  if ((props.role === "teacher" && !props.current()) || (read && read !== "loading" && read.kind === "signedOut")) return null;
  const open = read !== null;
  return <Card level={2} title="Pravila uz ovu predaju">
    <Button type="button" tone="secondary" aria-expanded={open} aria-controls={id} onClick={open ? close : () => void load()}>
      {open ? "Sakrij pravila predaje" : "Prikaži pravila predaje"}
    </Button>
    <div id={id} hidden={!open}>
      {read === "loading" ? <p role="status">Učitavamo podatke o predaji.</p> : read?.kind === "failed" ? <>
        <p role="status">Podaci o pravilima za ovu predaju nisu dostupni.</p>
        <Button type="button" tone="secondary" onClick={() => void load()}>Pokušaj ponovno</Button>
      </> : read?.kind === "ready" && <>
        <p>Verzija zadatka na potvrdi: {Number.isSafeInteger(assignmentVersion) && assignmentVersion > 0 ? assignmentVersion : "nije navedena"}.</p>
        <p>Podaci u nastavku čitaju se zasebno iz zapisa ove predaje. Nisu dio potpisane potvrde.</p>
        <dl>
          <dt>Stil navođenja</dt><dd>{styleName(read.citationStyle)}</dd>
          <dt>Verzija ispisa</dt><dd>{read.printVersion === null ? "Nije poznata." : read.printVersion ?? "Nije navedena."}</dd>
          <dt>Verzija aplikacije koja je zaprimila predaju</dt><dd>{buildFact(props.role, read.build, read.build?.apiVersion)}</dd>
          <dt>Otisak popisa komponenti (SHA-256)</dt><dd className={styles.fingerprint}>{fingerprintFact(props.role, read.build)}</dd>
        </dl>
        {unknownPrint(read) && <p role="status">{submissionStyleHr.unknownPrint}</p>}
        <p>Ovdje nisu navedena sva pravila kolegija.</p>
      </>}
    </div>
  </Card>;
}
