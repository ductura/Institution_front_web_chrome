// ED-CIJELI: the "/" commands that open a dialog or panel elsewhere on the work page, offered only while a host answers.
import { dialogOffered, requestDialog } from "../../../../../../src/components/editor/commands/dialog-request";
import { requestWorkCompare, workHistoryOffered } from "../../../../../../src/components/editor/commands/work-history-event";
import type { SlashCommands } from "../slash-commands";

export function mentionCommands(offered: SlashCommands, openOrigin?: () => void) {
  return {
    ...offered,
    ...(openOrigin ? { podrijetlo: openOrigin } : {}),
    // Prototype "/fakultet", "/sastavnice": both open the work's rules dialog while a host offers it.
    ...(dialogOffered("rules") ? { fakultet: () => { requestDialog("rules"); }, sastavnice: () => { requestDialog("rules"); } } : {}),
    // "/predaje" opens the comparison of two submissions (ED-OGL-26), answered by the page's history host.
    ...(workHistoryOffered() ? { predaje: () => { requestWorkCompare(); } } : {}),
  };
}