import { workText } from "../work/messages.hr";
import type { TeamStart } from "./team-port";

/** What the page says around "Započni rad": only what was read, never an empty work or a count nobody read. */
export type StartFrame = {
  /** The sentence on the sheet and on the tools that are off. */
  readonly note: string;
  /** The save chip's text. */
  readonly chip: string;
  /** 0 only for a work known to be new; null is "not read" and shows no count. */
  readonly words: 0 | null;
  /** The team's state was not read: the page offers to read it again. */
  readonly retry: boolean;
};

/** `isNew`: the server's own list says the work is not started; false when its refusal closed an open editor. */
export function startFrame(team: TeamStart, isNew: boolean): StartFrame {
  if (team === "notStarted") return { note: workText.teamNotStarted, chip: workText.teamNewWork, words: null, retry: false };
  if (team === "unknown") return { note: workText.teamUnknownNote, chip: workText.teamUnknown, words: null, retry: true };
  return isNew
    ? { note: workText.notStarted, chip: workText.newWork, words: 0, retry: false }
    : { note: workText.notStarted, chip: workText.workNotStarted, words: null, retry: false };
}
