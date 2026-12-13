"use client";

import { createContext, useContext } from "react";

import type { SessionRole } from "../../../../src/client/api.ts";
import type { ShellRole } from "../../../../src/components/index.ts";

import type { Base } from "../bases";
import type { Page } from "../routes";

/**
 * What the host knows when it shows a page: the base, the page of the path and the session's role and institution
 * (null without a session or a name). `accounts` are the session's account kinds (none when absent): a page that
 * links to a page kept for some account kinds asks them, not the shell role, which prefers the teacher's.
 */
export type HostValue = {
  readonly base: Base;
  readonly page: Page;
  readonly role: ShellRole | null;
  /** Student display name from the current session, omitted if unavailable. */
  readonly displayName?: string | null;
  readonly institution: string | null;
  readonly institutionSlug?: string | null;
  readonly accounts?: readonly SessionRole[];
};

export const HostContext = createContext<HostValue | null>(null);

/** The host's value; a page outside the host is a mistake of the routes. */
export function useHost(): HostValue {
  const value = useContext(HostContext);
  if (value === null) throw new Error("useHost outside app/(host)/layout.tsx");
  return value;
}
