import { VoiceDialog, type TeacherOptions } from "./VoiceDialog";

export function TeacherAudio({ initial, verify, ...props }: TeacherOptions & {
  documentId: string; current: () => boolean; onClose: () => void;
}) {
  return <VoiceDialog {...props} key={props.documentId} teacher={{ initial, verify }} />;
}
