import { Button } from "@ductura/ui";
import { useState } from "react";
import { StudentPanelIcon } from "../editor/right/StudentPanelIcon";
import { VoiceDialog } from "./VoiceDialog";

export function StudentAudio(props: { documentId: string; current: () => boolean; onSessionEnd: () => void }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button tone="quiet" size="dense" onClick={() => setOpen(true)}><StudentPanelIcon name="voice" /><span>Glasovne bilješke</span><StudentPanelIcon name="go" size={16} /></Button>
    {open && <VoiceDialog {...props} key={props.documentId} onClose={() => setOpen(false)} />}
  </>;
}
