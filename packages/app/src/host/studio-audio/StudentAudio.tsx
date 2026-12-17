import { Button } from "@ductura/ui";
import { useState } from "react";
import { VoiceDialog } from "./VoiceDialog";

export function StudentAudio(props: { documentId: string; current: () => boolean; onSessionEnd: () => void }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button tone="quiet" size="dense" onClick={() => setOpen(true)}>Glasovne bilješke</Button>
    {open && <VoiceDialog {...props} key={props.documentId} onClose={() => setOpen(false)} />}
  </>;
}
