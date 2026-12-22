import type { Command } from "@ductura/ui";

import { useOnline } from "../../../client/online-status";
import { useStudentReplayHref } from "../../../../packages/app/src/host/editor/replay-target";
import { replayLink } from "../../../../packages/app/src/host/teacher/n09/entry";
import { editorCommandsHr as text } from "./messages.hr";

/**
 * "Reprodukcija": the replay of the student's own open draft in a new tab. The sample's top bar has no such link, so it is
 * a command. Offered where the link was: a text draft that is not an offline copy, and only with a network.
 */
export function useReplayCommand(): (Command & { run: () => void })[] {
  const href = useStudentReplayHref();
  const online = useOnline();
  if (href === null || !online) return [];
  const target = replayLink(href, "work", { kind: "step", index: 0 });
  // The reader of this app does not know the step parameter: no command rather than one that opens the live work.
  if (target === href) return [];
  return [{ id: "replay", label: text.replay, hint: text.replayHint, group: "Rad", run: () => { window.open(target, "_blank", "noopener"); } }];
}
