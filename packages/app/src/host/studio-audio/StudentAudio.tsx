import { useState } from "react";
import { PanelRow } from "../editor/right/PanelRow";
import { VoiceDialog } from "./VoiceDialog";

export function StudentAudio(props: { documentId: string; current: () => boolean; onSessionEnd: () => void }) {
  const [open, setOpen] = useState(false);
  return <>
    <PanelRow icon="voice" name="Glasovne bilješke" onClick={() => setOpen(true)} />
    {open && <VoiceDialog {...props} key={props.documentId} onClose={() => setOpen(false)} />}
  </>;
}
