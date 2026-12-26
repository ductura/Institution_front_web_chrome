"use client";

import { PageFrame, PageState } from "@ductura/ui";
import { useLayoutEffect, useState, type ReactNode } from "react";

import { watchSessionEnd } from "../../../../src/client/session-end";
import { useLocale } from "../i18n";
import { shellSession } from "./shell-session";

/**
 * The page, for as long as the session it was opened under lasts. A sign-out in another tab, or another person signing
 * in, takes it off the screen without a reload.
 */
export function WhileSignedIn({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useLocale();
  const [ended, setEnded] = useState(false);
  useLayoutEffect(() => {
    const watch = watchSessionEnd(shellSession(), () => setEnded(true));
    return () => watch.close();
  }, []);
  return ended ? <PageFrame title={title}><PageState kind="empty" text={t.liveView.connection.signedOut} /></PageFrame> : <>{children}</>;
}
