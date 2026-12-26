import { browserTransport, readSession, type SessionRead } from "../../../../src/client/api.ts";
import type { SessionMark } from "../../../../src/client/session-marks.ts";
import { sessionTagOf } from "../../../../src/components/editor/EditorPage.scope.ts";

let mark: SessionMark | null = null;

/**
 * The session of the shell, with its mark kept for this page only. It is not written as the browser's current session:
 * that record also says whose works may open without a network, and only the editor sets it.
 */
export async function readShellSession(transport: typeof fetch = browserTransport): Promise<SessionRead> {
  const at = Date.now();
  let tag: string | null = null;
  const read = await readSession({
    async fetchImpl(input, init) {
      const response = await transport(input, init);
      if (response.status === 200) tag = sessionTagOf(await response.clone().json().catch(() => null));
      return response;
    },
  });
  mark = tag !== null && read.kind === "signedIn" ? { tag, at } : null;
  return read;
}

/** The mark of the session this page was opened under; null without one. */
export function shellSession(): SessionMark | null {
  return mark;
}
