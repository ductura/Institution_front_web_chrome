"use client";

// ED-OGL-5 (sample `assistPane`): the Pomoćnik panel opens with the title row and the note about the guidance;
// the chat and the rules below stay ours.
import { Note, TitleRow } from "../../../../../../src/components/editor/panels/parts";
import { assistantHeadHr as t } from "./head.messages.hr";

export function AssistantHead() {
  return <>
    <TitleRow title={t.title} />
    <Note>{t.note}</Note>
  </>;
}
