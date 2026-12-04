// ED-CIJELI: the "/" commands that open a dialog or panel elsewhere on the work page, offered only while a host answers.
import { dialogOffered, requestDialog } from "../../../../../../src/components/editor/commands/dialog-request";
import { requestWorkHistory, workHistoryOffered } from "../../../../../../src/components/editor/commands/work-history-event";
import type { SlashCommands } from "../slash-commands";

export function mentionCommands(offered: SlashCommands, openOrigin?: () => void) {
  return {
    ...offered,
    ...(openOrigin ? { podrijetlo: openOrigin } : {}),
    // Prototype "/fakultet", "/sastavnice": both open the work's rules dialog while a host offers it.
    ...(dialogOffered("rules") ? { fakultet: () => { requestDialog("rules"); }, sastavnice: () => { requestDialog("rules"); } } : {}),
    // Prototype "/predaje": the comparison of two submissions is in "Povijest i usporedba" (#1418), so the command opens it.
    ...(workHistoryOffered() ? { predaje: () => { requestWorkHistory(); } } : {}),
  };
}