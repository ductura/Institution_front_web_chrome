"use client";

// ED-OGL-5 (sample `assistPane`): the Pomoćnik panel opens with the title row; the note follows the teacher's box in
// AssistantGuidance, as in the sample. The chat and the rules below stay ours.
import { TitleRow } from "../../../../../../src/components/editor/panels/parts";
import { assistantHeadHr as t } from "./head.messages.hr";

export function AssistantHead() {
  return <TitleRow title={t.title} />;
}
