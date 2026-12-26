"use client";

import { PageFrame, PageState } from "@ductura/ui";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { signInHref } from "../../../../src/client/api";
import { watchSessionEnd } from "../../../../src/client/session-end";
import { useLocale } from "../i18n";
import { copyStorage } from "./editor/save-status/recovery";
import { shellScope, shellSession } from "./shell-session";
import { unsentHr } from "./shared/unsent/messages.hr";
import { UnsentOffer } from "./shared/unsent/UnsentOffer";
import { UnsentSources } from "./shared/unsent/unsent-source";
import { keepUnsent, watchTyping, type UnsentSource } from "./shared/unsent/unsent-text";

/**
 * The page, for as long as the session it was opened under lasts. A sign-out in another tab, or another person signing
 * in, takes it off the screen without a reload. What was typed and not sent is kept for the same person's next sign-in.
 */
export function WhileSignedIn({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useLocale();
  const [ended, setEnded] = useState<"empty" | "barred" | "kept" | "lost" | null>(null);
  const [sources] = useState(() => new Set<UnsentSource>());
  const name = useRef(title);
  useLayoutEffect(() => { name.current = title; }, [title]);
  // A layout effect: this part hears the end before the page's own parts, which clear what they hold.
  useLayoutEffect(() => {
    const scope = shellScope();
    const typing = watchTyping();
    const watch = watchSessionEnd(shellSession(), () => {
      const fields = typing.take(sources);
      if (fields.length === 0) return setEnded(typing.barred() ? "barred" : "empty");
      const copy = { path: window.location.pathname + window.location.search, title: name.current, at: Date.now(), fields };
      setEnded(scope !== null && keepUnsent(copyStorage(), scope, copy) ? "kept" : "lost");
    });
    return () => { watch.close(); typing.close(); };
  }, [sources]);
  if (ended === null) return <UnsentSources value={sources}><UnsentOffer />{children}</UnsentSources>;
  const signedOut = t.liveView.connection.signedOut;
  // The way on: the sign-in, and from there back to this same page.
  const signIn = <a href={signInHref(window.location.pathname + window.location.search)}>{t.liveView.signIn}</a>;
  return <PageFrame title={title}><PageState kind="empty" text={ended === "empty" ? signedOut : `${signedOut} ${unsentHr[ended]}`} action={signIn} /></PageFrame>;
}
