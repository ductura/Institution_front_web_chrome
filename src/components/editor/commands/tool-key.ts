import { SAMPLE_COMMANDS, sampleEntryId } from "./sample-commands";

const OWN = new Map(SAMPLE_COMMANDS.flatMap((entry) => (entry.ours ? [[sampleEntryId(entry), entry.ours] as const] : [])));

/** One name for a tool whichever of our ids answers it: a sample entry that a command of ours answers counts as that command. */
export const toolKey = (id: string): string => OWN.get(id) ?? id;
