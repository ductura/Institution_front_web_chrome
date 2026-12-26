"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useRegion } from "../../settings/region/use-region";
import { Button, Notice, Select } from "@ductura/ui";

import { versionText, type TimeMachinePort, type Version, type VersionText } from "./model";
import { timeMachineMessages as text } from "./messages.hr";

type Versions = { readonly list: readonly Version[]; readonly more: boolean } | "unavailable" | "signedOut" | null;
type Read = VersionText | "loading" | "failed";
type Shown = { version: Version; read: Read } | null;

/**
 * "Povijest dokumenta" (PIL-D7-POVIJEST): the student's saved versions, newest first, and the text
 * of the one chosen. The day filter only narrows loaded entries. Reading cannot restore or edit the work.
 */
export default function VersionHistory(props: { documentId: string; port: TimeMachinePort }) {
  return <History key={props.documentId} {...props} />;
}

function History({ documentId, port }: { documentId: string; port: TimeMachinePort }) {
  const region = useRegion("hr");
  const [versions, setVersions] = useState<Versions>(null);
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState<Shown>(null);

  const [day, setDay] = useState("");
  const [older, setOlder] = useState<"idle" | "loading" | "failed">("idle");
  const session = useRef(0);

  useEffect(() => {
    const current = ++session.current;
    setDay("");
    setOlder("idle");
    setVersions(null);
    setShown(null);
    void port.versions(documentId)
      .then((read) => {
        if (current !== session.current) return;
        // A submission and a checkpoint can share a revision but fall on different days.
        setVersions(read.kind === "ready"
          ? { list: [...read.versions].sort((a, b) => b.revision - a.revision), more: read.more === true }
          : read.kind);
      })
      .catch(() => { if (current === session.current) setVersions("unavailable"); });
    return () => { session.current++; };
  }, [documentId, port, attempt]);

  const clearExpiredHistory = () => {
    session.current++;
    setShown(null);
    setVersions("signedOut");
  };

  const open = async (version: Version) => {
    const current = session.current;
    const pending = { version, read: "loading" } as const;
    setShown(pending);
    let next: Read = "failed";
    try {
      const read = await port.version(documentId, version.revision);
      if (current !== session.current) return;
      if (read.kind === "signedOut") return clearExpiredHistory();
      if (read.kind === "ready" && read.revision === version.revision) next = versionText(read.document);
    } catch {
      next = "failed";
    }
    // A second click can request the very same revision, even with a different label.
    setShown((now) => now === pending ? { version, read: next } : now);
  };

  const page = versions && typeof versions === "object" ? versions : null;
  const loadOlder = async () => {
    const before = page?.list.at(-1)?.revision;
    if (!port.older || !page?.more || before === undefined || older === "loading") return;
    const current = session.current;
    setOlder("loading");
    try {
      const read = await port.older(documentId, before);
      if (current !== session.current) return;
      if (read.kind === "signedOut") return clearExpiredHistory();
      if (read.kind === "ready") {
        setVersions({ list: [...page.list, ...read.versions], more: read.more === true });
        setOlder("idle");
        return;
      }
    } catch {
      if (current !== session.current) return;
    }
    setOlder("failed");
  };

  const byDay = useMemo(() => {
    const dates = new Map<string, Version[]>();
    for (const version of page?.list ?? []) {
      const date = region.date(version.savedMinute);
      const entries = dates.get(date);
      if (entries) entries.push(version);
      else dates.set(date, [version]);
    }
    return dates;
  }, [page, region]);
  const selectedDay = byDay.has(day) ? day : "";
  const visible = byDay.get(selectedDay) ?? page?.list ?? [];
  const label = (v: Version) => text.version(v.kind, v.revision, v.savedMinute, v.restoredFromRevision, region);
  const chosen = shown?.version;

  return (
    <section aria-label={text.historyTitle} data-version-history>
      {versions === null ? <p role="status">{text.loading}</p>
        : versions === "signedOut" ? <p role="alert" data-version-state>{text.signedOut}</p>
        : versions === "unavailable" ? (
          <>
            <p role="alert">{text.unavailable}</p>
            <Button tone="quiet" onClick={() => setAttempt((n) => n + 1)}>{text.retry}</Button>
          </>
        ) : visible.length === 0 ? <p>{text.historyEmpty}</p> : (
          <>
            <p>{text.historyIntro}</p>
            {byDay.size > 1 && <Select label={text.historyDay} value={selectedDay}
              options={[{ value: "", label: text.historyDays }, ...Array.from(byDay.keys(), value => ({ value, label: value }))]}
              onChange={event => { setDay(event.currentTarget.value); setShown(null); }} />}
            {page?.more && <p data-older-versions>{text.historyOlder}</p>}
            <ul>
              {visible.map((v) => (
                <li key={v.kind + v.revision}>
                  <Button tone="quiet" aria-current={chosen === v ? "true" : undefined} onClick={() => void open(v)}>{label(v)}</Button>
                </li>
              ))}
            </ul>
            {page?.more && port.older && <>
              {older === "failed" && <p role="alert">{text.historyOlderFailed}</p>}
              <Button tone="quiet" disabled={older === "loading"} onClick={() => void loadOlder()}>
                {older === "loading" ? text.loading : text.historyLoadOlder}
              </Button>
            </>}
            {/* The one live region says only the state; the text itself is read in its own article. */}
            <p role="status" data-version-state>
              {shown === null ? null
                : shown.read === "loading" ? text.historyLoadingText
                : shown.read === "failed" ? text.historyTextFailed
                : shown.read.kind === "unreadable" ? text.historyUnreadable
                : chosen ? text.historyShown(label(chosen)) : null}
            </p>
            {shown !== null && typeof shown.read === "object" && shown.read.kind === "ready" ? (
              <article aria-label={chosen ? text.historyShown(label(chosen)) : text.historyTitle} data-version-text={shown.version.revision}>
                <Notice>{text.historyReadOnly}</Notice>
                {shown.read.blocks.length === 0 ? <p>{text.historyBlank}</p>
                  : shown.read.blocks.map((b, i) => {
                    // The version's own headings sit below this panel's: level 1 to 3 become h4 to h6.
                    const Heading = (`h${(b.level ?? 1) + 3}`) as "h4" | "h5" | "h6";
                    return b.kind === "heading" ? <Heading key={i}>{b.text}</Heading> : <p key={i}>{b.text}</p>;
                  })}
              </article>
            ) : null}
          </>
        )}
    </section>
  );
}
