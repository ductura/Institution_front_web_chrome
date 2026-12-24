import { useRef, type ReactNode } from "react";
import type { Command } from "@ductura/ui";

import { useOnline } from "../../../client/online-status";
import { useStudentReplayHref } from "../../../../packages/app/src/host/editor/replay-target";
import { replayLink } from "../../../../packages/app/src/host/shared/replay-entry/entry";
import { editorCommandsHr as text } from "./messages.hr";

/**
 * "Reprodukcija": the replay of the student's own open draft in a new tab. The sample's top bar has no such link, so it is
 * a command. Offered where the link was: a text draft that is not an offline copy, and only with a network. The command
 * follows `link`, which its host keeps on the page: hidden, so neither the Tab key nor a screen reader meets it.
 */
export function useReplayCommand(): { commands: (Command & { run: () => void })[]; link: ReactNode } {
  const anchor = useRef<HTMLAnchorElement>(null);
  const href = useStudentReplayHref();
  const online = useOnline();
  const target = href === null || !online ? null : replayLink(href, "work", { kind: "step", index: 0 });
  // The reader of this app does not know the step parameter: no command rather than one that opens the live work.
  if (target === null || target === href) return { commands: [], link: null };
  return {
    commands: [{ id: "replay", label: text.replay, hint: text.replayHint, group: "Rad", run: () => { anchor.current?.click(); } }],
    link: <a ref={anchor} href={target} target="_blank" rel="noopener" hidden data-replay-command="">{text.replay}</a>,
  };
}
