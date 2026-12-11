"use client";

import { Button, Card, PageFrame, PageState } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { goToSignIn } from "@/client/api";
import { appHref } from "@/components/shell/nav";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { hostText } from "../../../text";
import { useHost } from "../../context";

type Read<T> = { kind: "ready"; value: T } | { kind: "signedOut" | "notTeacher" | "notFound" | "unavailable" };

export function useAssignmentRead<T>(path: string, load: () => Promise<Read<T>>) {
  const { base } = useHost();
  const [read, setRead] = useState<Read<T> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const unavailable: Read<T> = { kind: "unavailable" };
    void load().catch(() => unavailable).then((result) => {
      if (!active) return;
      if (result.kind === "signedOut") goToSignIn(appHref(base, path) + window.location.search);
      setRead(result);
    });
    return () => { active = false; };
    // Route parameters remount the page. Each retry starts a fresh read.
  }, [base, path, attempt]);

  return [read, () => { setRead(null); setAttempt((count) => count + 1); }] as const;
}

export function AssignmentPage<T>({ title, read, retry, unavailable, missing, framed, children }: {
  title: string;
  /** Shared page frame (centred title, 832 px column, state cards); pages not yet moved keep the old layout. */
  framed?: boolean;
  read: Read<T> | null;
  retry: () => void;
  unavailable: string;
  missing?: string;
  children: (value: T, href: (path: string) => string) => ReactNode;
}) {
  const { base } = useHost();
  const href = (path: string) => appHref(base, path);
  let body: ReactNode;
  const busy = read === null || read.kind === "signedOut";
  // Every state is one card; the loading card is the busy region with its status line.
  if (read === null || read.kind === "signedOut") body = <Card title={read === null ? hostText.loading : hostText.signingIn} busy />;
  else if (read.kind === "notTeacher") body = <Card title={title}><p role="alert">{messagesHr.teacher.signedOut}</p></Card>;
  else if (read.kind === "notFound") body = <Card title={title}><p role="alert">{missing ?? unavailable}</p></Card>;
  else if (read.kind === "unavailable") body = (
    <Card title={title}>
      <p role="alert">{unavailable}</p>
      <div><Button type="button" onClick={retry}>{messagesHr.teacherCourses.retry}</Button></div>
    </Card>
  );
  else if (read.kind === "ready") body = children(read.value, href);

  if (framed) {
    let state: ReactNode = null;
    if (read === null || read.kind === "signedOut") state = <PageState kind="loading" label={read === null ? hostText.loading : hostText.signingIn} lines={1} />;
    else if (read.kind === "notTeacher") state = <PageState kind="empty" text={messagesHr.teacher.signedOut} />;
    else if (read.kind === "notFound") state = <PageState kind="empty" text={missing ?? unavailable} />;
    else if (read.kind === "unavailable") state = <PageState kind="error" text={unavailable} retryLabel={messagesHr.teacherCourses.retry} onRetry={retry} />;
    return (
      <PageFrame title={title} back={{ href: href("/nastavnik/moji-kolegiji"), label: messagesHr.teacher.backCourses }}>
        {read !== null && read.kind === "ready" ? body : state}
      </PageFrame>
    );
  }

  return (
    <PageFrame title={title} back={{ href: href("/nastavnik/moji-kolegiji"), label: messagesHr.teacher.backCourses }}>
      <div aria-busy={busy ? "true" : undefined}>{body}</div>
    </PageFrame>
  );
}